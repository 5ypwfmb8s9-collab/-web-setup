"""Dispo Pro X Yansanayi - Logik ohne Oberflaeche.

Yan Sanayi = die vielen kleinen Firmen (Nicht-VW-Kunden), die neben VW
beliefert werden. Ablauf wie bei VW: 3 SAP-Exporte
(Bedarf, Bestand, Zugaenge - dieselben Exporte/Loader wie im Dashboard Dispo)
+ Planungsvorlage -> Planungsdatei mit den Blaettern "Almanca" (Palette),
"DHL UPS" und "Rückstände".

Der VW-Teil (planung_erstellung.py, dispo_dashboard_ui.py) wird NICHT
veraendert und teilt keinen Zustand mit diesem Modul: die Vorlage wird hier
immer ausdruecklich uebergeben (kein globales "aktive Vorlage"), damit VW und
Yan Sanayi gleichzeitig offen sein koennen.

Unterschiede zu VW (mit den echten Exporten vom 02.12.2026 geprueft):

- Ziel statt Abladestelle: Bei Yan Sanayi fehlt die Abladestelle (Teslimat
  yeri) bei manchen Firmen ganz, und dieselbe Abladestelle kann zu
  verschiedenen Warenempfaengern gehoeren (Kunde direkt und ueber einen
  Logistikdienstleister). Geplant wird deshalb je ZIEL =
  Warenempfaenger-Nr + Abladestelle - zwei Firmen landen nie auf einer
  Palette. Spalte C "Lagerort" = Abladestelle, ohne Abladestelle das Werk
  (Muhatap tanımı), sonst die Warenempfaenger-Nr (Hinweis in Z).
- Werte je Auftragszeile aus SAP: Fuellmenge ("Kutu"), Gewicht je Stueck
  ("Net ağırlık"), Teile-Nummer des Kunden ("Müşteri malzemesi"),
  Kunden-Bestellnr. ("Referansımız") und der echte Empfaenger (zweite Spalte
  "Malı teslim alan", z. B. der Logistikdienstleister). Dieselbe Norm-Nr hat
  je Kunde andere Fuellmengen/Teile-Nummern (z. B. 88 Stk/Kiste fuer einen
  Kunden, 1.000 fuer einen anderen)
  - die Vorlage ("Almanca Hilfsdaten") kennt nur einen Wert je Artikel und
  zeigt bei mehreren "PRÜFEN". Die Planung schreibt deshalb Werk, Firma,
  Lagerort, Warenempfaenger, Teile-Nr, Gewicht und Fuellmenge als WERTE in
  die Zeilen (A, B, C, D, F, H, J); die Vorlage dient nur als Ersatz, wenn
  SAP keinen Wert hat. Alle anderen Formeln der Vorlage bleiben.
- Mengen exakt wie bestellt (keine Aufrundung auf volle Kisten - 34 Stk bei
  3.500 Stk/Kiste sind normal), Teilkisten werden in Z vermerkt. Bestand zaehlt
  voll (F1/F2, ohne OUT1), auch angebrochene Kisten einer Charge. Optional
  "volle Kisten wie VW": aufrunden und Bestand je Charge nur in vollen Kisten.
- Palette oder DHL/UPS je Ziel: kommen fuer ein Ziel insgesamt weniger als
  5 Kisten zusammen (wie die 5-KLT-Regel bei VW), geht das ganze Ziel zu
  "DHL UPS", sonst alles fuer dieses Ziel zusammen nach "Almanca".
- Bestand aus der Bedarfsliste als Ersatz: Fehlt ein Artikel mit Bedarf im
  EWM-Bestandsexport GANZ, meldet der Bedarfsexport aber Bestand (Spalte
  "Toplam Stok"), zaehlt dieser Bestand (sonst landet Ware, die da ist, im
  Rueckstand). Die Zeile wird in Z markiert, die Datenpruefung nennt den
  Artikel. Siehe bestand_aus_bedarf_ergaenzen().
- Rueckstaende wie bei VW (artikelweise, naechster Zugang/NRI in M, gelb wenn
  die NRI bis zum Planungsdatum eintrifft) - dieselben Funktionen.
- Bekannte Schwaechen der Vorlage werden in der erzeugten Planungsdatei
  automatisch behoben (die Vorlage selbst bleibt unveraendert), siehe
  repariere_vorlage().
"""
from __future__ import annotations

import io
import json
import math
import re
import shutil
from collections import Counter
from copy import copy
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path

import numpy as np
import openpyxl
import pandas as pd
from openpyxl.styles import Font
from openpyxl.worksheet.formula import ArrayFormula

import bestand_logik
import planung_erstellung as pe
from dispo_dashboard import config, loaders, logic

TITEL = "Dispo Pro X Yansanayi"
APP_ORDNER = Path(__file__).resolve().parent
# Vorlage, die beim Upload "gemerkt" wird (nur auf diesem Rechner, nicht in
# GitHub - siehe .gitignore). Optional eine feste Vorlage im Repository.
LOKALE_VORLAGE = APP_ORDNER / ".yansanayi_vorlage.xlsx"
LOKALE_VORLAGE_INFO = APP_ORDNER / ".yansanayi_vorlage.json"
REPO_VORLAGE = APP_ORDNER / "dispo_dashboard" / "yansanayi_vorlage.xlsx"

ERSTE_DATENZEILE = pe.ERSTE_DATENZEILE
PLANUNGSBLAETTER = ("Almanca", "DHL UPS", "Rückstände")
SP_WERK, SP_ABLADESTELLE, SP_LAGERORT, SP_LAGERORT_SAP = 1, 2, 3, 4
SP_TEILE_NR, SP_NORM_NR, SP_GEWICHT, SP_MENGE, SP_FUELLMENGE = 6, 7, 8, 9, 10
SP_LAGERAUFTRAG, SP_LIEFERSCHEIN, SP_HINWEIS = 12, 13, 26
# Zusatzspalten rechts neben der Vorlage (AC..AF sind in der Vorlage leer).
ZUSATZ_SPALTEN = {29: "Empfänger", 30: "Kunden-Bestellnr.", 31: "Ladedatum", 32: "Wunschtermin",
                  33: "Avis / Abholung", 34: "Kunden-Hinweise"}
ZUSATZ_BREITE = {29: 22, 30: 22, 31: 14, 32: 14, 33: 45, 34: 60}

# Blatt "Kunden-Info" der Vorlage: je Kunde + Warenempfaenger Avis-Weg, Fristen,
# Spedition/Portal, Verpackung, Hinweise (aus den Kundenblaettern). Die Planung
# zeigt je Zeile Spalte AG = Avis-Spalten, AH = Hinweis-Spalten (verbunden mit " · ").
# Blatt "Zugänge" (Portale mit Passwort) bleibt in der Vorlage - die erzeugte
# Planungsdatei bekommt es nicht.
KUNDEN_INFO_BLATT = "Kunden-Info"
ZUGAENGE_BLATT = "Zugänge"
KUNDEN_INFO_SPALTEN = ["2er-Nr", "Kunde", "Warenempfänger", "Abladestelle", "Avis", "Avis-Frist / Abholung",
                       "Spedition / Portal", "Verpackung", "Hinweise", "Palette", "KLT-Art",
                       "Max. Kisten je Palette", "Ansprechpartner", "Quelle"]
AVIS_SPALTEN = ("Avis", "Avis-Frist / Abholung", "Spedition / Portal")
HINWEIS_SPALTEN = ("Verpackung", "Hinweise")
ZUGAENGE_SPALTEN = ["Portal", "Link", "Benutzer", "Passwort", "Für", "Hinweis", "Quelle"]
MINDEST_KISTEN_FUER_PALETTE = pe.MINDEST_PACKEINHEITEN_FUER_PALETTE
ROT = pe.ROT

# Zusaetzliche Spalten aus dem Bedarfsexport (tuerkisches SAP). Fehlen sie
# (z. B. englisches SAP), bleiben die Werte leer und die Vorlage hilft aus.
BEDARF_ZUSATZ = {
    "Kutu": "Füllmenge SAP",
    "Net ağırlık": "Gewicht/Stk SAP",
    "Referansımız": "Kunden-Bestellnr.",
    "Toplam Stok": "Gesamtbestand SAP",
}

# Lagerort/Charge der Ersatz-Bestandszeilen aus der Bedarfsliste
BEDARF_LAGERORT = "SAP-Bedarfsliste"
BEDARF_CHARGE = "aus Bedarfsliste"
HINWEIS_BESTAND_AUS_BEDARF = "Bestand nur laut Bedarfsliste (fehlt im EWM-Export) – Lagerplatz prüfen"

# Code-/Textspalten des Bedarfs immer als Text lesen: Stehen an einem Tag nur
# Ziffern darin, macht pandas sonst Zahlen daraus und fuehrende Nullen gehen
# verloren ("00420" -> 420, Bestellnr. "00031779" -> 31779).
BEDARF_TEXTSPALTEN = ["Teslimat yeri", "Muhatap tanımı", "Müşteri malzemesi", "Referansımız",
                      "Unloading Point", "Customer Material"]

QUELLEN = [
    ("bedarf", "Bedarf (Lieferplan-Einteilungen)"),
    ("bestand", "Bestand (EWM)"),
    ("zugang", "Zugänge (ZMM1000)"),
]


# --- kleine Helfer -----------------------------------------------------------

def _text(wert) -> str:
    """Zellwert -> sauberer Text ("" fuer leer, 33.0 -> "33")."""
    if wert is None or (isinstance(wert, float) and math.isnan(wert)):
        return ""
    if isinstance(wert, float) and wert.is_integer():
        wert = int(wert)
    return str(wert).strip()


def _artikelnr(wert):
    """Norm-Nr als int, sonst None (z. B. SAP-Summenzeilen "<Norm-Nr> (16)")."""
    if isinstance(wert, (bool, np.bool_)):
        return None
    if isinstance(wert, (int, np.integer)):
        return int(wert)
    text = _text(wert)
    return int(text) if text.isdigit() else None


def _zahl(wert):
    """Positive Zahl oder None."""
    try:
        z = float(wert)
    except (TypeError, ValueError):
        return None
    return z if math.isfinite(z) and z > 0 else None


def _schluessel(wert) -> str:
    """Abladestelle/Firma zum Nachschlagen: ohne Gross/Klein, Zahl = Text."""
    return _text(wert).upper()


def _stk(wert) -> str:
    return f"{float(wert):,.0f}".replace(",", ".")


def _kg(wert) -> str:
    return f"{float(wert):,.1f}".replace(",", "X").replace(".", ",").replace("X", ".")


# --- Dateien erkennen / Vorlage merken ---------------------------------------

def ist_vorlage(pfad) -> bool:
    try:
        blaetter = pd.ExcelFile(pfad).sheet_names
    except Exception:  # keine/kaputte Excel-Datei
        return False
    return set(PLANUNGSBLAETTER) <= set(blaetter)


def erkenne_datei(pfad) -> str | None:
    """"vorlage", "bedarf", "bestand", "zugang", "stockreport" oder None."""
    if ist_vorlage(pfad):
        return "vorlage"
    return loaders.dateityp(pfad)


def finde_dateien(ordner) -> dict:
    """Je Typ die neueste Datei im Ordner: {typ: (pfad, datum)} - SAP-Exporte
    wie im Dashboard Dispo (loaders.neueste_dateien), dazu die Vorlage."""
    funde = dict(loaders.neueste_dateien(ordner))
    vorlagen = [p for p in sorted(Path(ordner).glob("*.xls*")) if not p.name.startswith("~$") and ist_vorlage(p)]
    if vorlagen:
        neueste = max(vorlagen, key=lambda p: p.stat().st_mtime)
        funde["vorlage"] = (neueste, date.fromtimestamp(neueste.stat().st_mtime))
    return funde


def gemerkte_vorlage() -> tuple[Path, dict] | None:
    """(Pfad, Info) der gemerkten Vorlage: zuerst die beim Upload gemerkte
    (lokal), sonst eine fest im Repository abgelegte."""
    if LOKALE_VORLAGE.exists():
        try:
            info = json.loads(LOKALE_VORLAGE_INFO.read_text(encoding="utf-8"))
        except (FileNotFoundError, json.JSONDecodeError):
            info = {}
        info.setdefault("name", LOKALE_VORLAGE.name)
        info.setdefault("quelle", "gemerkt")
        return LOKALE_VORLAGE, info
    if REPO_VORLAGE.exists():
        return REPO_VORLAGE, {"name": REPO_VORLAGE.name, "quelle": "repository"}
    return None


def merke_vorlage(pfad, name: str) -> None:
    shutil.copyfile(pfad, LOKALE_VORLAGE)
    LOKALE_VORLAGE_INFO.write_text(
        json.dumps({"name": name, "gemerkt_am": datetime.now().strftime("%d.%m.%Y %H:%M")},
                   ensure_ascii=False),
        encoding="utf-8",
    )


def vergiss_vorlage() -> None:
    for p in (LOKALE_VORLAGE, LOKALE_VORLAGE_INFO):
        p.unlink(missing_ok=True)


# --- Vorlage einlesen ---------------------------------------------------------

@dataclass
class Vorlagendaten:
    """Referenzdaten aus der Planungsvorlage (nur lesend)."""
    pfad: Path
    blaetter: list = field(default_factory=list)
    teile_nr: dict = field(default_factory=dict)      # Norm-Nr -> Teile-Nr (nur eindeutige)
    fuellmenge: dict = field(default_factory=dict)    # Norm-Nr -> Stk/Kiste (nur eindeutige)
    gewicht: dict = field(default_factory=dict)       # Norm-Nr -> kg/Stk (nur eindeutige)
    konflikte: dict = field(default_factory=dict)     # "Füllmenge" -> {Norm-Nr: [Werte]}
    werk_je_ablade: dict = field(default_factory=dict)  # Abladestelle -> Werk (eindeutig)
    werk_je_firma: dict = field(default_factory=dict)   # Firma -> Werk (eindeutig)
    palette_bekannt: set = field(default_factory=set)   # {(Lagerort, Norm-Nr)} mit Palette in Stammdaten
    kunden: dict = field(default_factory=dict)          # Müşteri (2er-Nr) -> Infos aus "Tabelle1"
    # Stammdaten je (Lagerort, Norm-Nr) und je (Warenempfaenger = "Lagerort SAP", Norm-Nr):
    # {"Lagerort": Wert aus Spalte C, "Füllmenge": .., "Teile-Nr": ..} - erste Zeile gewinnt (wie XLOOKUP)
    stamm_je_ort: dict = field(default_factory=dict)
    stamm_je_empf: dict = field(default_factory=dict)
    # Blatt "Kunden-Info": Warenempfaenger -> {"Avis / Abholung", "Kunden-Hinweise", "Kunde", "2er-Nr",
    # "Palette", "KLT-Art", "Max. Kisten je Palette"} (erste Zeile gewinnt, wie XLOOKUP)
    kunden_info: dict = field(default_factory=dict)
    probleme: list = field(default_factory=list)        # Planung damit nicht moeglich


def _eindeutig(paare) -> tuple[dict, dict]:
    """[(Schluessel, Wert)] -> ({Schluessel: Wert} fuer eindeutige,
    {Schluessel: [Werte]} fuer widerspruechliche Schluessel)."""
    werte: dict = {}
    for k, v in paare:
        if k is None or v is None or v == "":
            continue
        werte.setdefault(k, [])
        if v not in werte[k]:
            werte[k].append(v)
    eindeutig = {k: v[0] for k, v in werte.items() if len(v) == 1}
    konflikt = {k: v for k, v in werte.items() if len(v) > 1}
    return eindeutig, konflikt


def verbinde_info(werte) -> str:
    """Texte der Kunden-Info fuer eine Planungsspalte: nicht leere, mit " · " (wie TEXTJOIN)."""
    return " · ".join(t for t in (_text(w) for w in werte) if t)


def kunden_spalten(df: pd.DataFrame, vorlage: Vorlagendaten | None) -> pd.DataFrame:
    """Spalten "Avis / Abholung" und "Kunden-Hinweise" je Planungszeile aus der Kunden-Info."""
    df = df.copy()
    info = vorlage.kunden_info if vorlage is not None else {}
    treffer = [info.get(_artikelnr(e), {}) for e in df.get("Warenempfänger", pd.Series(index=df.index, dtype=object))]
    df["Avis / Abholung"] = [t.get("Avis / Abholung", "") for t in treffer]
    df["Kunden-Hinweise"] = [t.get("Kunden-Hinweise", "") for t in treffer]
    return df


def pruefe_vorlage(pfad) -> list[str]:
    """Probleme, wegen derer mit dieser Vorlage keine Planung moeglich ist
    (leer = in Ordnung): Eingabeblaetter und ihre Kopfzeile (Zeile 4)."""
    try:
        xl = pd.ExcelFile(pfad)
    except Exception as exc:  # keine/kaputte Excel-Datei
        return [f"Datei lässt sich nicht als Excel lesen ({exc})"]
    fehler = [f"Blatt „{b}“ fehlt" for b in PLANUNGSBLAETTER if b not in xl.sheet_names]
    for blatt in PLANUNGSBLAETTER:
        if blatt not in xl.sheet_names:
            continue
        kopf = pd.read_excel(xl, sheet_name=blatt, header=None, nrows=ERSTE_DATENZEILE - 1)
        for spalte, name in pe.PFLICHT_KOPF.items():
            ok = kopf.shape[1] >= spalte and len(kopf) >= ERSTE_DATENZEILE - 1
            wert = kopf.iat[ERSTE_DATENZEILE - 2, spalte - 1] if ok else None
            if _text(wert) != name:
                buchstabe = openpyxl.utils.get_column_letter(spalte)
                fehler.append(f"Blatt „{blatt}“: in Spalte {buchstabe} (Zeile {ERSTE_DATENZEILE - 1}) "
                              f"muss „{name}“ stehen, steht „{_text(wert)}“")
    return fehler


def lade_vorlage(pfad) -> Vorlagendaten:
    """Liest die Nachschlage-Daten der Vorlage. Fehlende optionale Blaetter
    sind kein Fehler (dann gibt es dafuer einfach keinen Ersatzwert)."""
    pfad = Path(pfad)
    daten = Vorlagendaten(pfad=pfad, probleme=pruefe_vorlage(pfad))
    try:
        xl = pd.ExcelFile(pfad)
    except Exception:
        return daten
    daten.blaetter = list(xl.sheet_names)

    if "Almanca Hilfsdaten" in xl.sheet_names:
        hd = pd.read_excel(xl, sheet_name="Almanca Hilfsdaten")
        if hd.shape[1] >= 7:
            def paare(k, v, wandle):
                return [(_artikelnr(a), wandle(b)) for a, b in zip(hd.iloc[:, k], hd.iloc[:, v])]
            daten.teile_nr, k1 = _eindeutig(paare(0, 1, _text))
            daten.fuellmenge, k2 = _eindeutig(paare(2, 3, _zahl))
            daten.gewicht, k3 = _eindeutig(paare(5, 6, _zahl))
            daten.konflikte = {"Teile-Nr": k1, "Füllmenge": k2, "Gewicht": k3}

    if "Werke" in xl.sheet_names:
        werke = pd.read_excel(xl, sheet_name="Werke", header=None).iloc[1:]
        if werke.shape[1] >= 3:
            ablade = [(_schluessel(a) or None, _text(c)) for a, c in zip(werke.iloc[:, 0], werke.iloc[:, 2])]
            firma = [(_schluessel(b) or None, _text(c)) for b, c in zip(werke.iloc[:, 1], werke.iloc[:, 2])]
            daten.werk_je_ablade = _eindeutig(ablade)[0]
            daten.werk_je_firma = _eindeutig(firma)[0]

    if "Stammdaten" in xl.sheet_names:
        stamm = pd.read_excel(xl, sheet_name="Stammdaten")
        if {"Lagerort", "Norm NR.", "Paletten"} <= set(stamm.columns):
            for ort, norm, palette in zip(stamm["Lagerort"], stamm["Norm NR."], stamm["Paletten"]):
                norm = _artikelnr(norm)
                if norm is not None and _text(ort) and _text(palette):
                    daten.palette_bekannt.add((_schluessel(ort), norm))
        if {"Lagerort", "Norm NR."} <= set(stamm.columns):
            leer = pd.Series([None] * len(stamm), index=stamm.index)
            for ort, empf, norm, fuell, teile in zip(stamm["Lagerort"], stamm.get("Lagerort SAP", leer),
                                                     stamm["Norm NR."], stamm.get("Füllmenge", leer),
                                                     stamm.get("VW NR.", leer)):
                norm = _artikelnr(norm)
                if norm is None or not _text(ort):
                    continue
                eintrag = {"Lagerort": _text(ort), "Füllmenge": _zahl(fuell), "Teile-Nr": _text(teile)}
                ziele = [(daten.stamm_je_ort, (_schluessel(ort), norm))]
                if _artikelnr(empf) is not None:
                    ziele.append((daten.stamm_je_empf, (_artikelnr(empf), norm)))
                for ziel, key in ziele:
                    vorhanden = ziel.setdefault(key, dict(eintrag))
                    # wie die Excel-Formeln: je Feld die erste Zeile, in der es gefuellt ist
                    for feld in ("Füllmenge", "Teile-Nr"):
                        if not vorhanden[feld] and eintrag[feld]:
                            vorhanden[feld] = eintrag[feld]

    if KUNDEN_INFO_BLATT in xl.sheet_names:
        ki = pd.read_excel(xl, sheet_name=KUNDEN_INFO_BLATT, dtype=object)
        if {"Warenempfänger", *AVIS_SPALTEN, *HINWEIS_SPALTEN} <= set(ki.columns):
            for _, r in ki.iterrows():
                empf = _artikelnr(_text(r["Warenempfänger"]))
                if empf is None or empf in daten.kunden_info:
                    continue
                daten.kunden_info[empf] = {
                    "Avis / Abholung": verbinde_info(r[s] for s in AVIS_SPALTEN),
                    "Kunden-Hinweise": verbinde_info(r[s] for s in HINWEIS_SPALTEN),
                    "Kunde": _text(r.get("Kunde")), "2er-Nr": _artikelnr(_text(r.get("2er-Nr"))),
                    "Palette": _text(r.get("Palette")), "KLT-Art": _text(r.get("KLT-Art")),
                    "Max. Kisten je Palette": _zahl(r.get("Max. Kisten je Palette")),
                }

    if "Tabelle1" in xl.sheet_names:
        t1 = pd.read_excel(xl, sheet_name="Tabelle1")
        if "Müşteri" in t1.columns:
            for _, r in t1.iterrows():
                nr = _artikelnr(r["Müşteri"])
                if nr is not None:
                    daten.kunden.setdefault(nr, {
                        "Firma": _text(r.get("Ad 1")), "Kurzname": _text(r.get("Arama dizilimi")),
                        "Frequenz": _text(r.get("Frekans")), "Auftragsart": _text(r.get("Siparis Türü")),
                    })
    return daten


# --- SAP-Exporte einlesen -----------------------------------------------------

def _empfaenger_spalte(roh: pd.DataFrame):
    """Im Bedarfsexport gibt es "Malı teslim alan" zweimal: als Nummer
    (-> Warenempfaenger) und als Name (pandas: "Malı teslim alan.1"). Die
    Namensspalte ist die, deren Werte nicht nur aus Ziffern bestehen."""
    for spalte in roh.columns:
        if str(spalte).split(".")[0] != "Malı teslim alan":
            continue
        werte = roh[spalte].dropna().map(_text)
        werte = werte[werte != ""]
        if len(werte) and not werte.str.fullmatch(r"\d+").all():
            return spalte
    return None


def lade_bedarf(pfad) -> pd.DataFrame:
    """Wie loaders.lade_bedarf (gleiche Spalten, gleiche Bereinigung, gleiche
    Sortierung - logic.berechne rechnet damit unveraendert), zusaetzlich die
    Spalten, die Yan Sanayi je Auftragszeile braucht: Füllmenge SAP (Kutu),
    Gewicht/Stk SAP (Net ağırlık), Kunden-Bestellnr. (Referansımız) und
    Empfänger (Name des Warenempfaengers). Abweichend vom VW-Loader bleiben
    Abladestelle, Werk, Kundenmaterial und Bestellnr. immer Text
    (BEDARF_TEXTSPALTEN)."""
    roh = pd.read_excel(pfad, dtype={s: str for s in BEDARF_TEXTSPALTEN})
    spalten = loaders._spalten_variante(roh, [config.BEDARF_SPALTEN, config.BEDARF_SPALTEN_EN], "Bedarf")
    df = roh[list(spalten)].rename(columns=spalten).copy()
    for quelle, ziel in BEDARF_ZUSATZ.items():
        df[ziel] = roh[quelle] if quelle in roh.columns else np.nan
    empfaenger = _empfaenger_spalte(roh)
    df["Empfänger"] = roh[empfaenger] if empfaenger is not None else ""

    einteilung_synthetisch = "Einteilung" not in df.columns
    if "Werk" not in df.columns:
        df["Werk"] = ""
    if einteilung_synthetisch:
        df["Einteilung"] = 0
    df["Norm-Nr"] = df["Norm-Nr"].map(loaders.materialnr)
    df["Warenempfänger"] = df["Warenempfänger"].map(loaders.materialnr)
    for c in ["Ladedatum", "Wunschtermin"]:
        df[c] = pd.to_datetime(df[c])
    for c in ["Werk", "Abladestelle", "Kundenmaterial", "Kurztext", "Kunde", "Empfänger", "Kunden-Bestellnr."]:
        df[c] = df[c].map(_text)
    for c in ["Füllmenge SAP", "Gewicht/Stk SAP", "Gesamtbestand SAP"]:
        df[c] = pd.to_numeric(df[c], errors="coerce")
    if einteilung_synthetisch:
        df = df.sort_values(["Lieferplan", "Ladedatum"])
        df["Einteilung"] = df.groupby("Lieferplan").cumcount() + 1
    return df.sort_values(["Norm-Nr", "Ladedatum", "Wunschtermin", "Lieferplan", "Einteilung"]).reset_index(drop=True)


def ergaenze_positionen(positionen: pd.DataFrame, vorlage: Vorlagendaten | None) -> pd.DataFrame:
    """Je Position: Firma, Ziel, Lagerort fuer Spalte C, Werk, Teile-Nr,
    Füllmenge, Gewicht/Stk - aus SAP, sonst (nur eindeutige Werte) aus der
    Vorlage. Die *Quelle*-Spalten zeigen, woher der Wert kommt."""
    p = positionen.copy()
    v = vorlage or Vorlagendaten(pfad=Path())
    # Firma: Name aus der Kundenliste der Vorlage ("Tabelle1", je 2er-Nr) -
    # dort sind z. B. mehrere Werke desselben Kunden unterscheidbar, die in
    # SAP ("Ad 1") alle denselben Firmennamen haben.
    kunde = [v.kunden.get(_artikelnr(nr), {}) for nr in p.get("2er-Nr", pd.Series(index=p.index))]
    p["Firma SAP"] = p["Kunde"].map(_text)
    p["Firma"] = [k.get("Firma") or f for k, f in zip(kunde, p["Firma SAP"])]
    norm = p["Norm-Nr"]

    # Werk: SAP (Muhatap tanımı) -> Blatt "Werke" (eindeutig je Abladestelle,
    # sonst je Firma) -> Kurzname aus "Tabelle1" (Arama dizilimi).
    werk = []
    for w, ablade, firma, k in zip(p["Werk"], p["Abladestelle"], p["Firma SAP"], kunde):
        w = _text(w)
        if not w and ablade:
            w = v.werk_je_ablade.get(_schluessel(ablade), "")
        if not w:
            w = v.werk_je_firma.get(_schluessel(firma), "")
        if not w:
            w = k.get("Kurzname", "")
        werk.append(w)
    p["Werk (Planung)"] = werk

    lagerort, ersatz = [], []
    for ablade, w, empf in zip(p["Abladestelle"], p["Werk (Planung)"], p["Warenempfänger"]):
        if _text(ablade):
            lagerort.append(_text(ablade))
            ersatz.append("")
        elif w:
            lagerort.append(w)
            ersatz.append("Werk")
        else:
            lagerort.append(_text(empf))
            ersatz.append("Warenempfänger")
    # Ohne SAP-Abladestelle: Lagerort so, wie ihn die Stammdaten fuer diesen
    # Warenempfaenger + Artikel fuehren - damit die Excel-Formeln (Paletten,
    # KLT Art ...), die ueber Spalte C suchen, die Zeile finden.
    for i, (empf, n) in enumerate(zip(p["Warenempfänger"], norm)):
        if not ersatz[i]:
            continue
        eintrag = v.stamm_je_empf.get((_artikelnr(empf), _artikelnr(n)))
        if eintrag and _schluessel(eintrag["Lagerort"]) != _schluessel(lagerort[i]):
            lagerort[i], ersatz[i] = eintrag["Lagerort"], "Stammdaten"
    p["Lagerort (Planung)"] = lagerort
    p["Lagerort Ersatz"] = ersatz
    p["Ziel"] = [f"{_text(e)}|{_text(a)}" for e, a in zip(p["Warenempfänger"], p["Abladestelle"])]

    # Stammdaten-Zeile je Position (erst ueber den Lagerort, dann ueber den Warenempfaenger)
    stamm = [v.stamm_je_ort.get((_schluessel(l), _artikelnr(n))) or v.stamm_je_empf.get((_artikelnr(e), _artikelnr(n))) or {}
             for l, e, n in zip(p["Lagerort (Planung)"], p["Warenempfänger"], norm)]

    def waehle(name: str, quellen: list, zahl: bool):
        """Erster vorhandener Wert der Quellen (Reihenfolge = Vorrang)."""
        werte, herkunft = [], []
        for i in range(len(p)):
            for quelle, serie in quellen:
                w = serie[i]
                if w is not None and not (isinstance(w, float) and math.isnan(w)) and w != "" and not str(w).startswith("#"):
                    werte.append(w)
                    herkunft.append(quelle)
                    break
            else:
                werte.append(None)
                herkunft.append("")
        p[name] = pd.to_numeric(pd.Series(werte, dtype=object), errors="coerce").to_numpy() if zahl \
            else [_text(w) for w in werte]
        p[f"{name} Quelle"] = herkunft

    # Teile-Nr: SAP je Auftragszeile, sonst Stammdaten, sonst Almanca Hilfsdaten (nur eindeutige)
    waehle("Teile-Nr", [("SAP", list(p["Kundenmaterial"].map(_text))),
                        ("Stammdaten", [s.get("Teile-Nr") for s in stamm]),
                        ("Vorlage", list(norm.map(v.teile_nr)))], zahl=False)
    # Fuellmenge: Stammdaten (wie bei VW - dort steht, was wirklich verladen wird)
    # vor SAP-Kutu vor Almanca Hilfsdaten
    waehle("Füllmenge", [("Stammdaten", [s.get("Füllmenge") for s in stamm]),
                         ("SAP", list(p["Füllmenge SAP"].map(_zahl))),
                         ("Vorlage", list(norm.map(v.fuellmenge)))], zahl=True)
    waehle("Gewicht/Stk", [("SAP", list(p["Gewicht/Stk SAP"].map(_zahl))),
                           ("Vorlage", list(norm.map(v.gewicht)))], zahl=True)
    return p


def bestand_aus_bedarf_ergaenzen(bedarf: pd.DataFrame, bestand_je_charge: pd.DataFrame,
                                 bestand_artikel: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Artikel mit Bedarf, die im EWM-Bestandsexport GAR NICHT vorkommen
    (auch nicht gesperrt), fuer die der Bedarfsexport aber Bestand meldet
    ("Toplam Stok" -> "Gesamtbestand SAP"): je Artikel eine Ersatzzeile
    (Bestandsart F2, Lagerort BEDARF_LAGERORT) in Charge- und Artikelebene.

    Gefunden mit den echten Exporten vom 09.12.2026: 110284600 mit 26.000 Stk
    Bedarf, laut Bedarfsliste 135.200 Stk Bestand, im EWM-Export nicht
    enthalten -> stand komplett im Rueckstand. Bei allen Artikeln, die im
    EWM-Export stehen, ist "Toplam Stok" = Summe F1/F2 (inkl. OUT1); fuer sie
    bleibt der genauere EWM-Bestand massgeblich (keine Aenderung).

    Rueckgabe (bestand_je_charge, bestand_artikel, ergaenzt); ergaenzt hat
    die Spalten Norm-Nr, Kurztext, Menge."""
    leer = pd.DataFrame(columns=["Norm-Nr", "Kurztext", "Menge"])
    if bedarf is None or bedarf.empty or "Gesamtbestand SAP" not in bedarf.columns:
        return bestand_je_charge, bestand_artikel, leer
    im_export = {_artikelnr(n) for n in bestand_je_charge["Norm-Nr"]} if bestand_je_charge is not None else set()
    sap = bedarf.dropna(subset=["Gesamtbestand SAP"])
    sap = sap[sap["Gesamtbestand SAP"] > 0]
    zeilen = []
    for norm, g in sap.groupby("Norm-Nr", sort=True):
        n = _artikelnr(norm)
        if n is None or n in im_export:
            continue
        zeilen.append({"Norm-Nr": n, "Kurztext": _text(g["Kurztext"].iloc[0]),
                       "Menge": float(g["Gesamtbestand SAP"].max())})
    if not zeilen:
        return bestand_je_charge, bestand_artikel, leer
    ergaenzt = pd.DataFrame(zeilen)

    charge = pd.DataFrame({
        "Norm-Nr": ergaenzt["Norm-Nr"], "Kurztext": ergaenzt["Kurztext"], "Menge": ergaenzt["Menge"],
        "Bestandsart": "F2", "Lagertyp": "", "Lagerort": BEDARF_LAGERORT, "Charge": BEDARF_CHARGE,
        "WE-Datum": pd.NaT,
    })
    bestand_je_charge = pd.concat([bestand_je_charge, charge[[c for c in bestand_je_charge.columns]]],
                                  ignore_index=True)
    artikel = pd.DataFrame({"Norm-Nr": ergaenzt["Norm-Nr"], "Kurztext": ergaenzt["Kurztext"]})
    for spalte in bestand_artikel.columns:
        if spalte not in artikel.columns:
            artikel[spalte] = 0
    artikel["F2"] = ergaenzt["Menge"]
    artikel["Verfügbar"] = ergaenzt["Menge"]
    bestand_artikel = pd.concat([bestand_artikel, artikel[list(bestand_artikel.columns)]], ignore_index=True)
    return bestand_je_charge, bestand_artikel, ergaenzt


def lade_und_berechne(dateien: dict, vorlage: Vorlagendaten | None = None) -> dict:
    """dateien: {typ: (pfad, datum)} (siehe finde_dateien). Rechnet mit
    derselben Dispositionslogik wie das Dashboard Dispo (logic.berechne)."""
    fehlend = [label for typ, label in QUELLEN if typ not in dateien]
    if fehlend:
        raise ValueError("Es fehlen Dateien für: " + ", ".join(fehlend))
    stichtag = loaders.datum_der_datei(dateien["bedarf"][0])
    bedarf = lade_bedarf(dateien["bedarf"][0])
    bestand_je_charge, bestand_artikel = loaders.lade_bestand(dateien["bestand"][0])
    zugang = loaders.lade_zugang(dateien["zugang"][0])
    summenzeilen = int((~bestand_je_charge["Norm-Nr"].map(lambda x: _artikelnr(x) is not None)).sum())
    bestand_je_charge, bestand_artikel, aus_bedarf = bestand_aus_bedarf_ergaenzen(
        bedarf, bestand_je_charge, bestand_artikel)
    positionen, artikel, zugang_vorbereitet = logic.berechne(bedarf, bestand_artikel, zugang, stichtag)
    positionen = ergaenze_positionen(positionen, vorlage)
    return {
        "stichtag": stichtag,
        "positionen": positionen,
        "artikel": artikel,
        "zugang": zugang_vorbereitet,
        "bestand_je_charge": bestand_je_charge,
        "bestand_summenzeilen": summenzeilen,
        "bestand_aus_bedarf": aus_bedarf,
        "datenstand": [
            (label, loaders.datum_der_datei(dateien[t][0], stichtag), Path(dateien[t][0]).name)
            for t, label in QUELLEN
        ],
    }


# --- Bestand ------------------------------------------------------------------

def _bestand_artikel(bestand_je_charge: pd.DataFrame | None) -> pd.DataFrame:
    """Nur echte Artikelzeilen (ohne SAP-Summenzeilen wie "<Norm-Nr> (16)")."""
    if bestand_je_charge is None or bestand_je_charge.empty:
        return pd.DataFrame(columns=["Norm-Nr", "Menge", "Bestandsart", "Lagerort", "Charge"])
    b = bestand_je_charge.copy()
    b["Norm-Nr"] = b["Norm-Nr"].map(_artikelnr)
    return b[b["Norm-Nr"].notna()].astype({"Norm-Nr": int})


def _frei(b: pd.DataFrame) -> pd.DataFrame:
    """Frei fuer die Planung: F1/F2 (config.BESTAND_VERFUEGBAR), ohne OUT1."""
    return b[b["Bestandsart"].isin(list(config.BESTAND_VERFUEGBAR))
             & ~b["Lagerort"].isin(bestand_logik.AUSGESCHLOSSENE_LAGERORTE)]


def nutzbarer_bestand(bestand_je_charge, fuellmenge_je_artikel: dict | None = None) -> dict:
    """Norm-Nr -> fuer die Planung nutzbare Menge. Ohne fuellmenge_je_artikel
    zaehlt der ganze freie Bestand (angebrochene Kisten erlaubt); mit: je
    Charge nur volle Kisten (Regel wie VW, bestand_logik)."""
    frei = _frei(_bestand_artikel(bestand_je_charge))
    if frei.empty:
        return {}
    if fuellmenge_je_artikel is None:
        return {int(k): float(v) for k, v in frei.groupby("Norm-Nr")["Menge"].sum().items()}
    ergebnis: dict = {}
    for (norm, _charge), menge in frei.groupby(["Norm-Nr", "Charge"], dropna=False)["Menge"].sum().items():
        f = fuellmenge_je_artikel.get(norm) or 1.0
        ergebnis[int(norm)] = ergebnis.get(int(norm), 0.0) + (menge // f) * f
    return ergebnis


def artikel_nur_mgbekleyen(bestand_je_charge) -> set:
    """Artikel, deren freier Bestand ausschliesslich im Wareneingang
    (MGBEKLEYEN) liegt - wird eingeplant, aber in Spalte L markiert (wie VW)."""
    frei = _frei(_bestand_artikel(bestand_je_charge))
    if frei.empty:
        return set()
    hinweis = frei["Lagerort"].isin(bestand_logik.HINWEIS_LAGERORTE)
    normal = set(frei.loc[~hinweis, "Norm-Nr"])
    return {int(n) for n in frei.loc[hinweis, "Norm-Nr"]} - normal


def bestand_je_artikel(daten: dict) -> pd.DataFrame:
    """Bestand je Artikel mit offenem Bedarf: frei / bereitgestellt (OUT1) /
    gesperrt (K2) / sonstige, Bedarf und naechster Zugang."""
    b = _bestand_artikel(daten.get("bestand_je_charge"))
    p = daten["positionen"]
    offen = p[p["Offene Menge"] > 0]
    stichtag = pd.Timestamp(daten["stichtag"])
    verfuegbar = b["Bestandsart"].isin(list(config.BESTAND_VERFUEGBAR))
    out1 = b["Lagerort"].isin(bestand_logik.AUSGESCHLOSSENE_LAGERORTE)

    def summe(maske):
        return b[maske].groupby("Norm-Nr")["Menge"].sum()

    frei, bereit = summe(verfuegbar & ~out1), summe(verfuegbar & out1)
    gesperrt = summe(b["Bestandsart"].isin(list(config.BESTAND_INFO)))
    frei_ch = b[verfuegbar & ~out1].groupby("Norm-Nr")["Charge"].nunique()
    z = daten.get("zugang")
    zeilen = []
    for norm, g in offen.groupby("Norm-Nr"):
        naechster = ""
        unterwegs = 0.0
        if z is not None and not z.empty:
            zg = z[z["Norm-Nr"] == norm].sort_values("Ankunft gerechnet")
            unterwegs = float(zg["Menge"].sum())
            if not zg.empty:
                naechster = pe._formatiere_zugang_info(zg.iloc[0].to_dict())
        zeilen.append({
            "Norm-Nr": norm,
            "Teile-Nr": ", ".join(sorted({t for t in g["Teile-Nr"] if t})),
            "Kurztext": g["Kurztext"].iloc[0],
            "Firmen": ", ".join(sorted(set(g["Firma"]))),
            "Offen gesamt": float(g["Offene Menge"].sum()),
            "Rückstand": float(g.loc[g["Ladedatum"] < stichtag, "Offene Menge"].sum()),
            "Frei": float(frei.get(norm, 0)),
            "Chargen frei": int(frei_ch.get(norm, 0)),
            "Bereitgestellt (OUT1)": float(bereit.get(norm, 0)),
            "Gesperrt (K2)": float(gesperrt.get(norm, 0)),
            "Zugänge unterwegs": unterwegs,
            "Nächster Zugang": naechster,
        })
    df = pd.DataFrame(zeilen)
    if df.empty:
        return df
    df["Deckung"] = np.select(
        [df["Frei"] >= df["Offen gesamt"], df["Frei"] > 0],
        ["gedeckt", "teilweise"], default="kein Bestand",
    )
    return df.sort_values(["Deckung", "Norm-Nr"], key=lambda s: s.map(
        {"kein Bestand": 0, "teilweise": 1, "gedeckt": 2}) if s.name == "Deckung" else s).reset_index(drop=True)


def deckung_je_position(daten: dict, bis=None) -> pd.DataFrame:
    """Offene Positionen (bis Ladedatum <= bis) mit "Gedeckt durch Bestand"
    nach der Planungsregel (nur physischer Bestand, aelteste Ladedaten zuerst)."""
    p = daten["positionen"]
    p = p[p["Offene Menge"] > 0]
    if bis is not None:
        p = p[p["Ladedatum"] <= pd.Timestamp(bis)]
    if p.empty:
        return p.assign(**{"Gedeckt durch Bestand": [], "Noch offen": []})
    nutzbar = nutzbarer_bestand(daten.get("bestand_je_charge"))
    _, planbar = bestand_logik.teile_nach_bestand(p, nutzbar)
    p = p.copy()
    p["Gedeckt durch Bestand"] = planbar["Offene Menge"].reindex(p.index).fillna(0)
    p["Noch offen"] = p["Offene Menge"] - p["Gedeckt durch Bestand"]
    return p.sort_values(["Ladedatum", "Firma"])


def firmen_uebersicht(daten: dict, vorlage: Vorlagendaten | None = None) -> pd.DataFrame:
    p = deckung_je_position(daten)
    if p.empty:
        return pd.DataFrame()
    stichtag = pd.Timestamp(daten["stichtag"])
    p = p.assign(**{
        "Rückstand_menge": p["Offene Menge"].where(p["Ladedatum"] < stichtag, 0),
        "Gewicht_kg": p["Offene Menge"] * p["Gewicht/Stk"].fillna(0),
    })
    kunden = vorlage.kunden if vorlage else {}
    zeilen = []
    for firma, g in p.groupby("Firma"):
        info = kunden.get(_artikelnr(g["2er-Nr"].iloc[0]), {}) if "2er-Nr" in g else {}
        zeilen.append({
            "Firma": firma,
            "Ziele": g["Ziel"].nunique(),
            "Positionen": len(g),
            "Artikel": g["Norm-Nr"].nunique(),
            "Offen (Stk)": float(g["Offene Menge"].sum()),
            "Rückstand (Stk)": float(g["Rückstand_menge"].sum()),
            "Jetzt durch Bestand gedeckt (Stk)": float(g["Gedeckt durch Bestand"].sum()),
            "Ohne Bestand (Stk)": float(g["Noch offen"].sum()),
            "Gewicht offen (kg)": float(g["Gewicht_kg"].sum()),
            "Nächstes Ladedatum": g["Ladedatum"].min(),
            "Frequenz": info.get("Frequenz", ""),
            "Auftragsart": info.get("Auftragsart", ""),
        })
    return pd.DataFrame(zeilen).sort_values(["Rückstand (Stk)", "Firma"], ascending=[False, True]).reset_index(drop=True)


# --- Planung -------------------------------------------------------------------

def _fuellmenge_je_artikel(positionen: pd.DataFrame) -> dict:
    """Fuer "volle Kisten": je Artikel die kleinste bekannte Fuellmenge."""
    fm = positionen.dropna(subset=["Füllmenge"]).groupby("Norm-Nr")["Füllmenge"].min()
    return {int(k): float(v) for k, v in fm.items()}


def _gruppiere(df: pd.DataFrame) -> pd.DataFrame:
    """Positionen je Ziel + Artikel zu einer Zeile zusammenfassen."""
    spalten = ["Ziel", "Norm-Nr", "Menge", "Ladedatum", "Wunschtermin", "Firma", "Werk", "Lagerort",
               "Lagerort Ersatz", "Warenempfänger", "Empfänger", "Teile-Nr", "Füllmenge", "Gewicht/Stk",
               "Kunden-Bestellnr.", "Kurztext", "Positionen"]
    if df.empty:
        return pd.DataFrame(columns=spalten)

    def verbinde(s):
        return ", ".join(sorted({_text(x) for x in s if _text(x)}))

    g = df.groupby(["Ziel", "Norm-Nr"], as_index=False, sort=False).agg(
        Menge=("Offene Menge", "sum"), Ladedatum=("Ladedatum", "min"), Wunschtermin=("Wunschtermin", "min"),
        Firma=("Firma", "first"), Werk=("Werk (Planung)", "first"), Lagerort=("Lagerort (Planung)", "first"),
        Ersatz=("Lagerort Ersatz", "first"), Empf_Nr=("Warenempfänger", "first"), Empf=("Empfänger", "first"),
        Teile=("Teile-Nr", "first"), Fuell=("Füllmenge", "max"), Gew=("Gewicht/Stk", "max"),
        Bestell=("Kunden-Bestellnr.", verbinde), Kurztext=("Kurztext", "first"), Positionen=("Norm-Nr", "size"),
    )
    g = g.rename(columns={"Ersatz": "Lagerort Ersatz", "Empf_Nr": "Warenempfänger", "Empf": "Empfänger",
                          "Teile": "Teile-Nr", "Fuell": "Füllmenge", "Gew": "Gewicht/Stk",
                          "Bestell": "Kunden-Bestellnr."})
    return g[spalten]


def _kisten(menge, fuellmenge):
    f = _zahl(fuellmenge)
    if f is None:
        return None
    return math.ceil(round(float(menge) / f, 6))


def _kisten_zaehlen(kisten) -> int:
    """Summe Kisten; unbekannte Fuellmenge (NaN/None) zaehlt als 1 Kiste."""
    return int(sum(1 if pd.isna(k) or not k else int(k) for k in kisten))


def _menge_wert(menge):
    menge = float(menge)
    return int(menge) if menge.is_integer() else menge


def _runde_auf_volle_kisten(gruppen: pd.DataFrame, nutzbar: dict) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Option "volle Kisten wie VW": auf volle Kisten aufrunden, aber je
    Artikel nie ueber den nutzbaren Bestand (aelteste Ladedaten zuerst,
    pe._begrenze_auf_bestand). Rueckgabe (gruppen, zusaetzliche Rueckstaende)."""
    if gruppen.empty:
        return gruppen, pd.DataFrame()
    df = gruppen.copy()
    df["Abladestelle"] = df["Ziel"]
    df["Fuellmenge"] = df["Füllmenge"].map(lambda f: _zahl(f) or 1.0)
    df["Packeinheiten"] = [math.ceil(round(m / f, 6)) for m, f in zip(df["Menge"], df["Fuellmenge"])]
    df["Menge urspruenglich"] = df["Menge"]
    df["Menge"] = df["Packeinheiten"] * df["Fuellmenge"]
    df["Menge_gerundet"] = df["Menge"] != df["Menge urspruenglich"]
    gekuerzt, zusatz = pe._begrenze_auf_bestand(df, nutzbar)
    gekuerzt = gekuerzt.drop(columns=["Abladestelle", "Fuellmenge", "Packeinheiten", "Menge urspruenglich"])
    return gekuerzt, zusatz


@dataclass
class Planungsergebnis:
    datei: bytes
    kennzahlen: dict
    almanca: pd.DataFrame
    dhl_ups: pd.DataFrame
    rueckstaende: pd.DataFrame
    korrekturen: list


def _ziel_reihenfolge(gruppen: pd.DataFrame) -> list:
    ziele = gruppen.drop_duplicates("Ziel")
    sortiert = sorted(
        zip(ziele["Ziel"], ziele["Firma"], ziele["Lagerort"], ziele["Warenempfänger"]),
        key=lambda z: (_text(z[1]).casefold(), _text(z[2]).casefold(), _text(z[3])),
    )
    return [z[0] for z in sortiert]


def _teile_palette_dhl(gruppen: pd.DataFrame, min_kisten: int) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Je Ziel: insgesamt mind. min_kisten Kisten -> Almanca (Palette), sonst
    DHL UPS. Unbekannte Fuellmenge zaehlt als 1 Kiste."""
    if gruppen.empty:
        return gruppen.copy(), gruppen.copy()
    df = gruppen.copy()
    df["Kisten"] = [_kisten(m, f) for m, f in zip(df["Menge"], df["Füllmenge"])]
    df["Teilkiste"] = [
        (float(m) % float(f)) if _zahl(f) and float(m) % float(f) else 0.0
        for m, f in zip(df["Menge"], df["Füllmenge"])
    ]
    df["Gewicht kg"] = df["Menge"] * pd.to_numeric(df["Gewicht/Stk"], errors="coerce")
    kisten_je_ziel = df.groupby("Ziel")["Kisten"].apply(_kisten_zaehlen)
    gewicht_je_ziel = df.groupby("Ziel")["Gewicht kg"].sum(min_count=1)
    df["Kisten Ziel"] = df["Ziel"].map(kisten_je_ziel)
    df["Gewicht Ziel kg"] = df["Ziel"].map(gewicht_je_ziel)
    reihenfolge = {z: i for i, z in enumerate(_ziel_reihenfolge(df))}
    df["_rang"] = df["Ziel"].map(reihenfolge)
    df = df.sort_values(["_rang", "Norm-Nr"]).drop(columns="_rang").reset_index(drop=True)
    palette = df["Kisten Ziel"] >= min_kisten
    return df[palette].reset_index(drop=True), df[~palette].reset_index(drop=True)


def _rueckstaende(rueckstand: pd.DataFrame, zugang, planungsdatum) -> pd.DataFrame:
    """Artikelweise (Norm-Nr, je Artikel aeltestes Ladedatum zuerst) mit
    naechstem Zugang und "eintreffend bis Planungsdatum" - dieselben
    Funktionen wie bei VW."""
    g = _gruppiere(rueckstand)
    if g.empty:
        return g.assign(**{"Zugang Info": [], "Eintreffend bis Planung": []})
    g = pe._ordne_zugaenge_zu(g, pe._zugang_warteschlangen_je_artikel(zugang))
    g = g.sort_values(["Norm-Nr", "Ladedatum", "Firma"]).reset_index(drop=True)
    hilfe = pd.DataFrame({"Norm-Nr": g["Norm-Nr"], "Menge": g["Menge"], "Ladedatum": g["Ladedatum"],
                          "Abladestelle": g["Ziel"], "Zugang Info": g["Zugang Info"]})
    hilfe = pe._markiere_eintreffende(hilfe, zugang, planungsdatum)
    g["Zugang Info"] = hilfe["Zugang Info"].fillna("")
    g["Eintreffend bis Planung"] = hilfe["Eintreffend bis Planung"]
    g["Kisten"] = [_kisten(m, f) for m, f in zip(g["Menge"], g["Füllmenge"])]
    return g


# --- Vorlage in der Planungsdatei reparieren ----------------------------------

_NACHSCHLAGE_BLAETTER = r"(?:'Almanca Hilfsdaten'|Werke|Maliteslimalan|Bestellnr\.)"
_BEGRENZTER_BEREICH = re.compile(_NACHSCHLAGE_BLAETTER.replace("(?:", "(") + r"!\$([A-Z]{1,3})\$1:\$([A-Z]{1,3})\$\d+")
_STAMMDATEN_BEREICH = re.compile(r"Stammdaten!\$([A-Z]{1,3})\$2:\$([A-Z]{1,3})\$(\d+)")

# Formeln der Planungsblaetter, die mit eingetippten Werten nichts finden:
# VLOOKUP($C5, ...) per Lagerort/Norm-Nr - Excel unterscheidet Zahl und Text
# (33 eingetippt ist eine Zahl, in "Werke" steht "33" als Text)
_VLOOKUP_EINGABE = re.compile(
    r"VLOOKUP\((\$?[CG]\$?\d+),((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!\$?[A-Z]{1,3}\$?\d*:\$?[A-Z]{1,3}\$?\d*),"
    r"(\d+),(FALSE|0)\)")
# Bedingung in XLOOKUP(1,(Bereich=Zelle)*(...), ...) - ebenfalls typgenau
_BEDINGUNG_ZELLE = re.compile(
    r"\(((?:Stammdaten|'SAP Format Neu \(Endtabelle\)')!\$[A-Z]{1,3}\$\d+:\$[A-Z]{1,3}\$\d+)=(\$?[A-Z]{1,3}\$?\d+)\)")
# XLOOKUP(1, Bedingungen, Stammdaten!$X$2:$X$n) - liefert bei leerer Zelle 0 statt "nicht gefunden"
_XLOOKUP_STAMMDATEN = re.compile(
    r"(_xlfn\.XLOOKUP\(1,)((?:\([^()]*\)\*)*\([^()]*\)),(Stammdaten!\$([A-Z]{1,3})\$\d+:\$\4\$\d+)")
_KLT_VALUE = re.compile(r"VLOOKUP\(VALUE\((\$[NR]\d+)\),")
# XLOOKUP auf Stammdaten per Lagerort (C) + Norm-Nr (G) - Ersatz per Warenempfaenger (D) + Norm-Nr,
# wenn der Lagerort anders geschrieben ist als in den Stammdaten (z. B. "AB1-270X" statt "AB1")
_XLOOKUP_PER_ORT = re.compile(
    r'_xlfn\.XLOOKUP\(1,\(Stammdaten!\$C\$2:\$C\$(\d+)&""=\$?C\$?(\d+)&""\)\*'
    r'(\(Stammdaten!\$G\$2:\$G\$\d+&""=\$?G\$?\d+&""\)(?:\*\([^()]*\))*),(Stammdaten!\$[A-Z]{1,3}\$2:\$[A-Z]{1,3}\$\d+)\)'
    r'(?!,_xlfn\.XLOOKUP\(1,\(Stammdaten!\$D\$2)')
# Spalten, die zuerst kundenbezogen in den Stammdaten (Lagerort + Norm-Nr)
# suchen - Spalte im Planungsblatt = Spalte in "Stammdaten" (Werk,
# Abladestelle, Lagerort SAP, Teile-Nr, Gewicht, Fuellmenge). Wert: (Spalte,
# auf die die Formel prueft "IF($X5="",...", Umwandlung des Treffers: "--" = Zahl).
_STAMMDATEN_ZUERST = {"A": ("C", ""), "B": ("C", ""), "D": ("C", ""),
                      "F": ("G", ""), "H": ("G", "--"), "J": ("G", "--")}


def _stammdaten_bereiche_angleichen(formel: str, bis: int) -> str:
    """Alle Stammdaten-Bereiche einer Formel enden in derselben Zeile (XLOOKUP
    braucht gleich grosse Bereiche) - mindestens bei `bis`."""
    enden = [int(m.group(3)) for m in _STAMMDATEN_BEREICH.finditer(formel)]
    if not enden:
        return formel
    ziel = max([bis, *enden])
    return _STAMMDATEN_BEREICH.sub(lambda m: f"Stammdaten!${m.group(1)}$2:${m.group(2)}${ziel}", formel)


def verbessere_formel(text: str, spalte: str, zeile: int, bis: int) -> tuple[str, set]:
    """Formel einer Planungszeile so umbauen, dass sie findet, was in der
    Vorlage steht - egal, ob Lagerort/Norm-Nr als Zahl oder Text eingetippt
    sind (gilt fuer die Vorlage und die erzeugte Planungsdatei):

    - "typ": VLOOKUP per Spalte C/G erst als Text, dann als Zahl; XLOOKUP-
      Bedingungen auf Stammdaten / SAP Format Neu vergleichen als Text.
    - "stamm": Werk (A), Abladestelle (B), Lagerort SAP (D), Teile-Nr (F),
      Gewicht (H), Fuellmenge (J) zuerst aus den Stammdaten fuer genau diesen
      Lagerort + Norm-Nr (dieselbe Norm-Nr hat je Kunde eine andere Teile-Nr,
      derselbe Lagerort kann mehrere Warenempfaenger haben), erst dann wie
      bisher aus "Werke"/"Maliteslimalan" bzw. "Almanca Hilfsdaten" (dort
      "PRÜFEN", sobald ein Artikel mehrere Werte hat). Gewicht notfalls aus
      jeder Stammdaten-Zeile mit dieser Norm-Nr.
    - "leer": XLOOKUP auf Stammdaten ueberspringt Zeilen, in denen das
      gesuchte Feld leer ist (sonst 0 -> #DIV/0! bei Palettenanzahl/Hoehe).
    - "klt": KLT Gewicht auch fuer Text-KLT ("SCH").
    - "empf": findet die Stammdaten-Suche per Lagerort nichts (anders
      geschrieben, z. B. "AB1-270X" statt "AB1"), dann per Warenempfaenger
      (Spalte D) + Norm-Nr - nicht in Spalte D selbst (die liefert D).
    Rueckgabe: (neue Formel, Arten der Aenderungen). Mehrfach anwendbar."""
    gleich = text.startswith("=")
    f = text[1:] if gleich else text
    arten = set()

    def schritt(art, neu):
        nonlocal f
        if neu != f:
            arten.add(art)
            f = neu

    schritt("typ", _VLOOKUP_EINGABE.sub(
        lambda m: f'IFERROR(VLOOKUP({m[1]}&"",{m[2]},{m[3]},{m[4]}),VLOOKUP(--{m[1]},{m[2]},{m[3]},{m[4]}))', f))
    schritt("klt", _KLT_VALUE.sub(lambda m: f"VLOOKUP(IFERROR(VALUE({m[1]}),{m[1]}),", f))
    if spalte in _STAMMDATEN_ZUERST:
        pruef, wandel = _STAMMDATEN_ZUERST[spalte]
        m = re.fullmatch(rf'IF\(\${pruef}{zeile}="","",(.*)\)', f, re.DOTALL)
        if m and f"Stammdaten!${spalte}$" not in m.group(1):
            def bereich(s):
                return f"Stammdaten!${s}$2:${s}${bis}"
            norm = f'({bereich("G")}&""=$G{zeile}&"")'
            belegt = f'({bereich(spalte)}<>"")'
            such = f'{wandel}_xlfn.XLOOKUP(1,({bereich("C")}&""=$C{zeile}&"")*{norm}*{belegt},{bereich(spalte)})'
            if spalte == "H":
                such = f"{such},IFERROR({wandel}_xlfn.XLOOKUP(1,{norm}*{belegt},{bereich(spalte)})"
                schritt("stamm", f'IF(${pruef}{zeile}="","",IFERROR({such},{m.group(1)})))')
            else:
                schritt("stamm", f'IF(${pruef}{zeile}="","",IFERROR({such},{m.group(1)}))')
    schritt("typ", _BEDINGUNG_ZELLE.sub(lambda m: f'({m[1]}&""={m[2]}&"")', f))

    def gefuellt(m):
        filt = f'({m.group(3)}<>"")'
        return m.group(0) if filt in m.group(2) else f"{m.group(1)}{m.group(2)}*{filt},{m.group(3)}"
    schritt("leer", _XLOOKUP_STAMMDATEN.sub(gefuellt, f))

    def per_empf(m):
        bis, r, rest, rueck = m.group(1), m.group(2), m.group(3), m.group(4)
        ersatz = f'_xlfn.XLOOKUP(1,(Stammdaten!$D$2:$D${bis}&""=$D{r}&"")*{rest},{rueck})'
        return f"IFERROR({m.group(0)},{ersatz})"
    if spalte != "D":
        schritt("empf", _XLOOKUP_PER_ORT.sub(per_empf, f))
    f = _stammdaten_bereiche_angleichen(f, bis)
    return ("=" if gleich else "") + f, arten


def formel_korrekturen(arten: Counter) -> list[str]:
    """Texte fuer die Anzeige: was verbessere_formel wie oft geaendert hat."""
    texte = {
        "typ": "Lagerort und Norm-Nr. werden gefunden, egal ob als Zahl oder Text eingetippt (z. B. Lagerort 33)",
        "stamm": "Werk, Abladestelle, Lagerort SAP, Teile-Nr., Gewicht und Füllmenge kommen zuerst aus den "
                 "Stammdaten für genau diesen Lagerort + Norm-Nr. (dieselbe Norm-Nr. hat je Kunde eine andere "
                 "Teile-Nr.), erst dann aus „Werke“/„Maliteslimalan“/„Almanca Hilfsdaten“",
        "leer": "Leere Felder in den Stammdaten werden übersprungen statt als 0 gelesen (kein #DIV/0! mehr)",
        "klt": "KLT Gewicht (Spalte S) rechnet auch für KLT-Art „SCH“",
        "empf": "Ist der Lagerort anders geschrieben als in den Stammdaten (z. B. „AB1-270X“ statt „AB1“), "
                "suchen Teile-Nr., Füllmenge, Palette, KLT usw. über Warenempfänger + Norm-Nr.",
    }
    return [f"{text} ({_stk(arten[art])} Formeln)" for art, text in texte.items() if arten.get(art)]


def braucht_array(spalte: str, text: str) -> bool:
    """A/B/D/F/H/J mit Stammdaten-Suche rechnen mit Bereichen - nur als
    Array-Formel richtig (sonst schneidet Excel die Bereiche auf eine Zeile)."""
    return spalte in _STAMMDATEN_ZUERST and "_xlfn.XLOOKUP(1,(Stammdaten!" in text


def _formel_text(wert):
    if isinstance(wert, ArrayFormula):
        return wert.text
    if isinstance(wert, str) and wert.startswith("="):
        return wert
    return None


def _setze_formel(zelle, alt, neu) -> None:
    if isinstance(alt, ArrayFormula):
        zelle.value = ArrayFormula(alt.ref, neu)
    else:
        zelle.value = neu


def _letzte_zeile(ws) -> int:
    """Letzte Zeile mit Inhalt in A..X (ohne leere, nur formatierte Zellen)."""
    belegt = [r for (r, c), zelle in ws._cells.items() if c <= 24 and zelle.value not in (None, "")]
    return max(belegt, default=1)


def repariere_vorlage(wb) -> list[str]:
    """Behebt in der ERZEUGTEN Planungsdatei Schwaechen der Vorlage, die zu
    leeren Feldern oder "PRÜFEN" fuehren (die hochgeladene Vorlage selbst
    bleibt unveraendert). Rueckgabe: Liste der Korrekturen (fuer die Anzeige).

    1. Nachschlage-Bereiche zu kurz: z. B. Werke!$A$1:$C$168, obwohl "Werke"
       1.500 Zeilen hat, oder 'Almanca Hilfsdaten'!$A$1:$B$243 in DHL UPS/
       Rückstände, obwohl die Yan-Sanayi-Artikel ab Zeile 258 stehen ->
       ganze Spalten. Stammdaten-Bereiche (XLOOKUP mit Mehrfachbedingung, ganze
       Spalten waeren dort zu langsam) -> bis hinter die letzte Zeile.
    2. "Planung für Staplerfahrer" sucht in Almanca die Spalte "VW NR." - heisst
       sie dort anders (z. B. "Teile Nummer "), bleibt die Spalte MALZEME
       leer -> auf den echten Spaltennamen umgestellt. DHL UPS/Rückstände
       bekommen denselben Spaltennamen wie Almanca.
    3. Ueberschrift "... VW" -> "... YAN SANAYI"."""
    korrekturen = []
    letzte_stamm = _letzte_zeile(wb["Stammdaten"]) if "Stammdaten" in wb.sheetnames else 0

    geaendert, arten_zahl = 0, Counter()
    for blatt in PLANUNGSBLAETTER:
        if blatt not in wb.sheetnames:
            continue
        # nur vorhandene Zellen (das leere Raster bis Zeile ~2.300 nicht anlegen)
        for (zeile, spalte_nr), zelle in list(wb[blatt]._cells.items()):
            if zeile < ERSTE_DATENZEILE:
                continue
            alt = zelle.value
            text = _formel_text(alt)
            if not text:
                continue
            neu = _BEGRENZTER_BEREICH.sub(lambda m: f"{m.group(1)}!${m.group(2)}:${m.group(3)}", text)
            bereiche = neu
            if letzte_stamm:
                spalte = openpyxl.utils.get_column_letter(spalte_nr)
                neu, arten = verbessere_formel(neu, spalte, zeile, letzte_stamm + 500)
                arten_zahl.update(arten)
                bereiche = _stammdaten_bereiche_angleichen(bereiche, letzte_stamm + 500)
                if braucht_array(spalte, neu) and not isinstance(alt, ArrayFormula):
                    alt = ArrayFormula(zelle.coordinate, text)
            if bereiche != text:
                geaendert += 1
            if neu != text:
                _setze_formel(zelle, alt, neu)
    if geaendert:
        korrekturen.append(f"Nachschlage-Bereiche in {_stk(geaendert)} Formelzellen erweitert "
                           "(Werke, Almanca Hilfsdaten, Maliteslimalan, Bestellnr., Stammdaten)")
    korrekturen += formel_korrekturen(arten_zahl)

    if "Almanca" in wb.sheetnames:
        kopf_f = wb["Almanca"]["F4"].value if _text(wb["Almanca"]["F4"].value) else None
        if kopf_f and _text(kopf_f) != "VW NR.":
            if "Planung für Staplerfahrer" in wb.sheetnames:
                ersetzt = 0
                gesucht = str(kopf_f).replace('"', '""')
                for zelle in list(wb["Planung für Staplerfahrer"]._cells.values()):
                    alt = zelle.value
                    text = _formel_text(alt)
                    if text and 'MATCH("VW NR.",' in text:
                        _setze_formel(zelle, alt, text.replace('MATCH("VW NR.",', f'MATCH("{gesucht}",'))
                        ersetzt += 1
                if ersetzt:
                    korrekturen.append(f"„Planung für Staplerfahrer“: Spalte MALZEME liest jetzt „{_text(kopf_f)}“ "
                                       f"statt „VW NR.“ ({ersetzt} Formeln) – sonst bliebe sie leer")
            for blatt in ("DHL UPS", "Rückstände"):
                if blatt in wb.sheetnames and _text(wb[blatt]["F4"].value) == "VW NR.":
                    wb[blatt]["F4"].value = kopf_f
                    korrekturen.append(f"„{blatt}“: Spaltenkopf F „VW NR.“ → „{_text(kopf_f)}“")

    for blatt in PLANUNGSBLAETTER:
        if blatt in wb.sheetnames:
            titel = _text(wb[blatt]["A1"].value)
            if titel and "YAN" not in titel.upper():
                wb[blatt]["A1"].value = re.sub(r"\s*\bVW\b\s*$", "", titel).strip() + " YAN SANAYI"
    return korrekturen


# --- In die Planungsdatei schreiben -------------------------------------------

def _zusatz_koepfe(ws) -> None:
    vorbild = ws["W4"]
    for spalte, name in ZUSATZ_SPALTEN.items():
        zelle = ws.cell(row=ERSTE_DATENZEILE - 1, column=spalte, value=name)
        zelle.font, zelle.border = copy(vorbild.font), copy(vorbild.border)
        zelle.fill, zelle.alignment = copy(vorbild.fill), copy(vorbild.alignment)
        ws.column_dimensions[openpyxl.utils.get_column_letter(spalte)].width = ZUSATZ_BREITE.get(spalte, 14)


def _datum(wert):
    return pd.Timestamp(wert).to_pydatetime() if pd.notna(wert) else None


def _schreibe_stammwerte(ws, r: int, z, schrift: Font | None = None) -> None:
    """Werte statt Formeln in A, B, C, D, F, G, H, I, J + Zusatzspalten."""
    werte = {
        SP_WERK: _text(z["Werk"]) or "–",
        SP_ABLADESTELLE: _text(z["Firma"]),
        SP_LAGERORT: pe._lagerort_zellwert(z["Lagerort"]),
        SP_LAGERORT_SAP: _artikelnr(z["Warenempfänger"]) or _text(z["Warenempfänger"]),
        SP_TEILE_NR: _text(z["Teile-Nr"]),
        SP_NORM_NR: int(z["Norm-Nr"]),
        SP_GEWICHT: _zahl(z["Gewicht/Stk"]) or "",
        SP_MENGE: _menge_wert(z["Menge"]),
        SP_FUELLMENGE: _zahl(z["Füllmenge"]) or "",
    }
    for spalte, wert in werte.items():
        zelle = ws.cell(row=r, column=spalte)
        zelle.value = wert
        if schrift is not None:
            zelle.font = schrift
    zusatz = {29: _text(z["Empfänger"]), 30: _text(z["Kunden-Bestellnr."]),
              31: _datum(z["Ladedatum"]), 32: _datum(z["Wunschtermin"]),
              33: _text(z.get("Avis / Abholung")), 34: _text(z.get("Kunden-Hinweise"))}
    for spalte, wert in zusatz.items():
        zelle = ws.cell(row=r, column=spalte, value=wert or None)
        if spalte >= 31 and wert:
            zelle.number_format = "DD.MM.YYYY"
        if schrift is not None:
            zelle.font = schrift


def _schreibe_planung(ws, zeilen: pd.DataFrame, *, dhl: bool, teilmengen: set, seit: dict, mgbekleyen: set,
                      volle_kisten: bool) -> None:
    r = ERSTE_DATENZEILE
    aktuelles_ziel = None
    for _, z in zeilen.iterrows():
        neues_ziel = z["Ziel"] != aktuelles_ziel
        if aktuelles_ziel is not None and neues_ziel:
            r += 1  # Leerzeile zwischen Zielen
        aktuelles_ziel = z["Ziel"]
        _schreibe_stammwerte(ws, r, z)
        kombi = (z["Ziel"], z["Norm-Nr"])
        if volle_kisten and z.get("Menge_gerundet"):
            zelle = ws.cell(row=r, column=SP_MENGE)
            zelle.font = pe._farbige_schrift(zelle.font, ROT)
        if dhl:
            for spalte in range(1, pe.GELB_BIS_SPALTE + 1):
                ws.cell(row=r, column=spalte).fill = pe.GRUEN_FUELLUNG

        hinweise = []
        if kombi in teilmengen:
            hinweise.append("Teilmenge, Prüfen")
        if z["Lagerort Ersatz"]:
            hinweise.append(f"keine Abladestelle in SAP – Lagerort = {z['Lagerort Ersatz']}")
        if pd.isna(z["Kisten"]):
            hinweise.append("Füllmenge unbekannt – Kisten prüfen")
        elif z["Teilkiste"]:
            hinweise.append(f"Teilkiste {_stk(z['Teilkiste'])} Stk")
        if isinstance(z.get("Bestandshinweis"), str) and z.get("Bestandshinweis"):
            hinweise.append(z["Bestandshinweis"])
        if neues_ziel:
            gewicht = f", {_kg(z['Gewicht Ziel kg'])} kg" if pd.notna(z["Gewicht Ziel kg"]) else ""
            ziel_text = f"Ziel gesamt {int(z['Kisten Ziel'])} Kisten{gewicht}"
            if dhl:
                ziel_text += " (unter Paletten-Grenze → DHL/UPS)"
            hinweise.append(ziel_text)
        if hinweise:
            ws.cell(row=r, column=SP_HINWEIS, value=" · ".join(hinweise))

        lagerauftrag = ws.cell(row=r, column=SP_LAGERAUFTRAG)
        mgb = int(z["Norm-Nr"]) in mgbekleyen
        if kombi in seit:
            teile = ws.cell(row=r, column=SP_TEILE_NR)
            teile.font = pe._farbige_schrift(teile.font, ROT)
            pe._schreibe_ladedatum(lagerauftrag, seit[kombi], "MGBEKLEYEN" if mgb else None)
        elif mgb:
            lagerauftrag.value = "MGBEKLEYEN"
        r += 1


def _schreibe_rueckstaende(ws, zeilen: pd.DataFrame) -> int:
    r = ERSTE_DATENZEILE
    aktueller_artikel = None
    rot = Font(size=15, color=ROT)
    mit_zugang = 0
    for _, z in zeilen.iterrows():
        if aktueller_artikel is not None and z["Norm-Nr"] != aktueller_artikel:
            r += 1  # Leerzeile zwischen Artikeln
        aktueller_artikel = z["Norm-Nr"]
        _schreibe_stammwerte(ws, r, z, schrift=rot)
        ws.cell(row=r, column=SP_LAGERAUFTRAG, value=pd.Timestamp(z["Ladedatum"]).strftime("%d.%m.%Y")).font = rot
        if z["Zugang Info"]:
            ws.cell(row=r, column=SP_LIEFERSCHEIN, value=z["Zugang Info"]).font = rot
            mit_zugang += 1
        hinweise = []
        if z["Lagerort Ersatz"]:
            hinweise.append(f"keine Abladestelle in SAP – Lagerort = {z['Lagerort Ersatz']}")
        eintreffend = float(z.get("Eintreffend bis Planung", 0) or 0)
        if eintreffend > 0:
            for spalte in range(1, pe.GELB_BIS_SPALTE + 1):
                ws.cell(row=r, column=spalte).fill = pe.GELB_FUELLUNG
            if eintreffend < float(z["Menge"]):
                hinweise.append(f"NRI deckt nur {_stk(eintreffend)} Stk")
        if hinweise:
            ws.cell(row=r, column=SP_HINWEIS, value=" · ".join(hinweise))
        r += 1
    return mit_zugang


def erstelle_planung(
    daten: dict, vorlage: Vorlagendaten, planungsdatum, *, volle_kisten: bool = False,
    min_kisten: int = MINDEST_KISTEN_FUER_PALETTE, titel: str = "Yan Sanayi",
) -> Planungsergebnis:
    """Planungsdatei fuer Yan Sanayi (Regeln siehe Modul-Docstring)."""
    if vorlage.probleme:
        raise ValueError("Vorlage nicht verwendbar: " + "; ".join(vorlage.probleme))
    positionen = daten["positionen"]
    bestand = daten.get("bestand_je_charge")
    zugang = daten.get("zugang")
    stichtag = pd.Timestamp(daten["stichtag"])
    bis = pd.Timestamp(planungsdatum)

    nutzbar = nutzbarer_bestand(bestand, _fuellmenge_je_artikel(positionen) if volle_kisten else None)
    fenster = positionen[positionen["Ladedatum"] <= bis]
    rueckstand, planbar = bestand_logik.teile_nach_bestand(fenster, nutzbar)

    gruppen = _gruppiere(planbar)
    if volle_kisten and not gruppen.empty:
        gruppen, zusatz = _runde_auf_volle_kisten(gruppen, nutzbar)
        if not zusatz.empty:
            info = planbar.drop_duplicates(["Ziel", "Norm-Nr"]).set_index(["Ziel", "Norm-Nr"])
            extra = info.loc[list(zip(zusatz["Abladestelle"], zusatz["Norm-Nr"]))].reset_index()
            extra["Offene Menge"] = zusatz["Offene Menge"].to_numpy()
            extra["Ladedatum"] = zusatz["Ladedatum"].to_numpy()
            rueckstand = pd.concat([rueckstand, extra], ignore_index=True)
    almanca, dhl = _teile_palette_dhl(gruppen, min_kisten)
    aus_bedarf = daten.get("bestand_aus_bedarf")
    aus_bedarf = set(aus_bedarf["Norm-Nr"]) if aus_bedarf is not None and not aus_bedarf.empty else set()
    for t in (almanca, dhl):
        t["Bestandshinweis"] = [HINWEIS_BESTAND_AUS_BEDARF if int(n) in aus_bedarf else None for n in t["Norm-Nr"]]
    rueck = _rueckstaende(rueckstand, zugang, bis)
    almanca, dhl, rueck = (kunden_spalten(t, vorlage) for t in (almanca, dhl, rueck))

    teilmengen = set(zip(planbar["Ziel"], planbar["Norm-Nr"])) & set(zip(rueckstand["Ziel"], rueckstand["Norm-Nr"]))
    alt = planbar[planbar["Ladedatum"] < stichtag]
    seit = alt.groupby(["Ziel", "Norm-Nr"])["Ladedatum"].min().to_dict() if not alt.empty else {}
    mgbekleyen = artikel_nur_mgbekleyen(bestand)

    wb = openpyxl.load_workbook(vorlage.pfad)
    korrekturen = repariere_vorlage(wb)
    if ZUGAENGE_BLATT in wb.sheetnames:
        del wb[ZUGAENGE_BLATT]
        korrekturen.append(f"Blatt „{ZUGAENGE_BLATT}“ (Portale mit Passwort) bleibt nur in der Vorlage, "
                           "nicht in der Planungsdatei")
    for blatt in PLANUNGSBLAETTER:
        _zusatz_koepfe(wb[blatt])
    gemeinsam = dict(teilmengen=teilmengen, seit=seit, mgbekleyen=mgbekleyen, volle_kisten=volle_kisten)
    _schreibe_planung(wb["Almanca"], almanca, dhl=False, **gemeinsam)
    _schreibe_planung(wb["DHL UPS"], dhl, dhl=True, **gemeinsam)
    mit_zugang = _schreibe_rueckstaende(wb["Rückstände"], rueck)
    for blatt in ("Almanca", "DHL UPS"):
        pe._status_checkboxen_und_farben(wb[blatt])
    wb["Almanca"]["M2"] = f"{bis:%d.%m.} {titel}"

    puffer = io.BytesIO()
    wb.save(puffer)
    inhalt = pe._stelle_checkboxen_wieder_her(puffer.getvalue(), vorlage=vorlage.pfad)

    alle = pd.concat([almanca, dhl], ignore_index=True)
    kennzahlen = {
        "zeilen_almanca": len(almanca), "zeilen_dhl": len(dhl),
        "ziele_almanca": almanca["Ziel"].nunique() if not almanca.empty else 0,
        "ziele_dhl": dhl["Ziel"].nunique() if not dhl.empty else 0,
        "kisten_almanca": _kisten_zaehlen(almanca["Kisten"]) if not almanca.empty else 0,
        "kisten_dhl": _kisten_zaehlen(dhl["Kisten"]) if not dhl.empty else 0,
        "rueckstand_zeilen": len(rueck), "rueckstand_artikel": rueck["Norm-Nr"].nunique() if not rueck.empty else 0,
        "rueckstand_mit_zugang": mit_zugang,
        "erwartet_zeilen": int((rueck["Eintreffend bis Planung"] > 0).sum()) if not rueck.empty else 0,
        "rueckstand_eingeplant": sum(1 for k in zip(alle["Ziel"], alle["Norm-Nr"]) if k in seit) if not alle.empty else 0,
        "teilkisten": int((alle["Teilkiste"] > 0).sum()) if not alle.empty else 0,
        "ohne_fuellmenge": int(alle["Kisten"].isna().sum()) if not alle.empty else 0,
        "ersatz_lagerort": int(alle["Lagerort Ersatz"].astype(bool).sum()) if not alle.empty else 0,
    }
    return Planungsergebnis(inhalt, kennzahlen, almanca, dhl, rueck, korrekturen)


# --- Artikel pruefen --------------------------------------------------------------

def artikel_diagnose(daten: dict, planungsdatum, norm_nr: int) -> dict:
    """Erklaert mit denselben Regeln wie die Planung, warum ein Artikel (nicht)
    eingeplant wird. Rueckgabe {"meldungen", "positionen", "bestand"}."""
    meldungen = []
    bis = pd.Timestamp(planungsdatum)
    p = daten["positionen"]
    alle = p[(p["Norm-Nr"] == norm_nr) & (p["Offene Menge"] > 0)]
    if alle.empty:
        return {"meldungen": ["❌ Kein offener Bedarf für diesen Artikel im Bedarfsexport."],
                "positionen": pd.DataFrame(), "bestand": pd.DataFrame()}
    fenster = alle[alle["Ladedatum"] <= bis]
    if fenster.empty:
        meldungen.append(f"❌ Erste offene Position erst am {alle['Ladedatum'].min():%d.%m.%Y} – nach dem "
                         f"Planungsdatum {bis:%d.%m.%Y}.")
    else:
        meldungen.append(f"Offener Bedarf bis {bis:%d.%m.%Y}: {_stk(fenster['Offene Menge'].sum())} Stk in "
                         f"{len(fenster)} Position(en), {fenster['Firma'].nunique()} Firma/Firmen.")

    b = _bestand_artikel(daten.get("bestand_je_charge"))
    b = b[b["Norm-Nr"] == norm_nr]
    zeilen = []
    for (charge, lagerort, art), menge in b.groupby(["Charge", "Lagerort", "Bestandsart"], dropna=False)["Menge"].sum().items():
        if art not in config.BESTAND_VERFUEGBAR:
            grund = f"zählt nicht (Bestandsart {art or '–'})"
        elif lagerort in bestand_logik.AUSGESCHLOSSENE_LAGERORTE:
            grund = f"zählt nicht (Lagerort {lagerort}, schon für Versand bereitgestellt)"
        else:
            grund = "zählt"
        zeilen.append({"Charge": charge, "Lagerort": lagerort, "Bestandsart": art, "Menge": menge, "Bewertung": grund})
    bestand = pd.DataFrame(zeilen)
    nutzbar = nutzbarer_bestand(daten.get("bestand_je_charge")).get(norm_nr, 0)
    if bestand.empty:
        meldungen.append("❌ Artikel kommt im Bestandsexport gar nicht vor.")
    meldungen.append(f"➡️ Freier Bestand für die Planung: {_stk(nutzbar)} Stk (F1/F2, ohne OUT1).")

    tabelle = pd.DataFrame()
    if not fenster.empty:
        rueck, planbar = bestand_logik.teile_nach_bestand(p[p["Ladedatum"] <= bis], nutzbarer_bestand(daten.get("bestand_je_charge")))
        tabelle = fenster[["Firma", "Lagerort (Planung)", "Ladedatum", "Offene Menge"]].copy()
        tabelle["aus Bestand gedeckt"] = planbar["Offene Menge"].reindex(tabelle.index).fillna(0)
        tabelle["Rückstand"] = rueck["Offene Menge"].reindex(tabelle.index).fillna(0)
        tabelle = tabelle.sort_values("Ladedatum")
        gedeckt = tabelle["aus Bestand gedeckt"].sum()
        if gedeckt <= 0:
            meldungen.append("❌ Nichts davon ist durch Bestand gedeckt – steht im Blatt „Rückstände“.")
        elif gedeckt < tabelle["Offene Menge"].sum():
            meldungen.append(f"⚠️ Bestand reicht für {_stk(gedeckt)} von {_stk(tabelle['Offene Menge'].sum())} Stk – "
                             "verteilt nach Ladedatum (älteste zuerst, über alle Firmen).")
        else:
            meldungen.append("✅ Komplett durch Bestand gedeckt – wird eingeplant.")
    z = daten.get("zugang")
    if z is not None and not z.empty:
        zg = z[z["Norm-Nr"] == norm_nr].sort_values("Ankunft gerechnet")
        if not zg.empty:
            meldungen.append("Nächster Zugang: " + pe._formatiere_zugang_info(zg.iloc[0].to_dict())
                             + " – zählt erst nach Eintreffen als Bestand.")
    return {"meldungen": meldungen, "positionen": tabelle, "bestand": bestand}


# --- Datenpruefung: bleiben Felder leer? ------------------------------------------

@dataclass
class Befund:
    stufe: str          # "fehler" | "warnung" | "info"
    titel: str
    loesung: str
    details: pd.DataFrame = field(default_factory=pd.DataFrame)

    @property
    def anzahl(self) -> int:
        return len(self.details)


def fehlende_paletten_stammdaten(daten: dict, vorlage: Vorlagendaten, min_kisten: int = MINDEST_KISTEN_FUER_PALETTE) -> pd.DataFrame:
    """Ziel+Artikel mit mind. min_kisten Kisten offenem Bedarf, fuer die in
    "Stammdaten" keine Palette steht -> in der Planung zeigen die Formeln in N
    (Paletten) und R (KLT Art) "PRÜFEN". Spalten wie im Blatt "Stammdaten",
    damit die Liste ergaenzt und dort eingefuegt werden kann."""
    p = daten["positionen"]
    g = _gruppiere(p[p["Offene Menge"] > 0])
    zeilen = []
    for _, z in g.iterrows():
        kisten = _kisten(z["Menge"], z["Füllmenge"])
        if kisten is None or kisten < min_kisten:
            continue
        if (_schluessel(z["Lagerort"]), int(z["Norm-Nr"])) in vorlage.palette_bekannt:
            continue
        zeilen.append({
            "Werk": z["Werk"], "Abladestelle": z["Firma"], "Lagerort": z["Lagerort"],
            "Lagerort SAP": z["Warenempfänger"], "VW NR.": z["Teile-Nr"], "Norm NR.": int(z["Norm-Nr"]),
            "Artikel": _zahl(z["Gewicht/Stk"]), "Füllmenge": _zahl(z["Füllmenge"]),
            "Anzahl Pro Lage": None, "Anzahl ": None, "Paletten": None, "KLT Art": None,
            "Kisten offen": kisten,
        })
    return pd.DataFrame(zeilen)


def pruefe_daten(daten: dict, vorlage: Vorlagendaten | None, min_kisten: int = MINDEST_KISTEN_FUER_PALETTE) -> list[Befund]:
    """Welche Felder blieben in der Planung leer / zeigten "PRÜFEN" - und wie
    man es loest. Reihenfolge: Fehler, Warnungen, Infos."""
    befunde: list[Befund] = []
    p = daten["positionen"]
    offen = p[p["Offene Menge"] > 0]
    sicht = ["Firma", "Warenempfänger", "Empfänger", "Abladestelle", "Werk", "Norm-Nr", "Teile-Nr", "Ladedatum",
             "Offene Menge"]

    def tab(df, spalten=None):
        spalten = [s for s in (spalten or sicht) if s in df.columns]
        return df[spalten].drop_duplicates().reset_index(drop=True)

    if vorlage is None:
        befunde.append(Befund("fehler", "Keine Planungsvorlage geladen",
                              "Vorlage (Excel mit den Blättern Almanca, DHL UPS, Rückstände) zusammen mit den "
                              "3 SAP-Listen hochladen. Sie wird gemerkt und beim nächsten Mal automatisch verwendet."))
    elif vorlage.probleme:
        befunde.append(Befund("fehler", "Vorlage kann nicht verwendet werden",
                              "Blattnamen und die Spaltenköpfe in Zeile 4 der Eingabeblätter wiederherstellen.",
                              pd.DataFrame({"Problem": vorlage.probleme})))

    ohne_fm = offen[offen["Füllmenge"].isna()]
    if not ohne_fm.empty:
        befunde.append(Befund(
            "warnung", "Füllmenge unbekannt → Kisten (Packeinheiten) bleiben leer",
            "In SAP die Verpackungsvorschrift pflegen (Spalte „Kutu“ im Bedarfsexport) oder in der Vorlage im "
            "Blatt „Almanca Hilfsdaten“ (Spalte C Norm-Nr, D Kutu Ici) eintragen – nur EIN Wert je Artikel.",
            tab(ohne_fm)))
    sap_fm = pd.to_numeric(offen["Füllmenge SAP"], errors="coerce")
    abweichend = offen[(offen["Füllmenge Quelle"] == "Stammdaten") & (sap_fm > 0) & (sap_fm != offen["Füllmenge"])]
    if not abweichend.empty:
        befunde.append(Befund(
            "info", "Füllmenge aus den Stammdaten weicht von SAP (Kutu) ab",
            "Die Planung rechnet mit der Füllmenge aus dem Blatt „Stammdaten“ (Spalte J) – dort steht, was laut "
            "alten Planungen wirklich in eine Kiste kommt (oft 2 SAP-Kutu je KLT). Stimmt doch SAP, die Füllmenge in "
            "„Stammdaten“ ändern.",
            tab(abweichend, ["Firma", "Lagerort (Planung)", "Norm-Nr", "Teile-Nr", "Füllmenge", "Füllmenge SAP"])))
    ohne_gew = offen[offen["Gewicht/Stk"].isna()]
    if not ohne_gew.empty:
        befunde.append(Befund(
            "warnung", "Gewicht je Stück unbekannt → Spalte H und Total Gewicht (T) bleiben leer",
            "Gewicht in SAP pflegen (Spalte „Net ağırlık“) oder in „Almanca Hilfsdaten“ (Spalte F Norm-Nr, "
            "G Malzeme Ağırlığı) eintragen.", tab(ohne_gew)))
    ohne_teile = offen[offen["Teile-Nr"] == ""]
    if not ohne_teile.empty:
        befunde.append(Befund(
            "warnung", "Teile-Nummer des Kunden fehlt → Spalte F bleibt leer",
            "In SAP die Kundenmaterialnummer (Müşteri malzemesi) pflegen oder in „Almanca Hilfsdaten“ "
            "(Spalte A Norm-Nr, B Malzeme Kodu) eintragen.", tab(ohne_teile)))

    b = _bestand_artikel(daten.get("bestand_je_charge"))
    nicht_im_bestand = offen[~offen["Norm-Nr"].isin(set(b["Norm-Nr"]))]
    if not nicht_im_bestand.empty:
        je_artikel = nicht_im_bestand.groupby("Norm-Nr", as_index=False).agg(
            **{"Teile-Nr": ("Teile-Nr", "first"), "Kurztext": ("Kurztext", "first"),
               "Firmen": ("Firma", lambda s: ", ".join(sorted(set(s)))), "Offene Menge": ("Offene Menge", "sum"),
               "Ladedatum": ("Ladedatum", "min")})
        befunde.append(Befund(
            "warnung", "Artikel mit Bedarf, die im Bestandsexport gar nicht vorkommen",
            "Prüfen, ob der Bestandsexport vollständig ist (gleiche Lagernummer/Filter wie der Bedarf). "
            "Ohne Bestand landen diese Positionen im Blatt „Rückstände“.", je_artikel))

    aus_bedarf = daten.get("bestand_aus_bedarf")
    if aus_bedarf is not None and not aus_bedarf.empty:
        details = aus_bedarf.rename(columns={"Menge": "Bestand laut Bedarfsliste"}).copy()
        details["Offene Menge"] = details["Norm-Nr"].map(offen.groupby("Norm-Nr")["Offene Menge"].sum()).fillna(0)
        details["Firmen"] = details["Norm-Nr"].map(offen.groupby("Norm-Nr")["Firma"].agg(lambda s: ", ".join(sorted(set(s)))))
        befunde.append(Befund(
            "warnung", "Bestand nur aus der Bedarfsliste – Artikel fehlt im Bestandsexport",
            "Diese Artikel stehen nicht im EWM-Bestandsexport, laut Bedarfsexport (Spalte „Toplam Stok“) ist aber "
            "Ware da. Die Planung rechnet mit diesem Bestand und markiert die Zeilen in Z. Lagerplatz/Charge im "
            "EWM prüfen (darin kann auch schon bereitgestellte Ware aus OUT1 enthalten sein) und den "
            "Bestandsexport beim nächsten Mal ohne Artikel- oder Lagerfilter ziehen.", details))

    ersatz = offen[offen["Lagerort Ersatz"] != ""]
    if not ersatz.empty:
        details = tab(ersatz, ["Firma", "Warenempfänger", "Empfänger", "Werk (Planung)", "Lagerort (Planung)",
                               "Lagerort Ersatz"])
        befunde.append(Befund(
            "info", "Keine Abladestelle (Teslimat yeri) in SAP → Ersatz in Spalte C „Lagerort“",
            "Die App trägt automatisch das Werk bzw. die Warenempfänger-Nr. ein und vermerkt es in Spalte Z; "
            "Werk, Firma und Warenempfänger stehen trotzdem in A, B und D. Dauerhaft: Abladestelle in SAP pflegen.",
            details))
    ohne_werk = offen[offen["Werk (Planung)"] == ""]
    if not ohne_werk.empty:
        befunde.append(Befund(
            "info", "Kein Werk bekannt → Spalte A zeigt „–“",
            "Weder SAP (Muhatap tanımı) noch die Blätter „Werke“ / „Tabelle1“ (Arama dizilimi) haben einen "
            "eindeutigen Wert. Für die Planung unkritisch (Firma steht in B). Bei Bedarf in „Tabelle1“ den "
            "Kurznamen (Arama dizilimi) oder im Blatt „Werke“ (A Abladestelle, B Firma, C Werk) ergänzen.",
            tab(ohne_werk, ["Firma", "2er-Nr", "Warenempfänger", "Abladestelle", "Lagerort (Planung)"])))

    if vorlage is not None and not vorlage.probleme:
        fehlend = fehlende_paletten_stammdaten(daten, vorlage, min_kisten)
        if not fehlend.empty:
            befunde.append(Befund(
                "info", "Keine Paletten-Stammdaten → in Excel steht in N (Paletten) und R (KLT Art) „PRÜFEN“",
                "Nur bei Zeilen ab 5 Kisten. Liste unten herunterladen, Anzahl Pro Lage / Anzahl / Paletten / "
                "KLT Art ergänzen und in der Vorlage im Blatt „Stammdaten“ unter „Weitere Artikel die fehlen "
                "hier einfügen“ einfügen – dann rechnen die Formeln die Paletten selbst.", fehlend))
        konflikte = vorlage.konflikte.get("Füllmenge", {})
        betroffen = sorted(set(offen["Norm-Nr"]) & set(konflikte))
        if betroffen:
            befunde.append(Befund(
                "info", "Mehrere Füllmengen je Artikel in „Almanca Hilfsdaten“ → dort tippt Excel „PRÜFEN“",
                "Die Planung nimmt die Füllmenge je Kunde aus SAP und ist davon nicht betroffen. Nur wenn du "
                "Zeilen von Hand einträgst, zeigt die Formel „PRÜFEN“ – je Artikel nur einen Wert stehen lassen "
                "oder die Füllmenge in J von Hand eintragen.",
                pd.DataFrame({"Norm-Nr": betroffen,
                              "Werte in der Vorlage": [", ".join(_stk(w) for w in konflikte[n]) for n in betroffen]})))
        nicht_in_liste = offen[~offen["2er-Nr"].map(_artikelnr).isin(set(vorlage.kunden))] if vorlage.kunden else offen.iloc[0:0]
        if not nicht_in_liste.empty:
            befunde.append(Befund(
                "info", "Firmen fehlen in der Kundenliste (Blatt „Tabelle1“)",
                "Nur Info (Frequenz/Auftragsart in der Übersicht). Bei Bedarf in „Tabelle1“ ergänzen.",
                tab(nicht_in_liste, ["2er-Nr", "Firma"])))

    if daten.get("bestand_summenzeilen"):
        befunde.append(Befund(
            "info", f"Bestandsexport enthält {daten['bestand_summenzeilen']} SAP-Summenzeilen",
            "Werden automatisch ignoriert (Zeilen ohne Lagerplatz, Artikel wie „Norm-Nr (16)“). Nichts zu tun."))

    stichtag = daten["stichtag"]
    veraltet = [f"{label}: {datum:%d.%m.%Y} ({name})" for label, datum, name in daten.get("datenstand", [])
                if (stichtag - datum).days >= config.QUELLE_VERALTET_TAGE]
    if veraltet:
        befunde.append(Befund("warnung", "Veraltete Daten (älter als der Bedarfsexport)",
                              "Alle 3 SAP-Listen am selben Tag ziehen.", pd.DataFrame({"Quelle": veraltet})))

    reihenfolge = {"fehler": 0, "warnung": 1, "info": 2}
    return sorted(befunde, key=lambda b: reihenfolge[b.stufe])


def excel_bytes(tabellen: dict) -> bytes:
    """{Blattname: DataFrame} -> xlsx-Bytes (fuer Download-Listen)."""
    puffer = io.BytesIO()
    with pd.ExcelWriter(puffer, engine="openpyxl") as writer:
        for name, df in tabellen.items():
            df.to_excel(writer, sheet_name=name[:31], index=False)
    return puffer.getvalue()
