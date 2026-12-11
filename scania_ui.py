"""Oberflaeche fuer den Hauptmenue-Reiter "Scania" in DISPO PRO.

Ablauf: 3 SAP-Listen (Bedarf, Bestand, Zugaenge) hochladen, die Abrufe aus
WebStars (Scheduled Booking) hineinkopieren, Planung erstellen. Gerechnet wird
mit scania_logic.py (Regeln dort). Die Planungsvorlage ist dieselbe wie bei
Yan Sanayi: hochladen oder die dort gemerkte verwenden. Eigene Session-
Schluessel "sc_...", nichts wird mit anderen Reitern geteilt.
"""
from __future__ import annotations

import tempfile
from pathlib import Path

import pandas as pd
import streamlit as st

import scania_logic as sc
import yansanayi_logic as ys

_MENGE = st.column_config.NumberColumn(format="localized")
_DATUM = st.column_config.DateColumn(format="DD.MM.YYYY")
_STUFE_ICON = {"fehler": "❌", "warnung": "⚠️", "info": "ℹ️"}

_BEISPIEL = (
    "Alle Booking-Seiten in WebStars markieren (Strg+A), kopieren (Strg+C) und hier einfügen (Strg+V).\n"
    "Oder einfache Liste je Zeile:  PRU  Teile-Nr  Menge   (z. B. APL 2505669 4800)"
)


def _tabelle(df: pd.DataFrame, key: str, mengen=(), daten=()) -> None:
    konfig = {s: _MENGE for s in mengen if s in df.columns}
    konfig.update({s: _DATUM for s in daten if s in df.columns})
    st.dataframe(df, hide_index=True, use_container_width=True, height=min(35 * max(len(df), 1) + 40, 600),
                 column_config=konfig, key=key)


# --- Daten -----------------------------------------------------------------------

def _lade(dateien) -> None:
    ordner = Path(tempfile.mkdtemp(prefix="sc_upload_"))
    for datei in dateien:
        (ordner / Path(datei.name).name).write_bytes(datei.getvalue())
    funde = ys.finde_dateien(ordner)
    st.session_state["sc_erkannt"] = {typ: Path(p).name for typ, (p, _d) in funde.items()}
    if "vorlage" in funde:
        vorlage_pfad, name = funde["vorlage"][0], funde["vorlage"][0].name
    else:
        gemerkt = ys.gemerkte_vorlage()
        if not gemerkt:
            raise ValueError("Keine Planungsvorlage: bitte mit hochladen (oder im Reiter Yan Sanayi merken).")
        vorlage_pfad, info = gemerkt
        name = f"{info.get('name')} (gemerkt)"
    st.session_state["sc_vorlage"] = ys.lade_vorlage(vorlage_pfad)
    st.session_state["sc_vorlage_name"] = name
    st.session_state["sc_daten"] = ys.lade_und_berechne(funde, st.session_state["sc_vorlage"])
    st.session_state.pop("sc_planung", None)


def _render_datenquelle() -> None:
    daten = st.session_state.get("sc_daten")
    with st.expander("📂 1. SAP-Listen laden (Bedarf, Bestand, Zugänge)", expanded=not daten):
        st.caption("Alle 3 Exporte auf einmal hierher ziehen – sie werden an den Spalten erkannt. Die "
                   "Planungsvorlage nur mitschicken, wenn eine andere als die im Reiter Yan Sanayi gemerkte "
                   "verwendet werden soll.")
        hochgeladen = st.file_uploader("SAP-Exporte (.xlsx)", type=["xlsx"], accept_multiple_files=True,
                                       key="sc_upload")
    if not hochgeladen:
        return
    signatur = tuple(sorted((d.name, d.size) for d in hochgeladen))
    if st.session_state.get("sc_signatur") == signatur:
        if st.session_state.get("sc_fehler"):
            st.error(st.session_state["sc_fehler"])
        return
    st.session_state["sc_signatur"] = signatur
    with st.spinner("SAP-Listen werden eingelesen ..."):
        try:
            _lade(hochgeladen)
            st.session_state.pop("sc_fehler", None)
        except (ValueError, KeyError, FileNotFoundError) as fehler:
            st.session_state.pop("sc_daten", None)
            erkannt = st.session_state.get("sc_erkannt") or {}
            st.session_state["sc_fehler"] = (f"Fehler beim Einlesen: {fehler}"
                                             + (" · Erkannt: " + ", ".join(f"{t} = {n}" for t, n in erkannt.items())
                                                if erkannt else ""))
            st.error(st.session_state["sc_fehler"])
            return
    st.rerun()


# --- Abrufe ----------------------------------------------------------------------

def _render_abrufe() -> tuple[pd.DataFrame, object]:
    st.markdown("**2. Abrufe aus WebStars**")
    text = st.text_area("Abrufe einfügen", key="sc_abruf_text", height=200, placeholder=_BEISPIEL)
    abrufe, hinweise = sc.parse_abrufe(text)
    for h in hinweise:
        st.warning(h)
    datum_text = abrufe["Abholdatum"].dropna().iloc[0] if not abrufe.empty and abrufe["Abholdatum"].notna().any() else None
    standard = (datum_text or pd.Timestamp.today().normalize() + pd.offsets.BDay(1)).date()
    abholdatum = st.date_input("Abholdatum (Pick up date)", value=standard, format="DD.MM.YYYY", key="sc_abholdatum")
    if abrufe.empty:
        st.info("Noch keine Abrufe erkannt.")
        return abrufe, abholdatum
    st.caption(f"{len(abrufe)} Abrufe an {abrufe['PRU'].nunique()} PRU erkannt – hier noch änderbar "
               "(Zeilen hinzufügen/löschen möglich).")
    bearbeitet = st.data_editor(
        abrufe[["PRU", "Teile-Nr", "Menge"]], num_rows="dynamic", use_container_width=True, hide_index=True,
        key="sc_abruf_editor",
        column_config={"Menge": st.column_config.NumberColumn(format="localized", min_value=0),
                       "Teile-Nr": st.column_config.TextColumn()},
    )
    bearbeitet = bearbeitet.dropna(subset=["PRU", "Teile-Nr", "Menge"])
    bearbeitet = bearbeitet[bearbeitet["Menge"] > 0]
    return bearbeitet, abholdatum


# --- Planung ---------------------------------------------------------------------

def _vorschau(df: pd.DataFrame, key: str) -> None:
    if df.empty:
        st.caption("– keine –")
        return
    spalten = [s for s in ["Werk", "Firma", "Teile-Nr", "Norm-Nr", "Kurztext", "Menge", "Füllmenge", "Kisten",
                           "Ladedatum", "Zugang Info", "Eintreffend bis Planung"] if s in df.columns]
    _tabelle(df[spalten], key, mengen=["Menge", "Füllmenge", "Kisten", "Eintreffend bis Planung"],
             daten=["Ladedatum"])


def _render_ergebnis(plan: sc.ScaniaPlanung, abholdatum) -> None:
    erg, z = plan.ergebnis, plan.zuordnung
    k = erg.kennzahlen
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Abrufe zugeordnet", f"{len(z.positionen)} / {len(z.tabelle)}")
    c2.metric("Palette (Almanca)", f"{k['zeilen_almanca']} Zeilen · {k['kisten_almanca']} Kisten")
    c3.metric("DHL UPS", f"{k['zeilen_dhl']} Zeilen")
    c4.metric("Rückstand", f"{k['rueckstand_zeilen']} Zeilen")

    datum = pd.Timestamp(abholdatum)
    st.download_button("⬇️ Planungsdatei herunterladen", data=erg.datei, type="primary",
                       file_name=f"{datum:%Y%m%d}_Scania_Planung.xlsx",
                       mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                       key="sc_download")

    if not z.nicht_gefunden.empty:
        st.error("Diese Abrufe wurden im Bedarfsexport nicht gefunden und sind NICHT in der Planung "
                 "(Teile-Nr. prüfen – Vorschlag = ähnliche Nummer an derselben PRU):")
        _tabelle(z.nicht_gefunden, "sc_nicht_gefunden", mengen=["Menge"])
    if plan.reste:
        st.info("Rest unter einer vollen Kiste – nicht verplant, bleibt Rückstand: "
                + ", ".join(f"{n} ({ys._stk(m)} Stk)" for n, m in plan.reste.items()))

    reiter = st.tabs(["Palette (Almanca)", "DHL UPS", "Rückstände", "Zuordnung", "Datenprüfung"])
    with reiter[0]:
        _vorschau(erg.almanca, "sc_almanca")
    with reiter[1]:
        _vorschau(erg.dhl_ups, "sc_dhl")
    with reiter[2]:
        st.caption("Nicht aus Bestand lieferbar – mit nächstem Zugang (NRI). Gelb in der Datei = trifft bis "
                   "zum Abholdatum ein.")
        _vorschau(erg.rueckstaende, "sc_rueck")
    with reiter[3]:
        _tabelle(z.tabelle, "sc_zuordnung", mengen=["Menge", "Offen in SAP"], daten=["Ältestes Ladedatum"])
    with reiter[4]:
        if not plan.befunde:
            st.success("Keine Auffälligkeiten.")
        for b in plan.befunde:
            with st.expander(f"{_STUFE_ICON.get(b.stufe, '')} {b.titel}" + (f" ({b.anzahl})" if b.anzahl else "")):
                st.write(b.loesung)
                if b.anzahl:
                    st.dataframe(b.details, hide_index=True, use_container_width=True)
        fehlend = ys.fehlende_paletten_stammdaten({**st.session_state["sc_daten"], "positionen": z.positionen},
                                                  st.session_state["sc_vorlage"])
        if not fehlend.empty:
            st.download_button("⬇️ Liste fehlende Paletten-Stammdaten", key="sc_paletten",
                               data=ys.excel_bytes({"Stammdaten ergänzen": fehlend}),
                               file_name="Scania_Paletten_Stammdaten_ergaenzen.xlsx")


def render_scania_tab() -> None:
    st.markdown('<span class="vwai-badge">✨ Scania</span>', unsafe_allow_html=True)
    st.caption("Planung für die Scania-Abholung: genau die in WebStars gebuchten Mengen, mit freiem Bestand "
               "(älteste Abrufe zuerst), Palette oder DHL UPS je PRU, Rest mit NRI in „Rückstände“.")
    _render_datenquelle()
    daten = st.session_state.get("sc_daten")
    if daten:
        st.caption(f"Stichtag **{daten['stichtag']:%d.%m.%Y}** · Vorlage: {st.session_state.get('sc_vorlage_name')}")
    abrufe, abholdatum = _render_abrufe()

    st.markdown("**3. Planung erstellen**")
    if not daten:
        st.info("Zuerst die 3 SAP-Listen laden.")
        return
    if st.button("📋 Planung erstellen", key="sc_erstellen", disabled=abrufe.empty, type="primary"):
        with st.spinner("Planung wird erstellt ..."):
            try:
                st.session_state["sc_planung"] = (sc.erstelle_planung(daten, st.session_state["sc_vorlage"],
                                                                      abrufe, abholdatum), abholdatum)
            except ValueError as fehler:
                st.session_state.pop("sc_planung", None)
                st.error(str(fehler))
    if st.session_state.get("sc_planung"):
        plan, datum = st.session_state["sc_planung"]
        _render_ergebnis(plan, datum)
