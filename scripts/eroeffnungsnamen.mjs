// Deutsche Namen der Eröffnungen. Was hier fehlt, heißt in der App nur wie die ganze Eröffnung:
// lieber der Name der Familie als ein halb übersetzter Name.

const FAMILIEN = {
  'Alekhine Defense': 'Aljechin-Verteidigung', "Anderssen's Opening": 'Anderssen-Eröffnung', 'Benko Gambit': 'Wolga-Gambit',
  'Benko Gambit Accepted': 'Wolga-Gambit', 'Benko Gambit Declined': 'Wolga-Gambit', 'Benoni Defense': 'Benoni-Verteidigung',
  'Bird Opening': 'Bird-Eröffnung', "Bishop's Opening": 'Läuferspiel', 'Blackmar-Diemer Gambit': 'Blackmar-Diemer-Gambit',
  'Blackmar-Diemer Gambit Accepted': 'Angenommenes Blackmar-Diemer-Gambit', 'Blackmar-Diemer Gambit Declined': 'Abgelehntes Blackmar-Diemer-Gambit',
  'Blumenfeld Countergambit': 'Blumenfeld-Gambit', 'Blumenfeld Countergambit Accepted': 'Blumenfeld-Gambit', 'Bogo-Indian Defense': 'Bogoljubow-Indische Verteidigung',
  'Borg Defense': 'Borg-Verteidigung', 'Caro-Kann Defense': 'Caro-Kann-Verteidigung', 'Catalan Opening': 'Katalanische Eröffnung',
  'Center Game': 'Mittelgambit', 'Center Game Accepted': 'Mittelgambit', 'Colle System': 'Colle-System', 'Czech Defense': 'Tschechische Verteidigung',
  'Danish Gambit': 'Nordisches Gambit', 'Danish Gambit Accepted': 'Nordisches Gambit', 'Danish Gambit Declined': 'Nordisches Gambit',
  'Dutch Defense': 'Holländische Verteidigung', 'East Indian Defense': 'Indische Verteidigung', 'Elephant Gambit': 'Elefantengambit',
  'English Defense': 'Englische Verteidigung', 'English Opening': 'Englische Eröffnung', 'English Orangutan': 'Orang-Utan-Eröffnung',
  'Englund Gambit': 'Englund-Gambit', 'Englund Gambit Declined': 'Englund-Gambit', 'Four Knights Game': 'Vierspringerspiel',
  'French Defense': 'Französische Verteidigung', 'Grob Opening': 'Grobs Angriff', 'Grünfeld Defense': 'Grünfeld-Indische Verteidigung',
  'Hippopotamus Defense': 'Nilpferd-Verteidigung', 'Horwitz Defense': 'Horwitz-Verteidigung', 'Hungarian Opening': 'Ungarische Eröffnung',
  'Indian Defense': 'Indische Verteidigung', 'Italian Game': 'Italienische Partie', "King's Gambit": 'Königsgambit',
  "King's Gambit Accepted": 'Angenommenes Königsgambit', "King's Gambit Declined": 'Abgelehntes Königsgambit', "King's Indian Attack": 'Königsindischer Angriff',
  "King's Indian Attack, with Bf5": 'Königsindischer Angriff', "King's Indian Attack, with e6": 'Königsindischer Angriff',
  "King's Indian Defense": 'Königsindische Verteidigung', "King's Knight Opening": 'Königsspringerspiel', "King's Pawn Game": 'Königsbauernspiel',
  "King's Pawn Opening": 'Königsbauernspiel', 'Latvian Gambit': 'Lettisches Gambit', 'Latvian Gambit Accepted': 'Lettisches Gambit',
  'Lion Defense': 'Löwenverteidigung', 'London System': 'Londoner System', 'London System, with Bd3': 'Londoner System', 'London System, with Be2': 'Londoner System',
  'Mexican Defense': 'Mexikanische Verteidigung', 'Modern Defense': 'Moderne Verteidigung', 'Robatsch Defense': 'Moderne Verteidigung',
  'Neo-Grünfeld Defense': 'Neo-Grünfeld-Indische Verteidigung', 'Nimzo-Indian Defense': 'Nimzowitsch-Indische Verteidigung', 'Nimzo-Larsen Attack': 'Larsen-Eröffnung',
  'Nimzowitsch Defense': 'Nimzowitsch-Verteidigung', 'Old Indian Defense': 'Altindische Verteidigung', 'Owen Defense': 'Owen-Verteidigung',
  "Petrov's Defense": 'Russische Verteidigung', 'Philidor Defense': 'Philidor-Verteidigung', 'Pirc Defense': 'Pirc-Verteidigung',
  'Polish Defense': 'Polnische Verteidigung', 'Polish Opening': 'Orang-Utan-Eröffnung', 'Polish Opening, with d5': 'Orang-Utan-Eröffnung',
  'Ponziani Opening': 'Ponziani-Eröffnung', 'Portuguese Opening': 'Portugiesische Eröffnung', "Queen's Gambit": 'Damengambit',
  "Queen's Gambit Accepted": 'Angenommenes Damengambit', "Queen's Gambit Declined": 'Abgelehntes Damengambit', "Queen's Indian Defense": 'Damenindische Verteidigung',
  "Queen's Indian Defense, with e3": 'Damenindische Verteidigung', "Queen's Indian Defense, with e3, Bb4+ Line": 'Damenindische Verteidigung',
  "Queen's Indian Accelerated": 'Damenindische Verteidigung', "Pseudo Queen's Indian Defense": 'Damenindische Verteidigung',
  "Queen's Pawn Game": 'Damenbauernspiel', "Queen's Pawn, Mengarini Attack": 'Damenbauernspiel', 'Rapport-Jobava System': 'Jobava-System',
  'Rapport-Jobava System, with e6': 'Jobava-System', 'Richter-Veresov Attack': 'Richter-Weressow-Angriff', 'Ruy Lopez': 'Spanische Partie',
  'Réti Opening': 'Réti-Eröffnung', 'Scandinavian Defense': 'Skandinavische Verteidigung', 'Scotch Game': 'Schottische Partie',
  'Semi-Slav Defense': 'Halbslawische Verteidigung', 'Semi-Slav Defense Accepted': 'Halbslawische Verteidigung', 'Sicilian Defense': 'Sizilianische Verteidigung',
  'Slav Defense': 'Slawische Verteidigung', 'Slav Indian': 'Slawische Verteidigung', 'Sodium Attack': 'Durkin-Eröffnung', 'St. George Defense': 'Sankt-Georgs-Verteidigung',
  'Tarrasch Defense': 'Tarrasch-Verteidigung', 'Three Knights Opening': 'Dreispringerspiel', 'Torre Attack': 'Torre-Angriff', 'Trompowsky Attack': 'Trompowsky-Angriff',
  "Van't Kruijs Opening": "Van't-Kruijs-Eröffnung", 'Vienna Game': 'Wiener Partie', 'Vienna Gambit, with Max Lange Defense': 'Wiener Gambit',
  'Zukertort Opening': 'Zukertort-Eröffnung', 'Zukertort Defense': 'Zukertort-Eröffnung', 'Rat Defense': 'Rattenverteidigung', 'Goldsmith Defense': 'Goldschmidt-Verteidigung',
  'Kangaroo Defense': 'Känguru-Verteidigung', 'Pterodactyl Defense': 'Pterodactylus-Verteidigung', 'Montevideo Defense': 'Montevideo-Verteidigung',
  'Australian Defense': 'Australische Verteidigung', 'Basque Opening': 'Baskische Eröffnung', 'Global Opening': 'Global-Eröffnung',
  'Irish Gambit': 'Irisches Gambit', 'Global': 'Global-Eröffnung', 'Vulture Defense': 'Geierverteidigung', 'Fried Fox Defense': 'Fried-Fox-Verteidigung',
  'Creepy Crawly Formation': 'Creepy-Crawly-Aufbau', Formation: 'Freier Aufbau', 'Dresden Opening': 'Dresdner Eröffnung', 'Yusupov-Rubinstein System': 'Jussupow-Rubinstein-System', 'Lasker Simul Special': 'Lasker-Spezial',
}

/** Varianten mit eigenem deutschem Namen. */
const VARIANTEN = {
  'Classical Variation': 'Klassische Variante', Classical: 'Klassische Variante', 'Classical Defense': 'Klassische Verteidigung', 'Classical Attack': 'Klassischer Angriff',
  Closed: 'Geschlossene Variante', 'Closed Variation': 'Geschlossene Variante', Open: 'Offene Variante', 'Open Defense': 'Offene Verteidigung',
  'Exchange Variation': 'Abtauschvariante', Exchange: 'Abtauschvariante', 'Delayed Exchange Variation': 'Verzögerte Abtauschvariante', 'Advance Variation': 'Vorstoßvariante', Advance: 'Vorstoßvariante',
  'Two Knights Defense': 'Zweispringerspiel im Nachzuge', 'Two Knights Attack': 'Zweispringervariante', 'Two Knights Variation': 'Zweispringervariante', 'Two Knights System': 'Zweispringervariante',
  'Three Knights Variation': 'Dreispringervariante', 'Four Knights Variation': 'Vierspringervariante', 'Normal Variation': 'Normalvariante', 'Normal Defense': 'Normalvariante', 'Main Line': 'Hauptvariante', 'Standard Line': 'Hauptvariante',
  'Fianchetto Variation': 'Fianchetto-Variante', Fianchetto: 'Fianchetto-Variante', 'Fianchetto Defense': 'Fianchetto-Verteidigung', 'Fianchetto Attack': 'Fianchetto-Angriff',
  'Symmetrical Variation': 'Symmetrievariante', Symmetrical: 'Symmetrievariante', 'Symmetrical Defense': 'Symmetrievariante', 'Dragon Variation': 'Drachenvariante', 'Accelerated Dragon': 'Beschleunigter Drache', 'Hyperaccelerated Dragon': 'Hyperbeschleunigter Drache',
  'Orthodox Defense': 'Orthodoxe Verteidigung', 'Orthodox Variation': 'Orthodoxe Variante', 'Modern Variation': 'Moderne Variante', 'Modern Variations': 'Moderne Variante', 'Modern Attack': 'Moderner Angriff', 'Modern Line': 'Moderne Variante', 'Modern Defense': 'Moderne Verteidigung',
  "King's English Variation": 'Königsenglisch', "King's English": 'Königsenglisch', 'Anglo-Indian Defense': 'Anglo-Indische Verteidigung', 'Anglo-Slav Variation': 'Anglo-Slawische Variante', 'Anglo-Grünfeld Defense': 'Anglo-Grünfeld-Verteidigung',
  'Berlin Defense': 'Berliner Verteidigung', 'Open Berlin Defense': 'Berliner Verteidigung', 'Closed Berlin Defense': 'Berliner Verteidigung', 'Spanish Variation': 'Spanische Variante', 'Scotch Gambit': 'Schottisches Gambit', 'Scotch Variation': 'Schottische Variante',
  "Bishop's Gambit": 'Läufergambit', 'Four Pawns Attack': 'Vierbauernangriff', 'Three Pawns Attack': 'Dreibauernangriff', 'Two Pawns Attack': 'Zweibauernangriff', 'Wing Gambit': 'Flügelgambit', 'Vienna Gambit': 'Wiener Gambit', 'Vienna Variation': 'Wiener Variante',
  'Giuoco Piano': 'Giuoco Piano', 'Giuoco Pianissimo': 'Giuoco Pianissimo', 'Evans Gambit': 'Evans-Gambit', 'Evans Gambit Accepted': 'Evans-Gambit', 'Evans Gambit Declined': 'Abgelehntes Evans-Gambit', 'Hungarian Defense': 'Ungarische Verteidigung',
  'Scandinavian Variation': 'Skandinavische Variante', 'Czech Variation': 'Tschechische Variante', 'Russian Variation': 'Russische Variante', 'Austrian Attack': 'Österreichischer Angriff', 'Austrian Defense': 'Österreichische Verteidigung', 'Portuguese Gambit': 'Portugiesisches Gambit', 'Portuguese Variation': 'Portugiesische Variante',
  'Budapest Gambit': 'Budapester Gambit', 'Budapest Gambit Accepted': 'Budapester Gambit', 'London System': 'Londoner System', 'Accelerated London System': 'Beschleunigtes Londoner System', 'Leningrad Variation': 'Leningrader Variante', 'Stonewall Variation': 'Stonewall-Variante', 'Stonewall Defense': 'Stonewall-Verteidigung', 'Stonewall Attack': 'Stonewall-Angriff',
  'Moscow Variation': 'Moskauer Variante', 'Old Benoni': 'Altes Benoni', 'Retreat Variation': 'Rückzugsvariante', 'Quiet Variation': 'Ruhige Variante', 'Semi-Tarrasch Defense': 'Verbesserte Tarrasch-Verteidigung', 'Semi-Slav': 'Halbslawischer Aufbau', 'Semi-Slav Defense': 'Halbslawischer Aufbau',
  'Smith-Morra Gambit': 'Morra-Gambit', 'Smith-Morra Gambit Accepted': 'Angenommenes Morra-Gambit', 'Smith-Morra Gambit Declined': 'Abgelehntes Morra-Gambit', 'Colle System': 'Colle-System', 'Torre Attack': 'Torre-Angriff', 'French Variation': 'Französische Variante', 'Italian Variation': 'Italienische Variante', 'Dutch Variation': 'Holländische Variante', 'Sicilian Variation': 'Sizilianische Variante',
  'English Variation': 'Englische Variante', 'English Attack': 'Englischer Angriff', 'Polish Variation': 'Polnische Variante', 'Slav Variation': 'Slawische Variante', "King's Indian Variation": 'Königsindische Variante', "King's Indian Attack": 'Königsindischer Angriff', "King's Knight's Gambit": 'Springergambit', "King's Knight Variation": 'Königsspringervariante',
  'Yugoslav Attack': 'Jugoslawischer Angriff', 'Yugoslav Variation': 'Jugoslawische Variante', 'Pin Variation': 'Fesselungsvariante', 'Poisoned Pawn Variation': 'Vergifteter Bauer', 'Endgame Variation': 'Endspielvariante', 'Old Variation': 'Alte Variante', 'Traditional Variation': 'Traditionelle Variante', 'Central Variation': 'Zentrumsvariante',
  'Grand Prix Attack': 'Grand-Prix-Angriff', 'Four Knights System': 'Vierspringervariante', 'Three Knights Game': 'Dreispringerspiel', 'Sicilian Two Knights': 'Zweispringervariante', 'Halloween Gambit': 'Halloween-Gambit', 'Frankenstein-Dracula Variation': 'Frankenstein-Dracula-Variante', 'Bayonet Attack': 'Bajonettangriff', 'Norwegian Defense': 'Norwegische Verteidigung',
  'Orthodox Exchange Variation': 'Abtauschvariante', "Queen's Knight Variation": 'Damenspringervariante', "Queen's Indian Variation": 'Damenindische Variante', 'Catalan Variation': 'Katalanische Variante', 'Ukrainian Variation': 'Ukrainische Variante', 'Swedish Variation': 'Schwedische Variante', 'Prague Variation': 'Prager Variante', 'Lithuanian Variation': 'Litauische Variante', 'Finnish Variation': 'Finnische Variante',
  'Reversed Sicilian': 'Sizilianisch im Anzuge', 'Reversed French': 'Französisch im Anzuge', 'Philidor Countergambit': 'Philidor-Gegengambit', 'Spanish Countergambit': 'Spanisches Gegengambit', 'Knight Variation': 'Springervariante', 'Copenhagen Defense': 'Kopenhagener Verteidigung', 'Slav Gambit': 'Slawisches Gambit', 'Polish Gambit': 'Polnisches Gambit', 'Danish Gambit': 'Nordisches Gambit',
  'Dutch Defense': 'Holländische Verteidigung', 'Benoni-Indian Defense': 'Benoni-Indische Verteidigung', "Fool's Mate": 'Narrenmatt', 'Greek Gift': 'Griechisches Geschenk', 'Baltic Defense': 'Baltische Verteidigung', 'Wayward Queen Attack': 'Früher Damenausfall', 'Napoleon Attack': 'Napoleon-Angriff', 'Double Muzio Gambit': 'Doppeltes Muzio-Gambit',
}

/** Eigennamen: hier genügt es, „Variation“, „Attack“ und so weiter zu übersetzen. */
const EIGENNAMEN = {
  Najdorf: 'Najdorf', Winawer: 'Winawer', Morphy: 'Morphy', Sämisch: 'Sämisch', Tarrasch: 'Tarrasch', Chigorin: 'Tschigorin', Falkbeer: 'Falkbeer', 'Richter-Rauzer': 'Richter-Rauser',
  "O'Kelly": "O'Kelly", Scheveningen: 'Scheveninger', Meran: 'Meraner', Kieseritzky: 'Kieseritzky', Alapin: 'Alapin', Panov: 'Panow', 'Accelerated Panov': 'Panow', Kan: 'Kan', McCutcheon: 'McCutcheon', Steinitz: 'Steinitz',
  Averbakh: 'Awerbach', Albin: 'Albin', Taimanov: 'Taimanow', Nimzowitsch: 'Nimzowitsch', Rubinstein: 'Rubinstein', 'Lasker-Pelikan': 'Sweschnikow', Sveshnikov: 'Sweschnikow', Kalashnikov: 'Kalaschnikow', Schliemann: 'Jänisch', Jaenisch: 'Jänisch', Marshall: 'Marshall',
  Harrwitz: 'Harrwitz', Staunton: 'Staunton', Spielmann: 'Spielmann', McDonnell: 'McDonnell', Karpov: 'Karpow', Capablanca: 'Capablanca', 'Cambridge Springs': 'Cambridge-Springs', Botvinnik: 'Botwinnik', Bogoljubow: 'Bogoljubow',
  Sozin: 'Sosin', Salvio: 'Salvio', Petrosian: 'Petrosjan', 'Kasparov-Petrosian': 'Petrosjan', Paulsen: 'Paulsen', Lasker: 'Lasker', Hanham: 'Hanham', Rosentreter: 'Rosentreter', Romanishin: 'Romanischin', Philidor: 'Philidor', Noteboom: 'Noteboom',
  Muzio: 'Muzio', Mayet: 'Mayet', Keres: 'Keres', Janowski: 'Janowski', Cunningham: 'Cunningham', Allgaier: 'Allgaier', Teichmann: 'Teichmann', Tartakower: 'Tartakower', Spassky: 'Spasski', Smyslov: 'Smyslow', Ragozin: 'Ragosin', Horwitz: 'Horwitz',
  Göring: 'Göring', Breyer: 'Breyer', Anderssen: 'Anderssen', Alekhine: 'Aljechin', 'Alekhine-Chatard': 'Aljechin-Chatard', Urusov: 'Urussow', Stafford: 'Stafford', Schlechter: 'Schlechter', Mieses: 'Mieses', Maróczy: 'Maróczy', Fischer: 'Fischer', Euwe: 'Euwe',
  Damiano: 'Damiano', Cozio: 'Cozio', Cochrane: 'Cochrane', Chebanenko: 'Tschebanenko', Boleslavsky: 'Boleslawski', 'Nyezhmetdinov-Rossolimo': 'Rossolimo', Rossolimo: 'Rossolimo', 'Max Lange': 'Max-Lange', Greco: 'Greco', Zaitsev: 'Saizew', Lolli: 'Lolli',
  Tennison: 'Tennison', Ponziani: 'Ponziani', Mikenas: 'Mikenas', 'Mikenas-Carls': 'Mikenas-Carls', Veresov: 'Weressow', Kmoch: 'Kmoch', Uhlmann: 'Uhlmann', Blackburne: 'Blackburne', Bronstein: 'Bronstein', Makogonov: 'Makogonow', Manhattan: 'Manhattan', Bird: 'Bird', "Bird's": 'Bird',
  Krause: 'Krause', Westphalian: 'Westfälische', Lisitsyn: 'Lisitzyn', Reti: 'Réti', Réti: 'Réti', Geller: 'Geller', Larsen: 'Larsen', Trompowsky: 'Trompowsky', Panteldakis: 'Panteldakis', Elephant: 'Elefanten', Zukertort: 'Zukertort', Pillsbury: 'Pillsbury', Agincourt: 'Agincourt', "From's": 'From', Lemberger: 'Lemberger',
}
const ART = { Variation: 'Variante', Attack: 'Angriff', Defense: 'Verteidigung', Gambit: 'Gambit', System: 'System', Countergambit: 'Gegengambit', Counterattack: 'Gegenangriff', Line: 'Variante' }

function variante(name) {
  if (VARIANTEN[name]) return VARIANTEN[name]
  const kern = name.replace(/ (Accepted|Declined|Deferred)$/, '')
  const [, eigen, art] = /^(.+) (Variation|Attack|Defense|Gambit|System|Countergambit|Counterattack|Line)$/.exec(kern) ?? []
  if (!eigen || !EIGENNAMEN[eigen]) return null
  const vorsatz = name.endsWith('Accepted') ? 'Angenommenes ' : name.endsWith('Declined') ? 'Abgelehntes ' : ''
  const n = EIGENNAMEN[eigen]
  // „Meraner Variante“, aber „Najdorf-Variante“
  return vorsatz + (/(aner|inger|sche)$/.test(n) ? `${n} ${ART[art]}` : `${n}-${ART[art]}`)
}

function familie(name) {
  if (FAMILIEN[name]) return FAMILIEN[name]
  const m = /^(.+) (Opening|Defense|Attack|Gambit|System)( Accepted| Declined)?$/.exec(name.replace(/,.*$/, ''))
  if (!m) return name
  return `${m[1].replace(/ /g, '-')}-${{ Opening: 'Eröffnung', ...ART }[m[2]]}`
}

/** „Sicilian Defense: Najdorf Variation, English Attack“ → „Sizilianische Verteidigung|Najdorf-Variante“ */
export function deutscherName(englisch) {
  const [f, rest = ''] = englisch.split(': ')
  const teil = variante(rest.split(', ')[0])
  return teil ? `${familie(f)}|${teil}` : familie(f)
}
