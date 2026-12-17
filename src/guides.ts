import {
  Chart,
  Options,
  Note,
  sorted,
  defaultThreshold,
  defaultSideSwitch,
  defaultVerticalSwitch,
  thresholdFor,
  scoobieFor,
  strategies,
  turns,
  defaultOptions,
  technique,
} from './chart'
import { Row, solve } from './solver'

export const discord = 'https://discord.gg/saBvb4Dnt'
export function encodeGuide(c: Chart, opts: Options, rows: Row[]) {
  const feet = rows.flatMap((r) => r.hits.filter((h) => !h.cue).map((h) => h.foot)).join('')
  const notes = sorted(c.notes).map((n) => [
    n.beat,
    n.lane,
    n.end ?? 0,
    n.foot ?? '',
    +!!n.rehit,
    n.switches,
    n.crossing,
  ])
  const data = {
    title: c.title,
    artist: c.artist,
    level: c.level,
    bpm: c.bpm,
    offset: c.offset,
    first: c.first,
    events: c.events,
    mines: c.mines,
    turn: c.turn ?? 'Normal',
    strategies: c.strategies,
    opts,
    notes,
    feet,
  }
  return (
    'SL1.' +
    btoa(
      Array.from(new TextEncoder().encode(JSON.stringify(data)), (n) => String.fromCharCode(n)).join(''),
    )
  )
}
function valid(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid StepLab guide. Check that you pasted the entire seed.')
}
const num = (v: number, min = 0, max = 9999) => Number.isFinite(v) && v >= min && v <= max
export function decodeGuide(seed: string, id = 'seed-' + Date.now()): Chart {
  valid(seed.startsWith('SL1.') && seed.length <= 1000000)
  const d = JSON.parse(
    new TextDecoder().decode(Uint8Array.from(atob(seed.slice(4)), (v) => v.charCodeAt(0))),
  )
  valid(
    d &&
      [d.title, d.artist, d.level].every((s) => typeof s === 'string' && s.length <= 250) &&
      d.title.trim() &&
      num(d.first) &&
      Number.isInteger(d.first) &&
      (d.offset === undefined || num(d.offset, -9999)) &&
      num(d.bpm, 0.01) &&
      turns.includes(d.turn),
  )
  valid(
    Array.isArray(d.notes) &&
      d.notes.length &&
      d.notes.length <= 6000 &&
      Array.isArray(d.events) &&
      d.events.length <= 500,
  )
  const seen = new Set<string>()
  const notes = sorted(
    d.notes.map(
      ([beat, lane, end, foot, rehit, switches, crossing]: [
        number,
        number,
        number,
        string,
        number,
        number[] | null,
        Note['crossing'] | null,
      ]) => {
        valid(
          num(beat) &&
            num(lane, 0, 4) &&
            Number.isInteger(lane) &&
            ['L', 'R', ''].includes(foot) &&
            (end === 0 || (lane < 4 && num(end) && end > beat && end - beat <= 512)),
        )
        const key = beat + ':' + lane
        valid(
          !seen.has(key) &&
            !(lane === 4 && [0, 1, 2, 3].some((l) => seen.has(beat + ':' + l))) &&
            !seen.has(beat + ':4'),
        )
        seen.add(key)
        valid(crossing == null || crossing === 'over' || crossing === 'under')
        valid(
          switches == null ||
            (end > beat &&
              Array.isArray(switches) &&
              switches.length <= 64 &&
              switches.every((b, i) => num(b) && b > (switches[i - 1] ?? beat) && b < end)),
        )
        return {
          switches: switches ?? undefined,
          crossing: crossing ?? undefined,
          beat,
          lane,
          end: end || undefined,
          foot: foot || undefined,
          rehit: !!rehit,
        }
      },
    ),
  )
  const events = d.events.map(({ beat, bpm, stop }: Chart['events'][number]) => {
    valid(
      num(beat) &&
        (bpm == null || num(bpm, 0.001)) &&
        (stop == null || num(stop, 0.001)) &&
        (stop || bpm),
    )
    return { beat, bpm, stop }
  })
  const local: Chart['strategies'] = {}
  for (const [k, v] of Object.entries(d.strategies ?? {})) {
    valid(/^\d{1,4}$/.test(k) && (v === 'Double step' || strategies.some((s) => s === v)))
    local[+k] = technique(v)
  }
  const o = d.opts
  valid(
    o &&
      (o.strategy === 'Double step' || strategies.includes(o.strategy)) &&
      num(o.sideSwitch ?? defaultSideSwitch, 80, 500) &&
      (o.jumpUp === undefined || o.jumpUp === 'L' || o.jumpUp === 'R') &&
      num(o.verticalSwitch ?? defaultVerticalSwitch, 80, 600) &&
      num(o.threshold ?? defaultThreshold, 80, 350) &&
      [o.thresholds, o.scoobies].every(
        (values) =>
          values === undefined ||
          (values &&
            typeof values === 'object' &&
            !Array.isArray(values) &&
            Object.keys(values).every(
              (k) => strategies.some((s) => s === k) && num(values[k], 80, 350),
            )),
      ),
  )
  const settings = {
    ...defaultOptions,
    strategy: technique(o.strategy),
    threshold: o.threshold ?? ((o.version ?? 0) < 4 ? defaultThreshold : undefined),
    thresholds: o.thresholds,
    scoobies: o.scoobies,
    fun: !!o.fun,
    ghosts: !!o.ghosts,
    brackets: !!o.brackets,
    sideSwitch: o.sideSwitch,
    verticalSwitch: o.verticalSwitch,
    jumpUp: o.jumpUp,
  }
  const mines: Chart['mines'] = d.mines
  if (mines !== undefined) {
    valid(Array.isArray(mines) && mines.length + notes.length <= 6000)
    for (const m of mines) {
      valid(m && num(m.beat) && num(m.lane, 0, 3) && Number.isInteger(m.lane))
      const key = m.beat + ':' + m.lane
      valid(
        !seen.has(key) &&
          !seen.has(m.beat + ':4') &&
          !notes.some((n) => n.lane === m.lane && n.beat < m.beat && n.end && n.end > m.beat),
      )
      seen.add(key)
    }
  }
  const c: Chart = {
    mines,
    id,
    baseId: d.turn === 'Normal' ? id : id + '-base',
    turn: d.turn,
    title: d.title,
    artist: d.artist,
    level: d.level,
    first: d.first,
    bpm: d.bpm,
    offset: d.offset,
    notes,
    events,
    strategies: local,
    settings,
    source: 'Seed',
  }
  const scored = notes.filter((n) => n.lane !== 4)
  valid(typeof d.feet === 'string' && /^[LR]+$/.test(d.feet) && scored.length === d.feet.length)
  // Preserve editable Auto notes when the current solver reproduces the shared route.
  const actual = solve(c, settings)
    .flatMap((r) => r.hits.filter((h) => !h.cue).map((h) => h.foot))
    .join('')
  if (actual !== d.feet) scored.forEach((n: Note, i) => (n.foot = d.feet[i]))
  return c
}
export type Published = { id: string; name: string; seed: string }
export function routeKey(c: Chart, o: Options) {
  return JSON.stringify([
    c.bpm,
    c.events,
    c.notes,
    c.mines,
    c.strategies,
    o.strategy,
    o.brackets,
    ...(o.jumpUp ? [o.jumpUp] : []),
    o.sideSwitch ?? defaultSideSwitch,
    o.verticalSwitch ?? defaultVerticalSwitch,
    !!o.fun,
    !!o.ghosts,
    strategies.map((s) => [thresholdFor(o, s), scoobieFor(o, s)]),
  ])
}
