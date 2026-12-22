"""Tests fuer scania_logic: Abrufe aus WebStars einlesen, Zuordnung zum
SAP-Bedarf, Planung genau mit den gebuchten Mengen. Synthetische Exporte aus
tests/test_yansanayi.py (keine Kundendaten)."""
import io

import openpyxl
import pandas as pd

import scania_logic as sc
from tests.test_yansanayi import A_PAL, A_TEIL, STICHTAG, daten, exporte, vorlage  # noqa: F401

WEBSTARS = """Scheduled Booking
Supplier number:79161-01   Supplier name: NORM FASTENERS GMBH
PRU: APL - Scania Logistics Center (APL)\tSupplier: 79161-01 - NORM FASTENERS GMBH
Confirmation date and time:\tBy: ?\tStatus: 0\tPick up date: 2026-12-14\tBooking Remark:
Number\tOrdered [Pieces]\tBooked [Pieces]\tDGD\tPacking type\tPacking Qty [Units]\tGross Weight [Kg]
2505669\t4800\t4200\t\t21 - HALF EURO PALLET 1 COLLAR\t2\t299\t0.33
2785808\xa0\t600\t600\t\tB1 - PYTTEBOX\t2\t20\t0.02
PRU: BL1 - Scania Logistics 2
815133\t24.000\t24.000\t\t21 - HALF EURO PALLET 1 COLLAR\t2\t333\t0.33
Please Double Check the Pallet Quantity
"""


def test_webstars_text_wird_gelesen():
    abrufe, hinweise = sc.parse_abrufe(WEBSTARS)
    assert hinweise == []
    assert list(abrufe["PRU"]) == ["APL", "APL", "BL1"]
    assert list(abrufe["Teile-Nr"]) == ["2505669", "2785808", "815133"]
    assert list(abrufe["Menge"]) == [4200, 600, 24000]           # Booked zaehlt, Tausenderpunkt
    assert (abrufe["Abholdatum"] == pd.Timestamp("2026-12-14")).all()


def test_einfache_liste_doppelte_und_zeile_ohne_pru():
    abrufe, hinweise = sc.parse_abrufe("APL;2505669;4800\nchl 3340902 100\nAPL\t2505669\t200")
    assert list(zip(abrufe["PRU"], abrufe["Teile-Nr"], abrufe["Menge"])) == [
        ("APL", "2505669", 5000), ("CHL", "3340902", 100)]
    assert any("Doppelt" in h for h in hinweise)
    _, hinweise = sc.parse_abrufe("2505669\t4800\t4800")
    assert any("ohne PRU" in h for h in hinweise)


def test_zuordnung_und_planung_nur_gebuchte_menge(daten, vorlage):  # noqa: F811
    abrufe = pd.DataFrame({"PRU": ["w2", "WERK-1", "W2"], "Teile-Nr": ["TB-0124", "TA-100", "XX-1"],
                           "Menge": [880, 400, 10]})
    plan = sc.erstelle_planung(daten, vorlage, abrufe, STICHTAG)
    z = plan.zuordnung
    assert set(z.positionen["Norm-Nr"]) == {A_PAL, A_TEIL}
    assert list(z.nicht_gefunden["Teile-Nr"]) == ["XX-1"]
    assert z.positionen.set_index("Norm-Nr").loc[A_PAL, "Offene Menge"] == 880   # nicht 11.264 aus SAP
    assert set(z.positionen["Lagerort (Planung)"]) == {"W2", "WERK-1"}             # Spalte C = PRU

    erg = plan.ergebnis
    geplant = pd.concat([erg.almanca, erg.dhl_ups])
    assert geplant.set_index("Norm-Nr")["Menge"].to_dict() == {A_PAL: 880, A_TEIL: 400}
    assert erg.rueckstaende.empty
    assert erg.dhl_ups.empty                                   # Scania: nie DHL UPS
    assert set(erg.almanca["Norm-Nr"]) == {A_PAL, A_TEIL}      # auch A_TEIL mit nur 1 Kiste
    wb = openpyxl.load_workbook(io.BytesIO(erg.datei))
    assert wb["Almanca"]["M2"].value.endswith("Scania")


def test_rest_unter_einer_kiste_wird_nicht_verplant(daten, vorlage):  # noqa: F811
    # A_PAL: Fuellmenge 88 -> nur noch 50 Stk Bestand = weniger als eine Kiste
    b = daten["bestand_je_charge"].copy()
    b.loc[b["Norm-Nr"].astype(str) == str(A_PAL), "Menge"] = 50
    abrufe = pd.DataFrame({"PRU": ["W2"], "Teile-Nr": ["TB-0124"], "Menge": [880]})
    zuordnung = sc.ordne_zu({**daten, "bestand_je_charge": b}, abrufe, vorlage)
    _, reste = sc.bestand_ohne_reste({**daten, "bestand_je_charge": b}, zuordnung.positionen)
    assert reste == {A_PAL: 50}

    plan = sc.erstelle_planung({**daten, "bestand_je_charge": b}, vorlage, abrufe, STICHTAG)
    assert list(plan.ergebnis.rueckstaende["Norm-Nr"]) == [A_PAL]
