"""Dispo Pro X Yansanayi - Stammdaten aus alten Planungen und der SAP-
Bedarfshistorie ableiten und in die Planungsvorlage schreiben.

Quellen
-------
1. Alte Planungen (Blatt "Almanca" im Layout "PLANUNG SAP": WERK, ABL. STELLE,
   VW NR., Norm NR., Gewicht part, MENGE, FÜLL-MENGE, PACK-EINHEITEN,
   Abholdatum/Notiz, Paletten, Paletten Gewicht, Palettenanzahl, KLT Art,
   KLT Gewicht, ...). Zeigen, was wirklich verladen wurde: Palettenart, KLT-Art,
   Kisten je Palette. Je Sendung ein Block (Trennzeile "#N/A"). Die
   Warenempfaenger-Nr steht in WERK oder ABL. STELLE (bei mehreren
   Warenempfaengern im Block je Zeile), der Abladestellen-Code (Kunden mit
   mehreren Werken, z. B. "AB1", "XY2") in ABL. STELLE oder WERK. Rechts
   daneben (Spalten T/U) kann eine Tabelle "Plant -> Cari" (Code ->
   Warenempfaenger) und eine Gewichtsliste stehen.
2. SAP-Bedarfshistorie (Bedarfsexport ueber lange Zeit, gleiche Spalten wie der
   taegliche Bedarf): je Warenempfaenger + Artikel die Teile-Nr des Kunden
   (Müşteri malzemesi), Kutu (= Fuellmenge, je Kombination immer eindeutig),
   Gewicht und Abladestelle.
3. Die Vorlage selbst: vorhandene Stammdaten, Werke, Maliteslimalan bleiben;
   ergaenzt wird nur, was fehlt.

Regeln je Warenempfaenger + Norm-Nr
-----------------------------------
- Lagerort (Spalte C, Schluessel der Excel-Formeln): wie in der Planung -
  SAP-Abladestelle, sonst Abladestellen-Code aus der Planung, sonst der
  Ersatz der App (Werk / Warenempfaenger), sonst der Kundenname der Planung.
- Teile-Nr, Fuellmenge, Gewicht: zuerst SAP (neueste Zeile), sonst neueste
  alte Planung, Gewicht notfalls aus der Gewichtsliste.
- Palettenart / KLT-Art: neueste Beobachtung fuer genau diese Kombination;
  sonst, was dieser Kunde zuletzt mit derselben KLT-Art genommen hat; sonst
  derselbe Artikel bei anderen Kunden. "-" (keine eigene Palette) zaehlt nicht.
- Max. Kisten je Palette (Spalte M "Anzahl"): beobachtete volle Paletten
  (Palettenanzahl >= 2 -> Kisten/Paletten) haben Vorrang. KLT 003147: sonst
  der Kundenwert fuer volle Paletten, sonst Standard (EUROP 64 = 16 je Lage x 4,
  EUROP/2 32, 111444 30), nie weniger als einmal beobachtet. Karton (SCH):
  sonst max(beobachtete Einzelpalette, Kundenwert bzw. Standard 30).
- Anzahl Pro Lage (Spalte L): nur fuer KLT 003147 (EUROP 16, EUROP/2 8,
  111444 10); bei Kartons unbekannt -> leer.
Jeder Wert bekommt seine Quelle (Herleitung), Widersprueche werden gelistet.
"""
from __future__ import annotations

import io
import math
import re
import zipfile
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

import openpyxl
import pandas as pd
from lxml import etree

import planung_erstellung as pe
import yansanayi_logic as ys

NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
NSMAP = {"m": NS}

PALETTEN_STANDARD = {("EUROP", "003147"): 64, ("EUROP/2", "003147"): 32, (111444, "003147"): 30,
                     ("EUROP", "SCH"): 30, ("EUROP/2", "SCH"): 30}
PRO_LAGE_KLT = {"EUROP": 16, "EUROP/2": 8, 111444: 10}
GEWICHT_PALETTE = {"EUROP": 25, "EUROP/2": 10, 111444: 34}
GEWICHT_KLT = {"SCH": 0.4, "003147": 0.57, "004147": 1.08}
OHNE_PALETTE = {"", "-", "0", "DHL", "UPS", "TNT"}


def _text(wert) -> str:
    return ys._text(wert).replace("\xa0", " ").strip()


def _zahl(wert):
    text = _text(wert).replace(",", ".")
    try:
        z = float(text)
    except ValueError:
        return None
    return z if math.isfinite(z) else None


def _empf(wert):
    """10-stellige Warenempfaenger-Nr (8000000001, 2000000001) oder None."""
    text = _text(wert)
    return int(text) if re.fullmatch(r"[28]\d{9}", text) else None


def _palette(wert):
    text = _text(wert).upper()
    if text in OHNE_PALETTE:
        return None
    if text.isdigit():
        return int(text)
    return text


def _klt(wert) -> str:
    text = _text(wert).upper()
    if text in ("SCH", "0001SCH"):
        return "SCH"
    if text.isdigit():
        return f"{int(text):06d}"
    return text


def _woche(quelle: str) -> int:
    m = re.search(r"W(\d{1,2})", quelle)
    return int(m.group(1)) if m else 0


# --- 1. Alte Planungen einlesen ------------------------------------------------

@dataclass
class AltePlanungen:
    zeilen: pd.DataFrame
    abladestellen: dict = field(default_factory=dict)   # Code -> Warenempfaenger (aus Tabellen)
    gewichte: dict = field(default_factory=dict)        # Norm-Nr oder Teile-Nr (Text) -> kg/Stk


def ist_alte_planung(pfad) -> bool:
    try:
        wb = openpyxl.load_workbook(pfad, read_only=True, data_only=True)
    except Exception:  # keine Excel-Datei
        return False
    if "Almanca" not in wb.sheetnames:
        return False
    # Altes Layout: Norm-Nr (9-stellig) in Spalte D. In der neuen Vorlage und
    # in den Planungsdateien der App steht dort die Warenempfaenger-Nr.
    norm = 0
    for zeile in wb["Almanca"].iter_rows(min_row=1, max_row=60, min_col=4, max_col=4, values_only=True):
        if re.fullmatch(r"\d{9}", _text(zeile[0])):
            norm += 1
    return norm >= 2


def _lese_tabellen_rechts(ws) -> tuple[dict, dict]:
    """Spalten T/U: "Plant | ... Cari" (Code -> Warenempfaenger) und
    "Norm Kodu | Malzeme Ağırlığı" (Artikel/Teile-Nr -> Gewicht)."""
    abladestellen, gewichte, modus = {}, {}, None
    for t, u in ws.iter_rows(min_row=1, max_row=ws.max_row, min_col=20, max_col=21, values_only=True):
        tt = _text(t)
        if tt.lower() == "plant":
            modus = "plant"
            continue
        if tt.lower() == "norm kodu":
            modus = "gewicht"
            continue
        if modus == "plant" and tt and _empf(u):
            abladestellen.setdefault(tt.upper(), _empf(u))
        elif modus == "gewicht" and tt and _zahl(u) is not None and 0 < _zahl(u) < 50:
            gewichte.setdefault(tt, _zahl(u))
    return abladestellen, gewichte


def lese_alte_planung(pfad, quelle: str | None = None) -> AltePlanungen:
    """Alle Artikelzeilen einer alten Planung (Blatt "Almanca", Layout
    "PLANUNG SAP") mit Block, Code und Warenempfaenger je Zeile."""
    quelle = quelle or Path(pfad).stem
    wb = openpyxl.load_workbook(pfad, data_only=True)
    ws = wb["Almanca"]
    abladestellen, gewichte = _lese_tabellen_rechts(ws)
    roh, block = [], 0
    for r in range(1, ws.max_row + 1):
        w = {b: ws.cell(row=r, column=i).value for i, b in enumerate("ABCDEFGHIJKLMNOPQRS", start=1)}
        norm = _text(w["D"])
        if not re.fullmatch(r"\d{9}", norm):
            if not any(_text(w[b]) for b in "ABC") or _text(w["D"]) == "#N/A":
                block += 1    # Trennzeile / Kopf -> neuer Block
            continue
        roh.append({
            "Quelle": quelle, "Woche": _woche(quelle), "Zeile": r, "Block": f"{quelle}#{block}",
            "A": _text(w["A"]), "B": _text(w["B"]), "Kundenmaterial": _text(w["C"]), "Norm-Nr": int(norm),
            "Gewicht": _zahl(w["E"]), "Menge": _zahl(w["F"]), "Füllmenge": _zahl(w["G"]), "Kisten": _zahl(w["H"]),
            "Notiz": _text(w["I"]), "Palette roh": _text(w["J"]), "Palettenanzahl": _zahl(w["L"]),
            "KLT roh": _text(w["M"]),
        })
    return AltePlanungen(pd.DataFrame(roh), abladestellen, gewichte)


def _ordne_bloecke(df: pd.DataFrame, codes_bekannt: set) -> pd.DataFrame:
    """Je Zeile Code (Abladestelle), Warenempfaenger und Kundenname - eigene
    Werte der Zeile, sonst innerhalb des Blocks vom Nachbarn uebernommen."""
    df = df.copy()

    def ist_code(text: str) -> bool:
        return bool(text) and text.upper() in codes_bekannt

    df["Code"] = [b.upper() if b and not _empf(b) and b != "#N/A" else (a.upper() if ist_code(a) else "")
                  for a, b in zip(df["A"], df["B"])]
    df["Warenempfänger"] = [_empf(a) or _empf(b) for a, b in zip(df["A"], df["B"])]
    df["Name"] = [a if a and not _empf(a) and not ist_code(a) and a != "#N/A" else "" for a in df["A"]]
    for spalte in ("Code", "Warenempfänger", "Name"):
        werte = df[spalte].replace("", None)
        df[spalte] = werte.groupby(df["Block"]).transform(lambda s: s.ffill().bfill())
    df["Name"] = df["Name"].fillna("")
    df["Code"] = df["Code"].fillna("")
    return df


# --- 2. Ableiten ------------------------------------------------------------------

@dataclass
class Ableitung:
    stammdaten: pd.DataFrame      # Zeilen fuer das Blatt "Stammdaten" (+ Quelle)
    werke: pd.DataFrame           # neue Zeilen fuer "Werke" (Abladestelle, Firmenname, Werk)
    abladestellen: pd.DataFrame   # neue Zeilen fuer "Maliteslimalan" (Code, Warenempfaenger)
    widersprueche: pd.DataFrame   # SAP vs. Planung, mehrere Varianten
    uebersprungen: pd.DataFrame   # schon in der Vorlage vorhanden


def _sap_kombis(sap_bedarf: pd.DataFrame | None, vorlage: ys.Vorlagendaten) -> pd.DataFrame:
    """Je Warenempfaenger + Norm-Nr die neueste SAP-Zeile (mit den Werten,
    die auch die Planung verwendet: Lagerort, Werk, Firma, Teile-Nr, ...)."""
    if sap_bedarf is None or sap_bedarf.empty:
        return pd.DataFrame()
    p = ys.ergaenze_positionen(sap_bedarf, vorlage)
    p = p[p["Warenempfänger"].map(lambda x: ys._artikelnr(x) is not None)
          & p["Norm-Nr"].map(lambda x: ys._artikelnr(x) is not None)].copy()
    p["Warenempfänger"] = p["Warenempfänger"].map(ys._artikelnr)
    p["Norm-Nr"] = p["Norm-Nr"].map(ys._artikelnr)
    p = p.sort_values("Ladedatum")
    letzte = p.groupby(["Warenempfänger", "Norm-Nr"]).tail(1).set_index(["Warenempfänger", "Norm-Nr"])
    anzahl = p.groupby(["Warenempfänger", "Norm-Nr"]).size()
    teile = p.groupby(["Warenempfänger", "Norm-Nr"])["Teile-Nr"].agg(lambda s: sorted({t for t in s if t}))
    letzte["SAP Zeilen"] = anzahl
    letzte["SAP Teile-Nr alle"] = teile
    return letzte


def leite_ab(planungen: list[AltePlanungen], sap_bedarf: pd.DataFrame | None, vorlage: ys.Vorlagendaten,
             vorlage_stammdaten_keys: set | None = None, werke_codes: set | None = None,
             mali_codes: set | None = None) -> Ableitung:
    """Stammdaten-Zeilen je Warenempfaenger + Norm-Nr (Regeln: Modul-Docstring)."""
    tabellen = {}
    gewichte = {}
    for pl in planungen:
        tabellen.update({k: v for k, v in pl.abladestellen.items() if k not in tabellen})
        gewichte.update({k: v for k, v in pl.gewichte.items() if k not in gewichte})
    roh = pd.concat([pl.zeilen for pl in planungen if not pl.zeilen.empty], ignore_index=True) if planungen else pd.DataFrame()
    sap = _sap_kombis(sap_bedarf, vorlage)

    codes_bekannt = {c.upper() for c in tabellen}
    if not roh.empty:
        codes_bekannt |= {b.upper() for b in roh["B"] if b and not _empf(b) and b != "#N/A"}
    if not sap.empty:
        codes_bekannt |= {ys._text(a).upper() for a in sap["Abladestelle"] if ys._text(a)}
    plan = _ordne_bloecke(roh, codes_bekannt) if not roh.empty else roh

    # Code <-> Warenempfaenger: Tabellen der Planungen + Bloecke + Vorlage + SAP
    code_zu_empf = dict(tabellen)
    if not plan.empty:
        for c, e in plan.dropna(subset=["Warenempfänger"]).groupby("Code")["Warenempfänger"].agg(lambda s: s.mode().iloc[0]).items():
            if c:
                code_zu_empf.setdefault(c, int(e))
    empf_zu_code = {}
    for c, e in code_zu_empf.items():
        empf_zu_code.setdefault(e, c)
    # Kunde mit Abladestellen-Codes (in den Planungen ein grosser Kunde mit vielen
    # Werken): sein Name ist der haeufigste Name in Bloecken mit Code. Dazu
    # gehoeren die Codes der Tabelle "Plant -> Cari", die Code-Bloecke mit diesem
    # Namen und Code-Bloecke ohne Namen, deren Code keine SAP-Abladestelle eines
    # anderen Kunden ist.
    sap_codes = {ys._text(a).upper() for a in sap["Abladestelle"] if ys._text(a)} if not sap.empty else set()
    code_kunde_codes = set(tabellen)
    code_firma = ""
    if not plan.empty:
        namen = [n for c, n in zip(plan["Code"], plan["Name"]) if c and n]
        code_firma = max(set(namen), key=namen.count) if namen else ""
        code_kunde_codes |= {c for c, n in zip(plan["Code"], plan["Name"]) if c and code_firma and n == code_firma}
        code_kunde_codes |= {c for c, n in zip(plan["Code"], plan["Name"]) if c and not n and c not in sap_codes}
    code_firma = code_firma or "Kunde mit Abladestellen-Code"
    if not plan.empty:
        plan["Warenempfänger"] = [e if pd.notna(e) else code_zu_empf.get(c) for e, c in zip(plan["Warenempfänger"], plan["Code"])]
        plan["Code"] = [(c or empf_zu_code.get(int(e), "")) if pd.notna(e) else c
                        for c, e in zip(plan["Code"], plan["Warenempfänger"])]
        plan = plan.dropna(subset=["Warenempfänger"]).astype({"Warenempfänger": int})
        plan["Palette"] = plan["Palette roh"].map(_palette)
        plan["KLT"] = plan["KLT roh"].map(_klt)
        plan["Firma"] = [code_firma if c in code_kunde_codes else n for c, n in zip(plan["Code"], plan["Name"])]
        # Kundengruppe fuer "was nimmt dieser Kunde sonst": der Code-Kunde gesamt,
        # sonst die SAP-Firma des Warenempfaengers (ein Kunde ueber mehrere
        # Warenempfaenger), sonst der Warenempfaenger selbst.
        sap_firma = sap.reset_index().groupby("Warenempfänger")["Firma SAP"].last().to_dict() if not sap.empty else {}
        plan["Gruppe"] = [code_firma if c in code_kunde_codes else (sap_firma.get(e) or str(e))
                          for c, e in zip(plan["Code"], plan["Warenempfänger"])]
        plan["je Palette"] = [math.ceil(k / n) if p is not None and k and n and n >= 1 else None
                              for p, k, n in zip(plan["Palette"], plan["Kisten"], plan["Palettenanzahl"])]
        plan = plan.sort_values(["Woche", "Zeile"])

    kombis = set(sap.index) if not sap.empty else set()
    if not plan.empty:
        kombis |= set(zip(plan["Warenempfänger"], plan["Norm-Nr"]))

    def beleg(df):
        return ", ".join(f"{q} Z.{z}" for q, z in zip(df["Quelle"], df["Zeile"]))

    def neueste(df, spalte):
        werte = df[spalte].replace("", None).dropna() if spalte in df else pd.Series(dtype=object)
        return werte.iloc[-1] if len(werte) else None

    def haeufigste(df, spalte):
        """Haeufigster Wert, bei Gleichstand der neueste (fuer Kunden-/Artikelwerte)."""
        werte = list(df[spalte].replace("", None).dropna()) if spalte in df else []
        if not werte:
            return None
        anzahl = {w: werte.count(w) for w in werte}
        spitze = max(anzahl.values())
        return next(w for w in reversed(werte) if anzahl[w] == spitze)

    # Kunden-/Artikelwerte fuer Kombinationen ohne eigene Beobachtung
    def kundenwert(gruppe, klt=None, palette=None):
        """(neueste Palettenart, groesste beobachtete Kisten je volle Palette)
        dieses Kunden - fuer die Kistenzahl nur mit derselben Palettenart."""
        if plan.empty or not gruppe:
            return None, None
        k = plan[(plan["Gruppe"] == gruppe) & plan["Palette"].notna()]
        if klt:
            k = k[k["KLT"] == klt]
        art = haeufigste(k, "Palette") if not k.empty else None
        voll = k[(k["Palettenanzahl"] >= 2) & (k["Palette"] == (palette if palette is not None else art))]
        return art, (int(voll["je Palette"].max()) if not voll.empty else None)

    zeilen, widersprueche = [], []
    for empf, norm in sorted(kombis, key=lambda k: (k[0], k[1])):
        s = sap.loc[(empf, norm)] if (empf, norm) in sap.index else None
        b = plan[(plan["Warenempfänger"] == empf) & (plan["Norm-Nr"] == norm)] if not plan.empty else pd.DataFrame()
        q = {}

        code = neueste(b, "Code") if not b.empty else None
        name = neueste(b, "Name") if not b.empty else None
        firma_plan = neueste(b, "Firma") if not b.empty else None
        if s is not None:
            lagerort, q["Lagerort"] = s["Lagerort (Planung)"], "SAP"
            werk, firma = s["Werk (Planung)"], s["Firma"]
        else:
            lagerort, q["Lagerort"] = (code, "Planung (Code)") if code else ((name or str(empf)), "Planung (Kundenname)")
            werk = code_firma if code and code in code_kunde_codes else (name or "")
            firma = firma_plan or name or ""
        teile = s["Teile-Nr"] if s is not None and s["Teile-Nr"] else None
        q["Teile-Nr"] = "SAP" if teile else ""
        if not teile and not b.empty:
            teile = neueste(b, "Kundenmaterial")
            q["Teile-Nr"] = "Planung" if teile else ""
        # Fuellmenge: was wirklich verladen wurde (alte Planung) vor SAP-Kutu -
        # in mehreren Faellen packt das Lager genau 2 SAP-Kutu in ein KLT.
        fuell = ys._zahl(neueste(b, "Füllmenge")) if not b.empty else None
        q["Füllmenge"] = "Planung" if fuell else ""
        if not fuell and s is not None:
            fuell = ys._zahl(s["Füllmenge"])
            q["Füllmenge"] = "SAP (Kutu)" if fuell else ""
        gewicht = ys._zahl(s["Gewicht/Stk"]) if s is not None else None
        q["Gewicht"] = "SAP" if gewicht else ""
        if not gewicht and not b.empty:
            gewicht = ys._zahl(neueste(b, "Gewicht"))
            q["Gewicht"] = "Planung" if gewicht else ""
        if not gewicht:
            gewicht = gewichte.get(str(norm)) or gewichte.get(_text(teile))
            q["Gewicht"] = "Gewichtsliste" if gewicht else ""

        # Widersprueche SAP <-> Planung
        if s is not None and not b.empty:
            f_sap = ys._zahl(s["Füllmenge"])
            if fuell and f_sap and f_sap != fuell:
                widersprueche.append({"Warenempfänger": empf, "Norm-Nr": norm, "Feld": "Füllmenge",
                                      "SAP": f_sap, "Planung": fuell, "Beleg": beleg(b), "verwendet": "Planung"})
            t_plan = neueste(b, "Kundenmaterial")
            if teile and t_plan and re.sub(r"\W", "", t_plan).upper() != re.sub(r"\W", "", teile).upper():
                widersprueche.append({"Warenempfänger": empf, "Norm-Nr": norm, "Feld": "Teile-Nr",
                                      "SAP": teile, "Planung": t_plan, "Beleg": beleg(b), "verwendet": "SAP"})

        # Palette / KLT
        eigene = b[b["Palette"].notna()] if not b.empty else b
        klt = neueste(b, "KLT") if not b.empty else None
        q["KLT Art"] = "Planung" if klt else ""
        palette = neueste(eigene, "Palette") if not eigene.empty else None
        q["Paletten"] = "Planung" if palette is not None else ""
        if not b.empty:
            gruppe = neueste(b, "Gruppe")
        elif s is not None:
            gruppe = s["Firma SAP"] if not plan.empty and (plan["Gruppe"] == s["Firma SAP"]).any() else str(empf)
        else:
            gruppe = str(empf)
        if palette is None:
            palette, _ = kundenwert(gruppe, klt)
            if palette is None and klt is None:
                palette, _ = kundenwert(gruppe)
            q["Paletten"] = "gleicher Kunde" if palette is not None else ""
        if klt is None and palette is not None and not plan.empty:
            k = plan[(plan["Gruppe"] == gruppe) & (plan["Palette"] == palette)]
            klt = haeufigste(k, "KLT") if not k.empty else None
            q["KLT Art"] = "gleicher Kunde" if klt else ""
        if (palette is None or klt is None) and not plan.empty:
            a = plan[(plan["Norm-Nr"] == norm) & plan["Palette"].notna()]
            if palette is None and not a.empty:
                palette, q["Paletten"] = haeufigste(a, "Palette"), "gleicher Artikel (anderer Kunde)"
            if klt is None and not a.empty:
                klt, q["KLT Art"] = haeufigste(a, "KLT"), "gleicher Artikel (anderer Kunde)"
        if not eigene.empty and eigene["Palette"].nunique() > 1:
            widersprueche.append({"Warenempfänger": empf, "Norm-Nr": norm, "Feld": "Paletten",
                                  "SAP": "", "Planung": " / ".join(map(str, eigene["Palette"].unique())),
                                  "Beleg": beleg(eigene), "verwendet": palette})

        anzahl = pro_lage = None
        if palette is not None and klt:
            voll = eigene[(eigene["Palettenanzahl"] >= 2) & (eigene["Palette"] == palette)] if not eigene.empty else eigene
            einzel = eigene[(eigene["Palettenanzahl"] == 1) & (eigene["Palette"] == palette)] if not eigene.empty else eigene
            obs_voll = int(voll["je Palette"].max()) if not voll.empty else None
            obs_einzel = int(einzel["Kisten"].max()) if not einzel.empty else None
            _, kunde_voll = kundenwert(gruppe, klt, palette)
            standard = PALETTEN_STANDARD.get((palette, klt))
            if klt == "003147":
                # KLT sind genormt: Standard je Palettenart. Ein Kundenwert gilt
                # nur als Obergrenze des Kunden (z. B. 48 statt 64), wenn er nahe
                # am Standard liegt - weit darunter waren es Mischpaletten.
                kunde_grenze = kunde_voll if kunde_voll and standard and kunde_voll >= 0.6 * standard else None
                basis = kunde_grenze or standard
                kandidaten = [v for v in (basis, obs_voll, obs_einzel) if v]
                anzahl = max(kandidaten) if kandidaten else None
                pro_lage = PRO_LAGE_KLT.get(palette)
                quelle_anzahl = ("Kundenwert volle Paletten" if kunde_grenze and anzahl == kunde_grenze else
                                 "Standard KLT" if standard and anzahl == standard else "beobachtet")
            else:
                basis = kunde_voll or standard
                anzahl = obs_voll or max([v for v in (basis, obs_einzel) if v], default=None)
                quelle_anzahl = ("volle Paletten beobachtet" if obs_voll else
                                 "Kundenwert volle Paletten" if kunde_voll and anzahl == kunde_voll else
                                 "Standard Karton" if standard and anzahl == standard else "beobachtet")
            q["Anzahl"] = quelle_anzahl if anzahl else ""

        zeilen.append({
            "Werk": werk, "Abladestelle": firma, "Lagerort": lagerort, "Lagerort SAP": empf,
            "VW NR.": teile or "", "Norm NR.": norm, "Artikel": gewicht, "Füllmenge": fuell,
            "Anzahl Pro Lage": pro_lage, "Anzahl ": anzahl, "Paletten": palette,
            "Paletten Gewicht": GEWICHT_PALETTE.get(palette) if palette is not None else None,
            "KLT Art": klt or "", "KLT Gewicht": GEWICHT_KLT.get(klt) if klt else None,
            "Quelle": "; ".join(f"{k}: {v}" for k, v in q.items() if v),
            "Belege Planung": beleg(b) if not b.empty else "",
            "SAP Zeilen": int(s["SAP Zeilen"]) if s is not None else 0,
            "Letzter Bedarf SAP": s["Ladedatum"] if s is not None else None,
        })

    stamm = pd.DataFrame(zeilen)
    uebersprungen = pd.DataFrame()
    if not stamm.empty:
        stamm["_key"] = [(ys._schluessel(l), int(n)) for l, n in zip(stamm["Lagerort"], stamm["Norm NR."])]
        # gleicher Schluessel (Lagerort + Norm) fuer mehrere Warenempfaenger: die
        # Zeile mit Planungsbeleg, sonst die mit dem neuesten Bedarf zuerst
        stamm["_rang"] = [(1 if bel else 0, d if pd.notna(d) else pd.Timestamp(0))
                          for bel, d in zip(stamm["Belege Planung"], stamm["Letzter Bedarf SAP"])]
        stamm = stamm.sort_values("_rang", ascending=False).drop_duplicates("_key", keep="first")
        if vorlage_stammdaten_keys:
            vorhanden = stamm["_key"].isin(vorlage_stammdaten_keys)
            uebersprungen = stamm[vorhanden].drop(columns=["_key", "_rang"])
            stamm = stamm[~vorhanden]
        stamm = stamm.sort_values(["Abladestelle", "Lagerort", "Norm NR."],
                                  key=lambda s: s.map(lambda x: str(x).casefold())).drop(columns=["_key", "_rang"])
        stamm = stamm.reset_index(drop=True)

    werke_neu = []
    for code, e in sorted(code_zu_empf.items()):
        if werke_codes is not None and code.upper() in werke_codes:
            continue
        firma = code_firma if code in code_kunde_codes else ""
        werke_neu.append({"Abladestelle": code, "Firmenname": firma, "Werk": firma or code})
    mali_neu = [{"Teslimat yeri": c, "Malı teslim alan": str(e)} for c, e in sorted(code_zu_empf.items())
                if mali_codes is None or c.upper() not in mali_codes]
    return Ableitung(stamm, pd.DataFrame(werke_neu), pd.DataFrame(mali_neu), pd.DataFrame(widersprueche),
                     uebersprungen)


# --- 3. In die Vorlage schreiben (nur geaenderte Zellen, Rest bleibt bitgenau) ------

def _spalte(ref: str) -> str:
    return re.match(r"[A-Z]+", ref).group(0)


def _spalten_nr(buchstaben: str) -> int:
    return openpyxl.utils.column_index_from_string(buchstaben)


def _zelle(ref: str, wert, stil: str | None = None) -> etree._Element:
    c = etree.Element(f"{{{NS}}}c", r=ref)
    if stil is not None:
        c.set("s", stil)
    if isinstance(wert, bool) or wert is None or wert == "":
        return c
    if isinstance(wert, (int, float)) and not (isinstance(wert, float) and math.isnan(wert)):
        v = etree.SubElement(c, f"{{{NS}}}v")
        v.text = repr(float(wert)) if isinstance(wert, float) and not float(wert).is_integer() else str(int(wert))
        return c
    c.set("t", "inlineStr")
    is_ = etree.SubElement(c, f"{{{NS}}}is")
    t = etree.SubElement(is_, f"{{{NS}}}t")
    t.text = str(wert)
    if t.text != t.text.strip():
        t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
    return c


class _Blatt:
    """Ein Arbeitsblatt als lxml-Baum: Zellen gezielt setzen."""

    def __init__(self, xml: bytes):
        self.baum = etree.fromstring(xml)
        self.daten = self.baum.find("m:sheetData", NSMAP)
        self.zeilen = {int(z.get("r")): z for z in self.daten.findall("m:row", NSMAP)}

    def zeile(self, r: int) -> etree._Element:
        if r not in self.zeilen:
            neu = etree.Element(f"{{{NS}}}row", r=str(r))
            nachfolger = [n for n in self.zeilen if n > r]
            if nachfolger:
                self.zeilen[min(nachfolger)].addprevious(neu)
            else:
                self.daten.append(neu)
            self.zeilen[r] = neu
        return self.zeilen[r]

    def stil(self, r: int, spalte: str):
        c = self.zeile(r).find(f"m:c[@r='{spalte}{r}']", NSMAP) if r in self.zeilen else None
        return c.get("s") if c is not None else None

    def setze(self, r: int, spalte: str, wert, stil: str | None = None, ueberschreiben: bool = False) -> None:
        zeile = self.zeile(r)
        ref = f"{spalte}{r}"
        alt = zeile.find(f"m:c[@r='{ref}']", NSMAP)
        if alt is not None:
            belegt = alt.find("m:v", NSMAP) is not None or alt.find("m:f", NSMAP) is not None or alt.find("m:is", NSMAP) is not None
            if belegt and not ueberschreiben:
                raise ValueError(f"Zelle {ref} ist schon belegt")
            neu = _zelle(ref, wert, alt.get("s") if stil is None else stil)
            alt.addprevious(neu)
            zeile.remove(alt)
            return
        neu = _zelle(ref, wert, stil)
        nr = _spalten_nr(spalte)
        for c in zeile.findall("m:c", NSMAP):
            if _spalten_nr(_spalte(c.get("r"))) > nr:
                c.addprevious(neu)
                break
        else:
            zeile.append(neu)
        spans = zeile.get("spans")
        if spans:
            von, bis = (int(x) for x in spans.split(":"))
            zeile.set("spans", f"{min(von, nr)}:{max(bis, nr)}")

    def wert_text(self, r: int, spalte: str, shared: list) -> str:
        c = self.zeilen.get(r)
        c = c.find(f"m:c[@r='{spalte}{r}']", NSMAP) if c is not None else None
        if c is None:
            return ""
        if c.get("t") == "s":
            v = c.find("m:v", NSMAP)
            return shared[int(v.text)] if v is not None else ""
        if c.get("t") == "inlineStr":
            return "".join(c.itertext())
        v = c.find("m:v", NSMAP)
        return v.text if v is not None else ""

    def letzte_belegte_zeile(self, spalten: str) -> int:
        letzte = 1
        for r, z in self.zeilen.items():
            for c in z.findall("m:c", NSMAP):
                if _spalte(c.get("r")) in spalten and (c.find("m:v", NSMAP) is not None or c.find("m:f", NSMAP) is not None
                                                       or c.find("m:is", NSMAP) is not None):
                    letzte = max(letzte, r)
        return letzte

    def formeln(self):
        return self.baum.iter(f"{{{NS}}}f")

    def dimension_bis(self, r: int, spalte_bis: str | None = None) -> None:
        dim = self.baum.find("m:dimension", NSMAP)
        if dim is None:
            return
        m = re.fullmatch(r"([A-Z]+\d+):([A-Z]+)(\d+)", dim.get("ref", ""))
        if m:
            spalte = spalte_bis if spalte_bis and _spalten_nr(spalte_bis) > _spalten_nr(m.group(2)) else m.group(2)
            dim.set("ref", f"{m.group(1)}:{spalte}{max(int(m.group(3)), r)}")

    def bytes(self) -> bytes:
        return etree.tostring(self.baum, xml_declaration=True, encoding="UTF-8", standalone=True)


def _shared_strings(teile: dict) -> list:
    xml = teile.get("xl/sharedStrings.xml")
    if not xml:
        return []
    baum = etree.fromstring(xml)
    return ["".join(si.itertext()) for si in baum.findall("m:si", NSMAP)]


STAMMDATEN_SPALTEN = {"A": "Werk", "B": "Abladestelle", "C": "Lagerort", "D": "Lagerort SAP", "F": "VW NR.",
                      "G": "Norm NR.", "H": "Artikel", "J": "Füllmenge", "L": "Anzahl Pro Lage", "M": "Anzahl ",
                      "N": "Paletten", "P": "Paletten Gewicht", "R": "KLT Art", "S": "KLT Gewicht"}


@dataclass
class Vorlagenergebnis:
    datei: bytes
    stammdaten_zeilen: tuple          # (erste, letzte) Zeile der neuen Stammdaten
    formel_bereich_bis: int           # Stammdaten-Formelbereiche reichen bis hier
    korrekturen: list


def schreibe_vorlage(vorlage_pfad, ableitung: Ableitung, stand: date | None = None) -> Vorlagenergebnis:
    """Neue Vorlage = alte Vorlage + abgeleitete Stammdaten/Werke/
    Maliteslimalan + Formel-Korrekturen. Nur die betroffenen Zellen und
    Formeltexte werden geaendert, alles andere (Kopf-/Fusszeilenbilder,
    Checkboxen, Excel-365-Formeln, Tabellen) bleibt bitgenau erhalten."""
    stand = stand or date.today()
    with zipfile.ZipFile(vorlage_pfad) as z:
        namen = z.namelist()
        teile = {n: z.read(n) for n in namen}
    pfade = pe._blatt_pfade(teile)
    shared = _shared_strings(teile)
    blaetter: dict[str, _Blatt] = {}

    def blatt(name: str) -> _Blatt:
        if name not in blaetter:
            blaetter[name] = _Blatt(teile[pfade[name]])
        return blaetter[name]

    korrekturen = []

    # Stammdaten anhaengen (Kennzeile + Daten), Stil wie die letzte vorhandene Zeile
    st = blatt("Stammdaten")
    letzte = st.letzte_belegte_zeile("ABCDEFGH")
    vorbild = {s: st.stil(letzte, s) for s in "ABCDEFGHIJKLMNOPQRS"}
    kennzeile = letzte + 2
    st.setze(kennzeile, "A", f"Yan Sanayi – aus alten Planungen und SAP abgeleitet (Stand {stand:%d.%m.%Y}, "
                             "Herleitung siehe separate Liste)", vorbild["A"], ueberschreiben=True)
    r = kennzeile
    for r, (_, z) in enumerate(ableitung.stammdaten.iterrows(), start=kennzeile + 1):
        for spalte, feld in STAMMDATEN_SPALTEN.items():
            wert = z[feld]
            if spalte == "C":
                wert = pe._lagerort_zellwert(wert)
            elif spalte == "D":
                wert = int(wert)
            elif isinstance(wert, float) and math.isnan(wert):
                wert = None
            if wert is None or wert == "":
                continue
            st.setze(r, spalte, wert, vorbild.get(spalte) if st.stil(r, spalte) is None else None, ueberschreiben=False)
    erste, letzte_neu = kennzeile + 1, r
    st.dimension_bis(letzte_neu)
    bis = max(1733, letzte_neu + 500)
    korrekturen.append(f"Stammdaten: {len(ableitung.stammdaten)} Zeilen ergänzt (Zeile {erste}–{letzte_neu})")

    # Werke + Maliteslimalan anhaengen
    for name, df, spalten in (("Werke", ableitung.werke, ("A", "B", "C")),
                              ("Maliteslimalan", ableitung.abladestellen, ("A", "B"))):
        if df.empty or name not in pfade:
            continue
        b = blatt(name)
        start = b.letzte_belegte_zeile("ABC") + 1
        stile = {s: b.stil(start - 1, s) for s in spalten}
        for i, (_, z) in enumerate(df.iterrows()):
            for s, feld in zip(spalten, df.columns):
                if _text(z[feld]):
                    b.setze(start + i, s, z[feld], stile[s])
        b.dimension_bis(start + len(df) - 1)
        korrekturen.append(f"{name}: {len(df)} Zeilen ergänzt")

    # Formeln: Bereiche, KLT-Gewicht fuer Text-KLT (SCH), Staplerfahrer-Spalte
    kopf_f = blatt("Almanca").wert_text(4, "F", shared) if "Almanca" in pfade else ""
    zaehler = {"bereiche": 0, "klt": 0, "stapler": 0}
    for name in ys.PLANUNGSBLAETTER + ("Planung für Staplerfahrer",):
        if name not in pfade:
            continue
        for f in blatt(name).formeln():
            if not f.text:
                continue
            text = f.text
            neu = ys._BEGRENZTER_BEREICH.sub(lambda m: f"{m.group(1)}!${m.group(2)}:${m.group(3)}", text)
            neu = ys._STAMMDATEN_BEREICH.sub(lambda m: f"Stammdaten!${m.group(1)}$2:${m.group(2)}${max(int(m.group(3)), bis)}", neu)
            if neu != text:
                zaehler["bereiche"] += 1
            klt = re.sub(r"VLOOKUP\(VALUE\(\$R(\d+)\),", r"VLOOKUP(IFERROR(VALUE($R\1),$R\1),", neu)
            if klt != neu:
                zaehler["klt"] += 1
                neu = klt
            if kopf_f and kopf_f.strip() != "VW NR." and 'MATCH("VW NR.",' in neu:
                neu = neu.replace('MATCH("VW NR.",', 'MATCH("' + kopf_f.replace('"', '""') + '",')
                zaehler["stapler"] += 1
            if neu != text:
                f.text = neu
    if zaehler["bereiche"]:
        korrekturen.append(f"Nachschlage-Bereiche in {ys._stk(zaehler['bereiche'])} Formeln erweitert "
                           f"(Stammdaten bis Zeile {bis}, Werke/Hilfsdaten/Maliteslimalan ganze Spalten)")
    if zaehler["klt"]:
        korrekturen.append(f"KLT Gewicht (Spalte S) rechnet jetzt auch für KLT-Art „SCH“ ({ys._stk(zaehler['klt'])} Formeln)")
    if zaehler["stapler"]:
        korrekturen.append(f"„Planung für Staplerfahrer“ liest Spalte „{kopf_f.strip()}“ ({ys._stk(zaehler['stapler'])} Formeln)")

    # Ueberschriften und Spaltenkoepfe
    for name in ys.PLANUNGSBLAETTER:
        if name not in pfade:
            continue
        b = blatt(name)
        titel = b.wert_text(1, "A", shared)
        if titel and "YAN" not in titel.upper():
            b.setze(1, "A", re.sub(r"\s*\bVW\b\s*$", "", titel).strip() + " YAN SANAYI", ueberschreiben=True)
        if name != "Almanca" and kopf_f and kopf_f.strip() != "VW NR." and b.wert_text(4, "F", shared).strip() == "VW NR.":
            b.setze(4, "F", kopf_f, ueberschreiben=True)
    korrekturen.append("Überschriften „… YAN SANAYI“, Spalte F in DHL UPS/Rückstände = Almanca")

    for name, b in blaetter.items():
        teile[pfade[name]] = b.bytes()
    # Excel soll beim Oeffnen alles neu rechnen (gespeicherte Ergebnisse sind alt)
    wbxml = teile["xl/workbook.xml"].decode("utf-8")
    if "fullCalcOnLoad" not in wbxml:
        wbxml = re.sub(r"<calcPr\b", '<calcPr fullCalcOnLoad="1"', wbxml, count=1)
        teile["xl/workbook.xml"] = wbxml.encode("utf-8")
    puffer = io.BytesIO()
    with zipfile.ZipFile(puffer, "w", zipfile.ZIP_DEFLATED) as zout:
        for n in namen:
            zout.writestr(n, teile[n])
    return Vorlagenergebnis(puffer.getvalue(), (erste, letzte_neu), bis, korrekturen)


def vorlage_schluessel(vorlage_pfad) -> tuple[set, set, set]:
    """(Stammdaten-Schluessel (Lagerort, Norm), Codes in Werke, Codes in
    Maliteslimalan) der Vorlage - damit nichts doppelt ergaenzt wird."""
    xl = pd.ExcelFile(vorlage_pfad)
    keys, werke, mali = set(), set(), set()
    if "Stammdaten" in xl.sheet_names:
        stamm = pd.read_excel(xl, sheet_name="Stammdaten")
        if {"Lagerort", "Norm NR."} <= set(stamm.columns):
            keys = {(ys._schluessel(l), ys._artikelnr(n)) for l, n in zip(stamm["Lagerort"], stamm["Norm NR."])
                    if ys._text(l) and ys._artikelnr(n) is not None}
    if "Werke" in xl.sheet_names:
        werke = {ys._schluessel(w) for w in pd.read_excel(xl, sheet_name="Werke", header=None).iloc[1:, 0] if ys._text(w)}
    if "Maliteslimalan" in xl.sheet_names:
        mali = {ys._schluessel(m) for m in pd.read_excel(xl, sheet_name="Maliteslimalan").iloc[:, 0] if ys._text(m)}
    return keys, werke, mali


def herleitung_excel(ableitung: Ableitung, korrekturen: list) -> bytes:
    """Liste zum Nachpruefen: jede neue Stammdaten-Zeile mit Quelle,
    Widersprueche, uebersprungene Zeilen, Werke/Abladestellen."""
    stamm = ableitung.stammdaten.copy()
    if "Letzter Bedarf SAP" in stamm:
        stamm["Letzter Bedarf SAP"] = pd.to_datetime(stamm["Letzter Bedarf SAP"]).dt.date
    tabellen = {
        "Stammdaten neu": stamm,
        "Widersprüche": ableitung.widersprueche,
        "Schon in Vorlage": ableitung.uebersprungen,
        "Werke neu": ableitung.werke,
        "Abladestellen neu": ableitung.abladestellen,
        "Änderungen Vorlage": pd.DataFrame({"Änderung": korrekturen}),
    }
    return ys.excel_bytes({k: v for k, v in tabellen.items() if not v.empty})
