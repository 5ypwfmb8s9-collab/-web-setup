"""Oberflaeche fuer den Hauptmenue-Reiter "Dispo Pro X Yansanayi" in DISPO PRO.

Eigener Bereich fuer Yan Sanayi (die vielen kleinen Firmen neben VW):
3 SAP-Listen (Bedarf, Bestand, Zugaenge) + Planungsvorlage hochladen ->
Uebersicht je Firma, Bestand/Auftraege, Planung erstellen, Datenpruefung
(welche Felder blieben leer und wie man es loest). Rechnet mit
yansanayi_logic.py und teilt keine Daten mit den VW-Reitern (eigene
Session-Schluessel "ys_...").
"""
from __future__ import annotations

import tempfile
from pathlib import Path

import pandas as pd
import streamlit as st

import yansanayi_logic as ys

_SUBTAB_CSS = """
<style>
.st-key-ys_subtabs div[role="tablist"] {
    gap: 8px;
    border-bottom: 2px solid rgba(139,92,246,0.25);
    margin-bottom: 6px;
}
.st-key-ys_subtabs div[data-testid="stTab"] {
    padding: 14px 24px !important;
    border-radius: 10px 10px 0 0;
}
.st-key-ys_subtabs div[data-testid="stTab"] p {
    font-size: 1.1rem !important;
    font-weight: 600 !important;
}
.st-key-ys_subtabs div[data-testid="stTab"][data-selected="true"] {
    background: rgba(139,92,246,0.15);
}
</style>
"""

_STUFE_ICON = {"fehler": "❌", "warnung": "⚠️", "info": "ℹ️"}
_MENGE = st.column_config.NumberColumn(format="localized")
_DATUM = st.column_config.DateColumn(format="DD.MM.YYYY")


def _hoehe(anzahl: int, maximal: int = 560) -> int:
    return min(35 * max(anzahl, 1) + 40, maximal)


def _stk(wert) -> str:
    return f"{float(wert):,.0f}".replace(",", ".")


def _tabelle(df: pd.DataFrame, key: str, mengen=(), daten=(), maximal: int = 560) -> None:
    konfig = {s: _MENGE for s in mengen if s in df.columns}
    konfig.update({s: _DATUM for s in daten if s in df.columns})
    st.dataframe(df, hide_index=True, use_container_width=True, height=_hoehe(len(df), maximal),
                 column_config=konfig, key=key)


def _suche(df: pd.DataFrame, spalten: list, key: str, label: str) -> pd.DataFrame:
    text = st.text_input(label, key=key).strip()
    if not text:
        return df
    treffer = pd.Series(False, index=df.index)
    for s in spalten:
        if s in df.columns:
            treffer |= df[s].astype(str).str.contains(text, case=False, na=False, regex=False)
    return df[treffer]


# --- Daten laden ------------------------------------------------------------------

def _lade(dateien, merken: bool) -> None:
    ordner = Path(tempfile.mkdtemp(prefix="ys_upload_"))
    for datei in dateien:
        (ordner / Path(datei.name).name).write_bytes(datei.getvalue())
    funde = ys.finde_dateien(ordner)
    st.session_state["ys_ordner"] = str(ordner)
    st.session_state["ys_erkannt"] = {typ: Path(p).name for typ, (p, _d) in funde.items()}

    vorlage_pfad, vorlage_name = None, ""
    if "vorlage" in funde:
        vorlage_pfad = funde["vorlage"][0]
        vorlage_name = vorlage_pfad.name
        if merken and not ys.pruefe_vorlage(vorlage_pfad):
            ys.merke_vorlage(vorlage_pfad, vorlage_name)
    else:
        gemerkt = ys.gemerkte_vorlage()
        if gemerkt:
            vorlage_pfad, info = gemerkt
            vorlage_name = f"{info.get('name')} (gemerkt)"
    vorlage = ys.lade_vorlage(vorlage_pfad) if vorlage_pfad else None
    st.session_state["ys_vorlage"] = vorlage
    st.session_state["ys_vorlage_name"] = vorlage_name
    st.session_state.pop("ys_planung", None)
    st.session_state["ys_daten"] = ys.lade_und_berechne(funde, vorlage)


def _render_datenquelle() -> None:
    daten = st.session_state.get("ys_daten")
    gemerkt = ys.gemerkte_vorlage()
    with st.expander("📂 Daten laden: 3 SAP-Listen + Planungsvorlage", expanded=not daten):
        st.caption(
            "Alle Dateien auf einmal hierher ziehen: Bedarf (Lieferplan-Einteilungen), Bestand (EWM), "
            "Zugänge (ZMM1000) und die Yan-Sanayi-Planungsvorlage. Die Dateien werden an ihren Spalten "
            "erkannt, der Dateiname ist egal. Die Vorlage wird auf diesem Rechner gemerkt – beim nächsten "
            "Mal reichen die 3 SAP-Listen."
        )
        hochgeladen = st.file_uploader(
            "SAP-Exporte + Vorlage (.xlsx)", type=["xlsx"], accept_multiple_files=True, key="ys_upload",
        )
        merken = st.checkbox("Hochgeladene Vorlage merken", value=True, key="ys_vorlage_merken")
        if gemerkt:
            pfad, info = gemerkt
            spalte_text, spalte_knopf = st.columns([4, 1])
            wann = f", gemerkt am {info['gemerkt_am']}" if info.get("gemerkt_am") else ""
            herkunft = "fest im Programm" if info.get("quelle") == "repository" else "auf diesem Rechner"
            spalte_text.caption(f"Gemerkte Vorlage ({herkunft}): {info.get('name')}{wann}")
            if info.get("quelle") != "repository" and spalte_knopf.button("Vergessen", key="ys_vorlage_vergessen"):
                ys.vergiss_vorlage()
                st.rerun()
        aktualisieren = st.button("🔄 Aktualisieren", key="ys_aktualisieren")

    if not hochgeladen:
        if not daten:
            st.info("Bitte die 3 SAP-Listen (und beim ersten Mal die Vorlage) hochladen.")
        return
    signatur = tuple(sorted((d.name, d.size) for d in hochgeladen))
    if st.session_state.get("ys_signatur") == signatur and not aktualisieren:
        if st.session_state.get("ys_fehler"):
            _zeige_fehler()
        return
    with st.spinner("SAP-Listen und Vorlage werden eingelesen ..."):
        try:
            _lade(hochgeladen, merken)
        except (ValueError, KeyError, FileNotFoundError) as fehler:
            st.session_state.pop("ys_daten", None)
            st.session_state["ys_signatur"] = signatur
            st.session_state["ys_fehler"] = f"Fehler beim Einlesen: {fehler}"
            _zeige_fehler()
            return
    st.session_state["ys_signatur"] = signatur
    st.session_state.pop("ys_fehler", None)
    st.rerun()


def _zeige_fehler() -> None:
    st.error(st.session_state["ys_fehler"])
    erkannt = st.session_state.get("ys_erkannt")
    if erkannt:
        st.caption("Erkannt: " + ", ".join(f"{t} = {n}" for t, n in erkannt.items()))


def _render_datenstand(daten: dict) -> None:
    vorlage_name = st.session_state.get("ys_vorlage_name") or "– keine –"
    teile = [f"Stichtag **{daten['stichtag']:%d.%m.%Y}**"]
    teile += [f"{label.split(' (')[0]}: {datum:%d.%m.%Y}" for label, datum, _ in daten["datenstand"]]
    teile.append(f"Vorlage: {vorlage_name}")
    st.caption(" · ".join(teile))


# --- Reiter -----------------------------------------------------------------------

def _render_uebersicht(daten: dict, vorlage) -> None:
    p = daten["positionen"]
    offen = p[p["Offene Menge"] > 0]
    stichtag = pd.Timestamp(daten["stichtag"])
    deckung = ys.deckung_je_position(daten, bis=stichtag - pd.Timedelta(days=1))
    rueckstand = offen[offen["Ladedatum"] < stichtag]
    bestand = ys.bestand_je_artikel(daten)

    c1, c2, c3, c4, c5 = st.columns(5)
    c1.metric("Firmen", offen["Firma"].nunique())
    c2.metric("Offene Positionen", len(offen))
    c3.metric("Rückstand (Positionen)", len(rueckstand))
    c4.metric("Rückstand jetzt durch Bestand gedeckt", _stk(deckung["Gedeckt durch Bestand"].sum()) + " Stk"
              if not deckung.empty else "0 Stk")
    c5.metric("Artikel ohne freien Bestand", int((bestand["Frei"] <= 0).sum()) if not bestand.empty else 0)

    st.markdown("**Firmen** – sortiert nach Rückstand")
    st.caption(
        "„Jetzt durch Bestand gedeckt“ = was mit dem freien Bestand (F1/F2, ohne OUT1) sofort geliefert "
        "werden könnte, verteilt nach Ladedatum (älteste zuerst, über alle Firmen) – dieselbe Regel wie in "
        "der Planung. Frequenz/Auftragsart aus der Kundenliste der Vorlage (Tabelle1)."
    )
    firmen = ys.firmen_uebersicht(daten, vorlage)
    if firmen.empty:
        st.success("Keine offenen Aufträge.")
        return
    _tabelle(firmen, "ys_firmen_tabelle",
             mengen=["Offen (Stk)", "Rückstand (Stk)", "Jetzt durch Bestand gedeckt (Stk)", "Ohne Bestand (Stk)",
                     "Gewicht offen (kg)"],
             daten=["Nächstes Ladedatum"])


def _render_bestand(daten: dict) -> None:
    st.markdown("**Bestand je Artikel** (nur Artikel mit offenem Bedarf)")
    st.caption(
        "Frei = Bestandsart F1/F2 ohne Lagerort OUT1 (zählt für die Planung). Bereitgestellt = schon an OUT1. "
        "Gesperrt = K2 (zählt nicht). Zugänge laut ZMM1000 zählen erst nach Eintreffen."
    )
    bestand = ys.bestand_je_artikel(daten)
    if bestand.empty:
        st.info("Kein offener Bedarf.")
    else:
        bestand = _suche(bestand, ["Norm-Nr", "Teile-Nr", "Kurztext", "Firmen"], "ys_bestand_suche",
                         "🔍 Suche (Norm-Nr / Teile-Nr / Firma)")
        _tabelle(bestand, "ys_bestand_tabelle",
                 mengen=["Offen gesamt", "Rückstand", "Frei", "Bereitgestellt (OUT1)", "Gesperrt (K2)",
                         "Zugänge unterwegs"])

    st.markdown("**Aufträge** mit Deckung durch den freien Bestand")
    auftraege = ys.deckung_je_position(daten)
    if auftraege.empty:
        return
    firmen = sorted(auftraege["Firma"].unique())
    auswahl = st.multiselect("Firma", firmen, key="ys_auftraege_firma")
    if auswahl:
        auftraege = auftraege[auftraege["Firma"].isin(auswahl)]
    auftraege = _suche(auftraege, ["Norm-Nr", "Teile-Nr", "Lagerort (Planung)", "Kunden-Bestellnr."],
                       "ys_auftraege_suche", "🔍 Suche (Norm-Nr / Teile-Nr / Abladestelle / Bestellnr.)")
    spalten = ["Firma", "Lagerort (Planung)", "Empfänger", "Norm-Nr", "Teile-Nr", "Ladedatum", "Wunschtermin",
               "Offene Menge", "Gedeckt durch Bestand", "Noch offen", "Status", "Kunden-Bestellnr."]
    anzeige = auftraege[spalten].rename(columns={"Lagerort (Planung)": "Abladestelle"})
    _tabelle(anzeige, "ys_auftraege_tabelle", mengen=["Offene Menge", "Gedeckt durch Bestand", "Noch offen"],
             daten=["Ladedatum", "Wunschtermin"])


def _render_artikel_pruefen(daten: dict, planungsdatum) -> None:
    with st.expander("🔎 Artikel prüfen: warum (nicht) eingeplant?"):
        eingabe = st.text_input("Norm-Nr", key="ys_artikel_pruefen").strip()
        if not eingabe:
            return
        if not eingabe.isdigit():
            st.warning("Bitte eine Norm-Nr (nur Ziffern) eingeben.")
            return
        ergebnis = ys.artikel_diagnose(daten, planungsdatum, int(eingabe))
        for meldung in ergebnis["meldungen"]:
            st.markdown(f"- {meldung}")
        if not ergebnis["positionen"].empty:
            _tabelle(ergebnis["positionen"], "ys_diagnose_positionen",
                     mengen=["Offene Menge", "aus Bestand gedeckt", "Rückstand"], daten=["Ladedatum"])
        if not ergebnis["bestand"].empty:
            _tabelle(ergebnis["bestand"], "ys_diagnose_bestand", mengen=["Menge"])


def _vorschau(df: pd.DataFrame, key: str, rueckstand: bool = False) -> None:
    if df.empty:
        st.caption("Keine Zeilen.")
        return
    if rueckstand:
        spalten = ["Norm-Nr", "Teile-Nr", "Firma", "Lagerort", "Menge", "Kisten", "Ladedatum",
                   "Eintreffend bis Planung", "Zugang Info"]
    else:
        spalten = ["Firma", "Lagerort", "Warenempfänger", "Norm-Nr", "Teile-Nr", "Menge", "Füllmenge", "Kisten",
                   "Teilkiste", "Gewicht kg", "Ladedatum", "Kunden-Bestellnr."]
    anzeige = df[[s for s in spalten if s in df.columns]].copy()
    for spalte in ("Teilkiste", "Eintreffend bis Planung"):
        if spalte in anzeige.columns:   # 0 -> leeres Feld statt "0"/"None"
            anzeige[spalte] = anzeige[spalte].map(lambda v: _stk(v) if pd.notna(v) and v > 0 else "")
    _tabelle(anzeige, key, mengen=["Menge", "Füllmenge", "Gewicht kg"], daten=["Ladedatum"], maximal=480)


def _kunden_hinweise(erg) -> pd.DataFrame:
    """Je Ziel der Planung: Kunde, Lagerort, Avis / Abholung, Kunden-Hinweise (Blatt "Kunden-Info")."""
    teile = []
    for blatt, df in (("Palette", erg.almanca), ("DHL UPS", erg.dhl_ups)):
        if df is None or df.empty or "Avis / Abholung" not in df:
            continue
        g = df.groupby("Ziel", sort=False).agg(
            Kunde=("Firma", "first"), Lagerort=("Lagerort", "first"), Warenempfänger=("Warenempfänger", "first"),
            Avis=("Avis / Abholung", "first"), Hinweise=("Kunden-Hinweise", "first"), Zeilen=("Norm-Nr", "size"))
        g.insert(0, "Blatt", blatt)
        teile.append(g.reset_index(drop=True))
    if not teile:
        return pd.DataFrame()
    info = pd.concat(teile, ignore_index=True)
    return info.rename(columns={"Avis": "Avis / Abholung", "Hinweise": "Kunden-Hinweise"})


def _render_kunden_hinweise(erg) -> None:
    info = _kunden_hinweise(erg)
    if info.empty:
        return
    mit = info[(info["Avis / Abholung"] != "") | (info["Kunden-Hinweise"] != "")]
    if mit.empty:
        st.caption("📣 Avis-Infos je Kunde: Blatt „Kunden-Info“ in der Vorlage anlegen (Warenempfänger, Avis, "
                   "Spedition/Portal, Verpackung, Hinweise) – dann stehen sie hier und in Spalte AG/AH der Planung.")
        return
    with st.expander(f"📣 Avis & Kunden-Hinweise – {len(mit)} von {len(info)} Ziel(en) dieser Planung", expanded=True):
        st.caption("Aus dem Blatt „Kunden-Info“ der Vorlage; in der Planungsdatei je Zeile in Spalte AG/AH. "
                   "Portal-Zugänge stehen nur in der Vorlage (Blatt „Zugänge“).")
        _tabelle(info, "ys_kunden_hinweise", maximal=420)


def _render_planung(daten: dict, vorlage) -> None:
    st.caption(
        "Wie bei VW: geplant wird nur, was der freie Bestand (F1/F2, ohne OUT1) jetzt deckt – älteste "
        "Ladedaten zuerst. Der Rest steht im Blatt „Rückstände“ mit dem nächsten Zugang (NRI); trifft die NRI bis "
        "zum Planungsdatum ein, ist die Zeile gelb. Je Ziel (Warenempfänger + Abladestelle) kommt alles "
        "zusammen auf die Palette (Blatt „Almanca“) – unter der Kisten-Grenze geht das Ziel zu „DHL UPS“. "
        "Mengen exakt wie bestellt, Teilkisten stehen in Spalte Z."
    )
    if vorlage is None:
        st.warning("Für die Planung fehlt die Vorlage – bitte oben zusammen mit den SAP-Listen hochladen.")
        return
    if vorlage.probleme:
        st.error("Diese Vorlage kann nicht verwendet werden:\n\n" + "\n".join(f"- {p}" for p in vorlage.probleme))
        return

    c1, c2, c3 = st.columns([1, 1, 1.4])
    planungsdatum = c1.date_input("Planungsdatum (Aufträge bis einschließlich)", value=daten["stichtag"],
                                  key="ys_planung_datum", format="DD.MM.YYYY")
    min_kisten = int(c2.number_input("Palette ab … Kisten je Ziel", min_value=1, max_value=100,
                                     value=ys.MINDEST_KISTEN_FUER_PALETTE, key="ys_min_kisten"))
    volle_kisten = c3.toggle("Auf volle Kisten aufrunden (wie VW)", value=False, key="ys_volle_kisten",
                             help="Aus: Mengen exakt wie bestellt, angebrochene Kisten erlaubt. An: auf volle "
                                  "Kisten aufrunden (rote Menge) und Bestand je Charge nur in vollen Kisten zählen.")
    parameter = (pd.Timestamp(planungsdatum), min_kisten, volle_kisten, st.session_state.get("ys_signatur"))

    if st.button("📋 Planung erstellen", key="ys_planung_erstellen"):
        with st.spinner("Planung wird erstellt ..."):
            st.session_state["ys_planung"] = ys.erstelle_planung(
                daten, vorlage, planungsdatum, volle_kisten=volle_kisten, min_kisten=min_kisten)
            st.session_state["ys_planung_fuer"] = parameter

    erg = st.session_state.get("ys_planung")
    if erg is not None and st.session_state.get("ys_planung_fuer") == parameter:
        k = erg.kennzahlen
        kacheln = [
            ("Palette (Almanca)", f"{k['zeilen_almanca']} Zeilen", f"{k['ziele_almanca']} Ziele · {k['kisten_almanca']} Kisten"),
            ("DHL UPS", f"{k['zeilen_dhl']} Zeilen", f"{k['ziele_dhl']} Ziele · {k['kisten_dhl']} Kisten"),
            ("Rückstände", f"{k['rueckstand_zeilen']} Zeilen", f"{k['rueckstand_artikel']} Artikel"),
            ("NRI trifft bis Planungsdatum ein", k["erwartet_zeilen"], "Zeilen gelb im Blatt Rückstände"),
        ]
        for spalte, (titel, wert, zusatz) in zip(st.columns(4), kacheln):
            spalte.metric(titel, wert)
            spalte.caption(zusatz)
        hinweise = []
        if k["rueckstand_eingeplant"]:
            hinweise.append(f"🔴 {k['rueckstand_eingeplant']} eingeplante Zeile(n) waren schon Rückstand "
                            "(Teile-Nr rot, ursprüngliches Ladedatum in Spalte L).")
        if k["teilkisten"]:
            hinweise.append(f"📦 {k['teilkisten']} Zeile(n) mit Teilkiste (Spalte Z).")
        if k["ersatz_lagerort"]:
            hinweise.append(f"📍 {k['ersatz_lagerort']} Zeile(n) ohne Abladestelle in SAP – in Spalte C steht das "
                            "Werk bzw. die Warenempfänger-Nr. (Hinweis in Z).")
        if k["ohne_fuellmenge"]:
            hinweise.append(f"⚠️ {k['ohne_fuellmenge']} Zeile(n) ohne Füllmenge – Kisten prüfen (Datenprüfung).")
        for h in hinweise:
            st.caption(h)
        st.download_button(
            "📥 Planungsdatei herunterladen", data=erg.datei,
            file_name=f"Planung_YanSanayi_{pd.Timestamp(planungsdatum):%Y%m%d}.xlsx",
            mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", key="ys_planung_download",
        )
        _render_kunden_hinweise(erg)
        if erg.korrekturen:
            with st.expander(f"🛠️ {len(erg.korrekturen)} Korrektur(en) an der Vorlage in dieser Datei"):
                st.caption("Damit keine Felder leer bleiben oder „PRÜFEN“ zeigen. Deine Vorlage selbst bleibt "
                           "unverändert – dauerhaft kannst du es dort genauso ändern.")
                for korrektur in erg.korrekturen:
                    st.markdown(f"- {korrektur}")
        v1, v2, v3 = st.tabs(["Almanca (Palette)", "DHL UPS", "Rückstände"])
        with v1:
            _vorschau(erg.almanca, "ys_vorschau_almanca")
        with v2:
            _vorschau(erg.dhl_ups, "ys_vorschau_dhl")
        with v3:
            _vorschau(erg.rueckstaende, "ys_vorschau_rueckstand", rueckstand=True)
    st.divider()
    _render_artikel_pruefen(daten, planungsdatum)


def _render_pruefung(daten: dict, vorlage) -> None:
    st.caption(
        "Bleiben in der Planung Felder leer oder zeigen „PRÜFEN“? Hier steht je Fall, woran es liegt und wie "
        "man es löst. ❌ = Planung nicht möglich, ⚠️ = Feld bleibt leer, ℹ️ = von der App überbrückt / nur Info."
    )
    min_kisten = int(st.session_state.get("ys_min_kisten", ys.MINDEST_KISTEN_FUER_PALETTE))
    befunde = ys.pruefe_daten(daten, vorlage, min_kisten)
    if not befunde:
        st.success("Alles vollständig – keine leeren Felder zu erwarten.")
    for i, befund in enumerate(befunde):
        anzahl = f" ({befund.anzahl})" if befund.anzahl else ""
        with st.expander(f"{_STUFE_ICON[befund.stufe]} {befund.titel}{anzahl}", expanded=befund.stufe != "info"):
            st.markdown(f"**Lösung:** {befund.loesung}")
            if not befund.details.empty:
                _tabelle(befund.details, f"ys_befund_{i}", mengen=["Offene Menge"], daten=["Ladedatum"],
                         maximal=320)
            if befund.titel.startswith("Keine Paletten-Stammdaten"):
                st.download_button(
                    "📥 Liste zum Ergänzen der Stammdaten (.xlsx)",
                    data=ys.excel_bytes({"Stammdaten ergänzen": befund.details}),
                    file_name="Yansanayi_Stammdaten_ergaenzen.xlsx",
                    mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    key="ys_stammdaten_download",
                )
    erg = st.session_state.get("ys_planung")
    if erg is not None and erg.korrekturen:
        st.markdown("**Vorlage – in der Planungsdatei automatisch behoben:**")
        for korrektur in erg.korrekturen:
            st.markdown(f"- {korrektur}")


def _basis_vorlage() -> tuple[Path, str] | None:
    """Vorlage, auf die neue Stammdaten aufgesetzt werden: die geladene,
    sonst die gemerkte."""
    vorlage = st.session_state.get("ys_vorlage")
    if vorlage is not None and not vorlage.probleme and Path(vorlage.pfad).exists():
        return Path(vorlage.pfad), st.session_state.get("ys_vorlage_name") or Path(vorlage.pfad).name
    gemerkt = ys.gemerkte_vorlage()
    if gemerkt:
        return gemerkt[0], f"{gemerkt[1].get('name')} (gemerkt)"
    return None


def _uebernehme_vorlage(inhalt: bytes, name: str) -> None:
    """Neue Vorlage merken und die geladenen Tagesdaten damit neu rechnen."""
    pfad = Path(tempfile.mkdtemp(prefix="ys_stamm_")) / name
    pfad.write_bytes(inhalt)
    ys.merke_vorlage(pfad, name)
    vorlage = ys.lade_vorlage(ys.LOKALE_VORLAGE)
    st.session_state["ys_vorlage"] = vorlage
    st.session_state["ys_vorlage_name"] = f"{name} (gemerkt)"
    st.session_state.pop("ys_planung", None)
    ordner = st.session_state.get("ys_ordner")
    if ordner and Path(ordner).exists():
        st.session_state["ys_daten"] = ys.lade_und_berechne(ys.finde_dateien(ordner), vorlage)


def _render_stammdaten_ableiten() -> None:
    with st.expander("🧱 Stammdaten aus alten Planungen ableiten (Palette, KLT, Füllmenge, Teile-Nr je Kunde)"):
        st.caption(
            "Alte Planungen (Blatt „Almanca“ im Format „PLANUNG SAP“, z. B. W48_Planung_….xlsx) und optional einen "
            "SAP-Bedarfsexport über einen langen Zeitraum hochladen. Daraus werden je Kunde, Abladestelle und Artikel "
            "Palettenart, KLT-Art, max. Kisten je Palette, Füllmenge (SAP-Kutu), Gewicht (Net ağırlık) und Teile-Nr "
            "des Kunden abgeleitet und in die Stammdaten deiner Vorlage geschrieben: neue Kombinationen als neue Zeilen, "
            "bei vorhandenen Zeilen nur leere Felder. Vorhandene Werte bleiben unverändert. Die Formeln der Vorlage "
            "werden so korrigiert, dass sie beim Eintippen von Lagerort + Norm-Nr. alles finden. Jede Zeile steht mit "
            "Quelle in der Prüfliste."
        )
        basis = _basis_vorlage()
        if basis is None:
            st.info("Zuerst die Planungsvorlage oben hochladen – auf sie werden die Stammdaten aufgesetzt.")
            return
        st.caption(f"Basis: {basis[1]}")
        dateien = st.file_uploader("Alte Planungen + optional SAP-Bedarfshistorie (.xlsx)", type=["xlsx"],
                                   accept_multiple_files=True, key="ys_stamm_upload")
        if dateien and st.button("🧱 Stammdaten ableiten", key="ys_stamm_start"):
            try:
                import yansanayi_stammdaten as sd  # braucht lxml (requirements.txt)
            except ImportError as fehler:
                st.error(f"Dafür fehlt ein Python-Paket ({fehler}). DISPO PRO einmal neu starten "
                         "(Start_VW_AI.bat installiert es) oder „pip install lxml“.")
                return
            from dispo_dashboard import loaders
            with st.spinner("Alte Planungen und SAP-Daten werden ausgewertet ..."):
                ordner = Path(tempfile.mkdtemp(prefix="ys_stamm_in_"))
                pfade = []
                for datei in dateien:
                    pfad = ordner / Path(datei.name).name
                    pfad.write_bytes(datei.getvalue())
                    pfade.append(pfad)
                planungen = [sd.lese_alte_planung(p) for p in pfade if sd.ist_alte_planung(p)]
                bedarf = [ys.lade_bedarf(p) for p in pfade if loaders.dateityp(p) == "bedarf"]
                if not planungen and not bedarf:
                    st.error("Keine alte Planung und kein Bedarfsexport erkannt.")
                    return
                sap = pd.concat(bedarf, ignore_index=True) if bedarf else None
                vorlage = ys.lade_vorlage(basis[0])
                keys, werke, mali = sd.vorlage_schluessel(basis[0])
                ableitung = sd.leite_ab(planungen, sap, vorlage, keys, werke, mali)
                ergebnis = sd.schreibe_vorlage(basis[0], ableitung)
                st.session_state["ys_stamm_ergebnis"] = {
                    "ableitung": ableitung, "ergebnis": ergebnis,
                    "herleitung": sd.herleitung_excel(ableitung, ergebnis.korrekturen, ergebnis.status),
                    "quellen": [p.name for p in pfade], "planungen": len(planungen), "bedarf": len(bedarf),
                    "name": f"{Path(basis[1].replace(' (gemerkt)', '')).stem}_Stammdaten.xlsx",
                }
        res = st.session_state.get("ys_stamm_ergebnis")
        if not res:
            return
        abl, erg = res["ableitung"], res["ergebnis"]
        s = abl.stammdaten
        mit_palette = int(s["Paletten"].notna().sum()) if not s.empty else 0
        m1, m2, m3, m4 = st.columns(4)
        m1.metric("Neue Stammdaten-Zeilen", erg.neue_zeilen)
        m2.metric("mit Beleg aus alten Planungen", int((s["Belege Planung"] != "").sum()) if not s.empty else 0)
        m3.metric("mit Palette + KLT", mit_palette)
        m4.metric("Widersprüche", len(abl.widersprueche))
        zeilen = (f"Neue Zeilen in „Stammdaten“ {erg.stammdaten_zeilen[0]}–{erg.stammdaten_zeilen[1]}"
                  if erg.neue_zeilen else "Keine neuen Zeilen")
        st.caption(f"Quellen: {res['planungen']} alte Planung(en), {res['bedarf']} Bedarfsexport(e). {zeilen}, "
                   f"{erg.ergaenzte_zeilen} vorhandene Zeilen ergänzt.")
        for korrektur in erg.korrekturen:
            st.markdown(f"- {korrektur}")
        if not abl.widersprueche.empty:
            st.markdown("**Widersprüche** (zum Nachprüfen – verwendet wurde die Spalte „verwendet“):")
            _tabelle(abl.widersprueche, "ys_stamm_widersprueche", maximal=300)
        ohne = s[s["Paletten"].isna()] if not s.empty else s
        if not ohne.empty:
            st.markdown(f"**{len(ohne)} Kombinationen ohne Verpackungsdaten** (Kunde/Artikel in keiner alten Planung) "
                        "– bitte Palette und KLT Art einmal in den Stammdaten ergänzen:")
            _tabelle(ohne[["Abladestelle", "Lagerort", "Lagerort SAP", "VW NR.", "Norm NR.", "Füllmenge",
                           "Letzter Bedarf SAP"]], "ys_stamm_ohne", daten=["Letzter Bedarf SAP"], maximal=300)
        d1, d2, d3 = st.columns(3)
        d1.download_button("📥 Neue Vorlage herunterladen", data=erg.datei, file_name=res["name"],
                           mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                           key="ys_stamm_download")
        d2.download_button("📥 Prüfliste (Herleitung) herunterladen", data=res["herleitung"],
                           file_name="Stammdaten_Herleitung.xlsx",
                           mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                           key="ys_stamm_herleitung")
        if d3.button("✅ Neue Vorlage übernehmen (merken)", key="ys_stamm_uebernehmen"):
            _uebernehme_vorlage(erg.datei, res["name"])
            st.session_state.pop("ys_stamm_ergebnis", None)
            st.rerun()


def render_yansanayi_tab() -> None:
    st.title(ys.TITEL)
    st.markdown('<span class="vwai-badge">✨ Yan Sanayi – Planung & Bestand</span>', unsafe_allow_html=True)
    st.caption(
        "Eigener Bereich für Yan Sanayi (die kleinen Firmen neben VW): 3 SAP-Listen + Vorlage hochladen, Bestand "
        "und Rückstände je Firma ansehen, Planung erstellen. Die VW-Reiter bleiben davon unberührt."
    )
    _render_datenquelle()
    _render_stammdaten_ableiten()
    daten = st.session_state.get("ys_daten")
    if not daten:
        return
    vorlage = st.session_state.get("ys_vorlage")
    _render_datenstand(daten)
    st.markdown(_SUBTAB_CSS, unsafe_allow_html=True)
    with st.container(key="ys_subtabs"):
        t_uebersicht, t_bestand, t_planung, t_pruefung = st.tabs(
            ["Übersicht", "Bestand & Aufträge", "Planung Erstellung", "Datenprüfung"]
        )
        with t_uebersicht:
            _render_uebersicht(daten, vorlage)
        with t_bestand:
            _render_bestand(daten)
        with t_planung:
            _render_planung(daten, vorlage)
        with t_pruefung:
            _render_pruefung(daten, vorlage)
