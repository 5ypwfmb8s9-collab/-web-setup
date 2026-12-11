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
   (Müşteri malzemesi), Kutu (Spalte BF, = Fuellmenge, je Kombination immer
   eindeutig), Net ağırlık (Spalte BE, Gewicht je Stueck) und Abladestelle.
   Verpackung steht dort nicht ("Kutu Tipi" leer, "Koli"/"Palet" kaum
   gefuellt und nicht eindeutig).
3. Die Vorlage selbst: vorhandene Werte in Stammdaten, Werke, Maliteslimalan
   bleiben; ergaenzt wird, was fehlt - neue Zeilen und leere Felder
   vorhandener Zeilen. Jeder Lagerort der Stammdaten bekommt eine Zeile in
   "Werke" und "Maliteslimalan" (dort suchen Werk, Abladestelle, Lagerort SAP).

Regeln je Warenempfaenger + Norm-Nr
-----------------------------------
- Lagerort (Spalte C, Schluessel der Excel-Formeln): wie in der Planung -
  SAP-Abladestelle, sonst Abladestellen-Code aus der Planung, sonst der
  Ersatz der App (Werk / Warenempfaenger), sonst der Kundenname der Planung.
- Teile-Nr, Fuellmenge (Kutu), Gewicht (Net ağırlık): zuerst SAP (neueste
  Zeile mit Wert), sonst neueste alte Planung, Gewicht notfalls aus der
  Gewichtsliste. Teile-Nr notfalls von einem anderen Werk desselben Kunden
  (gleicher SAP-Firmenname), wenn es dort genau eine gibt. Nur kundenbezogene Quellen - "Almanca Hilfsdaten" (nur je
  Norm-Nr) zaehlt hier nicht. Verlaedt die alte Planung eine andere Menge je
  Kiste als SAP-Kutu, steht das in den Widerspruechen.
- Palettenart / KLT-Art: neueste Beobachtung fuer genau diese Kombination;
  sonst das Kundenblatt (Blatt "Kunden-Info", Artikel-Regel vor Kundenzeile);
  sonst, was dieser Kunde zuletzt mit derselben KLT-Art genommen hat; sonst
  derselbe Artikel bei anderen Kunden. "-" (keine eigene Palette) zaehlt nicht.
  KLT oder Karton wird nur uebertragen, wenn dort immer dasselbe genommen
  wurde - nutzt ein Kunde beides (z. B. je Artikel), bleibt es offen.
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
from collections import Counter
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
RNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG_RNS = "http://schemas.openxmlformats.org/package/2006/relationships"
CT_NS = "http://schemas.openxmlformats.org/package/2006/content-types"
WS_TYP = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"
WS_CT = "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"
KUNDEN_INFO_BREITE = {"2er-Nr": 12, "Kunde": 28, "Warenempfänger": 14, "Abladestelle": 34, "Avis": 45,
                      "Avis-Frist / Abholung": 32, "Spedition / Portal": 40, "Verpackung": 34, "Hinweise": 70,
                      "Palette": 9, "KLT-Art": 8, "Max. Kisten je Palette": 10, "Ansprechpartner": 60,
                      "Quelle": 24, "Portal": 30, "Link": 45, "Benutzer": 28, "Passwort": 22, "Für": 40,
                      "Hinweis": 50}
KUNDEN_SPALTEN_PLANUNG = {"AG": ("Avis / Abholung", ys.AVIS_SPALTEN), "AH": ("Kunden-Hinweise", ys.HINWEIS_SPALTEN)}
KUNDEN_INFO_BIS = 2000      # so viele Zeilen durchsuchen die Formeln in "Kunden-Info"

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
    uebersprungen: pd.DataFrame   # (nicht mehr benutzt - vorhandene Zeilen werden ergaenzt)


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
    gruppen = p.groupby(["Warenempfänger", "Norm-Nr"])
    letzte = gruppen.tail(1).set_index(["Warenempfänger", "Norm-Nr"])
    letzte["SAP Zeilen"] = gruppen.size()
    letzte["SAP Teile-Nr alle"] = gruppen["Kundenmaterial"].agg(lambda s: sorted({ys._text(t) for t in s if ys._text(t)}))

    def neuester(spalte, wandle):
        return gruppen[spalte].agg(lambda s: next((w for w in reversed([wandle(x) for x in s]) if w), None))
    # direkt aus SAP (nicht aus der Vorlage - sonst bleibt ein alter Stammdatenwert ewig stehen)
    letzte["SAP Teile-Nr"] = neuester("Kundenmaterial", ys._text)
    letzte["SAP Kutu"] = neuester("Füllmenge SAP", ys._zahl)
    letzte["SAP Gewicht"] = neuester("Gewicht/Stk SAP", ys._zahl)
    return letzte


def _kundenblatt(kunden_info: pd.DataFrame | None, vorlage: ys.Vorlagendaten | None) -> tuple[dict, dict]:
    """Kundenzeilen (Blatt "Kunden-Info") je Warenempfaenger und je 2er-Nr - aus
    der uebergebenen Tabelle, sonst aus der Vorlage. Erste Zeile gewinnt."""
    if kunden_info is not None and not kunden_info.empty:
        zeilen = [z.to_dict() for _, z in kunden_info.iterrows()]
    else:
        zeilen = [{"Warenempfänger": e, **d} for e, d in (vorlage.kunden_info if vorlage is not None else {}).items()]
    je_empf, je_2er = {}, {}
    for z in zeilen:
        empf, zweier = ys._artikelnr(ys._text(z.get("Warenempfänger"))), ys._artikelnr(ys._text(z.get("2er-Nr")))
        if empf is not None:
            je_empf.setdefault(empf, z)
        if zweier is not None:
            je_2er.setdefault(zweier, z)
    return je_empf, je_2er


def leite_ab(planungen: list[AltePlanungen], sap_bedarf: pd.DataFrame | None, vorlage: ys.Vorlagendaten,
             vorlage_stammdaten_keys: set | None = None, werke_codes: set | None = None,
             mali_codes: set | None = None, kunden_info: pd.DataFrame | None = None,
             artikel_regeln: pd.DataFrame | None = None) -> Ableitung:
    """Stammdaten-Zeilen je Warenempfaenger + Norm-Nr (Regeln: Modul-Docstring).
    kunden_info: Tabelle wie Blatt "Kunden-Info" (Palette, KLT-Art, Max. Kisten
    je Palette je Warenempfaenger/2er-Nr; ohne Angabe die der Vorlage).
    artikel_regeln: Verpackung einzelner Artikel (Warenempfänger, Norm-Nr,
    Palette, KLT-Art, Max. Kisten je Palette, Anzahl Pro Lage, Quelle)."""
    blatt_empf, blatt_2er = _kundenblatt(kunden_info, vorlage)
    regeln = {}
    if artikel_regeln is not None and not artikel_regeln.empty:
        for _, r in artikel_regeln.iterrows():
            regeln.setdefault((ys._artikelnr(ys._text(r["Warenempfänger"])), ys._artikelnr(ys._text(r["Norm-Nr"]))),
                              r.to_dict())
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

    def eindeutig(df, spalte):
        """Einziger beobachteter Wert, sonst None - KLT oder Karton haengt oft vom
        Artikel ab (manche Kunden: im selben Werk beides), dann nicht raten."""
        werte = {w for w in df[spalte] if w and w != "-"} if spalte in df and not df.empty else set()
        return next(iter(werte)) if len(werte) == 1 else None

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

    # Teile-Nr anderer Werke desselben Kunden (gleicher Firmenname in SAP, ohne
    # Gross/Klein und Satzzeichen): Werke eines Kunden haben dieselben Teile-Nr
    def firma_key(name):
        return re.sub(r"[^0-9A-Z]", "", ys._text(name).upper())
    teile_je_firma = {}
    if not sap.empty:
        for (_, n), z in sap.iterrows():
            t = ys._text(z["SAP Teile-Nr"])
            if t:
                teile_je_firma.setdefault((firma_key(z["Firma SAP"]), n), {}).setdefault(re.sub(r"\s", "", t).upper(), t)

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
        teile = (ys._text(s["SAP Teile-Nr"]) or None) if s is not None else None
        q["Teile-Nr"] = "SAP" if teile else ""
        if not teile and not b.empty:
            teile = neueste(b, "Kundenmaterial")
            q["Teile-Nr"] = "Planung" if teile else ""
        if not teile and s is not None:
            andere = teile_je_firma.get((firma_key(s["Firma SAP"]), norm), {})
            if len(andere) == 1:
                teile, q["Teile-Nr"] = next(iter(andere.values())), "SAP gleicher Kunde (anderes Werk)"
        # Fuellmenge: SAP-Kutu (Spalte BF), sonst was die alte Planung verladen hat
        fuell = ys._zahl(s["SAP Kutu"]) if s is not None else None
        q["Füllmenge"] = "SAP (Kutu)" if fuell else ""
        if not fuell and not b.empty:
            fuell = ys._zahl(neueste(b, "Füllmenge"))
            q["Füllmenge"] = "Planung" if fuell else ""
        gewicht = ys._zahl(s["SAP Gewicht"]) if s is not None else None
        q["Gewicht"] = "SAP (Net ağırlık)" if gewicht else ""
        if not gewicht and not b.empty:
            gewicht = ys._zahl(neueste(b, "Gewicht"))
            q["Gewicht"] = "Planung" if gewicht else ""
        if not gewicht:
            gewicht = gewichte.get(str(norm)) or gewichte.get(_text(teile))
            q["Gewicht"] = "Gewichtsliste" if gewicht else ""

        # Widersprueche SAP <-> Planung
        if s is not None and not b.empty:
            f_plan = ys._zahl(neueste(b, "Füllmenge"))
            if fuell and f_plan and f_plan != fuell:
                widersprueche.append({"Warenempfänger": empf, "Norm-Nr": norm, "Feld": "Füllmenge",
                                      "SAP": fuell, "Planung": f_plan, "Beleg": beleg(b), "verwendet": "SAP (Kutu)"})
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
        # Kundenblatt (Kunden-Info): Artikel-Regel, dann Kundenzeile - vor Schluessen
        # aus anderen Artikeln oder Kunden, nach der eigenen Beobachtung
        zweier = ys._artikelnr(ys._text(s.get("2er-Nr"))) if s is not None else None
        kblatt = blatt_empf.get(empf) or (blatt_2er.get(zweier) if zweier is not None else None)
        regel = regeln.get((empf, norm))
        for name_quelle, quelle in (("Kundenblatt (Artikel)", regel), ("Kundenblatt", kblatt)):
            if not quelle:
                continue
            if palette is None and _palette(quelle.get("Palette")) is not None:
                palette, q["Paletten"] = _palette(quelle.get("Palette")), name_quelle
            if klt is None and _text(quelle.get("KLT-Art")):
                klt, q["KLT Art"] = _klt(quelle.get("KLT-Art")), name_quelle
        blatt_max = next((int(ys._zahl(x.get("Max. Kisten je Palette"))) for x in (regel, kblatt)
                          if x and ys._zahl(x.get("Max. Kisten je Palette"))), None)
        blatt_lage = ys._zahl((regel or {}).get("Anzahl Pro Lage"))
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
            klt = eindeutig(k, "KLT")          # nur, wenn der Kunde mit dieser Palette immer dasselbe nimmt
            q["KLT Art"] = "gleicher Kunde" if klt else ""
        if (palette is None or klt is None) and not plan.empty:
            a = plan[(plan["Norm-Nr"] == norm) & plan["Palette"].notna()]
            if palette is None and not a.empty:
                palette, q["Paletten"] = haeufigste(a, "Palette"), "gleicher Artikel (anderer Kunde)"
            if klt is None and not a.empty:
                klt = eindeutig(a, "KLT")
                q["KLT Art"] = "gleicher Artikel (anderer Kunde)" if klt else q["KLT Art"]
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
            # Kundenblatt nennt die Kisten je Palette: gilt, solange keine volle Palette beobachtet ist
            if blatt_max and obs_voll and obs_voll != blatt_max:
                widersprueche.append({"Warenempfänger": empf, "Norm-Nr": norm, "Feld": "Kisten je Palette",
                                      "SAP": "", "Planung": obs_voll, "Kundenblatt": blatt_max, "Beleg": beleg(b),
                                      "verwendet": "Planung (volle Paletten)"})
            elif blatt_max:
                anzahl, quelle_anzahl = max(blatt_max, obs_einzel or 0), "Kundenblatt"
            if blatt_lage:
                pro_lage = int(blatt_lage)
            q["Anzahl"] = quelle_anzahl if anzahl else ""

        zeilen.append({
            # Spalte A der Planung: ohne Werk der Firmenname (sonst steht dort 0). In
            # "Werke" nur das echte Werk - die App liest dort Werk je Firma.
            "Werk": werk or firma, "_werk": werk, "Abladestelle": firma, "Lagerort": lagerort, "Lagerort SAP": empf,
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
    if not stamm.empty:
        stamm["_key"] = [(ys._schluessel(l), int(n)) for l, n in zip(stamm["Lagerort"], stamm["Norm NR."])]
        # gleicher Schluessel (Lagerort + Norm) fuer mehrere Warenempfaenger: die
        # Zeile mit Planungsbeleg, sonst die mit dem neuesten Bedarf zuerst
        stamm["_rang"] = [(1 if bel else 0, d if pd.notna(d) else pd.Timestamp(0))
                          for bel, d in zip(stamm["Belege Planung"], stamm["Letzter Bedarf SAP"])]
        stamm = stamm.sort_values("_rang", ascending=False).drop_duplicates("_key", keep="first")
        # schon in der Vorlage: dort fuellt schreibe_vorlage nur die leeren Felder
        stamm["In Vorlage"] = stamm["_key"].isin(vorlage_stammdaten_keys or set())
        stamm = stamm.sort_values(["Abladestelle", "Lagerort", "Norm NR."],
                                  key=lambda s: s.map(lambda x: str(x).casefold())).drop(columns=["_key", "_rang"])
        stamm = stamm.reset_index(drop=True)

    # Werke + Maliteslimalan: Werk (A), Abladestelle (B) und Lagerort SAP (D)
    # der Planung suchen per Lagerort - jeder Lagerort braucht dort eine Zeile.
    werke_neu, mali_neu = [], []
    werke_da, mali_da = set(werke_codes or ()), set(mali_codes or ())

    def neu_werk(code, firma, werk):
        k = ys._schluessel(code)
        if k and k not in werke_da:
            werke_da.add(k)
            werke_neu.append({"Abladestelle": ys._text(code), "Firmenname": firma or "", "Werk": werk or ""})

    def neu_mali(code, empf):
        k = ys._schluessel(code)
        if k and empf and k not in mali_da:
            mali_da.add(k)
            mali_neu.append({"Teslimat yeri": ys._text(code), "Malı teslim alan": str(int(empf))})

    for code, e in sorted(code_zu_empf.items()):
        firma = code_firma if code in code_kunde_codes else ""
        neu_werk(code, firma, firma or code)
        neu_mali(code, e)
    if not stamm.empty:
        for _, g in stamm.groupby(stamm["Lagerort"].map(ys._schluessel), sort=True):
            neu_werk(g["Lagerort"].iloc[0], haeufigste(g, "Abladestelle"), haeufigste(g, "_werk"))
            neu_mali(g["Lagerort"].iloc[0], haeufigste(g, "Lagerort SAP"))
    stamm = stamm.drop(columns=["_werk"], errors="ignore")
    return Ableitung(stamm, pd.DataFrame(werke_neu), pd.DataFrame(mali_neu), pd.DataFrame(widersprueche),
                     pd.DataFrame())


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
        self.setze_element(r, spalte, lambda ref, s: _zelle(ref, wert, s), stil, ueberschreiben)

    def setze_element(self, r: int, spalte: str, bauen, stil: str | None = None, ueberschreiben: bool = False) -> None:
        """Zelle an der richtigen Stelle der Zeile einfuegen; bauen(ref, stil) liefert das <c>-Element."""
        zeile = self.zeile(r)
        ref = f"{spalte}{r}"
        alt = zeile.find(f"m:c[@r='{ref}']", NSMAP)
        if alt is not None:
            belegt = alt.find("m:v", NSMAP) is not None or alt.find("m:f", NSMAP) is not None or alt.find("m:is", NSMAP) is not None
            if belegt and not ueberschreiben:
                raise ValueError(f"Zelle {ref} ist schon belegt")
            neu = bauen(ref, alt.get("s") if stil is None else stil)
            alt.addprevious(neu)
            zeile.remove(alt)
            return
        neu = bauen(ref, stil)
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

    def ist_leer(self, r: int, spalte: str, shared: list) -> bool:
        """Keine Zelle, oder Zelle ohne Formel und ohne Wert."""
        z = self.zeilen.get(r)
        c = z.find(f"m:c[@r='{spalte}{r}']", NSMAP) if z is not None else None
        if c is None:
            return True
        return c.find("m:f", NSMAP) is None and self.wert_text(r, spalte, shared).strip() == ""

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

    def zelle_element(self, r: int, spalte: str):
        z = self.zeilen.get(r)
        return z.find(f"m:c[@r='{spalte}{r}']", NSMAP) if z is not None else None

    def formel_text(self, r: int, spalte: str) -> str:
        z = self.zeilen.get(r)
        c = z.find(f"m:c[@r='{spalte}{r}']", NSMAP) if z is not None else None
        f = c.find("m:f", NSMAP) if c is not None else None
        return (f.text or "") if f is not None else ""

    def spaltenbreite(self, spalte: str, breite: float) -> None:
        """Breite einer Spalte setzen (vorhandene <col>-Bereiche werden geteilt)."""
        nr = _spalten_nr(spalte)
        cols = self.baum.find("m:cols", NSMAP)
        if cols is None:
            cols = etree.Element(f"{{{NS}}}cols")
            self.daten.addprevious(cols)
        for col in list(cols):
            von, bis = int(col.get("min")), int(col.get("max"))
            if von <= nr <= bis:
                for a, b in ((von, nr - 1), (nr + 1, bis)):
                    if a <= b:
                        teil = etree.fromstring(etree.tostring(col))
                        teil.set("min", str(a))
                        teil.set("max", str(b))
                        col.addprevious(teil) if a < nr else col.addnext(teil)
                col.set("min", str(nr))
                col.set("max", str(nr))
                col.set("width", str(breite))
                col.set("customWidth", "1")
                return
        neu = etree.Element(f"{{{NS}}}col", min=str(nr), max=str(nr), width=str(breite), customWidth="1")
        for col in cols:
            if int(col.get("min")) > nr:
                col.addprevious(neu)
                return
        cols.append(neu)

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


def _formel_zelle(ref: str, formel: str, stil: str | None, dynamisch: bool) -> etree._Element:
    """Einzel-Array-Formel (rechnet mit Bereichen), wie die uebrigen Excel-365-Formeln der Vorlage."""
    c = etree.Element(f"{{{NS}}}c", r=ref)
    if stil is not None:
        c.set("s", stil)
    c.set("t", "str")
    if dynamisch:
        c.set("cm", "1")
    f = etree.SubElement(c, f"{{{NS}}}f", t="array", ref=ref)
    f.text = formel
    return c


def _formel_fuer_zeile(text: str, von: int, nach: int) -> str:
    """Formel einer Planungszeile fuer eine andere Zeile (Bezuege auf die eigene Zeile, z. B. $C5 -> $C6)."""
    return re.sub(r"(?<![A-Za-z0-9_.$])(\$?[A-Z]{1,3})%d(?!\d)" % von, lambda m: f"{m.group(1)}{nach}", text)


def schliesse_formel_luecken(b: "_Blatt") -> int:
    """Fehlt in einer Planungszeile die Formel einer Spalte, die sonst in jeder
    Zeile steht (z. B. Paletten in Zeile 6), wird sie aus der Zeile darueber
    uebernommen. Rueckgabe: Anzahl ergaenzter Formeln."""
    zeilen = [r for r in sorted(b.zeilen) if r >= ys.ERSTE_DATENZEILE and b.formel_text(r, "A")]
    if len(zeilen) < 3:
        return 0
    def hat_formel(r, spalte):       # auch geteilte Formeln (t="shared" ohne eigenen Text)
        c = b.zelle_element(r, spalte)
        return c is not None and c.find("m:f", NSMAP) is not None

    spalten = {}
    for r in zeilen:
        for c in b.zeilen[r].findall("m:c", NSMAP):
            if c.find("m:f", NSMAP) is not None:
                spalten[_spalte(c.get("r"))] = spalten.get(_spalte(c.get("r")), 0) + 1
    neu = 0
    for spalte, anzahl in spalten.items():
        fehlend = len(zeilen) - anzahl          # Formelspalte: fehlt nur in wenigen Zeilen
        if fehlend == 0 or fehlend > max(2, len(zeilen) // 10):
            continue
        def eigene(z):                 # Vorbild: eigene Formel (nicht geteilt)
            c = b.zelle_element(z, spalte)
            f = c.find("m:f", NSMAP) if c is not None else None
            return f is not None and f.get("t") != "shared" and bool(f.text)

        for i, r in enumerate(zeilen):
            if hat_formel(r, spalte):
                continue
            vorbild = next((z for z in reversed(zeilen[:i]) if eigene(z)), None) or \
                next((z for z in zeilen[i + 1:] if eigene(z)), None)
            if vorbild is None:
                continue
            alt = b.zelle_element(vorbild, spalte)
            kopie = etree.fromstring(etree.tostring(alt))
            for v in kopie.findall("m:v", NSMAP):
                kopie.remove(v)
            f = kopie.find("m:f", NSMAP)
            f.text = _formel_fuer_zeile(f.text, vorbild, r)
            if f.get("ref"):
                f.set("ref", f"{spalte}{r}")

            def bauen(ref, _stil, k=kopie):
                k.set("r", ref)
                return k
            b.setze_element(r, spalte, bauen, None, ueberschreiben=True)
            neu += 1
    return neu


def kunden_formel(zeile: int, spalten: tuple) -> str:
    """Spalte AG/AH der Planung: Kunden-Info-Spalten zum Warenempfaenger (Spalte D)
    mit " · " verbunden - leer, wenn der Warenempfaenger dort nicht steht."""
    kopf = ys.KUNDEN_INFO_SPALTEN
    von = openpyxl.utils.get_column_letter(kopf.index(spalten[0]) + 1)
    bis = openpyxl.utils.get_column_letter(kopf.index(spalten[-1]) + 1)
    empf = openpyxl.utils.get_column_letter(kopf.index("Warenempfänger") + 1)
    blatt = f"'{ys.KUNDEN_INFO_BLATT}'"
    n = KUNDEN_INFO_BIS
    return (f'IF($D{zeile}="","",IFERROR(_xlfn.TEXTJOIN(" · ",TRUE,_xlfn.XLOOKUP($D{zeile}&"",'
            f'{blatt}!${empf}$2:${empf}${n}&"",{blatt}!${von}$2:${bis}${n})),""))')


def _blatt_xml(df: pd.DataFrame, stil_kopf: str | None, stil: str | None) -> bytes:
    """Neues Arbeitsblatt: Kopfzeile (fixiert, Autofilter) + Daten."""
    zeilen, spalten = len(df) + 1, len(df.columns)
    letzte = openpyxl.utils.get_column_letter(spalten)
    ws = etree.Element(f"{{{NS}}}worksheet", nsmap={None: NS, "r": RNS})
    etree.SubElement(ws, f"{{{NS}}}dimension", ref=f"A1:{letzte}{zeilen}")
    view = etree.SubElement(etree.SubElement(ws, f"{{{NS}}}sheetViews"), f"{{{NS}}}sheetView", workbookViewId="0")
    etree.SubElement(view, f"{{{NS}}}pane", ySplit="1", topLeftCell="A2", activePane="bottomLeft", state="frozen")
    etree.SubElement(ws, f"{{{NS}}}sheetFormatPr", defaultRowHeight="15")
    cols = etree.SubElement(ws, f"{{{NS}}}cols")
    for i, name in enumerate(df.columns, start=1):
        etree.SubElement(cols, f"{{{NS}}}col", min=str(i), max=str(i),
                         width=str(KUNDEN_INFO_BREITE.get(name, 18)), customWidth="1")
    daten = etree.SubElement(ws, f"{{{NS}}}sheetData")
    for r, werte in enumerate([list(df.columns), *df.astype(object).values.tolist()], start=1):
        zeile = etree.SubElement(daten, f"{{{NS}}}row", r=str(r))
        for i, wert in enumerate(werte, start=1):
            if wert is None or (isinstance(wert, float) and math.isnan(wert)) or _text(wert) == "":
                continue
            zeile.append(_zelle(f"{openpyxl.utils.get_column_letter(i)}{r}", wert, stil_kopf if r == 1 else stil))
    etree.SubElement(ws, f"{{{NS}}}autoFilter", ref=f"A1:{letzte}{zeilen}")
    etree.SubElement(ws, f"{{{NS}}}pageMargins", left="0.7", right="0.7", top="0.75", bottom="0.75",
                     header="0.3", footer="0.3")
    return etree.tostring(ws, xml_declaration=True, encoding="UTF-8", standalone=True)


def _xml(baum) -> bytes:
    return etree.tostring(baum, xml_declaration=True, encoding="UTF-8", standalone=True)


def _setze_blatt(teile: dict, name: str, xml: bytes, filter_ref: str) -> bool:
    """Blatt `name` ersetzen oder (neu) hinten anhaengen: workbook.xml, Beziehung,
    Content-Type und Filter-Name. True = neu angelegt."""
    pfade = pe._blatt_pfade(teile)
    wb = etree.fromstring(teile["xl/workbook.xml"])
    sheets = wb.find("m:sheets", NSMAP)
    neu = name not in pfade
    if neu:
        nummern = [int(m.group(1)) for n in teile if (m := re.fullmatch(r"xl/worksheets/sheet(\d+)\.xml", n))]
        pfad = f"xl/worksheets/sheet{max(nummern, default=0) + 1}.xml"
        rels = etree.fromstring(teile["xl/_rels/workbook.xml.rels"])
        rid = f"rId{max((int(x) for r in rels if (x := re.sub(r'\D', '', r.get('Id', '')))), default=0) + 1}"
        etree.SubElement(rels, f"{{{PKG_RNS}}}Relationship", Id=rid, Type=WS_TYP, Target=pfad.removeprefix("xl/"))
        teile["xl/_rels/workbook.xml.rels"] = _xml(rels)
        ct = etree.fromstring(teile["[Content_Types].xml"])
        etree.SubElement(ct, f"{{{CT_NS}}}Override", PartName="/" + pfad, ContentType=WS_CT)
        teile["[Content_Types].xml"] = _xml(ct)
        blatt = etree.SubElement(sheets, f"{{{NS}}}sheet", name=name,
                                 sheetId=str(max(int(x.get("sheetId")) for x in sheets) + 1))
        blatt.set(f"{{{RNS}}}id", rid)
        if "docProps/app.xml" in teile:     # Blattliste dort ist optional - lieber weg als falsch
            app = etree.fromstring(teile["docProps/app.xml"])
            for kind in list(app):
                if etree.QName(kind).localname in ("HeadingPairs", "TitlesOfParts"):
                    app.remove(kind)
            teile["docProps/app.xml"] = _xml(app)
    else:
        pfad = pfade[name]
    teile[pfad] = xml
    index = [x.get("name") for x in sheets].index(name)
    namen = wb.find("m:definedNames", NSMAP)
    if namen is None:
        namen = etree.Element(f"{{{NS}}}definedNames")
        sheets.addnext(namen)
    for d in list(namen):
        if d.get("name") == "_xlnm._FilterDatabase" and d.get("localSheetId") == str(index):
            namen.remove(d)
    filt = etree.SubElement(namen, f"{{{NS}}}definedName", name="_xlnm._FilterDatabase",
                            localSheetId=str(index), hidden="1")
    filt.text = f"'{name}'!{filter_ref}"
    teile["xl/workbook.xml"] = _xml(wb)
    return neu


STAMMDATEN_SPALTEN = {"A": "Werk", "B": "Abladestelle", "C": "Lagerort", "D": "Lagerort SAP", "F": "VW NR.",
                      "G": "Norm NR.", "H": "Artikel", "J": "Füllmenge", "L": "Anzahl Pro Lage", "M": "Anzahl ",
                      "N": "Paletten", "P": "Paletten Gewicht", "R": "KLT Art", "S": "KLT Gewicht"}


@dataclass
class Vorlagenergebnis:
    datei: bytes
    stammdaten_zeilen: tuple          # (erste, letzte) Zeile der neuen Stammdaten, (0, 0) = keine
    formel_bereich_bis: int           # Stammdaten-Formelbereiche reichen bis hier
    korrekturen: list
    status: dict = field(default_factory=dict)   # Index der abgeleiteten Zeile -> "neu (Zeile n)" / "ergänzt ..."
    neue_zeilen: int = 0
    ergaenzte_zeilen: int = 0


def _stammdaten_wert(spalte: str, wert):
    """Wert fuer eine Stammdaten-Zelle (None = nichts schreiben)."""
    if wert is None or (isinstance(wert, float) and math.isnan(wert)) or wert == "":
        return None
    if spalte == "C":
        return pe._lagerort_zellwert(wert)
    if spalte == "D":
        return int(wert)
    return wert


def _stammdaten_index(st: _Blatt, shared: list) -> dict:
    """(Lagerort, Norm-Nr) -> erste Zeile im Blatt "Stammdaten" (wie XLOOKUP;
    Lagerort ohne Gross/Klein, 33 = "33")."""
    index = {}
    for r in sorted(st.zeilen):
        if r < 2:
            continue
        key = (ys._schluessel(st.wert_text(r, "C", shared)), ys._artikelnr(st.wert_text(r, "G", shared)))
        if key[0] and key[1] is not None:
            index.setdefault(key, r)
    return index


def schreibe_vorlage(vorlage_pfad, ableitung: Ableitung, stand: date | None = None,
                    kunden_info: pd.DataFrame | None = None, zugaenge: pd.DataFrame | None = None) -> Vorlagenergebnis:
    """Neue Vorlage = alte Vorlage + abgeleitete Stammdaten/Werke/
    Maliteslimalan + Formel-Korrekturen. Nur die betroffenen Zellen und
    Formeltexte werden geaendert, alles andere (Kopf-/Fusszeilenbilder,
    Checkboxen, Excel-365-Formeln, Tabellen) bleibt bitgenau erhalten.
    kunden_info / zugaenge: Tabellen fuer die Blaetter "Kunden-Info" und
    "Zugänge" (ersetzen vorhandene; ohne Angabe bleiben sie, wie sie sind).
    Gibt es "Kunden-Info", zeigen die Planungsblaetter je Zeile in AG/AH
    Avis/Abholung und Kunden-Hinweise zum Warenempfaenger."""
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

    # Stammdaten: vorhandene Zeilen (gleicher Lagerort + Norm-Nr) nur in leeren
    # Feldern ergaenzen, neue Zeilen anhaengen (Kennzeile + Daten, Stil wie die
    # letzte vorhandene Zeile)
    st = blatt("Stammdaten")
    vorhanden = _stammdaten_index(st, shared)
    letzte = st.letzte_belegte_zeile("ABCDEFGH")
    vorbild = {s: st.stil(letzte, s) for s in "ABCDEFGHIJKLMNOPQRS"}
    status, neue = {}, []
    for i, z in ableitung.stammdaten.iterrows():
        werte = {sp: _stammdaten_wert(sp, z[feld]) for sp, feld in STAMMDATEN_SPALTEN.items()}
        werte = {sp: w for sp, w in werte.items() if w is not None}
        r0 = vorhanden.get((ys._schluessel(z["Lagerort"]), ys._artikelnr(z["Norm NR."])))
        if r0 is None:
            neue.append((i, werte))
            continue
        leer = [sp for sp in werte if sp not in ("C", "G") and st.ist_leer(r0, sp, shared)]
        for sp in leer:
            st.setze(r0, sp, werte[sp], vorbild.get(sp) if st.stil(r0, sp) is None else None, ueberschreiben=True)
        status[i] = (f"vorhanden (Zeile {r0}), ergänzt: " + ", ".join(STAMMDATEN_SPALTEN[sp].strip() for sp in leer)
                     if leer else f"vorhanden (Zeile {r0}), nichts zu ergänzen")
    ergaenzt = sum(1 for t in status.values() if "ergänzt" in t)
    erste = letzte_neu = 0
    if neue:
        kennzeile = letzte + 2
        st.setze(kennzeile, "A", f"Yan Sanayi – aus alten Planungen und SAP abgeleitet (Stand {stand:%d.%m.%Y}, "
                                 "Herleitung siehe separate Liste)", vorbild["A"], ueberschreiben=True)
        for r, (i, werte) in enumerate(neue, start=kennzeile + 1):
            for sp, wert in werte.items():
                st.setze(r, sp, wert, vorbild.get(sp) if st.stil(r, sp) is None else None, ueberschreiben=False)
            status[i] = f"neu (Zeile {r})"
        erste, letzte_neu = kennzeile + 1, kennzeile + len(neue)
        st.dimension_bis(letzte_neu)
        korrekturen.append(f"Stammdaten: {len(neue)} neue Zeilen (Zeile {erste}–{letzte_neu})")
    if ergaenzt:
        korrekturen.append(f"Stammdaten: in {ergaenzt} vorhandenen Zeilen leere Felder gefüllt")
    bis = max(1733, max(letzte_neu, letzte) + 500)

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
                    b.setze(start + i, s, _text(z[feld]) if s == "A" else z[feld], stile[s])
        b.dimension_bis(start + len(df) - 1)
        korrekturen.append(f"{name}: {len(df)} Zeilen ergänzt")

    # Kunden-Info + Zugaenge (eigene Blaetter, hinten angehaengt bzw. ersetzt)
    stil_kopf = st.stil(1, "A")
    for name, df, spalten in ((ys.KUNDEN_INFO_BLATT, kunden_info, ys.KUNDEN_INFO_SPALTEN),
                              (ys.ZUGAENGE_BLATT, zugaenge, ys.ZUGAENGE_SPALTEN)):
        if df is None:
            continue
        df = df.reindex(columns=spalten)
        letzte_spalte = openpyxl.utils.get_column_letter(len(spalten))
        neu_angelegt = _setze_blatt(teile, name, _blatt_xml(df, stil_kopf, None),
                                    f"$A$1:${letzte_spalte}${len(df) + 1}")
        korrekturen.append(f"Blatt „{name}“ {'neu' if neu_angelegt else 'ersetzt'}: {len(df)} Zeilen")
    pfade = pe._blatt_pfade(teile)
    dynamisch = "xl/metadata.xml" in teile     # Excel-365-Formeln: cm="1" wie in der Vorlage
    if ys.KUNDEN_INFO_BLATT in pfade:
        neu_formeln = 0
        for name in ys.PLANUNGSBLAETTER:
            if name not in pfade:
                continue
            b = blatt(name)
            stil_kopf_planung = b.stil(4, "AA") or b.stil(4, "W")
            for spalte, (titel, _) in KUNDEN_SPALTEN_PLANUNG.items():
                if b.wert_text(4, spalte, shared) != titel:
                    b.setze(4, spalte, titel, stil_kopf_planung, ueberschreiben=True)
                b.spaltenbreite(spalte, 45 if spalte == "AG" else 60)
            zeilen = [r for r in sorted(b.zeilen) if r >= ys.ERSTE_DATENZEILE and b.formel_text(r, "A")]
            for r in zeilen:
                for spalte, (_, quellen) in KUNDEN_SPALTEN_PLANUNG.items():
                    if ys.KUNDEN_INFO_BLATT in b.formel_text(r, spalte):
                        continue
                    formel = kunden_formel(r, quellen)
                    b.setze_element(r, spalte, lambda ref, st_, f=formel: _formel_zelle(ref, f, st_, dynamisch),
                                    b.stil(r, "B"), ueberschreiben=True)
                    neu_formeln += 1
            b.dimension_bis(max(zeilen, default=4), "AH")
        if neu_formeln:
            korrekturen.append(f"Spalten AG/AH (Avis / Abholung, Kunden-Hinweise) zeigen je Zeile die Kunden-Info "
                               f"zum Warenempfänger ({ys._stk(neu_formeln)} Formeln)")

    # Formel-Luecken in den Planungsblaettern schliessen (z. B. Paletten in einer Zeile ohne Formel)
    luecken = sum(schliesse_formel_luecken(blatt(n)) for n in ys.PLANUNGSBLAETTER if n in pfade)
    if luecken:
        korrekturen.append(f"{luecken} fehlende Formel(n) in den Planungsblättern ergänzt "
                           "(aus der Zeile darüber, z. B. Paletten)")

    # Formeln: Bereiche, Zahl/Text, Stammdaten zuerst, leere Felder, KLT "SCH"
    # (ys.verbessere_formel), Staplerfahrer-Spalte
    kopf_f = blatt("Almanca").wert_text(4, "F", shared) if "Almanca" in pfade else ""
    zaehler = {"bereiche": 0, "stapler": 0}
    arten = Counter()
    for name in ys.PLANUNGSBLAETTER + ("Planung für Staplerfahrer",):
        if name not in pfade:
            continue
        for f in blatt(name).formeln():
            if not f.text:
                continue
            text = f.text
            neu = ys._BEGRENZTER_BEREICH.sub(lambda m: f"{m.group(1)}!${m.group(2)}:${m.group(3)}", text)
            neu = ys._stammdaten_bereiche_angleichen(neu, bis)
            if neu != text:
                zaehler["bereiche"] += 1
            zelle = f.getparent()
            ref = zelle.get("r", "")
            spalte = _spalte(ref) if ref else ""
            zeile = int(ref[len(spalte):]) if ref else 0
            if name in ys.PLANUNGSBLAETTER and zeile >= ys.ERSTE_DATENZEILE:
                neu, a = ys.verbessere_formel(neu, spalte, zeile, bis)
                arten.update(a)
                if ys.braucht_array(spalte, neu) and f.get("t") != "array":
                    f.set("t", "array")
                    f.set("ref", ref)
                    if dynamisch:
                        zelle.set("cm", "1")
            if kopf_f and kopf_f.strip() != "VW NR." and 'MATCH("VW NR.",' in neu:
                neu = neu.replace('MATCH("VW NR.",', 'MATCH("' + kopf_f.replace('"', '""') + '",')
                zaehler["stapler"] += 1
            if neu != text:
                f.text = neu
    if zaehler["bereiche"]:
        korrekturen.append(f"Nachschlage-Bereiche in {ys._stk(zaehler['bereiche'])} Formeln erweitert "
                           f"(Stammdaten bis Zeile {bis}, Werke/Hilfsdaten/Maliteslimalan ganze Spalten)")
    korrekturen += ys.formel_korrekturen(arten)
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
        for n in namen + [n for n in teile if n not in namen]:      # neue Blaetter hinten
            zout.writestr(n, teile[n])
    return Vorlagenergebnis(puffer.getvalue(), (erste, letzte_neu), bis, korrekturen, status, len(neue), ergaenzt)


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


def herleitung_excel(ableitung: Ableitung, korrekturen: list, status: dict | None = None) -> bytes:
    """Liste zum Nachpruefen: jede abgeleitete Stammdaten-Zeile mit Quelle und
    wo sie in der Vorlage steht (neu / vorhandene Zeile ergaenzt),
    Widersprueche, Werke/Abladestellen, Aenderungen an der Vorlage."""
    stamm = ableitung.stammdaten.copy()
    if "Letzter Bedarf SAP" in stamm:
        stamm["Letzter Bedarf SAP"] = pd.to_datetime(stamm["Letzter Bedarf SAP"]).dt.date
    if status is not None and not stamm.empty:
        stamm.insert(0, "In der Vorlage", [status.get(i, "") for i in stamm.index])
    stamm = stamm.drop(columns=["In Vorlage"], errors="ignore")
    tabellen = {
        "Stammdaten abgeleitet": stamm,
        "Widersprüche": ableitung.widersprueche,
        "Schon in Vorlage": ableitung.uebersprungen,
        "Werke neu": ableitung.werke,
        "Abladestellen neu": ableitung.abladestellen,
        "Änderungen Vorlage": pd.DataFrame({"Änderung": korrekturen}),
    }
    return ys.excel_bytes({k: v for k, v in tabellen.items() if not v.empty})
