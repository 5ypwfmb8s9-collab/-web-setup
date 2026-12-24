import type { ReactNode } from 'react'
import { CircleCheck, Ellipsis, Share, SquarePlus } from 'lucide-react'
import { Knopf } from '../bausteine/Bedienung'
import { Liste, Ueberschrift } from '../bausteine/Liste'
import { Unterseite } from '../bausteine/Rahmen'
import { installiere, istIos, laeuftAlsApp, useInstallierbar } from '../installieren'

function Schritte({ children }: { children: ReactNode[] }) {
  return (
    <ol className="mt-3 flex flex-col gap-3">
      {children.map((c, i) => (
        <li key={i} className="flex items-start gap-3 text-[15.5px] leading-[22px]">
          <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-karte-hoch text-[13.5px] font-semibold">{i + 1}</span>
          <span>{c}</span>
        </li>
      ))}
    </ol>
  )
}

export function MehrInstallieren() {
  const angebot = useInstallierbar()
  return (
    <Unterseite titel="Als App installieren" ziel="/mehr">
      {laeuftAlsApp() ? (
        <p className="flex items-center gap-2.5 text-[15.5px] leading-[22px]"><CircleCheck aria-hidden="true" className="size-6 shrink-0 text-gut" />Zentrum läuft schon als App.</p>
      ) : (
        <>
          <p className="text-[15.5px] leading-[22px]">Danach startet Zentrum vom Startbildschirm, füllt den ganzen Bildschirm und läuft auch ohne Internet.</p>
          {angebot ? (
            <Knopf art="haupt" className="mt-5 min-h-[50px] w-full" onClick={() => void installiere()}>Zentrum installieren</Knopf>
          ) : istIos() ? (
            <Schritte>
              <>Öffne diese Seite in Safari.</>
              <>Tippe auf <Share aria-hidden="true" className="mx-0.5 inline size-[19px] align-[-3px] text-weg" /> „Teilen“. Falls du es nicht siehst, tippe zuerst auf <Ellipsis aria-hidden="true" className="mx-0.5 inline size-[19px] align-[-4px] text-weg" />.</>
              <>Wähle <SquarePlus aria-hidden="true" className="mx-0.5 inline size-[19px] align-[-3px] text-weg" /> „Zum Home-Bildschirm“ und bestätige.</>
            </Schritte>
          ) : (
            <Schritte>
              <>Öffne das Menü deines Browsers.</>
              <>Wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.</>
            </Schritte>
          )}
          {istIos() && <p className="mt-4 text-[14px] leading-5 text-leise">Safari und die App speichern getrennt. Deinen Fortschritt nimmst du unter „Einstellungen“, „Fortschritt mitnehmen“ als Datei mit in die App.</p>}
        </>
      )}
    </Unterseite>
  )
}

const QUELLEN: { name: string; wofuer: string; lizenz: string; adresse: string }[] = [
  { name: 'Stockfish 19', wofuer: 'Berechnet Gegner, Vorschläge und Bewertungen. Browser-Fassung von Nathan Rugg.', lizenz: 'GNU GPL 3.0', adresse: 'https://github.com/nmrugg/stockfish.js' },
  { name: 'Lichess-Aufgaben', wofuer: 'Alle Taktikaufgaben stammen aus echten Partien auf Lichess.', lizenz: 'CC0, gemeinfrei', adresse: 'https://database.lichess.org/#puzzles' },
  { name: 'Lichess-Partien', wofuer: 'Daraus stammen die Stellungen im Strategie-Training.', lizenz: 'CC0, gemeinfrei', adresse: 'https://database.lichess.org/' },
  { name: 'Töne der Figuren', wofuer: 'Echte Figuren und Go-Steine auf einem Brett, aufgenommen von zachrau, Hongsungbock und IENBA.', lizenz: 'CC0, gemeinfrei', adresse: 'https://freesound.org/s/556387/' },
  { name: 'Töne der Signale', wofuer: 'Echte Klangstäbe, Marimba, Flügel und Harfe, aufgenommen von Versilian Studios.', lizenz: 'CC0, gemeinfrei', adresse: 'https://github.com/sgossner/VCSL' },
  { name: 'Eröffnungsnamen', wofuer: 'Gesammelt von Lichess, für die App ins Deutsche übertragen.', lizenz: 'CC0, gemeinfrei', adresse: 'https://github.com/lichess-org/chess-openings' },
  { name: 'Schachfiguren „papercut“ von Nikolay Anzarov', wofuer: 'Leicht vereinfacht, auch im App-Symbol.', lizenz: 'CC BY 4.0', adresse: 'https://nikoichu.itch.io/' },
  { name: 'Jost und Familjen Grotesk', wofuer: 'Die beiden Schriften der App.', lizenz: 'SIL OFL 1.1', adresse: 'https://fontsource.org/fonts/jost' },
  { name: 'chess.js', wofuer: 'Prüft alle Schachregeln.', lizenz: 'BSD 2-Clause', adresse: 'https://github.com/jhlywa/chess.js' },
  { name: 'Anthropic SDK', wofuer: 'Verbindung zu Claude.', lizenz: 'Apache 2.0', adresse: 'https://github.com/anthropics/anthropic-sdk-typescript' },
  { name: 'ios-haptics', wofuer: 'Verfahren, mit dem das iPhone beim Ziehen klopft.', lizenz: 'MIT', adresse: 'https://github.com/tijnjh/ios-haptics' },
  { name: 'Lucide', wofuer: 'Symbole der Oberfläche.', lizenz: 'ISC', adresse: 'https://lucide.dev' },
  { name: 'React', wofuer: 'Grundlage der Oberfläche.', lizenz: 'MIT', adresse: 'https://react.dev' },
]

export function MehrUeber() {
  return (
    <Unterseite titel="Über Zentrum" ziel="/mehr">
      <p className="text-[15.5px] leading-[22px]">Zentrum zeigt dir, wie starke Spieler denken: welche Idee hinter einem Zug steckt, was der Gegner plant und worauf es in einer Stellung ankommt.</p>

      <Ueberschrift>Datenschutz</Ueberschrift>
      <p className="text-[15px] leading-[21px]">Partien, Fortschritt und Einstellungen bleiben auf diesem Gerät, ohne Anmeldung und ohne Werbung. Nur wenn du die Erklärungen von Claude einrichtest, gehen Züge und Stellungen an Anthropic. Löschst du die App oder ihre Daten im Browser, ist auch dein Fortschritt weg. Unter „Fortschritt mitnehmen“ kannst du vorher eine Datei davon speichern.</p>

      <Ueberschrift>Quellen und Lizenzen</Ueberschrift>
      <Liste>
        {QUELLEN.map((q) => (
          <a key={q.name} href={q.adresse} target="_blank" rel="noopener noreferrer" className="group flex hover:bg-karte-hoch/60">
            <span className="ml-4 flex-1 border-linie py-2.5 pr-4 group-not-first:border-t">
              <span className="flex items-baseline justify-between gap-3 text-[16px] leading-[21px]"><span>{q.name}</span><span className="shrink-0 text-[13.5px] text-leise">{q.lizenz}</span></span>
              <span className="mt-px block text-[13.5px] leading-[18px] text-leise">{q.wofuer}</span>
            </span>
          </a>
        ))}
      </Liste>
      <p className="mt-3 text-[14.5px] leading-5 text-leise">
        Zentrum selbst steht unter der GNU GPL 3.0. Du darfst den
        {' '}<a href="https://github.com/5ypwfmb8s9-collab/-web-setup/tree/claude/schachtrainer-zentrum" target="_blank" rel="noopener noreferrer" className="text-weg underline underline-offset-2">Quellcode</a>{' '}
        ansehen, ändern und weitergeben. Hier stehen die vollständigen Lizenztexte{' '}
        <a href={`${import.meta.env.BASE_URL}engine/Copying.txt`} target="_blank" rel="noopener noreferrer" className="text-weg underline underline-offset-2">von Stockfish</a> und{' '}
        <a href={`${import.meta.env.BASE_URL}lizenzen.txt`} target="_blank" rel="noopener noreferrer" className="text-weg underline underline-offset-2">der übrigen Pakete</a>.
      </p>
      <p className="mt-3 text-[14.5px] leading-5 text-leise">Fassung vom {new Date(__GEBAUT__).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
    </Unterseite>
  )
}
