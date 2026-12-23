// Klänge der App, vollständig berechnet. Es gibt keine Tondateien: Holzklopfen aus Rauschen
// und gedämpften Schwingungen, Signale aus weichen Einzeltönen. So entsteht kein Lizenzproblem
// und die Töne funktionieren ohne Netz.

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

/** Holzfigur auf Holzbrett: heller Anschlag, kurzer hohler Körper, etwas Tiefe. */
function klopfen(ctx: Ctx, ziel: AudioNode, t: number, laut = 1, hoehe = 1) {
  stoss(ctx, ziel, { t, f: 2300 * hoehe, guete: 0.9, laut: 1.15 * laut, dauer: 0.022 })
  stoss(ctx, ziel, { t, f: 780 * hoehe, guete: 2.4, laut: 1.3 * laut, dauer: 0.05 })
  schwingung(ctx, ziel, { t, f: 330 * hoehe, f2: 250 * hoehe, laut: 0.5 * laut, dauer: 0.07 })
  schwingung(ctx, ziel, { t, f: 155 * hoehe, f2: 110 * hoehe, laut: 0.55 * laut, dauer: 0.1 })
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

const REZEPTE: Record<Klang, (ctx: Ctx, z: AudioNode, t: number) => void> = {
  zug: (c, z, t) => klopfen(c, z, t, 0.62),
  schlagen: (c, z, t) => {
    klopfen(c, z, t, 0.5, 1.35)
    klopfen(c, z, t + 0.042, 0.85, 0.86)
    stoss(c, z, { t: t + 0.04, f: 3600, guete: 0.7, laut: 0.55, dauer: 0.03 })
  },
  rochade: (c, z, t) => {
    klopfen(c, z, t, 0.62)
    klopfen(c, z, t + 0.12, 0.55, 0.9)
  },
  schach: (c, z, t) => {
    klopfen(c, z, t, 0.62)
    glocke(c, z, t + 0.03, 880, 0.17, 0.2)
    glocke(c, z, t + 0.12, 1174.7, 0.17, 0.28)
  },
  umwandlung: (c, z, t) => {
    klopfen(c, z, t, 0.6)
    ;[659.3, 784, 1046.5].forEach((f, i) => glocke(c, z, t + 0.06 + i * 0.07, f, 0.16, 0.3))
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
