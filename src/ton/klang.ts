// Berechnete Klänge: Signale aus weichen Einzeltönen. Die Figuren selbst sind Aufnahmen, siehe
// figuren.ts. Ihre berechneten Gegenstücke hier springen nur ein, solange die Aufnahmen fehlen.

export type Klang =
  | 'zug' | 'schlagen' | 'rochade' | 'schach' | 'umwandlung' | 'unerlaubt'
  | 'sieg' | 'niederlage' | 'remis' | 'richtig' | 'falsch' | 'geschafft' | 'bonus' | 'tick'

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

/** So lange gleitet die Figur, bevor sie aufsetzt. */
const GLEITEN = 0.07

/**
 * Schwere Holzfigur setzt auf dem Brett auf. Holz klingt in unharmonischen Teiltönen, die hohen
 * verstummen zuerst. Dazu kommen der trockene Anschlag und der tiefe Körper des Bretts.
 */
function aufsetzen(ctx: Ctx, ziel: AudioNode, t: number, laut = 1, hoehe = 1) {
  stoss(ctx, ziel, { t, f: 1500 * hoehe, guete: 0.7, laut: 0.75 * laut, dauer: 0.012 })
  stoss(ctx, ziel, { t, f: 520 * hoehe, guete: 1.6, laut: 1.5 * laut, dauer: 0.045 })
  ;[[1, 0.42, 0.075], [2.42, 0.2, 0.042], [4.1, 0.08, 0.022]].forEach(([n, l, d]) => schwingung(ctx, ziel, { t, f: 410 * n * hoehe, laut: l * laut, dauer: d, anschlag: 0.001 }))
  schwingung(ctx, ziel, { t, f: 175 * hoehe, f2: 120 * hoehe, laut: 0.6 * laut, dauer: 0.11, anschlag: 0.002 })
}

/** Filz auf Holz: leises Reiben, das bis zum Aufsetzen anschwillt. */
function gleiten(ctx: Ctx, ziel: AudioNode, t: number, laut = 1, dauer = GLEITEN) {
  const quelle = ctx.createBufferSource()
  quelle.buffer = rauschPuffer(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 0.8
  filter.frequency.setValueAtTime(700, t)
  filter.frequency.linearRampToValueAtTime(1250, t + dauer)
  const huelle = ctx.createGain()
  huelle.gain.setValueAtTime(0.0001, t)
  huelle.gain.exponentialRampToValueAtTime(0.16 * laut, t + dauer * 0.75)
  huelle.gain.exponentialRampToValueAtTime(0.0001, t + dauer + 0.015)
  quelle.connect(filter).connect(huelle).connect(ziel)
  quelle.start(t)
  quelle.stop(t + dauer + 0.02)
}

/** Ein ganzer Zug: gleiten und aufsetzen. */
function ziehen(ctx: Ctx, ziel: AudioNode, t: number, laut = 0.7, hoehe = 1) {
  gleiten(ctx, ziel, t, laut)
  aufsetzen(ctx, ziel, t + GLEITEN, laut, hoehe)
}

/** Weicher Ton mit etwas Oberton, wie ein Glockenspiel. */
function glocke(ctx: Ctx, ziel: AudioNode, t: number, f: number, laut = 0.22, dauer = 0.34) {
  schwingung(ctx, ziel, { t, f, laut, dauer, anschlag: 0.006 })
  schwingung(ctx, ziel, { t, f: f * 2, laut: laut * 0.32, dauer: dauer * 0.6, anschlag: 0.004 })
  schwingung(ctx, ziel, { t, f: f * 3.01, laut: laut * 0.1, dauer: dauer * 0.35, anschlag: 0.003 })
}

/** Gedeckter Ton mit Obertönen, damit er auch auf kleinen Lautsprechern trägt. */
function dumpf(ctx: Ctx, ziel: AudioNode, t: number, f: number, laut: number, dauer: number) {
  schwingung(ctx, ziel, { t, f, f2: f * 0.9, laut, dauer, art: 'triangle', anschlag: 0.006 })
  schwingung(ctx, ziel, { t, f: f * 2, f2: f * 1.8, laut: laut * 0.45, dauer: dauer * 0.7, art: 'triangle', anschlag: 0.006 })
}

/** Leises Zeichen nach einem Zug, der Schach bietet. */
export function schachglocke(ctx: Ctx, ziel: AudioNode, t: number) {
  glocke(ctx, ziel, t, 784, 0.12, 0.26)
}

export function umwandlungsglocken(ctx: Ctx, ziel: AudioNode, t: number) {
  ;[659.3, 784, 1046.5].forEach((f, i) => glocke(ctx, ziel, t + i * 0.07, f, 0.14, 0.3))
}

const REZEPTE: Record<Klang, (ctx: Ctx, z: AudioNode, t: number) => void> = {
  zug: (c, z, t) => ziehen(c, z, t),
  // Figur trifft Figur, die geschlagene kippt zur Seite.
  schlagen: (c, z, t) => {
    gleiten(c, z, t, 0.7, 0.04)
    aufsetzen(c, z, t + 0.04, 0.55, 1.6)
    aufsetzen(c, z, t + 0.085, 0.85, 0.92)
    aufsetzen(c, z, t + 0.17, 0.16, 1.9)
  },
  rochade: (c, z, t) => {
    ziehen(c, z, t, 0.68)
    ziehen(c, z, t + 0.13, 0.6, 0.88)
  },
  schach: (c, z, t) => {
    ziehen(c, z, t)
    schachglocke(c, z, t + GLEITEN + 0.02)
  },
  umwandlung: (c, z, t) => {
    ziehen(c, z, t)
    umwandlungsglocken(c, z, t + 0.13)
  },
  // Handy-Lautsprecher geben unter 300 Hz kaum etwas wieder. Tiefe Signale brauchen Obertöne.
  unerlaubt: (c, z, t) => {
    dumpf(c, z, t, 290, 0.2, 0.08)
    dumpf(c, z, t + 0.1, 260, 0.2, 0.1)
  },
  sieg: (c, z, t) => [523.3, 659.3, 784, 1046.5].forEach((f, i) => glocke(c, z, t + 0.14 + i * 0.11, f, 0.22, i === 3 ? 0.9 : 0.4)),
  niederlage: (c, z, t) => [440, 349.2, 293.7].forEach((f, i) => glocke(c, z, t + 0.14 + i * 0.16, f, 0.2, i === 2 ? 0.8 : 0.4)),
  remis: (c, z, t) => [440, 440].forEach((f, i) => glocke(c, z, t + 0.14 + i * 0.18, f, 0.19, 0.4)),
  richtig: (c, z, t) => {
    glocke(c, z, t, 659.3, 0.2, 0.16)
    glocke(c, z, t + 0.08, 987.8, 0.2, 0.34)
  },
  falsch: (c, z, t) => {
    dumpf(c, z, t, 349, 0.24, 0.13)
    dumpf(c, z, t + 0.13, 262, 0.26, 0.26)
  },
  geschafft: (c, z, t) => [659.3, 830.6, 987.8, 1318.5].forEach((f, i) => glocke(c, z, t + i * 0.075, f, 0.19, i === 3 ? 0.6 : 0.24)),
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
