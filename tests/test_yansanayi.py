"""Tests fuer Dispo Pro X Yansanayi (yansanayi_logic.py).

Synthetische SAP-Exporte mit den echten tuerkischen Spaltennamen (wie der
Bedarf-/Bestand-/ZMM1000-Export vom 02.12.2026) und eine kleine, selbst
gebaute Vorlage mit denselben Blaettern/Spalten wie die Yansanayi-Vorlage -
keine Kundendaten im Repository. Ein Test laeuft zusaetzlich mit der echten
Vorlagen-Struktur (dispo_dashboard/planung_vorlage.xlsx)."""
import dataclasses
import io
from pathlib import Path

import openpyxl
import pandas as pd
import pytest
from openpyxl.worksheet.formula import ArrayFormula

import yansanayi_logic as ys
from dispo_dashboard import loaders

STICHTAG = pd.Timestamp("2026-12-02")
A_TEIL, A_PAL, A_EINZEL, A_KLEIN, A_NIX, A_RUND = 999100001, 999100002, 999100003, 999100004, 999100005, 999100006

BEDARF_KOPF = [
    "Muhatap tanımı", "Teslimat yeri", "Referansımız", "SD belgesi", "Malı teslim alan", "Ad 1", "Malzeme",
    "Mlz.hazıredim tarihi", "Termin Tarihi", "Müşteri malzemesi", "Sipariş miktarı", "Açık Teyit", "Müşteri",
    "Termin satır no.", "Malı teslim alan", "Malzeme kısa metni", "Teslimat Miktarı", "Kutu", "Net ağırlık",
]


def _bedarf_zeile(werk, ablade, bestellnr, empf_nr, firma, norm, lade, menge, kunde, empf_name, kutu, gewicht,
                  teile="T-1", geliefert=0, termin_nr=1):
    lade = pd.Timestamp(lade)
    return [werk, ablade, bestellnr, f"3000{norm % 1000:03d}{termin_nr}", empf_nr, firma, norm, lade,
            lade + pd.Timedelta(days=1), teile, menge, 0, kunde, termin_nr, empf_name, f"Text {norm}", geliefert,
            kutu, gewicht]


def _schreibe(pfad: Path, kopf, zeilen) -> Path:
    df = pd.DataFrame(zeilen, columns=kopf)
    df.to_excel(pfad, index=False)
    return pfad


@pytest.fixture
def exporte(tmp_path):
    bedarf = [
        # Kunde A ueber Logistikdienstleister, Rueckstand, Bestand reicht teilweise (2 Chargen)
        _bedarf_zeile("WERK-1", "AB01", "0012345678", 8000000001, "KUNDE A GMBH", A_TEIL,
                      "2026-11-26", 2000, 2000000001, "LOGISTIK X GMBH", 400, 0.023, teile="TA-100"),
        # dieselbe Abladestelle, aber anderer Warenempfaenger -> eigenes Ziel
        _bedarf_zeile("", "AB01", "0012345679", 2000000001, "KUNDE A GMBH", A_KLEIN,
                      "2026-12-01", 34, 2000000001, "KUNDE A GMBH", 3500, 0.003, teile="TA-200"),
        # Kunde B: genug Bestand, 128 Kisten -> Palette
        _bedarf_zeile("W2", "00X15", "4500000001", 8000000002, "KUNDE B SE", A_PAL, "2026-12-01", 11264,
                      2000000002, "KUNDE B SE", 88, 0.044, teile="TB-0124"),
        # Kunde C: keine Abladestelle, kein Werk -> Ersatz-Lagerort, 1 Kiste -> DHL UPS
        _bedarf_zeile("", "", "00099001", 2000000003, "KUNDE C GMBH", A_EINZEL, "2026-12-02", 1750,
                      2000000003, "KUNDE C GMBH", 1750, 0.006, teile="TC-1"),
        # ohne Bestandssatz, Zugang kommt bis Planungsdatum -> gelb
        _bedarf_zeile("WERK-4", "AB04", "0012340000", 8000000004, "Kunde A GmbH", A_NIX,
                      "2026-11-26", 1000, 2000000004, "SPEDITION Y", 1250, 0.009, teile="TA-300"),
        # 2.500 Stk bei 1.000 Stk/Kiste -> 3 Kisten, eine davon Teilkiste (Option volle Kisten: 3.000)
        _bedarf_zeile("W5", "33", "4500000005", 8000000005, "KUNDE D NV", A_RUND, "2026-12-02",
                      2500, 2000000005, "KUNDE D WERK", 1000, 0.016, teile="TD-1"),
    ]
    p_bedarf = _schreibe(tmp_path / "EXPORT_20261202_103647.xlsx", BEDARF_KOPF, bedarf)

    bestand_kopf = ["Depo adresi", "Ürün", "Miktar", "Ürün tanımı", "Mal giriş tarihi", "Depo tipi", "Stok türü",
                    "Parti"]
    we = pd.Timestamp("2026-11-01")
    bestand = [
        ["01A.01.01", str(A_TEIL), 1200, "x", we, "N020", "F2", "C1"],
        ["01A.01.02", str(A_TEIL), 150, "x", we, "N020", "F2", "C2"],
        ["OUT1", str(A_TEIL), 5000, "x", we, "N920", "F2", "C3"],          # bereitgestellt -> zaehlt nicht
        ["IADEGELEN", str(A_TEIL), 9000, "x", we, "N900", "K2", "C4"],     # gesperrt -> zaehlt nicht
        [None, f"{A_TEIL} (4)", 15350, None, None, None, None, None],      # SAP-Summenzeile
        ["02A.01.01", str(A_PAL), 20000, "x", we, "N020", "F2", "M1"],
        ["02A.01.02", str(A_EINZEL), 5000, "x", we, "N020", "F2", "P1"],
        ["02A.01.03", str(A_RUND), 9000, "x", we, "N020", "F2", "Z1"],
        ["02A.01.04", str(A_KLEIN), 0, "x", we, "N020", "D2", "K1"],
    ]
    p_bestand = _schreibe(tmp_path / "EXPORT_20261202_103734.xlsx", bestand_kopf, bestand)

    zugang_kopf = ["Nakliye numarası", "Referans", "Ad 1", "Teslimat", "Kalem", "Malzeme", "Plnln.nakliye sonu",
                   "Teslimat miktarı", "Referans belge"]
    zugang = [
        ["1", "NRI2026000000001", "SPED", "110", "900010", A_NIX, pd.Timestamp("2026-12-03"), 4000, "R1"],
        ["2", "NRI2026000000002", "SPED", "111", "900010", A_KLEIN, pd.Timestamp("2026-12-20"), 3500, "R2"],
    ]
    p_zugang = _schreibe(tmp_path / "EXPORT_20261202_103809.xlsx", zugang_kopf, zugang)
    return {"bedarf": p_bedarf, "bestand": p_bestand, "zugang": p_zugang}


KOPF_PLANUNG = ["Werk", "Abladestelle", "Lagerort", "Lagerort SAP", "Bestellnr. *", "Teile Nummer ", "Norm NR.",
                "Artikel", "Menge", "Füllmenge", "Packeinheiten", "Lagerauftrag", "Lieferschein", "Paletten",
                "Typ Ladehilfsmittel", "Paletten Gewicht", "Palettenanzahl", "KLT Art", "KLT Gewicht",
                " Total Gewicht", "Stapelfaktor", "Höhe", "Status", "Paletten × Stück", "Paletten × KLT", "✔️"]


def _baue_vorlage(pfad: Path) -> Path:
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    for blatt in ("Almanca", "DHL UPS", "Rückstände"):
        ws = wb.create_sheet(blatt)
        ws["A1"] = "TÄGLICHE PLANUNGSÜBERSICHT VW"
        for i, name in enumerate(KOPF_PLANUNG, start=1):
            ws.cell(row=4, column=i, value=name)
        if blatt != "Almanca":
            ws["F4"] = "VW NR."
        for r in range(5, 40):
            ws[f"A{r}"] = f'=IF($C{r}="","",IFERROR(VLOOKUP($C{r},Werke!$A$1:$C$3,3,FALSE),"PRÜFEN"))'
            ws[f"B{r}"] = f'=IF($C{r}="","",IFERROR(VLOOKUP($C{r},Werke!$A$1:$C$3,2,FALSE),"PRÜFEN"))'
            ws[f"F{r}"] = f'=IF($G{r}="","",IFERROR(VLOOKUP($G{r},\'Almanca Hilfsdaten\'!$A$1:$B$3,2,FALSE),"PRÜFEN"))'
            ws[f"J{r}"] = f'=IF($G{r}="","",IFERROR(VLOOKUP($G{r},\'Almanca Hilfsdaten\'!$C$1:$D$3,2,FALSE),"PRÜFEN"))'
            ws[f"K{r}"] = f'=IF(OR($I{r}="",$J{r}="",$J{r}=0),"",$I{r}/$J{r})'
            ws[f"N{r}"] = ArrayFormula(
                f"N{r}", f'=IFERROR(INDEX(Stammdaten!$N$2:$N$4,MATCH(1,(Stammdaten!$C$2:$C$4=$C{r})'
                         f'*(Stammdaten!$G$2:$G$4=$G{r}),0)),"PRÜFEN")')
            ws[f"S{r}"] = (f'=IF(OR($R{r}="",$R{r}="PRÜFEN"),"",IFERROR(VLOOKUP(VALUE($R{r}),'
                           f'\'Almanca Hilfsdaten\'!$I$1:$J$3,2,FALSE),"PRÜFEN"))')
            ws[f"W{r}"] = False
    stamm = wb.create_sheet("Stammdaten")
    stamm.append(["Werk", "Abladestelle", "Lagerort", "Lagerort SAP", "Bestellnr. *", "VW NR.", "Norm NR.",
                  "Artikel", "Menge", "Füllmenge", "Packeinheiten", "Anzahl Pro Lage", "Anzahl ", "Paletten",
                  "Typ Ladehilfsmittel", "Paletten Gewicht", "Palettenanzahl", "KLT Art"])
    stamm.append([None, None, "00X15", None, None, None, A_PAL, None, None, 88, None, 10, 30, 111444, None, None,
                  None, "003147"])
    for r in range(3, 8):  # Stammdaten laenger als die Formelbereiche ($4)
        stamm.append([None, None, f"X{r}", None, None, None, 1, None, None, 1, None, 10, 10, 111444])
    werke = wb.create_sheet("Werke")
    for zeile in (["Abladestelle", "Firmenname", "Werk"], ["AB01", "KUNDE A GMBH", ""],
                  ["AB01", "KUNDE A GMBH", "WERK-1"], ["", "KUNDE C GMBH", ""]):
        werke.append(zeile)
    hd = wb.create_sheet("Almanca Hilfsdaten")
    hd.append(["Norm Kodu", "Malzeme Kodu", "Norm Kodu", "Kutu Ici", "Malzeme Açıklaması", "Norm Kodu",
               "Malzeme Ağırlığı"])
    hd.append([A_PAL, "TB-ALT", A_PAL, 1000, "x", A_PAL, 0.044])     # andere Füllmenge als SAP (88)
    hd.append([A_PAL, "TB-0124", A_PAL, 88, "x", A_PAL, 0.044])  # -> Konflikt
    hd.append([A_RUND, "TD-1", A_RUND, 1000, "x", A_RUND, 0.016])
    t1 = wb.create_sheet("Tabelle1")
    t1.append(["Müşteri", "Ad 1", "Arama dizilimi", "Frekans", "Tonaj", "Malzeme Sayisi", "Dil", "Siparis Türü"])
    t1.append([2000000001, "KUNDE A WERK 1", None, "ayda 1", 1.8, 3, "D", "EDI"])
    t1.append([2000000003, "KUNDE C", "KDC", "tekil satislar", 0.6, 1, "D", "Manuel"])
    stapler = wb.create_sheet("Planung für Staplerfahrer")
    stapler["C5"] = ('=IFERROR(INDEX(Almanca!$A$1:$Z$50,MATCH("Werk",Almanca!$A$1:$A$50,0)+ROW()-4,'
                     'MATCH("VW NR.",INDEX(Almanca!$A$1:$Z$50,MATCH("Werk",Almanca!$A$1:$A$50,0),0),0)),"")')
    wb.save(pfad)
    return pfad


@pytest.fixture
def vorlage(tmp_path):
    return ys.lade_vorlage(_baue_vorlage(tmp_path / "YANSANAYI_PLANUNG.xlsx"))


@pytest.fixture
def daten(exporte, vorlage):
    dateien = {typ: (pfad, STICHTAG.date()) for typ, pfad in exporte.items()}
    return ys.lade_und_berechne(dateien, vorlage)


def _plane(daten, vorlage, **optionen):
    erg = ys.erstelle_planung(daten, vorlage, optionen.pop("planungsdatum", STICHTAG), **optionen)
    return erg, openpyxl.load_workbook(io.BytesIO(erg.datei))


def _zeilen(ws):
    return {ws.cell(row=r, column=7).value: r for r in range(5, ws.max_row + 1) if ws.cell(row=r, column=7).value}


# --- Einlesen --------------------------------------------------------------------

def test_bedarf_wie_vw_loader_plus_zusatzspalten(exporte):
    ys_bedarf = ys.lade_bedarf(exporte["bedarf"])
    vw_bedarf = loaders.lade_bedarf(exporte["bedarf"])
    for spalte in ["Norm-Nr", "Ladedatum", "Wunschtermin", "Bestellmenge", "Geliefert", "Abladestelle", "Kunde",
                   "Lieferplan", "Einteilung"]:
        assert list(ys_bedarf[spalte]) == list(vw_bedarf[spalte]), spalte
    zeile = ys_bedarf[ys_bedarf["Norm-Nr"] == A_TEIL].iloc[0]
    assert zeile["Füllmenge SAP"] == 400 and zeile["Gewicht/Stk SAP"] == 0.023
    assert zeile["Kunden-Bestellnr."] == "0012345678"
    assert zeile["Empfänger"] == "LOGISTIK X GMBH"      # zweite Spalte "Malı teslim alan" = Name
    assert zeile["Warenempfänger"] == 8000000001


def test_fuehrende_nullen_bleiben_auch_wenn_nur_ziffern(tmp_path):
    zeilen = [_bedarf_zeile("W2", "00420", "00099001", 8000000007, "KUNDE B SE", A_PAL, "2026-12-02", 520,
                            2000000007, "KUNDE B SE", 65, 0.131, teile="0815"),
              _bedarf_zeile("W5", "33", "0045000900", 8000000005, "KUNDE D NV", A_RUND, "2026-12-02", 100, 2000000005,
                            "KUNDE D NV", 100, 0.016, teile="0042")]
    pfad = _schreibe(tmp_path / "EXPORT_20261202_103647.xlsx", BEDARF_KOPF, zeilen)
    bedarf = ys.lade_bedarf(pfad).set_index("Norm-Nr")
    assert bedarf.loc[A_PAL, "Abladestelle"] == "00420"
    assert bedarf.loc[A_PAL, "Kunden-Bestellnr."] == "00099001"
    assert bedarf.loc[A_RUND, "Kundenmaterial"] == "0042"


def test_dateien_werden_an_spalten_erkannt(exporte, tmp_path):
    _baue_vorlage(tmp_path / "irgendwas.xlsx")
    funde = ys.finde_dateien(tmp_path)
    assert set(funde) == {"bedarf", "bestand", "zugang", "vorlage"}
    assert funde["vorlage"][0].name in {"irgendwas.xlsx", "YANSANAYI_PLANUNG.xlsx"}
    assert ys.erkenne_datei(exporte["bestand"]) == "bestand"


def test_firma_teile_nr_fuellmenge_aus_sap_sonst_vorlage(daten):
    p = daten["positionen"].set_index("Norm-Nr")
    assert p.loc[A_TEIL, "Firma"] == "KUNDE A WERK 1"            # Name aus Tabelle1
    assert p.loc[A_TEIL, "Firma SAP"] == "KUNDE A GMBH"
    assert p.loc[A_PAL, "Füllmenge"] == 88 and p.loc[A_PAL, "Füllmenge Quelle"] == "Stammdaten"
    assert p.loc[A_TEIL, "Füllmenge"] == 400 and p.loc[A_TEIL, "Füllmenge Quelle"] == "SAP"
    assert p.loc[A_PAL, "Teile-Nr"] == "TB-0124"


def test_ersatz_fuer_fehlende_werte_nur_wenn_eindeutig(exporte, vorlage, tmp_path):
    bedarf = pd.read_excel(exporte["bedarf"])
    bedarf["Kutu"] = 0
    bedarf["Net ağırlık"] = None
    bedarf["Müşteri malzemesi"] = None
    bedarf.columns = BEDARF_KOPF
    pfad = tmp_path / "EXPORT_20261202_120000.xlsx"
    bedarf.to_excel(pfad, index=False)
    dateien = {"bedarf": (pfad, STICHTAG.date()), "bestand": (exporte["bestand"], STICHTAG.date()),
               "zugang": (exporte["zugang"], STICHTAG.date())}
    p = ys.lade_und_berechne(dateien, vorlage)["positionen"].set_index("Norm-Nr")
    assert p.loc[A_RUND, "Füllmenge"] == 1000 and p.loc[A_RUND, "Füllmenge Quelle"] == "Vorlage"
    assert p.loc[A_RUND, "Teile-Nr"] == "TD-1"
    assert p.loc[A_PAL, "Füllmenge"] == 88 and p.loc[A_PAL, "Füllmenge Quelle"] == "Stammdaten"
    assert p.loc[A_PAL, "Teile-Nr"] == ""                 # weder SAP, Stammdaten noch eindeutig in Hilfsdaten
    ohne_stamm = dataclasses.replace(vorlage, stamm_je_ort={}, stamm_je_empf={})
    p2 = ys.lade_und_berechne(dateien, ohne_stamm)["positionen"].set_index("Norm-Nr")
    assert pd.isna(p2.loc[A_PAL, "Füllmenge"])           # Hilfsdaten widersprüchlich (1.000 / 88) -> kein Ersatz


def test_lagerort_ersatz_und_werk_aus_vorlage(daten):
    p = daten["positionen"].set_index("Norm-Nr")
    assert p.loc[A_EINZEL, "Lagerort (Planung)"] == "KDC"                 # Kurzname aus Tabelle1
    assert p.loc[A_EINZEL, "Lagerort Ersatz"] == "Werk"
    assert p.loc[A_KLEIN, "Werk (Planung)"] == "WERK-1"              # Werke: AB01 -> eindeutiger Werk
    assert p.loc[A_KLEIN, "Lagerort (Planung)"] == "AB01"
    assert p.loc[A_KLEIN, "Ziel"] != p.loc[A_TEIL, "Ziel"]               # anderer Warenempfaenger


def test_bestand_ohne_out1_gesperrt_und_summenzeilen(daten):
    nutzbar = ys.nutzbarer_bestand(daten["bestand_je_charge"])
    assert nutzbar[A_TEIL] == 1350                       # 1.200 + 150, ohne OUT1/K2/Summenzeile
    voll = ys.nutzbarer_bestand(daten["bestand_je_charge"], {A_TEIL: 400})
    assert voll[A_TEIL] == 1200                          # je Charge nur volle Kisten: C1 3x400, C2 (150) zaehlt nicht
    assert daten["bestand_summenzeilen"] == 1


def test_bestand_aus_bedarfsliste_wenn_artikel_im_bestandsexport_fehlt(exporte, vorlage):
    """Echter Fall 09.12.2026: Artikel steht nicht im EWM-Bestandsexport, laut
    Bedarfsexport ("Toplam Stok") ist Ware da -> darf nicht im Rueckstand
    landen. Artikel, die im EWM-Export stehen, behalten den EWM-Bestand."""
    bedarf = pd.read_excel(exporte["bedarf"], dtype=str)
    bedarf["Toplam Stok"] = 0
    bedarf.loc[bedarf["Malzeme"] == str(A_NIX), "Toplam Stok"] = 3000      # fehlt im Bestandsexport
    bedarf.loc[bedarf["Malzeme"] == str(A_TEIL), "Toplam Stok"] = 99999   # steht drin -> EWM zaehlt
    bedarf.to_excel(exporte["bedarf"], index=False)
    daten = ys.lade_und_berechne({typ: (pfad, STICHTAG.date()) for typ, pfad in exporte.items()}, vorlage)

    assert list(daten["bestand_aus_bedarf"]["Norm-Nr"]) == [A_NIX]
    nutzbar = ys.nutzbarer_bestand(daten["bestand_je_charge"])
    assert nutzbar[A_NIX] == 3000
    assert nutzbar[A_TEIL] == 1350

    erg, wb = _plane(daten, vorlage)
    assert A_NIX not in set(erg.rueckstaende["Norm-Nr"])
    blatt = wb["Almanca"] if A_NIX in _zeilen(wb["Almanca"]) else wb["DHL UPS"]
    hinweis = blatt.cell(row=_zeilen(blatt)[A_NIX], column=26).value
    assert ys.HINWEIS_BESTAND_AUS_BEDARF in hinweis

    titel = [b.titel for b in ys.pruefe_daten(daten, vorlage)]
    assert any("Bestand nur aus der Bedarfsliste" in t for t in titel)
    assert not any("im Bestandsexport gar nicht vorkommen" in t for t in titel)


def test_ohne_spalte_toplam_stok_keine_ersatzbestaende(daten):
    assert daten["bestand_aus_bedarf"].empty


# --- Planung ---------------------------------------------------------------------

def test_planung_je_ziel_palette_oder_dhl(daten, vorlage):
    erg, wb = _plane(daten, vorlage)
    almanca, dhl = _zeilen(wb["Almanca"]), _zeilen(wb["DHL UPS"])
    assert A_PAL in almanca                       # 128 Kisten -> Palette
    assert A_EINZEL in dhl and A_TEIL in dhl       # 1 bzw. 4 Kisten -> DHL UPS
    assert set(almanca) & set(dhl) == set()
    ws = wb["DHL UPS"]
    assert ws.cell(row=dhl[A_EINZEL], column=1).fill.fgColor.rgb == "FF92D050"
    assert erg.kennzahlen["ersatz_lagerort"] == 1


def test_werte_statt_formeln_und_formeln_bleiben(daten, vorlage):
    _erg, wb = _plane(daten, vorlage)
    ws = wb["Almanca"]
    r = _zeilen(ws)[A_PAL]
    werte = [ws.cell(row=r, column=c).value for c in (1, 2, 3, 4, 6, 7, 8, 9, 10)]
    assert werte == ["W2", "KUNDE B SE", "00X15", 8000000002, "TB-0124", A_PAL, 0.044, 11264, 88]
    assert str(ws.cell(row=r, column=11).value).startswith("=IF(OR(")      # K bleibt Formel
    assert isinstance(ws.cell(row=r, column=14).value, ArrayFormula)       # N bleibt Formel
    zusatz = [ws.cell(row=r, column=c).value for c in (29, 30)]
    assert zusatz == ["KUNDE B SE", "4500000001"]
    assert [ws.cell(row=4, column=c).value for c in range(29, 35)] == list(ys.ZUSATZ_SPALTEN.values())
    assert ws["M2"].value == "02.12. Yan Sanayi"


def test_mengen_exakt_teilkiste_markiert(daten, vorlage):
    erg, wb = _plane(daten, vorlage)
    ws = wb["DHL UPS"]
    zeile = erg.dhl_ups.set_index("Norm-Nr").loc[A_TEIL]
    assert zeile["Menge"] == 1350 and zeile["Kisten"] == 4 and zeile["Teilkiste"] == 150
    assert "Teilkiste 150 Stk" in ws.cell(row=_zeilen(ws)[A_TEIL], column=26).value
    assert "Teilmenge, Prüfen" in ws.cell(row=_zeilen(ws)[A_TEIL], column=26).value


def test_rueckstand_eingeplant_teile_nr_rot_und_ladedatum(daten, vorlage):
    _erg, wb = _plane(daten, vorlage)
    ws = wb["DHL UPS"]
    r = _zeilen(ws)[A_TEIL]
    assert ws.cell(row=r, column=6).font.color.rgb == ys.ROT
    assert ws.cell(row=r, column=12).value == pd.Timestamp("2026-11-26").to_pydatetime()


def test_rueckstaende_mit_zugang_und_gelb(daten, vorlage):
    erg, wb = _plane(daten, vorlage, planungsdatum=pd.Timestamp("2026-12-05"))
    rueck = erg.rueckstaende.set_index("Norm-Nr")
    assert rueck.loc[A_NIX, "Eintreffend bis Planung"] == 1000
    assert rueck.loc[A_TEIL, "Menge"] == 650
    assert "NRI2026000000002" in rueck.loc[A_KLEIN, "Zugang Info"]     # kommt erst nach Planungsdatum
    ws = wb["Rückstände"]
    zeilen = _zeilen(ws)
    assert ws.cell(row=zeilen[A_NIX], column=1).fill.fgColor.rgb == "FFFFFF00"
    assert ws.cell(row=zeilen[A_KLEIN], column=1).fill.fgColor.rgb != "FFFFFF00"
    assert ws.cell(row=zeilen[A_NIX], column=2).value == "Kunde A GmbH"
    assert ws.cell(row=zeilen[A_NIX], column=7).font.color.rgb == ys.ROT


def test_option_volle_kisten_wie_vw(daten, vorlage):
    erg, _wb = _plane(daten, vorlage, volle_kisten=True)
    zeilen = pd.concat([erg.almanca, erg.dhl_ups]).set_index("Norm-Nr")
    assert zeilen.loc[A_TEIL, "Menge"] == 1200                        # nur volle Kisten je Charge (150 Rest zaehlt nicht)
    assert zeilen.loc[A_RUND, "Menge"] == 3000                         # 2.500 -> 3 volle Kisten, Bestand reicht
    assert bool(zeilen.loc[A_RUND, "Menge_gerundet"])
    assert erg.rueckstaende.set_index("Norm-Nr").loc[A_TEIL, "Menge"] == 800


def test_ohne_offenen_bedarf_leere_planung(daten, vorlage):
    leer = dict(daten, positionen=daten["positionen"].assign(**{"Offene Menge": 0}))
    erg, wb = _plane(leer, vorlage)
    assert erg.almanca.empty and erg.dhl_ups.empty and erg.rueckstaende.empty
    assert erg.kennzahlen["zeilen_almanca"] == 0 and _zeilen(wb["Almanca"]) == {}
    assert ys.firmen_uebersicht(leer).empty and ys.bestand_je_artikel(leer).empty


def test_kisten_grenze_einstellbar(daten, vorlage):
    erg, _wb = _plane(daten, vorlage, min_kisten=1)
    assert erg.dhl_ups.empty and A_EINZEL in set(erg.almanca["Norm-Nr"])


# --- Vorlage reparieren / pruefen ---------------------------------------------------------

def _ftext(wert):
    return wert.text if isinstance(wert, ArrayFormula) else wert


def test_vorlage_wird_in_der_planungsdatei_repariert(daten, vorlage):
    erg, wb = _plane(daten, vorlage)
    a6 = wb["Almanca"]["A6"].value
    assert isinstance(a6, ArrayFormula)                     # sucht zuerst in den Stammdaten (Bereiche)
    assert "Werke!$A:$C" in a6.text and "$C$3" not in a6.text
    assert 'VLOOKUP($C6&"",Werke!$A:$C,3,FALSE)' in a6.text and "VLOOKUP(--$C6,Werke" in a6.text   # Zahl oder Text
    f6 = wb["DHL UPS"]["F6"].value
    assert isinstance(f6, ArrayFormula) and "'Almanca Hilfsdaten'!$A:$B" in f6.text
    assert f6.text.index("Stammdaten!$F$2") < f6.text.index("Almanca Hilfsdaten")   # kundenbezogen zuerst
    n6 = wb["Almanca"]["N6"].value.text
    assert "Stammdaten!$N$2:$N$4," not in n6 and "Stammdaten!$N$2:$N$507," in n6   # letzte Zeile 7 + 500
    assert '(Stammdaten!$C$2:$C$507&""=$C6&"")' in n6
    assert 'MATCH("Teile Nummer ",' in wb["Planung für Staplerfahrer"]["C5"].value
    assert wb["DHL UPS"]["F4"].value == "Teile Nummer "
    assert wb["Rückstände"]["A1"].value == "TÄGLICHE PLANUNGSÜBERSICHT YAN SANAYI"
    assert len(erg.korrekturen) >= 3
    original = openpyxl.load_workbook(vorlage.pfad)
    assert "Werke!$A$1:$C$3" in original["Almanca"]["A6"].value       # Vorlage selbst unveraendert


def test_unbrauchbare_vorlage(tmp_path):
    pfad = _baue_vorlage(tmp_path / "v.xlsx")
    wb = openpyxl.load_workbook(pfad)
    wb["Almanca"]["I4"] = "Stück"
    del wb["Rückstände"]
    wb.save(pfad)
    probleme = ys.pruefe_vorlage(pfad)
    assert any("Rückstände" in p for p in probleme)
    assert any("Spalte I" in p for p in probleme)
    assert not ys.ist_vorlage(pfad)


def test_datenpruefung_nennt_probleme_und_loesung(daten, vorlage):
    befunde = {b.titel: b for b in ys.pruefe_daten(daten, vorlage)}
    titel = " | ".join(befunde)
    assert "im Bestandsexport gar nicht vorkommen" in titel
    assert "Keine Abladestelle" in titel
    assert "Mehrere Füllmengen" in titel
    paletten = next(b for t, b in befunde.items() if t.startswith("Keine Paletten-Stammdaten"))
    assert A_PAL not in set(paletten.details["Norm NR."])             # steht in Stammdaten
    assert all(b.loesung for b in befunde.values())


def test_mit_echter_vorlagen_struktur(daten):
    """Die echte Vorlage (gleiche Blaetter wie die Yansanayi-Vorlage) inkl.
    Excel-Checkboxen in W/AB."""
    vorlage_pfad = Path(__file__).resolve().parent.parent / "dispo_dashboard" / "planung_vorlage.xlsx"
    vorlage = ys.lade_vorlage(vorlage_pfad)
    assert vorlage.probleme == []
    erg = ys.erstelle_planung(daten, vorlage, STICHTAG)
    with __import__("zipfile").ZipFile(io.BytesIO(erg.datei)) as z:
        assert "C7286773-470A-42A8-94C5-96B5CB345126" in z.read("xl/styles.xml").decode()
    wb = openpyxl.load_workbook(io.BytesIO(erg.datei))
    assert A_PAL in _zeilen(wb["Almanca"])
    assert wb["Almanca"]["AB4"].value == "Schon ausgebucht"


# --- Stammdaten aus alten Planungen (yansanayi_stammdaten.py) --------------------------

import zipfile

import yansanayi_stammdaten as sd

KOPF_ALT = ["WERK", "ABL. STELLE", "VW NR.", "Norm NR.", "Gewicht part", "MENGE", "FÜLL-MENGE", "PACK-EINHEITEN",
            "Abholdatum", "Paletten", "Paletten Gewicht", "Palettenanzahl", "KLT Art", "KLT Gewicht"]
S1, S2, S3, S4, S5, K1, K2, M1, X1 = (999100071, 999100072, 999100073, 999100074, 999100075, 999100091,
                                       999100092, 999100095, 999100081)


def _alte_planung(pfad: Path, bloecke, plants=()) -> Path:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Almanca"
    ws["A1"] = "PLANUNG SAP"
    for i, k in enumerate(KOPF_ALT, start=1):
        ws.cell(row=2, column=i, value=k)
    r = 3
    for block in bloecke:
        for zeile in block:
            for i, wert in enumerate(zeile, start=1):
                ws.cell(row=r, column=i, value=wert)
            r += 1
        ws.cell(row=r, column=4, value="#N/A")   # Trennzeile wie in den echten Planungen
        r += 1
    if plants:
        ws.cell(row=40, column=20, value="Plant")
        ws.cell(row=40, column=21, value="Cari")
        for j, (code, empf) in enumerate(plants, start=41):
            ws.cell(row=j, column=20, value=code)
            ws.cell(row=j, column=21, value=empf)
        ws.cell(row=50, column=20, value="Norm Kodu")
        ws.cell(row=50, column=21, value="Malzeme Ağırlığı")
        ws.cell(row=51, column=20, value=M1)
        ws.cell(row=51, column=21, value=0.05)
    wb.save(pfad)
    return pfad


@pytest.fixture
def alte_planungen(tmp_path):
    w48 = _alte_planung(tmp_path / "W48_Planung_24.11_Test.xlsx", [
        # Code-Block: Code in A, Warenempfaenger in B, Kundenname in A der 2. Zeile
        [("AB7", 8000000070, "T-71", S1, 0.02, "1800", 60, 30, "Karton", "europ/2", 10, 1, "sch", 0.4),
         ("Kunde S", None, "T-72", S2, 0.03, "6000", 100, 60, "Karton", "europ/2", 10, 2, "sch", 0.4),
         (None, None, "T-73", S3, 0.01, "1000", 250, 4, "KLT", "-", 0, 0, 3147, 0.57),
         (None, None, "T-74", S4, 0.01, "4000", 500, 8, "KLT", "europ/2", 10, 1, 3147, 0.57),
         (None, None, "T-75", S5, 0.01, "2000", 250, 8, "KLT", "europ/2", 10, 1, 3147, 0.57)],
        # Mischpaletten: 40 KLT auf 5 Paletten -> 8 je Palette (kein echter Kundenwert)
        [("AB7", 8000000070, "T-81", X1, 0.01, "10000", 250, 40, "KLT", "europ", 25, 5, 3147, 0.57)],
        # Kunde mit Namen und KLT auf EUROP: volle Paletten mit 48 KLT
        [("Kunde K", 8000000090, "K-1", K1, 0.04, "8448", 176, 48, "KLT", "europ", 25, 1, 3147, 0.57),
         (None, 8000000090, "K-2", K2, 0.04, "33600", 350, 96, "KLT", "europ", 25, 2, 3147, 0.57)],
        # Kunde nur in der Planung (nicht in SAP), ohne Code
        [("Kunde M", 8000000095, "M-1", M1, None, "500", 100, 5, "", "europ", 25, 1, "sch", 0.4)],
    ], plants=[("AB7", 8000000070), ("AB8", 8000000080)])
    w43 = _alte_planung(tmp_path / "W43_Planung_19.10_Test.xlsx", [
        [("AB7", "#N/A", "T-72", S2, 0.03, "3000", 100, 30, "", "europ", 25, 1, "SCH", 0.4)],
    ])
    return [sd.lese_alte_planung(w43), sd.lese_alte_planung(w48)]


@pytest.fixture
def sap_historie(tmp_path):
    zeilen = [_bedarf_zeile("", "", "4500000090", 8000000090, "KUNDE K GMBH", K1, "2025-05-02", 1000, 2000000090,
                            "KUNDE K GMBH", 88, 0.044, teile="K-1"),
              _bedarf_zeile("", "", "4500000091", 8000000090, "KUNDE K GMBH", K2, "2025-05-02", 1000, 2000000090,
                            "KUNDE K GMBH", 350, 0.038, teile="K-2")]
    return ys.lade_bedarf(_schreibe(tmp_path / "EXPORT_20251202_100000.xlsx", BEDARF_KOPF, zeilen))


@pytest.fixture
def ableitung(alte_planungen, sap_historie, vorlage):
    keys, werke, mali = sd.vorlage_schluessel(vorlage.pfad)
    return sd.leite_ab(alte_planungen, sap_historie, vorlage, keys, werke, mali)


def _zeile(abl, lagerort, norm):
    s = abl.stammdaten
    treffer = s[(s["Lagerort"].astype(str).str.upper() == str(lagerort).upper()) & (s["Norm NR."] == norm)]
    assert len(treffer) == 1, (lagerort, norm, s[["Lagerort", "Norm NR."]].to_string())
    return treffer.iloc[0]


def test_alte_planung_erkannt_und_bloecke_zugeordnet(alte_planungen, vorlage):
    assert sd.ist_alte_planung(vorlage.pfad.parent / "W48_Planung_24.11_Test.xlsx")
    assert not sd.ist_alte_planung(vorlage.pfad)
    w48 = alte_planungen[1]
    assert w48.abladestellen == {"AB7": 8000000070, "AB8": 8000000080}
    assert w48.gewichte[str(M1)] == 0.05
    assert len(w48.zeilen) == 9 and w48.zeilen["Block"].nunique() == 4


def test_palette_klt_und_kisten_je_palette(ableitung):
    karton = _zeile(ableitung, "AB7", S2)                 # 60 Kartons auf 2 x EUROP/2 -> 30 je Palette
    assert (karton["Paletten"], karton["KLT Art"], karton["Anzahl "]) == ("EUROP/2", "SCH", 30)
    assert pd.isna(karton["Anzahl Pro Lage"])             # bei Kartons unbekannt
    klt = _zeile(ableitung, "AB7", S4)                    # KLT auf EUROP/2 -> Standard 32, 8 je Lage
    assert (klt["Paletten"], klt["KLT Art"], klt["Anzahl "], klt["Anzahl Pro Lage"]) == ("EUROP/2", "003147", 32, 8)
    ohne = _zeile(ableitung, "AB7", S3)                   # nur "-" beobachtet -> haeufigste KLT-Palette des Kunden
    assert ohne["Paletten"] == "EUROP/2" and "gleicher Kunde" in ohne["Quelle"]
    misch = _zeile(ableitung, "AB7", X1)                  # 8 je Palette = Mischpalette -> Standard 64
    assert (misch["Paletten"], misch["Anzahl "]) == ("EUROP", 64)
    assert _zeile(ableitung, "AB7", S1)["Werk"] == "Kunde S"


def test_kundenwert_volle_paletten_und_fuellmenge_aus_sap(ableitung):
    k1 = _zeile(ableitung, 8000000090, K1)                # SAP ohne Abladestelle -> Warenempfaenger als Lagerort
    assert (k1["Paletten"], k1["KLT Art"], k1["Anzahl "]) == ("EUROP", "003147", 48)   # Kunde laedt 48 statt 64
    assert k1["Füllmenge"] == 88 and k1["VW NR."] == "K-1" and k1["Artikel"] == 0.044   # SAP Kutu / Net ağırlık
    w = ableitung.widersprueche
    assert ((w["Norm-Nr"] == K1) & (w["Feld"] == "Füllmenge") & (w["SAP"] == 88) & (w["Planung"] == 176)
            & (w["verwendet"] == "SAP (Kutu)")).any()
    assert ((w["Norm-Nr"] == S2) & (w["Feld"] == "Paletten")).any()                      # EUROP (W43) vs EUROP/2
    m1 = _zeile(ableitung, "Kunde M", M1)                 # nur Planung: Kundenname als Lagerort
    assert m1["Artikel"] == 0.05 and "Gewichtsliste" in m1["Quelle"]


def test_werke_und_abladestellen_fuer_jeden_lagerort(ableitung):
    # jeder Lagerort der Stammdaten bekommt eine Zeile (Spalten A/B/D der Planung suchen dort)
    werke = {w: (f, k) for w, f, k in ableitung.werke.itertuples(index=False)}
    assert werke["AB7"] == ("Kunde S", "Kunde S") and werke["AB8"] == ("Kunde S", "Kunde S")   # Code-Kunde
    assert werke["8000000090"] == ("KUNDE K GMBH", "")                 # ohne Werk: Werk bleibt leer ...
    assert _zeile(ableitung, 8000000090, K1)["Werk"] == "KUNDE K GMBH"  # ... Spalte A zeigt den Firmennamen
    assert werke["Kunde M"][0] == "Kunde M"
    assert "AB01" not in werke                                          # steht schon in der Vorlage
    mali = dict(zip(ableitung.abladestellen["Teslimat yeri"], ableitung.abladestellen["Malı teslim alan"]))
    assert mali["AB7"] == "8000000070" and mali["8000000090"] == "8000000090" and mali["Kunde M"] == "8000000095"


def test_neue_vorlage_geschrieben_rest_bleibt_gleich(ableitung, vorlage, tmp_path):
    erg = sd.schreibe_vorlage(vorlage.pfad, ableitung)
    neu = tmp_path / "neu.xlsx"
    neu.write_bytes(erg.datei)
    with zipfile.ZipFile(vorlage.pfad) as a, zipfile.ZipFile(neu) as b:
        assert a.namelist() == b.namelist()
        geaendert = {n for n in a.namelist() if a.read(n) != b.read(n)}
        assert "xl/styles.xml" not in geaendert and "xl/worksheets/sheet10.xml" not in geaendert   # Tabelle1
        assert 'fullCalcOnLoad="1"' in b.read("xl/workbook.xml").decode()
    wb = openpyxl.load_workbook(neu)
    st = wb["Stammdaten"]
    erste, letzte = erg.stammdaten_zeilen
    assert st.cell(row=erste - 1, column=1).value.startswith("Yan Sanayi")
    zeilen = {(st.cell(row=r, column=3).value, st.cell(row=r, column=7).value): r for r in range(erste, letzte + 1)}
    r = zeilen[("AB7", S4)]
    assert [st.cell(row=r, column=c).value for c in (4, 6, 10, 12, 13, 14, 18)] == [
        8000000070, "T-74", 500, 8, 32, "EUROP/2", "003147"]
    assert ("8000000090" not in [k[0] for k in zeilen]) and (8000000090, K1) in zeilen    # Zahl wie in Spalte C der Planung
    n6 = wb["Almanca"]["N6"].value.text
    assert f"Stammdaten!$N$2:$N${erg.formel_bereich_bis}" in n6 and erg.formel_bereich_bis >= letzte
    assert "IFERROR(VALUE($R6),$R6)" in wb["Almanca"]["S6"].value
    assert wb["Werke"]["A5"].value == "AB7" and wb["Werke"]["B5"].value == "Kunde S"
    geladen = ys.lade_vorlage(neu)
    assert ("AB7", S4) in geladen.palette_bekannt and (8000000070, S4) in geladen.stamm_je_empf
    assert geladen.probleme == []


def test_app_nutzt_neue_stammdaten(ableitung, vorlage, tmp_path):
    neu = tmp_path / "neu.xlsx"
    neu.write_bytes(sd.schreibe_vorlage(vorlage.pfad, ableitung).datei)
    geladen = ys.lade_vorlage(neu)
    positionen = pd.DataFrame({
        "Kunde": ["KUNDE M", "KUNDE K GMBH"], "2er-Nr": [2000000095, 2000000090], "Norm-Nr": [M1, K1],
        "Werk": ["", ""], "Abladestelle": ["", ""], "Warenempfänger": [8000000095, 8000000090],
        "Kundenmaterial": ["", "K-1"], "Füllmenge SAP": [None, 88], "Gewicht/Stk SAP": [None, 0.044],
    })
    p = ys.ergaenze_positionen(positionen, geladen)
    assert p.loc[0, "Lagerort (Planung)"] == "Kunde M" and p.loc[0, "Lagerort Ersatz"] in ("Werk", "Stammdaten")
    assert p.loc[0, "Teile-Nr"] == "M-1" and p.loc[0, "Teile-Nr Quelle"] == "Stammdaten"
    assert p.loc[1, "Füllmenge"] == 88 and p.loc[1, "Füllmenge Quelle"] == "Stammdaten"   # = SAP-Kutu


# --- Formeln der Vorlage beim Eintippen (echte Formelformen, nachgerechnet) -------------

import excel_auswerter as xl
from openpyxl.worksheet.table import Table

NX, NY = 999100201, 999100202     # NX: zwei Kunden mit eigener Teile-Nr, NY: Kunde ohne Verpackungsdaten
SAPF = "'SAP Format Neu (Endtabelle)'"


def _let(tabelle, spalte, r, wert="_xlpm.v"):
    """Formel wie in der echten Vorlage: Treffer in einer Hilfsdaten-Tabelle,
    "PRÜFEN" bei mehreren verschiedenen Werten."""
    return (f'_xlfn.LET(_xlpm.k,{tabelle}[Norm Kodu]&"",_xlpm.v,{tabelle}[{spalte}],_xlpm.m,_xlpm.k=($G{r}&""),'
            f'IF(SUM(--_xlpm.m)=0,"PRÜFEN",_xlfn.LET(_xlpm.u,_xlfn.UNIQUE(_xlfn._xlws.FILTER(IF(_xlpm.v="",'
            f'"PRÜFEN",{wert}),_xlpm.m)),IF(ROWS(_xlpm.u)>1,"PRÜFEN",INDEX(_xlpm.u,1)))))')


def _stamm(spalte, r, ref="C"):
    return (f"_xlfn.XLOOKUP(1,(Stammdaten!${ref}$2:${ref}$9=${ref}{r})*(Stammdaten!$G$2:$G$9=$G{r}),"
            f"Stammdaten!${spalte}$2:${spalte}$9)")


def _sap_format(art, r):
    return (f"_xlfn.XLOOKUP(1,({SAPF}!$A$2:$A$3=$D{r})*({SAPF}!$B$2:$B$3=$G{r})*({SAPF}!$C$2:$C$3={art}),"
            f"{SAPF}!$E$2:$E$3)")


def _baue_formel_vorlage(pfad: Path) -> Path:
    """Vorlage mit den Formeln der echten Yansanayi-Vorlage (A/B/D/E per Lagerort,
    F/H/J aus den Hilfsdaten-Tabellen per LET, N/Q/R per XLOOKUP auf Stammdaten)."""
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    for blatt in ("Almanca", "DHL UPS", "Rückstände"):
        ws = wb.create_sheet(blatt)
        ws["A1"] = "TÄGLICHE PLANUNGSÜBERSICHT"
        for i, name in enumerate(KOPF_PLANUNG, start=1):
            ws.cell(row=4, column=i, value=name)
        for r in range(5, 12):
            ws[f"A{r}"] = f'=IF($C{r}="","",IFERROR(VLOOKUP($C{r},Werke!$A:$C,3,FALSE),"PRÜFEN"))'
            ws[f"B{r}"] = f'=IF($C{r}="","",IFERROR(VLOOKUP($C{r},Werke!$A:$C,2,FALSE),"PRÜFEN"))'
            ws[f"D{r}"] = f'=IF($C{r}="","",IFERROR(VLOOKUP($C{r},Maliteslimalan!$A:$B,2,FALSE),"PRÜFEN"))'
            ws[f"E{r}"] = f'=IF($C{r}="","",IFERROR(VLOOKUP($C{r},Bestellnr.!$A:$B,2,FALSE),"000006"))'
            if blatt == "Almanca":
                ws[f"F{r}"] = ArrayFormula(f"F{r}", f'=IF($G{r}="","",{_let("Hilfsdaten_Artikel", "Malzeme Kodu", r)})')
                ws[f"H{r}"] = ArrayFormula(f"H{r}", f'=IF($G{r}="","",{_let("Hilfsdaten_Gewichte", "Malzeme Ağırlığı", r)})')
                j_wert = 'IFERROR(--_xlpm.v,"PRÜFEN")'
                ws[f"J{r}"] = ArrayFormula(f"J{r}", f'=IF($G{r}="","",{_let("Hilfsdaten_Fuellmengen", "Kutu Ici", r, j_wert)})')
            else:
                for sp, bereich in (("F", "$A:$B"), ("H", "$F:$G"), ("J", "$C:$D")):
                    ws[f"{sp}{r}"] = f"=IF($G{r}=\"\",\"\",IFERROR(VLOOKUP($G{r},'Almanca Hilfsdaten'!{bereich},2,FALSE),\"PRÜFEN\"))"
            ws[f"K{r}"] = f'=IF(OR($I{r}="",$J{r}="",$J{r}=0),"",$I{r}/$J{r})'
            ws[f"N{r}"] = ArrayFormula(f"N{r}", (
                f'=IF(OR($K{r}="",$G{r}="",$C{r}=""),"",IF($K{r}<5,"-",IFERROR({_stamm("N", r)},IFERROR('
                f'_xlfn.SWITCH({_sap_format(1, r)},"K812","111444","K814","VWPAL","K835","99C159"),"PRÜFEN"))))'))
            ws[f"Q{r}"] = ArrayFormula(f"Q{r}", (
                f'=IF(OR($C{r}="",$G{r}="",$I{r}="",$J{r}="",$J{r}=0),"",IF($N{r}="-",0,ROUNDUP(($I{r}/$J{r})/'
                f'IFERROR({_stamm("M", r)},IFERROR({_stamm("M", r, "A")},IF($N{r}="111444",30,60))),0)))'))
            ws[f"R{r}"] = ArrayFormula(f"R{r}", (
                f'=IF(OR($K{r}="",$G{r}="",$C{r}=""),"",IFERROR({_stamm("R", r)},IFERROR('
                f'_xlfn.SWITCH({_sap_format(3, r)},"K810","003147","K811","004147"),"PRÜFEN")))'))
    stamm = wb.create_sheet("Stammdaten")
    stamm.append(["Werk", "Abladestelle", "Lagerort", "Lagerort SAP", "Bestellnr. *", "VW NR.", "Norm NR.",
                  "Artikel", "Menge", "Füllmenge", "Packeinheiten", "Anzahl Pro Lage", "Anzahl ", "Paletten",
                  "Typ Ladehilfsmittel", "Paletten Gewicht", "Palettenanzahl", "KLT Art"])
    stamm.append(["14", "VW", "KOD72", 8000000014, None, "N-1", 999100299, 0.01, None, 50, None, 10, 30, 111444,
                  None, None, None, "003147"])
    # schon vorhanden: AB01 + NX ohne Teile-Nr, mit eigener Fuellmenge und Verpackung
    stamm.append(["WERK-1", "KUNDE A GMBH", "AB01", 8000000001, None, None, NX, None, None, 77, None, None, 30,
                  "EUROP/2", None, None, None, "SCH"])
    werke = wb.create_sheet("Werke")
    for zeile in (["Abladestelle", "Firmenname", "Werk"], ["33", "KUNDE Z CV", "WZ1"], ["AB01", "KUNDE A GMBH", "WERK-1"]):
        werke.append(zeile)                                            # "33" als Text wie in der echten Vorlage
    mali = wb.create_sheet("Maliteslimalan")
    for zeile in (["Teslimat yeri", "Malı teslim alan"], ["33", "8000000033"], ["AB01", "8000000001"],
                  ["33-ALT", "8000000033"]):            # andere Schreibweise desselben Lagerorts
        mali.append(zeile)
    wb.create_sheet("Bestellnr.").append(["Teslimat yeri", "Malı teslim alan"])
    hd = wb.create_sheet("Almanca Hilfsdaten")
    hd.append(["Norm Kodu", "Malzeme Kodu", "Norm Kodu", "Kutu Ici", "Malzeme Açıklaması", "Norm Kodu",
               "Malzeme Ağırlığı", None, "Art", "Gewicht"])
    hd.append([NX, "TZ-1", NX, 1000, "x", NX, 0.0034, None, "EUROP", 25])   # NX: zwei Kunden ->
    hd.append([NX, "TA-1", NX, 88, "x", NX, 0.044, None, "EUROP/2", 10])     #     Konflikt -> "PRÜFEN"
    hd.append([NY, "TY-1", NY, 500, "x", NY, 0.01, None, "003147", 0.57])
    for name, ref in (("Hilfsdaten_Artikel", "A1:B4"), ("Hilfsdaten_Fuellmengen", "C1:E4"),
                      ("Hilfsdaten_Gewichte", "F1:G4")):
        hd.add_table(Table(displayName=name, ref=ref))
    sapf = wb.create_sheet("SAP Format Neu (Endtabelle)")
    sapf.append(["Malı teslim alan", "Malzeme", "Ambalajlama Çeşidi", "Tanım", "Ambalaj Malzeme Kodu"])
    sapf.append([8000000014, 999100299, 1, "PALET", "K812"])
    sapf.append([8000000014, 999100299, 3, "KLT - KUTU", "K810"])
    wb.save(pfad)
    return pfad


def _formel_ableitung():
    spalten = ["Werk", "Abladestelle", "Lagerort", "Lagerort SAP", "VW NR.", "Norm NR.", "Artikel", "Füllmenge",
               "Anzahl Pro Lage", "Anzahl ", "Paletten", "Paletten Gewicht", "KLT Art", "KLT Gewicht"]
    stamm = pd.DataFrame([
        ["WZ1", "KUNDE Z", "33", 8000000033, "TZ-1", NX, 0.044, 200, 16, 64, "EUROP", 25, "003147", 0.57],
        ["WERK-1", "KUNDE A GMBH", "AB01", 8000000001, "TA-1", NX, 0.044, 88, None, 30, "EUROP", 25, "SCH", 0.4],
        ["", "KUNDE X", "KX", 8000000009, "TY-1", NY, 0.01, 500, None, None, None, None, "", None],
    ], columns=spalten)
    leer = pd.DataFrame()
    return sd.Ableitung(stamm, pd.DataFrame([{"Abladestelle": "KX", "Firmenname": "KUNDE X", "Werk": "KUNDE X"}]),
                        pd.DataFrame([{"Teslimat yeri": "KX", "Malı teslim alan": "8000000009"}]), leer, leer)


def _eintragen(mappe, blatt, zeilen):
    for r, (lagerort, norm, menge) in zeilen.items():
        mappe.setze(blatt, f"C{r}", lagerort)
        mappe.setze(blatt, f"G{r}", norm)
        mappe.setze(blatt, f"I{r}", menge)
    return {r: xl.zeile_auswerten(mappe, blatt, r, ["A", "B", "D", "E", "F", "H", "J", "K", "N", "Q", "R"]) for r in zeilen}


def test_alte_vorlage_zeigt_den_fehler_beim_eintippen(tmp_path):
    """So sah es beim Nutzer aus: 33 eingetippt (Zahl), in "Werke" steht "33"
    (Text) -> PRÜFEN; Norm-Nr bei zwei Kunden -> Teile-Nr/Fuellmenge PRÜFEN."""
    m = xl.Mappe(_baue_formel_vorlage(tmp_path / "alt.xlsx"))
    w = _eintragen(m, "Almanca", {5: (33, NX, 10000)})[5]
    assert (w["A"], w["D"], w["F"], w["J"]) == ("PRÜFEN", "PRÜFEN", "PRÜFEN", "PRÜFEN")
    assert isinstance(w["K"], xl.XlErr) and isinstance(w["N"], xl.XlErr)          # #WERT! in der ganzen Zeile


def test_neue_vorlage_findet_alles_beim_eintippen(tmp_path):
    alt = _baue_formel_vorlage(tmp_path / "alt.xlsx")
    erg = sd.schreibe_vorlage(alt, _formel_ableitung())
    neu = tmp_path / "neu.xlsx"
    neu.write_bytes(erg.datei)
    assert erg.neue_zeilen == 2 and erg.ergaenzte_zeilen == 1
    assert "ergänzt: VW NR., Artikel" in erg.status[1]                 # AB01: nur leere Felder gefuellt
    m = xl.Mappe(neu)
    for blatt in ("Almanca", "DHL UPS"):
        m.leere_eingaben()
        w = _eintragen(m, blatt, {5: (33, NX, 10000), 6: ("33", NX, 10000), 7: ("ab01", NX, 880),
                                  8: ("KX", NY, 5000)})
        for r in (5, 6):                                               # 33 als Zahl und als Text
            assert (w[r]["A"], w[r]["B"], w[r]["D"]) == ("WZ1", "KUNDE Z", 8000000033), (blatt, r)
            assert (w[r]["F"], w[r]["H"], w[r]["J"], w[r]["K"]) == ("TZ-1", 0.044, 200, 50), (blatt, r)
            assert (w[r]["N"], w[r]["Q"], w[r]["R"]) == ("EUROP", 1, "003147"), (blatt, r)
        # AB01: eigene Teile-Nr (gleiche Norm-Nr, anderer Kunde); vorhandene Werte (77, EUROP/2) bleiben
        assert (w[7]["F"], w[7]["J"], w[7]["N"], w[7]["R"]) == ("TA-1", 77, "EUROP/2", "SCH"), blatt
        # ohne Verpackungsdaten: PRÜFEN statt 0 / #DIV/0!, Rest aus den Stammdaten bzw. Werke
        assert (w[8]["A"], w[8]["D"], w[8]["F"], w[8]["J"]) == ("KUNDE X", 8000000009, "TY-1", 500), blatt
        assert (w[8]["N"], w[8]["Q"], w[8]["R"]) == ("PRÜFEN", 1, "PRÜFEN"), blatt
        assert not [(r, s, v) for r, z in w.items() for s, v in z.items() if isinstance(v, xl.XlErr)], blatt


def test_vorlage_zweimal_schreiben_aendert_nichts_mehr(tmp_path):
    erste = tmp_path / "erste.xlsx"
    erste.write_bytes(sd.schreibe_vorlage(_baue_formel_vorlage(tmp_path / "alt.xlsx"), _formel_ableitung()).datei)
    erg = sd.schreibe_vorlage(erste, _formel_ableitung())
    assert erg.neue_zeilen == 0 and erg.ergaenzte_zeilen == 0
    zweite = tmp_path / "zweite.xlsx"
    zweite.write_bytes(erg.datei)
    a, b = openpyxl.load_workbook(erste), openpyxl.load_workbook(zweite)
    for blatt, ref in (("Almanca", "A5"), ("Almanca", "F5"), ("Almanca", "N5"), ("DHL UPS", "J6")):
        assert _ftext(a[blatt][ref].value) == _ftext(b[blatt][ref].value), (blatt, ref)
    assert isinstance(b["DHL UPS"]["F5"].value, ArrayFormula)
    with zipfile.ZipFile(zweite) as z:
        assert 'cm="1"' not in z.read("xl/worksheets/sheet2.xml").decode()   # ohne metadata.xml kein cm


def test_verbessere_formel_wiederholbar_und_gleiche_bereiche():
    f = ('=IF(OR($K5="",$G5="",$C5=""),"",IFERROR(_xlfn.XLOOKUP(1,(Stammdaten!$C$2:$C$1733=$C5)*'
         '(Stammdaten!$G$2:$G$2632=$G5),Stammdaten!$N$2:$N$1733),"PRÜFEN"))')
    neu, arten = ys.verbessere_formel(f, "N", 5, 100)
    assert arten == {"typ", "leer", "empf"}
    assert neu.count("$2632") == 8 and "$1733" not in neu              # gleich grosse Bereiche fuer XLOOKUP
    assert '(Stammdaten!$N$2:$N$2632<>"")' in neu and '(Stammdaten!$C$2:$C$2632&""=$C5&"")' in neu
    assert '(Stammdaten!$D$2:$D$2632&""=$D5&"")' in neu                # Ersatz per Warenempfaenger
    assert ys.verbessere_formel(neu, "N", 5, 100) == (neu, set())
    a = '=IF($C7="","",IFERROR(VLOOKUP($C7,Werke!$A:$C,3,FALSE),"PRÜFEN"))'
    neu_a, arten_a = ys.verbessere_formel(a, "A", 7, 500)
    assert arten_a == {"typ", "stamm", "empf"} and ys.braucht_array("A", neu_a)
    assert ys.verbessere_formel(neu_a, "A", 7, 500)[0] == neu_a
    assert not ys.braucht_array("K", '=IF(OR($I5="",$J5=""),"",$I5/$J5)')
    d = '=IF($C7="","",IFERROR(VLOOKUP($C7,Maliteslimalan!$A:$B,2,FALSE),"PRÜFEN"))'
    assert "Stammdaten!$D$2:$D$500&" not in ys.verbessere_formel(d, "D", 7, 500)[0]   # D sucht nicht per D


def test_teile_nr_von_anderem_werk_desselben_kunden(tmp_path, vorlage):
    zeilen = [_bedarf_zeile("W1", "PL1", "4500000101", 8000000101, "Kunde J GmbH & Co. KG", NY, "2026-01-05", 100,
                            2000000101, "KUNDE J WERK 1", 500, 0.01, teile="J-77"),
              _bedarf_zeile("W2", "PL2", "4500000102", 8000000102, "KUNDE J GMBH & CO.KG", NY, "2026-02-05", 100,
                            2000000102, "KUNDE J WERK 2", 500, 0.01, teile="")]
    sap = ys.lade_bedarf(_schreibe(tmp_path / "EXPORT_20260301_100000.xlsx", BEDARF_KOPF, zeilen))
    abl = sd.leite_ab([], sap, vorlage)
    werk2 = _zeile(abl, "PL2", NY)
    assert werk2["VW NR."] == "J-77" and "anderes Werk" in werk2["Quelle"]
    assert (werk2["Füllmenge"], werk2["Artikel"]) == (500, 0.01)


# --- Kunden-Info (Avis, Spedition, Verpackung je Warenempfaenger) + Zugaenge ------------

def _kunden_info(*zeilen):
    """Tabelle wie Blatt "Kunden-Info": (Warenempfänger, Avis, Frist, Spedition, Verpackung, Hinweise,
    Palette, KLT-Art, Max)."""
    spalten = ["Warenempfänger", "Avis", "Avis-Frist / Abholung", "Spedition / Portal", "Verpackung", "Hinweise",
               "Palette", "KLT-Art", "Max. Kisten je Palette"]
    df = pd.DataFrame(list(zeilen), columns=spalten)
    df["2er-Nr"], df["Kunde"] = 2000000999, "Kunde"
    return df.reindex(columns=ys.KUNDEN_INFO_SPALTEN)


def _zugaenge():
    return pd.DataFrame([{"Portal": "Portal B", "Link": "https://portal.example", "Benutzer": "dispo",
                          "Passwort": "geheim-123", "Für": "Kunde B"}]).reindex(columns=ys.ZUGAENGE_SPALTEN)


def _leere_ableitung():
    leer = pd.DataFrame()
    return sd.Ableitung(pd.DataFrame(columns=list(sd.STAMMDATEN_SPALTEN.values())), leer, leer, leer, leer)


def test_kunden_info_formeln_in_der_vorlage(tmp_path):
    ki = _kunden_info((8000000033, "Portal Z", "2 Tage vorher", "Spedition Z", "Europalette + KLT", "kein Mix",
                       "EUROP", "003147", 32))
    erg = sd.schreibe_vorlage(_baue_formel_vorlage(tmp_path / "alt.xlsx"), _formel_ableitung(), kunden_info=ki,
                              zugaenge=_zugaenge())
    neu = tmp_path / "neu.xlsx"
    neu.write_bytes(erg.datei)
    wb = openpyxl.load_workbook(neu)
    assert {"Kunden-Info", "Zugänge"} <= set(wb.sheetnames)
    assert [c.value for c in wb["Kunden-Info"][1]] == ys.KUNDEN_INFO_SPALTEN
    assert (wb["Almanca"]["AG4"].value, wb["Almanca"]["AH4"].value) == ("Avis / Abholung", "Kunden-Hinweise")
    assert isinstance(wb["DHL UPS"]["AG7"].value, ArrayFormula)
    m = xl.Mappe(neu)
    for blatt in ("Almanca", "DHL UPS"):
        m.leere_eingaben()
        w = _eintragen(m, blatt, {5: (33, NX, 10000), 6: ("KX", NY, 500)})
        ag = {r: xl.zelle_wert(m, blatt, f"AG{r}") for r in (5, 6, 7)}
        ah = xl.zelle_wert(m, blatt, "AH5")
        assert ag[5] == "Portal Z · 2 Tage vorher · Spedition Z" and ah == "Europalette + KLT · kein Mix", blatt
        assert ag[6] == "" and ag[7] == "", blatt          # Warenempfaenger ohne Kunden-Info / leere Zeile
        assert w[5]["D"] == 8000000033
    geladen = ys.lade_vorlage(neu)
    assert geladen.kunden_info[8000000033]["Avis / Abholung"] == "Portal Z · 2 Tage vorher · Spedition Z"
    # zweites Schreiben ohne Kunden-Info: Blaetter und Formeln bleiben
    zweit = sd.schreibe_vorlage(neu, _formel_ableitung())
    with zipfile.ZipFile(io.BytesIO(zweit.datei)) as z, zipfile.ZipFile(neu) as a:
        assert set(a.namelist()) == set(z.namelist())


def test_planung_zeigt_kunden_info_ohne_passwoerter(exporte, vorlage, tmp_path):
    ki = _kunden_info((8000000002, "Portal B", "2 Tage vorher", "Spedition B", "Europalette + KLT",
                       "Deckel auf die Palette", "EUROP", "003147", None),
                      (2000000003, "per Mail", "", "", "", "UPS-Kunden-Nr. X", "", "", None))
    neu = tmp_path / "mit_kunden.xlsx"
    neu.write_bytes(sd.schreibe_vorlage(vorlage.pfad, _leere_ableitung(), kunden_info=ki,
                                        zugaenge=_zugaenge()).datei)
    v = ys.lade_vorlage(neu)
    assert v.probleme == [] and set(v.kunden_info) == {8000000002, 2000000003}
    daten = ys.lade_und_berechne({t: (p, STICHTAG.date()) for t, p in exporte.items()}, v)
    erg, wb = _plane(daten, v)
    assert "Zugänge" not in wb.sheetnames and "Kunden-Info" in wb.sheetnames
    alm = wb["Almanca"]
    r = _zeilen(alm)[A_PAL]
    assert alm.cell(row=r, column=33).value == "Portal B · 2 Tage vorher · Spedition B"
    assert alm.cell(row=r, column=34).value == "Europalette + KLT · Deckel auf die Palette"
    assert (alm["AG4"].value, alm["AH4"].value) == ("Avis / Abholung", "Kunden-Hinweise")
    dhl = wb["DHL UPS"]
    r = _zeilen(dhl)[A_EINZEL]
    assert (dhl.cell(row=r, column=33).value, dhl.cell(row=r, column=34).value) == ("per Mail", "UPS-Kunden-Nr. X")
    with zipfile.ZipFile(io.BytesIO(erg.datei)) as z:
        assert not any(b"geheim-123" in z.read(n) for n in z.namelist())
    assert erg.almanca.loc[erg.almanca["Norm-Nr"] == A_PAL, "Avis / Abholung"].iloc[0].startswith("Portal B")


def test_kundenblatt_verpackung_in_der_ableitung(tmp_path, vorlage, alte_planungen):
    zeilen = [_bedarf_zeile("W9", "PL9", "4500000901", 8000000901, "KUNDE N", NY, "2026-03-02", 1000,
                            2000000901, "KUNDE N", 250, 0.02, teile="N-1"),
              _bedarf_zeile("W9", "PL9", "4500000902", 8000000901, "KUNDE N", NX, "2026-03-02", 1000,
                            2000000901, "KUNDE N", 500, 0.03, teile="N-2"),
              _bedarf_zeile("", "", "4500000090", 8000000090, "KUNDE K GMBH", K1, "2026-03-02", 1000,
                            2000000090, "KUNDE K GMBH", 88, 0.044, teile="K-1")]
    sap = ys.lade_bedarf(_schreibe(tmp_path / "EXPORT_20260302_100000.xlsx", BEDARF_KOPF, zeilen))
    ki = pd.concat([_kunden_info((8000000901, "", "", "", "1/2 Europalette + Karton", "", "EUROP/2", "SCH", 40)),
                    _kunden_info((8000000090, "", "", "", "", "", 111444, "003147", None))])
    regeln = pd.DataFrame([{"Warenempfänger": 8000000901, "Norm-Nr": NX, "Palette": "EUROP", "KLT-Art": "003147",
                            "Max. Kisten je Palette": 80, "Anzahl Pro Lage": 16, "Quelle": "Kundenblatt Test"}])
    abl = sd.leite_ab(alte_planungen, sap, vorlage, kunden_info=ki, artikel_regeln=regeln)
    kunde = _zeile(abl, "PL9", NY)                       # nur SAP: Verpackung aus dem Kundenblatt
    assert (kunde["Paletten"], kunde["KLT Art"], kunde["Anzahl "]) == ("EUROP/2", "SCH", 40)
    assert "Paletten: Kundenblatt" in kunde["Quelle"] and "Anzahl: Kundenblatt" in kunde["Quelle"]
    artikel = _zeile(abl, "PL9", NX)                     # Artikel-Regel vor der Kundenzeile
    assert (artikel["Paletten"], artikel["KLT Art"], artikel["Anzahl "], artikel["Anzahl Pro Lage"]) == (
        "EUROP", "003147", 80, 16)
    assert "Kundenblatt (Artikel)" in artikel["Quelle"]
    beobachtet = _zeile(abl, 8000000090, K1)              # eigene Beobachtung (alte Planung) gewinnt
    assert (beobachtet["Paletten"], beobachtet["Anzahl "]) == ("EUROP", 48)


def test_lagerort_anders_geschrieben_findet_ueber_warenempfaenger(tmp_path):
    """SAP schreibt den Lagerort anders als die Stammdaten (z. B. "AB1-270X" statt
    "AB1"): Teile-Nr, Füllmenge, Palette, KLT kommen über Warenempfänger + Norm-Nr."""
    neu = tmp_path / "neu.xlsx"
    neu.write_bytes(sd.schreibe_vorlage(_baue_formel_vorlage(tmp_path / "alt.xlsx"), _formel_ableitung()).datei)
    m = xl.Mappe(neu)
    for blatt in ("Almanca", "DHL UPS"):
        m.leere_eingaben()
        w = _eintragen(m, blatt, {5: ("33-ALT", NX, 10000)})[5]
        assert ys._artikelnr(w["D"]) == 8000000033, blatt
        assert (w["F"], w["J"], w["N"], w["R"]) == ("TZ-1", 200, "EUROP", "003147"), blatt


def test_fehlende_formel_in_einer_zeile_wird_ergaenzt(tmp_path):
    alt = _baue_formel_vorlage(tmp_path / "alt.xlsx")
    wb = openpyxl.load_workbook(alt)
    wb["Almanca"]["N6"] = None                          # wie in der echten Vorlage: Zeile 6 ohne Paletten-Formel
    wb.save(alt)
    erg = sd.schreibe_vorlage(alt, _formel_ableitung())
    assert any("fehlende Formel" in k for k in erg.korrekturen)
    neu = tmp_path / "neu.xlsx"
    neu.write_bytes(erg.datei)
    n6 = openpyxl.load_workbook(neu)["Almanca"]["N6"].value
    assert isinstance(n6, ArrayFormula) and "$K6" in n6.text and "$K5" not in n6.text
    m = xl.Mappe(neu)
    assert _eintragen(m, "Almanca", {6: (33, NX, 10000)})[6]["N"] == "EUROP"


def test_klt_oder_karton_nur_wenn_eindeutig(tmp_path, vorlage):
    """Nutzt ein Kunde mit derselben Palette KLT und Karton (je Artikel), wird
    KLT/Karton nicht auf andere Artikel übertragen - bei nur einer Art schon."""
    S6, K3 = 999100076, 999100093
    plan = _alte_planung(tmp_path / "W49_Planung_01.12_Test.xlsx", [
        [("AB7", 8000000070, "T-71", S1, 0.02, "1800", 60, 30, "", "europ/2", 10, 1, "sch", 0.4),
         ("Kunde S", None, "T-74", S4, 0.01, "4000", 500, 8, "", "europ/2", 10, 1, 3147, 0.57),
         (None, None, "T-76", S6, 0.01, "500", 100, 5, "", "europ/2", 10, 1, "", None)],
        [("Kunde K", 8000000090, "K-1", K1, 0.04, "8448", 176, 48, "", "europ", 25, 1, 3147, 0.57),
         (None, 8000000090, "K-3", K3, 0.04, "1000", 100, 10, "", "europ", 25, 1, "", None)],
    ], plants=[("AB7", 8000000070)])
    abl = sd.leite_ab([sd.lese_alte_planung(plan)], None, vorlage)
    gemischt = _zeile(abl, "AB7", S6)
    assert gemischt["Paletten"] == "EUROP/2" and gemischt["KLT Art"] == ""     # offen statt geraten
    eindeutig = _zeile(abl, "Kunde K", K3)
    assert eindeutig["KLT Art"] == "003147" and "KLT Art: gleicher Kunde" in eindeutig["Quelle"]
