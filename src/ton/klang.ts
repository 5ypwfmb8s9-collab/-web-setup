// Berechnete Klänge: Signale aus weichen Einzeltönen. Die Figuren selbst sind Aufnahmen, siehe
// figuren.ts. Ihre berechneten Gegenstücke hier springen nur ein, solange die Aufnahmen fehlen.

export type Klang =
  | 'zug' | 'schlagen' | 'rochade' | 'schach' | 'umwandlung' | 'unerlaubt'
  | 'start' | 'sieg' | 'niederlage' | 'remis' | 'richtig' | 'falsch' | 'geschafft' | 'bonus' | 'tick'

type Ctx = BaseAudioContext

let rauschen: { ctx: Ctx; puffer: AudioBuffer } | null = null

/** Weißes Rauschen, einmal erzeugt und wiederverwendet. */
function rauschPuffer(ctx: Ctx): AudioBuffer {
  if (rauschen?.ctx === ctx) return rauschen.puffer
  const puffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.12), ctx.sampleRate)
  const daten = puffer.getChannelData(0)
  let n = 1
  for (let i = 0; i < daten.length; i++) {
    n = (n * 16807) % 2147483647
    daten[i] = (n / 2147483647) * 2 - 1
  }
  rauschen = { ctx, puffer }
  return puffer
}

/** Eine Schwingung mit schnellem Anschlag, die von selbst ausklingt. */
function schwingung(ctx: Ctx, ziel: AudioNode, o: { t: number; f: number; f2?: number; laut: number; dauer: number; art?: OscillatorType; anschlag?: number }) {
  const osz = ctx.createOscillator()
  const huelle = ctx.createGain()
  osz.type = o.art ?? 'sine'
  osz.frequency.setValueAtTime(o.f, o.t)
  if (o.f2) osz.frequency.exponentialRampToValueAtTime(o.f2, o.t + o.dauer)
  const an = o.anschlag ?? 0.002
  huelle.gain.setValueAtTime(0.0001, o.t)
  huelle.gain.exponentialRampToValueAtTime(o.laut, o.t + an)
  huelle.gain.exponentialRampToValueAtTime(0.0001, o.t + an + o.dauer)
  osz.connect(huelle).connect(ziel)
  osz.start(o.t)
  osz.stop(o.t + an + o.dauer + 0.02)
}

function stoss(ctx: Ctx, ziel: AudioNode, o: { t: number; f: number; guete: number; laut: number; dauer: number }) {
  const quelle = ctx.createBufferSource()
  quelle.buffer = rauschPuffer(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = o.f
  filter.Q.value = o.guete
  const huelle = ctx.createGain()
  huelle.gain.setValueAtTime(o.laut, o.t)
  huelle.gain.exponentialRampToValueAtTime(0.0001, o.t + o.dauer)
  quelle.connect(filter).connect(huelle).connect(ziel)
  quelle.start(o.t)
  quelle.stop(o.t + o.dauer + 0.02)
}

/**
 * Schwere Holzfigur setzt auf dem Brett auf. Holz klingt in unharmonischen Teiltönen, die hohen
 * verstummen zuerst. Dazu kommt der trockene Anschlag. Ein tiefer Körper fehlt: Auf dem Handy klingt er nur dumpf.
 */
function aufsetzen(ctx: Ctx, ziel: AudioNode, t: number, laut = 1, hoehe = 1) {
  stoss(ctx, ziel, { t, f: 3200 * hoehe, guete: 0.7, laut: 1.1 * laut, dauer: 0.01 })
  stoss(ctx, ziel, { t, f: 1350 * hoehe, guete: 1.6, laut: 1.6 * laut, dauer: 0.03 })
  ;[[1, 0.3, 0.05], [2.42, 0.2, 0.034], [4.1, 0.1, 0.02]].forEach(([n, l, d]) => schwingung(ctx, ziel, { t, f: 880 * n * hoehe, laut: l * laut, dauer: d, anschlag: 0.001 }))
  // Feines Knistern, während die Figur zur Ruhe kommt.
  ;[[0.007, 0.5], [0.0125, 0.32], [0.0205, 0.24], [0.031, 0.14]].forEach(([ab, l]) => stoss(ctx, ziel, { t: t + ab, f: 7000, guete: 0.6, laut: l * laut, dauer: 0.003 }))
}

/** Harter, heller Knack genau am Anfang eines Signals, damit es trocken einsetzt. Er hat keine eigene Tonhöhe. */
function knack(ctx: Ctx, ziel: AudioNode, t: number, laut: number) {
  stoss(ctx, ziel, { t, f: 5600, guete: 0.6, laut, dauer: 0.004 })
  stoss(ctx, ziel, { t: t + 0.0035, f: 8000, guete: 0.6, laut: laut * 0.55, dauer: 0.003 })
}

/** Weicher Ton mit etwas Oberton, wie ein Glockenspiel. */
function glocke(ctx: Ctx, ziel: AudioNode, t: number, f: number, laut = 0.22, dauer = 0.34) {
  knack(ctx, ziel, t, laut * 1.3)
  schwingung(ctx, ziel, { t, f, laut, dauer, anschlag: 0.003 })
  schwingung(ctx, ziel, { t, f: f * 2, laut: laut * 0.45, dauer: dauer * 0.6, anschlag: 0.002 })
  schwingung(ctx, ziel, { t, f: f * 3.01, laut: laut * 0.26, dauer: dauer * 0.4, anschlag: 0.002 })
}

/** Eher tiefer Ton mit klaren Obertönen, damit er auch auf kleinen Lautsprechern trägt. */
function tief(ctx: Ctx, ziel: AudioNode, t: number, f: number, laut: number, dauer: number) {
  knack(ctx, ziel, t, laut * 0.9)
  schwingung(ctx, ziel, { t, f, f2: f * 0.9, laut, dauer, art: 'triangle', anschlag: 0.003 })
  schwingung(ctx, ziel, { t, f: f * 2, f2: f * 1.8, laut: laut * 0.45, dauer: dauer * 0.7, art: 'triangle', anschlag: 0.002 })
  schwingung(ctx, ziel, { t, f: f * 5, f2: f * 4.5, laut: laut * 0.14, dauer: dauer * 0.3, anschlag: 0.002 })
}

/** Kurzer runder Ton wie von einem Holzstab, für Beginn und Ende einer Partie. */
function stab(ctx: Ctx, ziel: AudioNode, t: number, f: number, laut = 0.3, dauer = 0.16) {
  knack(ctx, ziel, t, laut * 1.3)
  schwingung(ctx, ziel, { t, f, laut, dauer, anschlag: 0.002 })
  schwingung(ctx, ziel, { t, f: f * 2, laut: laut * 0.4, dauer: dauer * 0.5, anschlag: 0.002 })
  schwingung(ctx, ziel, { t, f: f * 3.9, laut: laut * 0.34, dauer: 0.06, anschlag: 0.001 })
}

const REZEPTE: Record<Klang, (ctx: Ctx, z: AudioNode, t: number) => void> = {
  zug: (c, z, t) => aufsetzen(c, z, t, 0.7),
  schlagen: (c, z, t) => {
    aufsetzen(c, z, t, 0.4)
    aufsetzen(c, z, t + 0.014, 0.8, 1.6)
  },
  rochade: (c, z, t) => {
    aufsetzen(c, z, t, 0.3)
    aufsetzen(c, z, t + 0.09, 0.75)
  },
  schach: (c, z, t) => aufsetzen(c, z, t, 0.7, 1.9),
  umwandlung: (c, z, t) => {
    aufsetzen(c, z, t, 0.25)
    aufsetzen(c, z, t + 0.06, 0.75)
  },
  // Handy-Lautsprecher geben unter 300 Hz kaum etwas wieder. Tiefe Signale brauchen Obertöne.
  unerlaubt: (c, z, t) => {
    tief(c, z, t, 349.2, 0.3, 0.05)
    tief(c, z, t + 0.055, 329.6, 0.3, 0.07)
  },
  start: (c, z, t) => [523.3, 784].forEach((f, i) => stab(c, z, t + i * 0.12, f)),
  sieg: (c, z, t) => [523.3, 784, 1046.5].forEach((f, i) => stab(c, z, t + 0.14 + i * 0.12, f, 0.3, i === 2 ? 0.42 : 0.16)),
  niederlage: (c, z, t) => [523.3, 392].forEach((f, i) => stab(c, z, t + 0.14 + i * 0.13, f, 0.32, i === 1 ? 0.3 : 0.16)),
  remis: (c, z, t) => [523.3, 523.3].forEach((f, i) => stab(c, z, t + 0.14 + i * 0.13, f)),
  richtig: (c, z, t) => {
    glocke(c, z, t, 587.3, 0.22, 0.12)
    glocke(c, z, t + 0.08, 880, 0.22, 0.24)
  },
  falsch: (c, z, t) => {
    tief(c, z, t, 440, 0.3, 0.12)
    tief(c, z, t + 0.09, 349.2, 0.34, 0.24)
  },
  geschafft: (c, z, t) => ([[0, 587.3, 0.14], [0.09, 880, 0.16], [0.22, 1174.7, 0.34]] as const).forEach(([ab, f, d]) => glocke(c, z, t + ab, f, 0.24, d)),
  bonus: (c, z, t) => {
    glocke(c, z, t, 1174.7, 0.15, 0.14)
    glocke(c, z, t + 0.07, 1568, 0.16, 0.26)
  },
  tick: (c, z, t) => stoss(c, z, { t, f: 1900, guete: 3, laut: 2, dauer: 0.03 }),
}

export const KLAENGE = Object.keys(REZEPTE) as Klang[]

export function erzeugeKlang(ctx: Ctx, ziel: AudioNode, klang: Klang, start: number): void {
  REZEPTE[klang](ctx, ziel, start)
}
