// Worum es in den häufigsten Eröffnungen geht: je Seite ein Satz mit den allgemein anerkannten Plänen.
// Die Züge selbst kommen immer von Stockfish, hier steht nur die Idee dahinter.
import { VARIANTEN, WEITERE_FAMILIEN } from './ideen-varianten'

export interface Eroeffnungsidee {
  w: string
  b: string
}

const IDEEN: Record<string, Eroeffnungsidee> = {
  'Königsbauernspiel': {
    w: 'Die Mitte besetzen, die Springer und Läufer entwickeln und früh rochieren.',
    b: 'Die Mitte mit e5 besetzen oder mit c5, e6 oder c6 angreifen.',
  },
  'Königsspringerspiel': {
    w: 'Den Bauern auf e5 angreifen und dabei entwickeln, danach folgt Lc4 oder Lb5.',
    b: 'Den Bauern auf e5 mit Sc6 decken und dabei entwickeln.',
  },
  'Italienische Partie': {
    w: 'Mit dem Läufer auf f7 zielen, kurz rochieren und mit c3 und d4 die Mitte besetzen.',
    b: 'Den Bauern auf e5 halten, mit Sf6 den Bauern auf e4 angreifen und später d5 spielen.',
  },
  'Spanische Partie': {
    w: 'Mit Lb5 den Springer bedrängen, der e5 deckt, dann rochieren und c3 und d4 vorbereiten.',
    b: 'Den Läufer mit a6 befragen, e5 stützen und am Damenflügel mit b5 Raum gewinnen.',
  },
  'Schottische Partie': {
    w: 'Die Mitte früh mit d4 öffnen und die Figuren schnell auf freie Linien stellen.',
    b: 'Auf d4 tauschen und mit Sf6 oder Lc5 Druck auf die weiße Mitte machen.',
  },
  'Vierspringerspiel': {
    w: 'Beide Springer entwickeln, dann mit Lb5 oder d4 um die Mitte kämpfen.',
    b: 'Ruhig entwickeln, e5 halten und mit Lb4 oder Sd4 dagegenhalten.',
  },
  'Russische Verteidigung': {
    w: 'Auf e5 schlagen, den Springer wieder nach f3 zurückziehen und mit d4 mehr Raum nehmen.',
    b: 'Statt e5 zu decken selbst e4 angreifen. Nach Sxe5 erst d6 spielen und dann auf e4 schlagen.',
  },
  'Philidor-Verteidigung': {
    w: 'Mit d4 die Mitte angreifen und den Raumvorteil zum schnellen Entwickeln nutzen.',
    b: 'Den Bauern auf e5 mit d6 fest decken und die Figuren dahinter sicher aufbauen.',
  },
  'Läuferspiel': {
    w: 'Mit dem Läufer früh auf f7 zielen und mit d3 und Sf3 ruhig weiter entwickeln.',
    b: 'Mit Sf6 den Bauern auf e4 angreifen und mit c6 und d5 um die Mitte kämpfen.',
  },
  'Wiener Partie': {
    w: 'Mit Sc3 den Bauern auf e4 decken, damit f4 als Angriff auf die Mitte möglich bleibt.',
    b: 'Mit Sf6 und d5 schnell in der Mitte dagegenhalten.',
  },
  'Wiener Gambit': {
    w: 'Mit f4 die f-Linie öffnen und dort gegen f7 angreifen.',
    b: 'Auf f4 am besten mit d5 in der Mitte antworten, statt den Bauern zu schlagen.',
  },
  'Angenommenes Königsgambit': {
    w: 'Für den Bauern die Mitte mit d4 besetzen und auf der f-Linie gegen f7 angreifen.',
    b: 'Den Mehrbauern mit g5 halten oder ihn zurückgeben und mit d5 schnell entwickeln.',
  },
  'Abgelehntes Königsgambit': {
    w: 'Mit Sf3 und c3 den Vorstoß d4 vorbereiten.',
    b: 'Mit Lc5 die kurze Rochade von Weiß erschweren und e5 mit d6 halten.',
  },
  'Ponziani-Eröffnung': {
    w: 'Mit c3 den Vorstoß d4 vorbereiten.',
    b: 'Sofort mit d5 oder Sf6 gegen den Bauern auf e4 spielen.',
  },
  'Nordisches Gambit': {
    w: 'Bis zu zwei Bauern geben, damit beide Läufer auf offenen Diagonalen zum König zielen.',
    b: 'Mit d5 einen Bauern zurückgeben und sich dafür in Ruhe entwickeln.',
  },
  'Mittelgambit': {
    w: 'Die Mitte mit d4 öffnen und lang rochieren.',
    b: 'Die weiße Dame mit Sc6 angreifen und so Zeit gewinnen.',
  },
  'Lettisches Gambit': {
    w: 'Auf e5 schlagen und den geschwächten schwarzen Königsflügel ausnutzen.',
    b: 'Mit f5 sofort die Mitte sprengen und auf der f-Linie angreifen.',
  },
  'Elefantengambit': {
    w: 'Einen Bauern gewinnen und ihn mit ruhiger Entwicklung behalten.',
    b: 'Für einen Bauern die Mitte öffnen und schneller entwickeln.',
  },
  'Skandinavische Verteidigung': {
    w: 'Auf d5 schlagen und die Dame mit Sc3 angreifen, um Zeit zu gewinnen.',
    b: 'Die Mitte sofort angreifen und den Läufer von c8 entwickeln, bevor e6 ihn einsperrt.',
  },
  'Caro-Kann-Verteidigung': {
    w: 'Mit e4 und d4 die Mitte besetzen und mehr Raum behalten.',
    b: 'Mit c6 den Vorstoß d5 stützen und den Läufer von c8 vor e6 entwickeln.',
  },
  'Französische Verteidigung': {
    w: 'Mit e5 Raum gewinnen und am Königsflügel angreifen.',
    b: 'Die weiße Mitte mit c5 angreifen und für den Läufer auf c8 ein gutes Feld suchen.',
  },
  'Sizilianische Verteidigung': {
    w: 'Mit d4 die Mitte öffnen, schneller entwickeln und am Königsflügel angreifen.',
    b: 'Mit c5 gegen d4 kämpfen und nach dem Tausch auf der c-Linie Druck machen.',
  },
  'Pirc-Verteidigung': {
    w: 'Die Mitte mit e4 und d4 besetzen und sie halten.',
    b: 'Den Läufer nach g7 stellen, rochieren und die Mitte später mit c5 oder e5 angreifen.',
  },
  'Moderne Verteidigung': {
    w: 'Die Mitte mit e4 und d4 besetzen und in Ruhe entwickeln.',
    b: 'Den Läufer nach g7 stellen und die weiße Mitte erst später mit c5 oder e5 angreifen.',
  },
  'Aljechin-Verteidigung': {
    w: 'Den Springer mit Bauern zurückdrängen und die gewonnene Mitte sichern.',
    b: 'Weiße Bauern nach vorn locken und sie danach mit d6 und c5 angreifen.',
  },
  'Nimzowitsch-Verteidigung': {
    w: 'Mit d4 die Mitte besetzen und Raum behalten.',
    b: 'Die weiße Mitte sofort mit d5 oder e5 herausfordern.',
  },
  'Damenbauernspiel': {
    w: 'Die Mitte besetzen und mit c4 oder Sf3 Druck auf d5 machen.',
    b: 'Mit d5 oder Sf6 verhindern, dass Weiß auch noch e4 spielt.',
  },
  'Damengambit': {
    w: 'Mit c4 den Bauern auf d5 angreifen und die Mitte übernehmen.',
    b: 'Den Bauern auf d5 mit e6 oder c6 stützen.',
  },
  'Abgelehntes Damengambit': {
    w: 'Druck auf d5 machen, mit Sc3 und Lg5 entwickeln und später e4 oder am Damenflügel spielen.',
    b: 'd5 halten, sicher entwickeln und sich mit c5 oder dxc4 befreien.',
  },
  'Angenommenes Damengambit': {
    w: 'Mit e3 oder e4 und Lxc4 den Bauern zurückholen und die Mitte besetzen.',
    b: 'Den Bauern nicht um jeden Preis halten, sondern mit c5 oder e5 die Mitte angreifen.',
  },
  'Slawische Verteidigung': {
    w: 'Beide Springer entwickeln, den Druck auf d5 halten und e4 vorbereiten.',
    b: 'd5 mit c6 stützen und den Läufer von c8 nach f5 oder g4 bringen.',
  },
  'Halbslawische Verteidigung': {
    w: 'Den Vorstoß e4 durchsetzen und die Mitte öffnen.',
    b: 'Erst fest stehen, dann auf c4 schlagen und mit b5 und c5 am Damenflügel spielen.',
  },
  'Tarrasch-Verteidigung': {
    w: 'Auf d5 tauschen und den vereinzelten Bauern dort angreifen.',
    b: 'Mit c5 sofort um die Mitte kämpfen und dafür einen vereinzelten Bauern in Kauf nehmen.',
  },
  'Königsindische Verteidigung': {
    w: 'Viel Raum in der Mitte nehmen und am Damenflügel mit c5 angreifen.',
    b: 'Erst rochieren, dann die Mitte mit e5 angreifen und am Königsflügel mit f5 vorrücken.',
  },
  'Grünfeld-Indische Verteidigung': {
    w: 'Mit cxd5 und e4 eine breite Mitte aufbauen und sie stützen.',
    b: 'Die weiße Mitte mit c5 und dem Läufer auf g7 unter Druck setzen.',
  },
  'Nimzowitsch-Indische Verteidigung': {
    w: 'Das Läuferpaar behalten und den Vorstoß e4 durchsetzen.',
    b: 'Mit Lb4 den Springer fesseln, so e4 kontrollieren und oft auf c3 tauschen.',
  },
  'Damenindische Verteidigung': {
    w: 'Mit g3 und Lg2 die lange Diagonale besetzen und die Mitte ausbauen.',
    b: 'Den Läufer nach b7 stellen und das Feld e4 kontrollieren.',
  },
  'Bogoljubow-Indische Verteidigung': {
    w: 'Das Schach ruhig mit Ld2 oder Sbd2 beantworten und Raum in der Mitte behalten.',
    b: 'Mit Lb4 schnell entwickeln und früh rochieren.',
  },
  'Katalanische Eröffnung': {
    w: 'Den Läufer von g2 aus gegen d5 und den Damenflügel wirken lassen.',
    b: 'd5 halten oder auf c4 schlagen und für den Läufer auf c8 ein gutes Feld suchen.',
  },
  'Londoner System': {
    w: 'Mit Lf4, e3 und c3 eine feste Mitte bauen, dann Se5 und am Königsflügel angreifen.',
    b: 'Mit c5 und Db6 die Mitte und den Bauern auf b2 angreifen.',
  },
  'Colle-System': {
    w: 'Mit e3, Ld3 und c3 alles vorbereiten und dann mit e4 die Mitte öffnen.',
    b: 'Mit c5 gegen d4 spielen und den Vorstoß e4 erschweren.',
  },
  'Torre-Angriff': {
    w: 'Mit Lg5 den Springer auf f6 bedrängen und mit e3 und c3 eine feste Mitte bauen.',
    b: 'Den Läufer mit h6 befragen und die Mitte mit c5 angreifen.',
  },
  'Trompowsky-Angriff': {
    w: 'Mit Lg5 früh den Springer auf f6 angreifen und ihn oft gegen den Läufer tauschen.',
    b: 'Den Läufer mit Se4 angreifen oder mit d5 ruhig die Mitte besetzen.',
  },
  'Richter-Weressow-Angriff': {
    w: 'Mit Sc3 und Lg5 den Vorstoß e4 vorbereiten.',
    b: 'd5 halten und mit c5 gegen die weiße Mitte spielen.',
  },
  'Holländische Verteidigung': {
    w: 'Mit g3 und Lg2 die lange Diagonale besetzen und e4 durchsetzen.',
    b: 'Mit f5 das Feld e4 kontrollieren und am Königsflügel angreifen.',
  },
  'Benoni-Verteidigung': {
    w: 'Mit dem Bauern auf d5 Raum behalten und e5 vorbereiten.',
    b: 'Den Läufer auf g7 wirken lassen und am Damenflügel mit b5 vorrücken.',
  },
  'Wolga-Gambit': {
    w: 'Den Mehrbauern behalten und sich sicher entwickeln.',
    b: 'Für einen Bauern die a- und b-Linie öffnen und dort dauerhaft Druck machen.',
  },
  'Altindische Verteidigung': {
    w: 'Raum in der Mitte behalten und in Ruhe entwickeln.',
    b: 'Mit d6 und e5 eine feste Stellung in der Mitte bauen.',
  },
  'Indische Verteidigung': {
    w: 'Mit c4 oder Sf3 Raum in der Mitte gewinnen.',
    b: 'Mit Sf6 den Vorstoß e4 erschweren und die weiße Mitte später angreifen.',
  },
  'Englische Eröffnung': {
    w: 'Das Feld d5 von der Seite kontrollieren und mit g3 und Lg2 die lange Diagonale besetzen.',
    b: 'Mit e5 oder c5 einen eigenen Anteil an der Mitte nehmen.',
  },
  'Réti-Eröffnung': {
    w: 'Die Mitte mit Figuren und c4 angreifen, statt sie sofort mit Bauern zu besetzen.',
    b: 'Die Mitte mit d5 besetzen und sicher stützen.',
  },
  'Zukertort-Eröffnung': {
    w: 'Flexibel bleiben: den Springer entwickeln, e5 verhindern und bald rochieren.',
    b: 'Die Mitte mit d5 besetzen oder mit Sf6 kontrollieren.',
  },
  'Königsindischer Angriff': {
    w: 'Mit g3, Lg2 und Rochade sicher stehen, dann mit e4 und e5 am Königsflügel angreifen.',
    b: 'Raum in der Mitte nehmen und am Damenflügel mit c5 und b5 vorrücken.',
  },
  'Bird-Eröffnung': {
    w: 'Mit f4 das Feld e5 kontrollieren und am Königsflügel angreifen.',
    b: 'Mit d5 die Mitte besetzen und den etwas offenen weißen König im Auge behalten.',
  },
  'Larsen-Eröffnung': {
    w: 'Den Läufer nach b2 stellen und von dort auf e5 und den Königsflügel zielen.',
    b: 'Mit e5 und d5 die Mitte besetzen.',
  },
  'Orang-Utan-Eröffnung': {
    w: 'Am Damenflügel Raum gewinnen und den Läufer nach b2 stellen.',
    b: 'Mit e5 die Mitte besetzen und den Bauern auf b4 angreifen.',
  },
  'Angenommenes Blackmar-Diemer-Gambit': {
    w: 'Für einen Bauern schneller entwickeln und auf der f-Linie angreifen.',
    b: 'Den Mehrbauern behalten, sicher entwickeln und rochieren.',
  },
  'Englund-Gambit': {
    w: 'Auf e5 schlagen, in Ruhe entwickeln und den Mehrbauern behalten.',
    b: 'Einen Bauern geben und mit De7 schnell gegen e5 und b2 spielen.',
  },
}

/** Die Idee zu einem Namen wie „Italienische Partie, Giuoco Piano“: die der genauesten Variante, zu der es eine gibt, sonst die der Familie. */
export function ideeZu(name: string): Eroeffnungsidee | null {
  const teile = name.split(', ')
  for (let n = teile.length; n > 0; n--) {
    const gesucht = teile.slice(0, n).join(', ')
    const paar = VARIANTEN[gesucht] ?? WEITERE_FAMILIEN[gesucht]
    if (paar) return { w: paar[0], b: paar[1] }
    if (IDEEN[gesucht]) return IDEEN[gesucht]
  }
  return null
}

/** Für die Prüfung, ob es jede Eröffnung der Tabellen im Buch gibt. */
export const BESCHRIEBEN = [...Object.keys(IDEEN), ...Object.keys(WEITERE_FAMILIEN), ...Object.keys(VARIANTEN)]
