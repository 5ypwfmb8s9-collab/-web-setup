"""Scania - Planung aus den WebStars-Abrufen (Scheduled Booking), ohne Oberflaeche.

Scania bucht die Abholung im Portal WebStars je PRU (Werk/Abladestelle, z. B.
APL, CHL, BL1) mit Teile-Nr. (Scania-Nummer) und Menge. Geplant wird GENAU
diese gebuchte Menge - nicht die ganze offene Menge aus SAP. Rechenweg wie bei
Yan Sanayi (yansanayi_logic, dieselben Regeln und dieselbe Planungsvorlage):

1. Abrufe einlesen (parse_abrufe): Text aus WebStars kopieren ("PRU: APL - ..."
   ueber den Zeilen "<Teile-Nr> <Ordered> <Booked> ...") oder einfache Liste
   "PRU Teile-Nr Menge" (Leerzeichen, Tab oder Semikolon).
2. Zuordnung (ordne_zu): je Abruf die Bedarfszeile aus SAP mit derselben PRU
   (Muhatap tanımı) und Kundenmaterial (Müşteri malzemesi) -> Norm-Nr,
   Warenempfaenger, Fuellmenge, Gewicht ... Die aelteste offene Zeile gibt das
   Ladedatum (Rueckstand zuerst). Nicht gefundene Teile-Nr. kommen in eine
   Liste, mit Vorschlag (aehnliche Nummer an derselben PRU).
3. Spalte C "Lagerort" = PRU (wie in den Scania-Stammdaten der Vorlage).
4. Bestand: freier Bestand (F1/F2 ohne OUT1) je Artikel, aelteste Abrufe
   zuerst. Ein Rest unter einer vollen Kiste wird nicht verschickt (bleibt
   Rueckstand) - z. B. 10 Stk bei 90 Stk/Kiste.
5. Planungsdatei mit yansanayi_logic.erstelle_planung: alles in Almanca
   (Scania holt alles selbst ab, es gibt kein DHL UPS - auch eine PRU mit
   nur 1-2 Kisten faehrt mit), Rueckstaende mit NRI.

Mit den echten Abrufen vom 09.12. und 14.12.2026 geprueft.
"""
from __future__ import annotations

import difflib
import re
from dataclasses import dataclass, field

import pandas as pd

import yansanayi_logic as ys

PRU_MUSTER = re.compile(r"PRU:\s*([A-Za-z0-9]+)")
ABHOL_MUSTER = re.compile(r"Pick\s*up\s*date:\s*(\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4})", re.IGNORECASE)
# "<Teile-Nr> <Ordered> [<Booked>] ..." - Teile-Nr. 5-9 Ziffern, Mengen mit/ohne Tausenderpunkt
_ZAHL = r"\d{1,3}(?:[.,]\d{3})+|\d+"
ZEILE_WEBSTARS = re.compile(rf"^\s*(\d{{5,9}})\s+({_ZAHL})(?:\s+({_ZAHL}))?(?:\s|$)")
# einfache Liste: "<PRU> <Teile-Nr> <Menge>"
ZEILE_LISTE = re.compile(rf"^\s*([A-Za-z][A-Za-z0-9]{{1,5}})[\s;,|]+(\d{{5,9}})[\s;,|]+({_ZAHL})\s*$")

ABRUF_SPALTEN = ["PRU", "Teile-Nr", "Menge", "Abholdatum"]


def _menge(text: str) -> float:
    return float(re.sub(r"[.,]", "", text))


def _teil(wert) -> str:
    """Teile-Nr. als Text ohne Leer-/Sonderzeichen (aus Excel kommen oft
    geschuetzte Leerzeichen mit)."""
    return re.sub(r"\s+", "", ys._text(wert).replace("\xa0", ""))


def parse_abrufe(text: str) -> tuple[pd.DataFrame, list[str]]:
    """Abrufe aus kopiertem WebStars-Text oder einer einfachen Liste.
    Rueckgabe (DataFrame PRU/Teile-Nr/Menge/Abholdatum, Hinweise).

    Bei WebStars-Zeilen zaehlt "Booked" (dritte Zahl), sonst "Ordered"."""
    zeilen, hinweise = [], []
    pru, abholdatum = None, None
    for nr, zeile in enumerate((text or "").splitlines(), start=1):
        zeile = zeile.replace("\xa0", " ")
        if (m := PRU_MUSTER.search(zeile)):
            pru = m.group(1).upper()
        if (m := ABHOL_MUSTER.search(zeile)):
            abholdatum = pd.to_datetime(m.group(1), dayfirst="." in m.group(1))
        if (m := ZEILE_LISTE.match(zeile)):
            zeilen.append({"PRU": m.group(1).upper(), "Teile-Nr": m.group(2), "Menge": _menge(m.group(3)),
                           "Abholdatum": abholdatum})
            continue
        if (m := ZEILE_WEBSTARS.match(zeile)):
            if pru is None:
                hinweise.append(f"Zeile {nr}: Teile-Nr. {m.group(1)} ohne PRU davor – übersprungen")
                continue
            menge = m.group(3) or m.group(2)
            zeilen.append({"PRU": pru, "Teile-Nr": m.group(1), "Menge": _menge(menge),
                           "Abholdatum": abholdatum})
    df = pd.DataFrame(zeilen, columns=ABRUF_SPALTEN)
    if not df.empty:
        doppelt = df[df.duplicated(["PRU", "Teile-Nr"], keep=False)]
        if not doppelt.empty:
            hinweise.append("Doppelt gebucht (Mengen werden addiert): "
                            + ", ".join(sorted({f"{p} {t}" for p, t in zip(doppelt["PRU"], doppelt["Teile-Nr"])})))
            df = df.groupby(["PRU", "Teile-Nr"], as_index=False, sort=False).agg(
                Menge=("Menge", "sum"), Abholdatum=("Abholdatum", "first"))[ABRUF_SPALTEN]
    return df, hinweise


@dataclass
class Zuordnung:
    positionen: pd.DataFrame                 # zugeordnete Abrufe als Planungspositionen
    tabelle: pd.DataFrame                    # alle Abrufe mit Norm-Nr / Status (Anzeige)
    nicht_gefunden: pd.DataFrame = field(default_factory=pd.DataFrame)


def ordne_zu(daten: dict, abrufe: pd.DataFrame, vorlage) -> Zuordnung:
    """Abrufe -> Planungspositionen (Spalten wie daten["positionen"])."""
    p = daten["positionen"]
    pru = p["Werk"].map(ys._text).str.upper()
    teil = p["Kundenmaterial"].map(_teil)
    roh = list(p.columns[:p.columns.get_loc("Firma SAP")])

    zeilen, anzeige, fehlt = [], [], []
    for _, a in abrufe.iterrows():
        a_pru, a_teil, menge = ys._text(a["PRU"]).upper(), _teil(a["Teile-Nr"]), float(a["Menge"])
        treffer = p[(pru == a_pru) & (teil == a_teil)].sort_values("Ladedatum")
        if treffer.empty:
            kandidaten = sorted(set(teil[pru == a_pru]))
            vorschlag = difflib.get_close_matches(a_teil, kandidaten, n=1, cutoff=0.8)
            anderswo = sorted(set(pru[teil == a_teil]) - {""})
            grund = "Teile-Nr. an dieser PRU nicht im Bedarf"
            if anderswo:
                grund += f" (gibt es bei {', '.join(anderswo)})"
            fehlt.append({"PRU": a_pru, "Teile-Nr": a_teil, "Menge": menge, "Grund": grund,
                          "Vorschlag": vorschlag[0] if vorschlag else ""})
            anzeige.append({"PRU": a_pru, "Teile-Nr": a_teil, "Menge": menge, "Norm-Nr": None,
                            "Offen in SAP": None, "Ältestes Ladedatum": None, "Status": "❌ nicht gefunden"})
            continue
        z = treffer.iloc[0][roh].copy()
        z["Offene Menge"] = menge
        z["Abladestelle SAP"] = z["Abladestelle"]
        z["Abladestelle"] = z["Werk"]          # Spalte C = PRU wie in den Scania-Stammdaten
        zeilen.append(z)
        offen = float(treffer["Offene Menge"].sum())
        norm = set(treffer["Norm-Nr"])
        status = "✅" if len(norm) == 1 else "⚠️ mehrere Norm-Nr – erste genommen"
        if menge > offen:
            status = f"⚠️ gebucht mehr als offen in SAP ({ys._stk(offen)})"
        anzeige.append({"PRU": a_pru, "Teile-Nr": a_teil, "Menge": menge, "Norm-Nr": int(treffer.iloc[0]["Norm-Nr"]),
                        "Offen in SAP": offen, "Ältestes Ladedatum": treffer["Ladedatum"].min(), "Status": status})

    if zeilen:
        neu = pd.DataFrame(zeilen).reset_index(drop=True)
        neu = ys.ergaenze_positionen(neu[roh + ["Abladestelle SAP"]], vorlage)
        neu = neu.sort_values(["Ladedatum", "Werk"]).reset_index(drop=True)
        # nur die gebuchten Abrufe zaehlen (nicht der ganze SAP-Bedarf)
        neu["Kum. Bedarf Artikel"] = neu.groupby("Norm-Nr")["Offene Menge"].cumsum()
    else:
        neu = p.iloc[0:0].copy()
    return Zuordnung(neu, pd.DataFrame(anzeige), pd.DataFrame(fehlt))


def bestand_ohne_reste(daten: dict, positionen: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """Freier Bestand unter einer vollen Kiste (kleinste Fuellmenge des
    Artikels in den Abrufen) wird nicht verplant. Rueckgabe (Bestand je
    Charge ohne diese Artikel, {Norm-Nr: Restmenge})."""
    b = daten["bestand_je_charge"]
    frei = ys.nutzbarer_bestand(b)
    min_f = positionen.dropna(subset=["Füllmenge"]).groupby("Norm-Nr")["Füllmenge"].min()
    reste = {int(n): frei[int(n)] for n, f in min_f.items() if 0 < frei.get(int(n), 0) < f}
    if not reste:
        return b, {}
    return b[~b["Norm-Nr"].map(ys._artikelnr).isin(set(reste))], reste


@dataclass
class ScaniaPlanung:
    ergebnis: ys.Planungsergebnis
    zuordnung: Zuordnung
    reste: dict
    befunde: list


def erstelle_planung(daten: dict, vorlage, abrufe: pd.DataFrame, abholdatum) -> ScaniaPlanung:
    """Planungsdatei fuer die gebuchten Scania-Abrufe (Regeln im Modul-Docstring)."""
    zuordnung = ordne_zu(daten, abrufe, vorlage)
    if zuordnung.positionen.empty:
        raise ValueError("Keiner der Abrufe wurde im Bedarfsexport gefunden.")
    plan_daten = dict(daten)
    plan_daten["positionen"] = zuordnung.positionen
    plan_daten["bestand_je_charge"], reste = bestand_ohne_reste(daten, zuordnung.positionen)
    # min_kisten=0: jede PRU nach Almanca, nie DHL UPS (Scania holt alles ab)
    ergebnis = ys.erstelle_planung(plan_daten, vorlage, pd.Timestamp(abholdatum), titel="Scania",
                                   min_kisten=0)
    # Datenpruefung mit dem vollen Bestand (die Reste unter einer Kiste sind
    # vorhanden, nur nicht verplant - stehen in `reste`)
    befunde = [b for b in ys.pruefe_daten({**plan_daten, "bestand_je_charge": daten["bestand_je_charge"]}, vorlage)
               if not b.titel.startswith("Firmen fehlen in der Kundenliste")]
    return ScaniaPlanung(ergebnis, zuordnung, reste, befunde)
