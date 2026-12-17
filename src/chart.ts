export type Note = {
  beat: number
  lane: number
  end?: number
  foot?: Foot
  rehit?: boolean
  switches?: number[]
  crossing?: 'over' | 'under'
}
export type Timing = { beat: number; bpm?: number; stop?: number }
export type Chart = {
  id: string
  baseId?: string
  turn?: Turn
  guide?: string
  settings?: Options
  title: string
  artist: string
  level: string
  first: number
  notes: Note[]
  mines?: { beat: number; lane: number }[]
  bpm: number
  offset?: number
  mediaId?: string
  pack?: string
  alias?: string
  events: Timing[]
  source: string
  warnings?: string[]
  strategies?: Record<number, Preferences>
}
export function isLocalImport(c: Chart) {
  return (
    !c.pack &&
    !c.guide &&
    (c.id.startsWith('local-') || (c.source === 'Seed' && c.id.startsWith('seed-')))
  )
}
export type Foot = 'L' | 'R'
export const strategies = [
  'Play as intended',
  'Balanced',
  'Least technical',
  'Preserve stamina',
  'Strat (Beta)',
] as const
export type Strategy = (typeof strategies)[number]
export type Preferences = Strategy
// Preserve routes saved with the earlier single or multi-choice control.
export function technique(value: unknown): Strategy {
  const list = Array.isArray(value) ? value : [value]
  if (list.includes('Strat (Beta)')) return 'Strat (Beta)'
  if (list.includes('Preserve stamina')) return 'Preserve stamina'
  return list.includes('Least technical') ||
    list.includes('Double step') ||
    list.includes('Double steps')
    ? 'Least technical'
    : ['Play as intended', 'Least foot strain', 'Crossovers', 'Scoobies'].some((s) => list.includes(s))
      ? 'Play as intended'
      : 'Balanced'
}
export type Options = {
  strategy: Strategy
  brackets: boolean
  jumpUp?: Foot
  sideSwitch?: number
  verticalSwitch?: number
  version?: number
  ghosts?: boolean
  threshold?: number // Legacy shared setting in older seeds
  thresholds?: Partial<Record<Strategy, number>>
  // A missing entry links the Scoobie slider to the double step slider.
  scoobies?: Partial<Record<Strategy, number>>
  fun?: boolean
}
export const defaultSideSwitch = 340
export const defaultVerticalSwitch = 350
export function usesSwitchThresholds(mode: Strategy) {
  return mode !== 'Least technical' && mode !== 'Preserve stamina'
}
export const defaultThreshold = 180
export const thresholds: Record<Strategy, number> = {
  'Play as intended': 100,
  Balanced: defaultThreshold,
  'Least technical': 300,
  'Preserve stamina': 200,
  'Strat (Beta)': 180,
}
export function thresholdFor(o: Options, strategy: Strategy = o.strategy) {
  const mode = technique(strategy)
  return o.thresholds?.[mode] ?? o.threshold ?? thresholds[mode]
}
export function scoobieFor(o: Options, strategy: Strategy = o.strategy) {
  const mode = technique(strategy)
  const floor = thresholdFor(o, mode)
  return Math.max(floor, o.scoobies?.[mode] ?? floor)
}
export function restoreOptions(o: Options): Options {
  const strategy = (o.version ?? 0) >= 2 ? technique(o.strategy) : defaultOptions.strategy
  const custom = o.threshold && o.threshold !== 180 && !((o.version ?? 0) < 3 && o.threshold === 200)
  return {
    ...defaultOptions,
    ...o,
    fun: false,
    strategy,
    version: 4,
    threshold: undefined,
    thresholds: o.thresholds ?? (custom ? { [strategy]: o.threshold } : {}),
  }
}
export const defaultOptions: Options = {
  strategy: 'Play as intended',
  brackets: false,
  version: 4,
}
export const dirs = ['Left', 'Down', 'Up', 'Right', 'Shock']
export const feet = { L: '#45edf0', R: '#ff68b0' }
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
export const snap = (n: number) => Math.round(n * 48) / 48
export const quant = (beat: number) => {
  const i = Math.round(beat * 48)
  return i % 48 === 0 ? 0 : i % 24 === 0 ? 1 : i % 12 === 0 ? 2 : 3
}
export const formatTime = (s: number) =>
  Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
export const measure = (c: Chart, b: number) => Math.floor((b + 0.00001) / 4) + c.first
export const lastBeat = (c: Chart) =>
  Math.max(...(c.mines ?? []).map((m) => m.beat), ...c.notes.map((n) => n.end ?? n.beat), 0)
export const totalBeats = (c: Chart) => 4 * (Math.floor(lastBeat(c) / 4) + 1)
export function clock(c: Chart) {
  // The head on a stopped beat is played on arrival. The following interval starts on release.
  const segments = [{ beat: 0, time: 0, bpm: c.bpm, stop: 0 }]
  for (const e of [...c.events].sort((a, b) => a.beat - b.beat)) {
    const p = segments.at(-1)!
    if (e.beat < 0) continue
    if (e.beat === p.beat) {
      p.bpm = e.bpm || p.bpm
      p.stop += e.stop || 0
    } else
      segments.push({
        beat: e.beat,
        time: p.time + p.stop + ((e.beat - p.beat) * 60) / p.bpm,
        bpm: e.bpm || p.bpm,
        stop: e.stop || 0,
      })
  }
  function time(beat: number) {
    let i = segments.length - 1
    while (i > 0 && segments[i].beat > beat) i--
    const p = segments[i]
    return p.time + (beat > p.beat ? p.stop : 0) + ((beat - p.beat) * 60) / p.bpm
  }
  function at(t: number) {
    let i = segments.length - 1
    while (i > 0 && segments[i].time > t) i--
    const p = segments[i]
    return {
      beat: p.beat + (Math.max(0, t - p.time - p.stop) * p.bpm) / 60,
      bpm: p.bpm,
      stopped: t < p.time + p.stop,
    }
  }
  return { time, at, duration: time(totalBeats(c)), segments }
}
export function sorted(notes: Note[]) {
  return [...notes].sort((a, b) => a.beat - b.beat || a.lane - b.lane)
}
export const startOf = (c: Chart, m: number) => (m - c.first) * 4
export function countRows(notes: Note[]) {
  return new Set(notes.map((n) => n.beat)).size
}
export const turns = ['Normal', 'Mirror', 'Left', 'Right'] as const
export type Turn = (typeof turns)[number]
const panels = {
  Normal: [0, 1, 2, 3, 4],
  Mirror: [3, 1, 2, 0, 4],
  Left: [1, 3, 0, 2, 4],
  Right: [2, 0, 3, 1, 4],
}
export function turned(c: Chart, turn: Turn): Chart {
  if ((c.turn ?? 'Normal') === turn) return c
  const baseId = c.baseId ?? c.id
  const from = panels[c.turn ?? 'Normal']
  return {
    ...c,
    baseId,
    turn,
    id: turn === 'Normal' ? baseId : baseId + '~' + turn,
    strategies: undefined,
    mines: c.mines?.map(({ beat, lane }) => ({ beat, lane: panels[turn][from.indexOf(lane)] })),
    notes: sorted(
      c.notes.map(({ lane, beat, end }) => ({ lane: panels[turn][from.indexOf(lane)], beat, end })),
    ),
  }
}
