# DISPO PRO

Werkzeugsammlung mit mehreren Reitern: **Ladelisten** (automatisierte
Verarbeitung von Excel-Ladelisten) und **Reklamationen**
(Ausfallfracht-Dashboard). Weitere Werkzeuge folgen.

## Reiter: Ladelisten

Datei(en) hochladen, die Verarbeitung laeuft automatisch, am Ende steht
die fertige `.xlsx`-Datei zum Download bereit.

## Ablauf

1. Eine oder mehrere Excel-Dateien mit dem Blatt **"Avis Lade Listen"**
   hochladen (Zeile 1 = Ueberschriften, Daten ab Zeile 2, identische
   Spaltenstruktur in allen Dateien).
2. Alle Dateien werden auf die 7 Kernspalten (Abholtag, Empfaenger Name,
   Empfaenger Ort, Abladestelle, Plan VL, PAL, Brutto) abgebildet und zu
   einem gemeinsamen Datensatz zusammengefuehrt (Reihenfolge bleibt
   erhalten, keine Sortierung/Deduplizierung, PAL-Spalte bleibt roh/
   unbearbeitet) und als Blatt "Avis Lade Listen" in die Ausgabe geschrieben.
3. Fuer jeden eindeutigen Wert in Spalte K ("Plan VL") wird ein eigenes
   Blatt "LKW &lt;Wert&gt;" mit den zugehoerigen Positionen, Summenformeln,
   Bestaetigungs- und Unterschriftsbereich sowie Druckeinstellungen erzeugt.
   Ein Zusatz wie "-2" (z.B. "BOHDT978-2") gilt als eigenstaendige Kennung
   und bekommt ein eigenes Blatt. Spalte L ("LKW VL") wird bewusst NICHT
   verwendet, da sie in echten Exporten haeufig leer ist.
4. Automatisierte Validierungen pruefen das Ergebnis (Zuordnung,
   Reihenfolge, Summen, Layout, Druckbereich). Schlaegt eine Pruefung fehl,
   wird keine Datei zum Download angeboten.

## Planungsabgleich (optional)

Zusaetzlich zu den Avis-Dateien kann optional eine Planungsdatei (mit dem
Blatt "Planung für Staplerfahrer") hochgeladen werden. Dann wird die
Ausgabedatei um zwei weitere Blaetter ergaenzt:

- **"Planung für Staplerfahrer"**: 1:1-Kopie des Original-Blatts (Werte,
  Formatierung, Spaltenbreiten, verbundene Zellen) - Spalte J ("LKW") wird
  dabei anhand der Abladestelle (Spalte B "KAPI" = Abladestelle in den
  Avis-Daten) neu befuellt. Abladestellen aus einer festen Ignorier-Liste
  (KXG, BAU90, BAU50, CTCT, UPSOR, ACHG, PT02, da diese nie in Avis-Listen
  vorkommen) werden dabei nicht angefasst.
- **"Abweichungen"**: listet je Abladestelle Unterschiede zwischen den in
  der Planung erwarteten und den tatsaechlichen VWPAL/111444-Mengen aus den
  Avis-Daten (fehlende Palette, falscher Typ, abweichende Menge) sowie
  Abladestellen, die nur in den Avis-Daten aber gar nicht in der Planung
  vorkommen.

## Reiter: Reklamationen (Ausfallfracht)

**Nur lokal auf Windows verfuegbar** (nicht auf einer zentral gehosteten
Version, z.B. Streamlit Community Cloud): der Reiter greift auf einen
Windows-/OneDrive-Ordner zu, den ein Cloud-Container nicht erreichen
kann. Auf einem nicht-Windows-System zeigt der Reiter stattdessen nur
einen Hinweis. Der Reiter **Ladelisten** hat diese Einschraenkung nicht
und funktioniert ueberall gleich (reiner Datei-Upload/-Download).

Ausfallfracht-/Storno-PDFs (Duvenbeck) werden per Drag & Drop hochgeladen:

1. Einmalig einen **Basisordner** angeben (z.B. ein mit SharePoint/OneDrive
   synchronisierter Ordner) und auf "Ordner merken" klicken - wird ab dann
   automatisch vorausgefuellt.
2. PDF reinziehen - die Datei wird inhaltlich ausgewertet (siehe unten),
   automatisch in einen Unterordner `Rechnungen_PDF` kopiert (umbenannt
   auf die Beleg-Nr.) und als Zeile in `VW_Reklamationen.xlsx` (Blatt
   "Tabelle1") erfasst.
3. Alle Felder (Status, Pruefdatum, Ergebnis, Bemerkung, ...) sind direkt
   in der Tabelle editierbar - "Aenderungen speichern" schreibt sie in die
   Excel-Datei zurueck.

**PDF-Inhalt wird ausgelesen** (nicht nur der Dateiname):
- **Beleg-Nr. und Eingangsdatum**: aus dem Kasten "Bei Zahlung bitte
  angeben" auf Seite 1 (positionsbasiert - der Wert steht direkt unter
  dem gleich weit links stehenden Label). Die Beleg-Nr. wird der neue
  Dateiname der gespeicherten PDF.
- **Abholtag**: aus dem Fliesstext ("... vom TT.MM.JJJJ" bzw.
  "Abholtag TT.MM.JJ") - eigene Spalte direkt neben Eingangsdatum.
- **Firma**: der Empfaenger (z.B. "Skoda Auto a.s.") - eigene Spalte
  direkt neben Abholtag.
- **Betrag**: der "Endbetrag" (durchsucht alle Seiten, meist auf der
  letzten).
- **Referenznummern**: die SLB-Nummern unter "Nummer:" am Dokumentende -
  wird erfasst (Spalte `Referenznummern` in der Excel-Datei), aber nicht
  in der Haupttabelle im Dashboard angezeigt.
- Wird das Layout nicht erkannt (z.B. eine anders aufgebaute PDF), faellt
  das Programm fuer Eingangsdatum auf eine Schaetzung aus dem Dateinamen
  zurueck und zeigt eine Warnung, statt falsche Werte stillschweigend
  einzutragen. Abholtag/Firma/Betrag/Referenznummern bleiben in diesem
  Fall einfach leer.
- Absender/Betreff werden anhand des Original-Dateinamens geraten (z.B.
  "Storno" im Namen -> Storno-Vorlage) und knapp gehalten (Absender
  immer "Duvenbeck", Betreff "Ausfallfracht Rechnung"/"Ausfallfracht
  Storno").

**Automatische Fallordner-Buendelung**: Wird sowohl Beleg-Nr. als auch
Abholtag erkannt, sucht das Programm im **Archiv-Basisordner** (zweites
Eingabefeld, ebenfalls merkbar; `{jahr}` im Pfad wird automatisch durch
das Jahr des Abholtags ersetzt) im Monatsordner (01-12) passend zum
Abholtag nach den drei Dateien `<JJJJMMTT>..._VW_Planung`,
`..._VW_Ladeliste`, `..._VW_Avisierung` (Trennzeichen im Dateinamen
spielen keine Rolle) und kopiert sie zusammen mit der Rechnung in einen
neuen Ordner `Fall-<Beleg-Nr>` unter dem Reklamationen-Basisordner.
Nicht gefundene Dateien werden gemeldet, nicht stillschweigend
ausgelassen.

**Bearbeitungs-Dashboard**: neben Status (Offen/In Bearbeitung/Erledigt)
zeigt/erfasst die Tabelle zusaetzlich:
- **Zugewiesen**: wer den Fall gerade bearbeitet (Auswahl: Murat Kurt,
  Okan Kocak, Alperen Konar, Levin Akarcay).
- **Ergebnis**: Auswahl Berechtigt/Unberechtigt nach Pruefung.
Die Zaehler oben zeigen sowohl die Status- als auch die
Berechtigt/Unberechtigt-Verteilung, alle in einer Zeile ausgerichtet.
Das Dashboard (Kennzahlen + Tabelle) steht ueber dem Upload-Bereich; die
Ordner-Einstellungen sind in einen Aufklapper (eingeklappt) verschoben,
damit das Dashboard direkt sichtbar ist.

Kein Power-Automate/SharePoint-Setup noetig. Die Logik dazu liegt in
`reklamation_lokal.py`.

**Alternative (mehr Automatisierung, mehr Einrichtungsaufwand):**
`reklamation_logic.py` + **[REKLAMATIONEN_SETUP.md](REKLAMATIONEN_SETUP.md)**
beschreiben einen Weg ueber Power-Automate-Flows, die Mails automatisch aus
einem Postfach in eine SharePoint-Liste erfassen (aktuell nicht in der
Oberflaeche verdrahtet, aber fertig getestet und nutzbar als Grundlage,
falls das spaeter gewuenscht ist).

## Dashboard Dispo: Ausgabedatei = Bericht für die Produktion

Im Unter-Reiter **Ausgabedatei** entsteht die Excel-Datei, die die Dispo der
Produktion in der Türkei schickt (`produktionsbericht.py`). Spaltenköpfe und
Stufen stehen zweisprachig (DE/TR), die Hinweistexte wahlweise Türkisch oder
Deutsch.

- **Übersicht** – Kurzübersicht in Blöcken nach Dringlichkeit:
  🔴 Rückstand (Ladedatum bis Stichtag, Termin überschritten) → 🟠 Engpass in
  der Reaktionszeit der Türkei (Standard 14 Tage) → 🔵 langfristig (Standard
  bis 22 Wochen); im Block ältester Liefertermin zuerst. Maßgeblich ist der
  älteste Abruf **ohne Ware** – ein Abruf, den wir nicht rechtzeitig aus
  nutzbarem Bestand oder einem rechtzeitigen Zugang liefern können; Abrufe,
  für die die Ware bei uns liegt, zählen nicht. Je Artikel drei Zeilen:
  👁 Details (Link), Norm-Nr, VW-Nr, Bestand (nur nutzbar: volle KLT je
  Charge, ohne OUT1), Bedarf Rückstand + Reaktionszeit, Unterwegs mit
  NRI-Liste, ein Status „gedeckt bis Horizont? Ja/Nein“, ältester Abruf ohne
  Ware (Liefertermin + Ladedatum) und die Notizspalten Dispo (blau) /
  Produktion (orange). Oben fünf Kacheln: die drei Blöcke, Handlungsbedarf
  (nicht gedeckt) und Unterwegs.
- **Details** – je Artikel eine große Karte: Kennzahlen (Bestand, Unterwegs,
  Fehlt, Ø Bedarf je Woche/Monat, Reichweite, erster Fehltag), dann zwei
  Diagramme:
  ① Bestandsprognose – Ist (wie die verfügbare Menge in SAP MD04: grün =
  Bestand, rot = Fehlmenge unter null, grau = Bedarf, blau = unterwegs/NRI),
  daneben Bedarf je Kunde;
  ② Vorschlag – dieselbe Prognose mit vorgeschlagenem Wareneingang (orange).
  Datum und Menge stehen daneben in gelben Feldern, vorbelegt mit der
  Fehlmenge zum Bedarfstermin (in 14-Tage-Fenstern gebündelt, Rückstand =
  sofort, aufgerundet). Wer dort z. B. „4000“ zu einem Datum einträgt, sieht
  Balken und Bestandskurve sofort neu – reine Excel-Formeln, kein Makro.
  Darunter Summe, tiefster Stand, Bestand am Ende und erster Fehltag mit
  Vorschlag. Danach die Termine: Unterwegs (NRI, Ankunft), jede Einteilung im
  Rückstand und in der Reaktionszeit mit „rechtzeitig / kommt später / fehlt“
  und Hinweis, spätere Wochen mit Fehlmenge. Druck: eine Karte je Seite. In
  der App zeigt ein Klick auf eine Zeile der Vorschau dieselbe Karte, der
  Wareneingang ist dort ebenfalls einstellbar.
- **Wochen** – Bedarf / Zulauf / Fehlt je Kalenderwoche bis zum Vorschauende.
- **Unterwegs** – alle Zugänge (ZMM1000) mit NRI.
- **Notizen-Archiv** – Notizen von Artikeln, die gerade nicht im Bericht stehen.

Deckung je Einteilung wie in `dispo_dashboard/logic.py` (Bestand, dann Zugänge
nach Ankunft); „kommt später“ + „fehlt“ ergibt genau die Fehlmenge des
Dashboards. Ø Bedarf = offene Mengen bis zum Horizont geteilt durch die
Wochen, die der Bedarfsexport abdeckt (Basis steht im Bericht). Die Zahlen
und Formeln hinter den Diagrammen liegen im ausgeblendeten Blatt
„Diagrammdaten“. Notizen: den zuletzt verschickten/zurückbekommenen Bericht
hochladen, dann werden die Notizen je Artikel übernommen. Für die
Wochenvorschau muss der Bedarfsexport aus SAP entsprechend weit reichen.

## Dashboard Dispo: EDI Veränderung

Unter-Reiter **EDI Veränderung** (`edi_vergleich.py`, Oberfläche
`edi_veraenderung_ui.py`): vergleicht den Bedarfsexport von heute mit dem vom
Vortag (montags dem vom Freitag) und zeigt, was der Kunde per EDI geändert hat.

- **Daten:** beide Bedarfsexporte zusammen mit Bestand und Zugängen hochladen –
  der ältere wird am Dateinamen (`EXPORT_JJJJMMTT_…`) als Vortag erkannt. Oder
  den Vortages-Export im Reiter selbst hochladen. Wichtig: in SAP jeden Tag mit
  **gleicher Auswahl und langem Zeitraum** ziehen (z. B. Ladedatum bis
  +6 Monate) – verglichen wird nur, was beide Exporte abdecken.
- **Vergleich je Lieferplan** (Artikel × Werk × Abladestelle) über die offene
  Menge je Ladedatum; Termine bis heute zählen als „sofort“ (umdatierter
  Rückstand ist keine Änderung). Unser Versand nimmt immer von vorne weg und
  zählt nicht als Änderung.
- **Kategorien:** ⬆️ Erhöhung · ⏪ vorgezogen · 🆕 neuer Lieferplan ·
  ⏩ nach hinten verschoben · ⬇️ reduziert / rausgenommen · ❌ Lieferplan
  entfallen · ❔ Einteilung der nächsten Tage weggefallen (vorab versendet oder
  gestrichen?) · ✔️ versendet (ausgeblendet).
- **Bewertung:** 🔴 mehr/früher innerhalb der Reaktionszeit (Standard 14 Tage)
  und der Lieferplan hat jetzt Fehlmenge · 🟠 kurzfristig mehr/früher oder
  Fehlmenge · 🔵 später, weniger oder langfristig gedeckt.
- **Reagieren:** je Änderung (und als Sammel-Mail je Werk) öffnet ✉️ eine
  E-Mail im Standard-Mailprogramm (Outlook) mit Betreff und Text (Deutsch oder
  Englisch), CC `Dispo@normgmbh.de`. Empfänger je Kundenwerk können später in
  `EDI_EMPFAENGER` (edi_vergleich.py) hinterlegt werden. Dazu Abrufkurve
  (kumuliert, Vortag ↔ heute) und Excel-Export der Änderungen.

## Reiter: Dispo Pro X Yansanayi

Eigener Bereich für **Yan Sanayi** – die vielen kleinen Firmen, die neben VW
beliefert werden. Gleicher Ablauf
wie bei VW, aber komplett getrennt von den VW-Reitern (eigene Daten, eigene
Vorlage). Logik: `yansanayi_logic.py`, Oberfläche: `yansanayi_ui.py`, Tests:
`tests/test_yansanayi.py`.

1. **Daten laden:** die 3 SAP-Listen (Bedarf, Bestand, Zugänge ZMM1000) und die
   Yan-Sanayi-Planungsvorlage zusammen hochladen – erkannt wird an den Spalten,
   der Dateiname ist egal. Die Vorlage wird auf diesem Rechner gemerkt
   (`.yansanayi_vorlage.xlsx`, nicht in GitHub); danach reichen die 3 Listen.
2. **Übersicht:** je Firma offene Menge, Rückstand, was der freie Bestand jetzt
   deckt, Gewicht, Frequenz/Auftragsart (aus „Tabelle1“ der Vorlage).
3. **Bestand & Aufträge:** Bestand je Artikel (frei / OUT1 / gesperrt K2,
   nächster Zugang) und alle Aufträge mit Deckung durch Bestand.
4. **Planung Erstellung:** Planungsdatum wählen → Planungsdatei aus der
   Vorlage mit „Almanca“ (Palette), „DHL UPS“ und „Rückstände“.
5. **Datenprüfung:** welche Felder leer bleiben oder „PRÜFEN“ zeigen würden,
   warum, und wie man es löst (inkl. Liste zum Ergänzen der Paletten-Stammdaten).

Regeln (mit den echten Exporten vom 02.12.2026 geprüft):

- **Ziel statt Abladestelle:** geplant wird je Warenempfänger + Abladestelle
  (Teslimat yeri) – zwei Firmen landen nie auf einer Palette. Fehlt die
  Abladestelle in SAP, steht in Spalte C das Werk bzw. die Warenempfänger-Nr.
  (Hinweis in Z).
- **Werte aus SAP je Auftragszeile:** Füllmenge (Kutu), Gewicht/Stk
  (Net ağırlık), Teile-Nummer des Kunden, Kunden-Bestellnr. (Referansımız)
  und Empfänger. Die Planung schreibt Werk, Firma, Lagerort, Warenempfänger,
  Teile-Nr, Gewicht und Füllmenge als Werte (Spalten A, B, C, D, F, H, J), alle
  übrigen Formeln der Vorlage bleiben. Die Vorlage hilft nur aus, wenn SAP
  keinen Wert hat (und nur bei eindeutigem Wert). Firma = Name aus „Tabelle1“
  (dort sind mehrere Werke eines Kunden unterscheidbar, in SAP heißen sie gleich).
- **Bestand:** frei = F1/F2 ohne Lagerort OUT1; Summenzeilen des SAP-Exports
  werden ignoriert. Verteilung nach Ladedatum (älteste zuerst, über alle Firmen).
- **Mengen exakt wie bestellt** (keine Aufrundung auf volle Kisten), Teilkisten
  in Spalte Z. Schalter „Auf volle Kisten aufrunden (wie VW)“ für die VW-Regel.
- **Palette oder DHL/UPS je Ziel:** unter 5 Kisten (einstellbar) geht das ganze
  Ziel zu „DHL UPS“, sonst alles zusammen nach „Almanca“. In Z der ersten Zeile
  je Ziel: Kisten und Gewicht gesamt.
- **Rückstände wie bei VW:** artikelweise, nächster Zugang (NRI) in M, gelb wenn
  die NRI bis zum Planungsdatum eintrifft; eingeplante alte Rückstände: Teile-Nr
  rot, ursprüngliches Ladedatum in L.
- **Zusatzspalten** AC–AF: Empfänger, Kunden-Bestellnr., Ladedatum, Wunschtermin.
- **Vorlage wird in der erzeugten Datei automatisch repariert** (die Vorlage
  selbst bleibt unverändert): zu kurze Nachschlage-Bereiche (z. B.
  `Werke!$A$1:$C$168`, `'Almanca Hilfsdaten'!$A$1:$B$243`) → ganze Spalten,
  „Planung für Staplerfahrer“ liest die Spalte „Teile Nummer“ statt „VW NR.“
  (sonst bleibt MALZEME leer), Überschriften „… YAN SANAYI“.

### Stammdaten aus alten Planungen ableiten

Im Reiter „Dispo Pro X Yansanayi“ unter **„🧱 Stammdaten aus alten Planungen
ableiten“** (`yansanayi_stammdaten.py`): alte Planungen (Blatt „Almanca“ im
Format „PLANUNG SAP“, z. B. `W48_Planung_24.11.xlsx`) und optional einen
SAP-Bedarfsexport über einen langen Zeitraum hochladen → je Kunde
(Warenempfänger), Abladestelle und Artikel werden abgeleitet und in das Blatt
„Stammdaten“ der Vorlage geschrieben (neue Kombinationen als neue Zeilen, bei
vorhandenen Zeilen nur leere Felder – vorhandene Werte bleiben):

- **Palettenart** (EUROP, EUROP/2, 111444) und **KLT-Art** (003147 oder SCH =
  Karton): neueste Beobachtung der Kombination, sonst was der Kunde mit
  derselben KLT-Art am häufigsten nimmt, sonst derselbe Artikel bei anderen
  Kunden.
- **Max. Kisten je Palette** (Spalte M „Anzahl“): beobachtete volle Paletten;
  KLT 003147 sonst Standard (EUROP 64 = 16 je Lage × 4, EUROP/2 32, 111444 30)
  oder die Obergrenze des Kunden (z. B. 48); Karton sonst 30. **Anzahl Pro
  Lage** nur bei KLT (16 / 8 / 10).
- **Füllmenge** = SAP-Kutu (Spalte BF), **Gewicht** = Net ağırlık (Spalte BE),
  **Teile-Nr des Kunden** = Müşteri malzemesi – jeweils die neueste SAP-Zeile
  mit Wert; sonst aus der alten Planung bzw. der Gewichtsliste, die Teile-Nr
  notfalls von einem anderen Werk desselben Kunden. Dieselbe Norm-Nr hat je
  Kunde ihre eigene Teile-Nr. Verlädt eine alte Planung eine andere Menge je
  Kiste als SAP-Kutu, steht das in der Prüfliste („Widersprüche“).
- Jeder Lagerort der Stammdaten bekommt eine Zeile in „Werke“ und
  „Maliteslimalan“ (dazu die Abladestellen-Codes aus den Planungen und der
  Tabelle „Plant → Cari“); nur Fehlendes wird ergänzt.
- **KLT oder Karton** wird nur von anderen Artikeln/Kunden übernommen, wenn
  dort immer dasselbe verladen wurde – nutzt ein Kunde je Artikel beides, bleibt es
  offen („PRÜFEN“) statt geraten.
- **Kundenblatt** (Blatt „Kunden-Info“, siehe unten): Palette, KLT-Art und max.
  Kisten je Palette des Kunden gelten für Kombinationen ohne eigene
  Beobachtung – vor Schlüssen aus anderen Artikeln oder Kunden; eine
  beobachtete volle Palette hat Vorrang (Abweichung steht in den Widersprüchen).
  Dazu Artikel-Regeln (z. B. „Artikel X: 80 KLT je Palette“).

Die **Formeln** der Planungsblätter werden so korrigiert, dass beim Eintippen
von Lagerort + Norm-Nr. alles gefunden wird (sonst „PRÜFEN“, #WERT!, #DIV/0!):
Lagerort/Norm-Nr. als Zahl oder Text (33 eingetippt ist eine Zahl, in „Werke“
steht „33“ als Text); Werk, Abladestelle, Lagerort SAP, Teile-Nr., Gewicht und
Füllmenge zuerst aus den Stammdaten für genau diesen Lagerort + Norm-Nr. (eine
Norm-Nr. bei zwei Kunden hat zwei Teile-Nr. – „Almanca Hilfsdaten“ sucht nur
je Norm-Nr. und zeigt dann „PRÜFEN“), danach wie bisher; leere
Stammdaten-Felder werden übersprungen statt als 0 gelesen. Ist der Lagerort
anders geschrieben als in den Stammdaten (z. B. „AB1-270X“ statt „AB1“),
suchen die Formeln über Warenempfänger + Norm-Nr. Fehlt in einer Zeile eine
Formel, die sonst in jeder Zeile steht (z. B. Paletten), wird sie ergänzt. Dieselben
Korrekturen bekommt jede von der App erzeugte Planungsdatei
(`ys.verbessere_formel`). `tests/excel_auswerter.py` rechnet die Formeln in den
Tests nach (XLOOKUP/LET/FILTER/UNIQUE, Tabellen, Zahl-/Text-Regeln wie Excel).

Die neue Vorlage wird direkt im Excel-XML geschrieben – Kopf-/Fußzeilenbilder,
Checkboxen und Excel-365-Formeln bleiben unverändert. Zusätzlich korrigiert:
Nachschlage-Bereiche (Stammdaten, Werke, Hilfsdaten), KLT-Gewicht für „SCH“,
Staplerfahrer-Blatt (Spalte „Teile Nummer“). Herunterladen oder mit
„✅ Neue Vorlage übernehmen“ sofort verwenden; die **Prüfliste** (Herleitung,
wo jede Zeile in der Vorlage steht, Widersprüche, Kombinationen ohne
Verpackungsdaten) gibt es als eigene Datei. In der Planung haben die
Stammdaten Vorrang (Füllmenge – abgeleitet = SAP-Kutu) bzw. füllen Lücken
(Teile-Nr, Lagerort ohne SAP-Abladestelle). Braucht das Paket `lxml`
(steht in `requirements.txt`).

### Kunden-Info: Avis, Spedition, Verpackung je Kunde

Die Vorlage kann ein Blatt **„Kunden-Info“** haben – eine Zeile je Kunde
(2er-Nr) und Warenempfänger mit Avis-Weg, Avis-Frist/Abholtag,
Spedition/Portal, Verpackung, Hinweisen, Palette, KLT-Art, max. Kisten je
Palette und Ansprechpartnern. Die Planungsblätter zeigen je Zeile in
**Spalte AG „Avis / Abholung“** und **AH „Kunden-Hinweise“** die passenden
Angaben zum Warenempfänger (Spalte D) – per Formel auch für von Hand
eingetragene Zeilen, in der von der App erzeugten Planung als Werte. Im Reiter
„Planung Erstellung“ steht nach dem Erstellen dieselbe Übersicht je Ziel.

Portal-Zugänge (Benutzer/Passwort) gehören in das Blatt **„Zugänge“** der
Vorlage. Die App übernimmt dieses Blatt **nicht** in die erzeugte
Planungsdatei, damit Passwörter nicht mit jeder Planung weitergegeben werden.
Kundendaten und Zugänge stehen nur in der (lokalen) Vorlage, nie im
Repository.

## Reiter: Scania

Planung für die Scania-Abholung aus den WebStars-Buchungen (Scheduled Booking).
Gerechnet wird mit denselben Regeln und derselben Planungsvorlage wie bei Yan
Sanayi (`scania_logic.py`, Oberfläche `scania_ui.py`).

1. Die 3 SAP-Listen (Bedarf, Bestand, Zugänge) hochladen. Die Vorlage nur
   mitschicken, wenn nicht die im Reiter Yan Sanayi gemerkte gelten soll.
2. In WebStars alle Booking-Seiten markieren, kopieren und ins Textfeld
   einfügen ("PRU: APL - ..." und die Zeilen "Teile-Nr Ordered Booked ...").
   Alternativ eine einfache Liste `PRU Teile-Nr Menge` je Zeile. Das
   Abholdatum ("Pick up date") wird übernommen, die Abrufe sind noch änderbar.
3. "Planung erstellen":
   - geplant wird genau die gebuchte Menge (Booked), nicht der ganze SAP-Bedarf;
   - Zuordnung über PRU (Muhatap tanımı) + Kundenmaterial → Norm-Nr.,
     nicht gefundene Teile-Nr. werden mit Vorschlag gelistet;
   - Spalte C = PRU wie in den Scania-Stammdaten;
   - freier Bestand (F1/F2 ohne OUT1), älteste Abrufe zuerst; ein Rest unter
     einer vollen Kiste wird nicht verschickt;
   - alles in Almanca (Scania holt alles ab, kein DHL UPS, auch bei wenigen
     Kisten) / Rückstände mit NRI.

## Zentral hosten (Streamlit Community Cloud)

Fuer Kollegen zugaenglich machen, ohne dass jeder Python lokal
installieren muss (Ladelisten funktioniert dort voll, Reklamationen
zeigt nur den Hinweis oben):

1. Auf [share.streamlit.io](https://share.streamlit.io) mit dem
   GitHub-Konto anmelden, das Zugriff auf dieses Repo hat.
2. "New app" -> Repo/Branch (`claude/ladelisten-automation-tool-ka06mv`
   oder den Ziel-Branch) und `app.py` als Startdatei auswaehlen ->
   "Deploy".

Die App ist oeffentlich erreichbar (kein Login) - jeder mit dem Link
kann sie direkt oeffnen.

## Start

**Windows, per Doppelklick:** `Start_VW_AI.bat` im Programmordner
doppelklicken - prueft Python, installiert/aktualisiert die
Abhaengigkeiten und startet das Programm; der Browser oeffnet sich
automatisch. Ein Protokoll dieses Starts landet in `start_log.txt` im
selben Ordner - bei Problemen einfach diese Datei zur Fehlersuche
schicken. Fuer einen Kollegen: den kompletten Programmordner (nicht nur
die BAT-Datei) kopieren/zippen und weitergeben, Python muss vorher
installiert sein (z.B. ueber den Microsoft Store).

**Manuell (alle Plattformen):**

```bash
pip install -r requirements.txt
streamlit run app.py
```

Anschliessend im Browser (Adresse wird im Terminal angezeigt, i.d.R.
`http://localhost:8501`) die Quelldatei(en) hochladen. Die Verarbeitung
startet automatisch, Zusammenfassung und Validierung werden angezeigt und
die fertige Datei kann per Download-Button gespeichert werden.

## Nutzung ohne Oberflaeche (CLI)

Die Verarbeitungslogik liegt getrennt von der Oberflaeche in
`ladeliste_logic.py` und laesst sich auch direkt per Kommandozeile
aufrufen:

```bash
python ladeliste_logic.py quelle1.xlsx quelle2.xlsx -o Ladelisten.xlsx
```

## Tests

```bash
pytest
```

Die Tests decken die PAL-Erkennung (inkl. Sonderfaelle wie unterschiedliche
Abstaende, Gross-/Kleinschreibung, mehrfaches Vorkommen, aehnliche aber
andere Ladungstraeger), das Zusammenfuehren mehrerer Quelldateien, die
lokale Drag-&-Drop-Erfassung (Excel-Roundtrip, PDF-Ablage,
Namenskollisionen) sowie den Abruf/Status-Update der
Power-Automate-Variante (mit simulierten HTTP-Antworten) ab.

## Dateien

- `app.py` – Streamlit-Oberflaeche (Start-Seite + Reiter Ladelisten und
  Reklamationen).
- `ladeliste_logic.py` – reine Verarbeitungslogik fuer Ladelisten
  (Zusammenfuehren, LKW-Blaetter erzeugen, Validierung), UI-unabhaengig
  und per CLI nutzbar.
- `reklamation_lokal.py` – aktive Reklamationen-Logik: PDF-Ablage +
  Excel-Erfassung im gewaehlten Basisordner, UI-unabhaengig.
- `reklamation_logic.py` – Abruf/Status-Update ueber die
  Power-Automate-Flows (Alternative, aktuell nicht in der Oberflaeche
  verdrahtet), UI-unabhaengig.
- `REKLAMATIONEN_SETUP.md` – Einrichtung der Power-Automate-Flows +
  SharePoint fuer die Power-Automate-Alternative.
- `tests/test_ladeliste_logic.py`, `tests/test_reklamation_lokal.py`,
  `tests/test_reklamation_logic.py` – pytest-Tests.
- `produktionsbericht.py` – Bericht für die Produktion (Ausgabedatei im
  Dashboard Dispo), UI-unabhaengig; Tests in `tests/test_produktionsbericht.py`.
- `yansanayi_logic.py` / `yansanayi_ui.py` – Reiter „Dispo Pro X Yansanayi“
  (Logik UI-unabhaengig); Tests in `tests/test_yansanayi.py`.
- `yansanayi_stammdaten.py` – Stammdaten aus alten Planungen + SAP-Historie
  ableiten und in die Vorlage schreiben (Tests ebenfalls in
  `tests/test_yansanayi.py`).
- `tests/excel_auswerter.py` – kleiner Excel-Formel-Auswerter für die Tests
  (rechnet die Formeln der Planungszeilen nach, wie Excel 365).
- `requirements.txt` – Python-Abhaengigkeiten.
- `.streamlit/secrets.toml.example` – Vorlage fuer die (nicht
  eingecheckte) `secrets.toml` mit den Flow-URLs (nur fuer die
  Power-Automate-Alternative noetig).
