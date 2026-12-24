// Alles, was die App hören lässt, ist aufgenommen: die Figuren (figuren.ts) und die Signale (signale.ts).
// Die berechneten Figuren hier springen nur ein, solange ihre Aufnahmen noch fehlen.

export type Figurenklang = 'zug' | 'schlagen' | 'rochade' | 'schach' | 'umwandlung'
export type Signal = 'unerlaubt' | 'start' | 'sieg' | 'niederlage' | 'remis' | 'richtig' | 'falsch' | 'geschafft' | 'bonus' | 'tick'
export type Klang = Figurenklang | Signal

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

const REZEPTE: Record<Figurenklang, (ctx: Ctx, z: AudioNode, t: number) => void> = {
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
}

/** Springt ein, solange die Aufnahmen der Figuren fehlen. */
export function erzeugeKlang(ctx: Ctx, ziel: AudioNode, klang: Figurenklang, start: number): void {
  REZEPTE[klang](ctx, ziel, start)
}
