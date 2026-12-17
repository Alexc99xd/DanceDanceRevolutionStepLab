import {
  Chart,
  Foot,
  Note,
  Options,
  clamp,
  clock,
  sorted,
  defaultOptions,
  defaultThreshold,
  defaultSideSwitch,
  defaultVerticalSwitch,
  usesSwitchThresholds,
  thresholdFor,
  scoobieFor,
  technique,
  snap,
} from './chart'

export const xy = [
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 0],
  [-0.28, 0],
  [0.28, 0],
]
export const feetOrder: Foot[] = ['L', 'R']
type Planned = Note & { repeatRun?: number; cue?: 'transfer' | 'ghost'; release?: number; spin?: number }
export type Hit = Planned & { foot: Foot }
export type Row = {
  beat: number
  time: number
  hits: Hit[]
  pos: number[][]
  turn: number
  tags: string[]
  factors?: { Speed: number; Movement: number; Technical: number; Stamina: number }
  effort: number
  travel: number[]
  shock?: boolean
  mines?: number[]
  airborne?: boolean
  mineLanding?: boolean
  spin?: number
  scoobyRun?: boolean
  rate?: number
  issue?: string
}
type State = { row: Row; cost: number; previous?: State; holds: Hit[]; last: number }
export function center(lanes: number[]) {
  return lanes.length === 1 ? xy[lanes[0]] : xy[lanes[0]].map((v, i) => (v + xy[lanes[1]][i]) / 2)
}
function distance(a: number[], b: number[]) {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}
function corner(arr: number[]) {
  return arr.length === 2 && Math.abs(arr[0] + arr[1] - 3) > 0 && arr[0] !== arr[1]
}

// Convert the actual interval, including stops, to an equivalent
// red-to-blue eighth-note tempo. Both technique curves meet at the setting.
export function pace(dt: number, threshold = defaultThreshold) {
  const rate = 30 / Math.max(dt, 0.001)
  const ratio = rate / threshold
  const score = (power: number) => clamp(Math.round(50 * ratio ** power) / 10, 1, 10)
  // Interpolate the player's calibrated curve. Moving doubles become
  // expensive much faster than alternating after the crossover point.
  const over = (ratio - 1) * defaultThreshold
  const moving =
    over <= 0
      ? score(1.48)
      : Math.min(
          10,
          Math.round(10 * (5 + Math.min(over, 40) * 0.08 + Math.max(0, over - 40) * 0.065)) / 10,
        )
  return {
    rate: Math.round(rate * 10) / 10,
    double: moving,
    cross: score(0.7),
    under: score(0.7),
    fast: ratio > 1.00001,
  }
}
// A side, vertical, opposite side, return forms a scoobie entry.
// Don't extend its speed penalty across a rest or a jump.
function markRuns(groups: Planned[][], time: (beat: number) => number) {
  const beats = new Set<number>()
  for (let i = 3; i < groups.length; i++) {
    const run = groups.slice(i - 3, i + 1)
    if (run.some((g) => g.length !== 1 || g[0].cue || g[0].end)) continue
    const [a, b, c, d] = run.map((g) => g[0].lane)
    if ((a !== 0 && a !== 3) || a !== d || c !== 3 - a || (b !== 1 && b !== 2)) continue
    const gaps = run.slice(1).map(([h], j) => time(h.beat) - time(run[j][0].beat))
    if (Math.max(...gaps) > Math.min(...gaps) * 1.25) continue
    for (const [h] of run.slice(1)) beats.add(h.beat)
  }
  return beats
}
function transition(
  prev: State,
  hits: Hit[],
  time: number,
  opts: Options,
  forced: boolean,
  scoobyRun: boolean,
  mineLanding: boolean,
  gallopGap: boolean,
  clockTime: (b: number) => number,
): State | undefined {
  const beat = hits[0].beat,
    dt = time - prev.row.time
  const mode = technique(opts.strategy)
  const simple = mode === 'Least technical'
  const save = mode === 'Preserve stamina'
  const strat = mode === 'Strat (Beta)'
  const intended = mode === 'Play as intended' || strat
  const threshold = scoobyRun ? scoobieFor(opts) : thresholdFor(opts)
  const tempo = pace(dt, threshold)
  const spin = hits[0].spin
  const holds = prev.holds.filter((h) => (h.release ?? h.end!) > beat)
  // After two empty beats the next phrase can start from either foot.
  // A continuing freeze still constrains that foot.
  const priorState = prev
  const fresh =
    prev.previous != null && beat - prev.row.beat >= 2 && !holds.length && prev.row.spin == null
  if (fresh)
    prev = {
      ...prev,
      last: -1,
      row: {
        ...prev.row,
        turn: 0,
        pos: prev.row.pos.map((p, i) => (p.includes(3 - 3 * i) ? [4 + i] : p)),
      },
    }
  if (hits[0].lane === 4) {
    const pos = [[4], [5]]
    return {
      previous: priorState,
      last: -1,
      holds: [],
      cost: prev.cost,
      row: {
        beat,
        time,
        hits: [],
        shock: true,
        pos,
        turn: 0,
        tags: ['Shock'],
        effort: 1,
        travel: [0, 0],
        issue: holds.length ? 'Check the overlapping hold and shock.' : undefined,
      },
    }
  }
  const assigned = feetOrder.map((f) => hits.filter((h) => h.foot === f).map((h) => h.lane))
  const tags: string[] = []
  let cost = 0,
    issue: string | undefined
  const rush = clamp(tempo.rate / threshold, 0, 1.5)
  const pos: number[][] = []
  // Only try an early tail when no full-pressure assignment survived.
  if (forced)
    for (let i = holds.length - 1; i >= 0; i--) {
      const h = holds[i]
      if (
        h.switches === undefined &&
        assigned[feetOrder.indexOf(h.foot)].length &&
        clockTime(h.end!) - time <= 0.06
      ) {
        holds.splice(i, 1)
        tags.push('Early release')
        issue = 'Release just before the hold tail. Check the timing on your pad.'
        cost += 40
      }
    }
  // A foot holding a side panel through this instant has no travel time
  // to cross the entire pad. Prefer continuing with the free foot.
  for (const h of prev.holds) {
    if (
      h.end === beat &&
      (h.lane === 0 || h.lane === 3) &&
      hits.some((n) => n.foot === h.foot && n.lane === 3 - h.lane)
    )
      cost += 32
  }
  const required = hits.length + holds.length >= 3
  // If the held foot must leave, put the *other* foot on the hold.
  // Never send the departing foot back over its new assignment.
  for (let j = 0; j < holds.length; j++) {
    const h = holds[j],
      i = feetOrder.indexOf(h.foot)
    if (!assigned[i].length || assigned[1 - i].length || holds.length !== 1) continue
    if (h.switches !== undefined) continue
    const replacement: Hit = { ...h, beat, foot: feetOrder[1 - i], cue: 'transfer' }
    holds.splice(j, 1)
    hits = [...hits, replacement]
    assigned[1 - i].push(h.lane)
    const unwind = dt >= 0.65 && ((h.lane === 0 && i === 1) || (h.lane === 3 && i === 0))
    // A short jack on the free panel usually costs less than trading a freeze.
    const verticalPair = (h.lane === 1 || h.lane === 2) && hits[0].lane === 3 - h.lane
    cost += unwind ? 0.05 : h.rehit ? 0.1 : verticalPair && !strat ? 10 : 4.8
  }
  if (hits.some((h) => h.cue === 'transfer')) tags.push('Footswitch freeze')
  let moved = 0
  for (let i = 0; i < 2; i++) {
    const target = assigned[i]
    const held = holds.filter((h) => h.foot === feetOrder[i]).map((h) => h.lane)
    if (target.length > 1) {
      if (
        (!opts.brackets && !required) ||
        !corner(target) ||
        (tags.includes('Footswitch freeze') && !required)
      ) {
        if (!forced) return
        issue = 'This assignment needs an unavailable bracket.'
        cost += 500
      } else {
        cost += save ? 0.48 : simple ? 7 : 5
        if (!required && hits.some((h) => h.end)) cost += 18
        // A side bracket is easiest on the matching foot. Shuttling one
        // heel between opposite corners costs more than alternating feet.
        if (save) {
          if (target.includes(i === 0 ? 3 : 0)) cost += 5
          if (
            !fresh &&
            prev.row.tags.includes('Bracket') &&
            prev.last === i &&
            target.some((l) => !prev.row.pos[i].includes(l))
          )
            cost += 4 * rush
        }
        tags.push('Bracket')
      }
    }
    if (held.length && target.length) {
      const both = Array.from(new Set([...held, ...target]))
      if (required && corner(both)) {
        tags.push('Bracket')
        cost += save ? 0.45 : 2.9
        pos[i] = both
      } else {
        if (!forced) return
        cost += 90 + 2 * rush
        issue = 'This assignment releases a held panel.'
      }
    }
    pos[i] ??= target.length ? target : held.length ? held : prev.row.pos[i]
    if (!target.length && !held.length && pos[i].some((l) => assigned[1 - i].includes(l))) {
      // A footswitch vacates the previous panel.
      pos[i] = [4 + i]
      cost += 0.32
    }
    if (target.length) moved += distance(center(pos[i]), center(prev.row.pos[i]))
  }
  const bracket = tags.includes('Bracket')
  const last = bracket ? 2 : assigned[0].length ? (assigned[1].length ? 2 : 0) : 1
  // Classify by consecutive *feet*. Panel repetition is independent.
  if (last < 2 && prev.last >= 0 && prev.last < 2 && !hits[0].cue && !prev.row.hits[0]?.cue) {
    const samePanel = prev.row.hits[0]?.lane === hits[0].lane
    const side = hits[0].lane === 0 || hits[0].lane === 3
    const run = hits[0].repeatRun ?? 0
    const limit = usesSwitchThresholds(mode) ? (opts.sideSwitch ?? defaultSideSwitch) : defaultSideSwitch
    // A freeze handoff can release the held foot on the second tap.
    // Leave that pair to the hold planner even when holds is now empty.
    const verticalRepeat =
      samePanel && !side && run >= 2 && run < 8 && !prev.holds.length && usesSwitchThresholds(mode)
    const switchVertical = tempo.rate > (opts.verticalSwitch ?? defaultVerticalSwitch) + 1e-6
    if (prev.last === last) {
      tags.push('Double step')
      if (samePanel) {
        tags.push('Jack')
        const marked =
          (hits[0].end && hits[0].end - beat <= 0.1) ||
          (prev.row.hits[0].end && prev.row.hits[0].end! - prev.row.beat <= 0.1)
        if (run >= 8 && !holds.length && !prev.holds.length && !forced) return
        if (hits[0].crossing && !forced) return
        if (marked) cost += 48
        else if (verticalRepeat) cost += switchVertical ? 10 : 0.4
        else if (side && run === 2) cost += tempo.rate > limit ? 10 : 0.4
        else cost += Math.max(0, (0.17 - dt) * (save ? 78 : 55))
        if (strat && !holds.length && !verticalRepeat) cost += 5
      } else {
        // A foot already at its panel need only lift and tap. Moving
        // between panels in one short interval is substantially harder.
        // In a connected run, follow the alternating line even when the
        // player has time to shortcut a turn. Allow a fresh start after a rest.
        const recovery = dt >= 0.28 && beat - prev.row.beat > 0.5
        // Both feet have already lifted. A natural landing doesn't require
        // a separate push-off, but very short gaps still limit reach.
        if (mineLanding) cost += 0.08 + Math.max(0, 0.18 - dt) * 65
        else if (gallopGap && !holds.length) cost += 0.18 + Math.max(0, 0.24 - dt) * 24
        else if (holds.length || prev.holds.some((h) => h.end === beat && h.foot !== hits[0].foot))
          cost += 0.2
        else if (tempo.fast || (scoobyRun && tempo.rate === threshold)) cost += 22 + 4 * (rush - 1)
        else if (scoobyRun) cost += 0.1 + 1.25 * rush ** 3
        else if (simple || save) cost += 0.1 + (simple ? 1.25 * rush ** 6 : 5.5 * rush ** 3)
        else if (intended && recovery) cost += 0.1 + 0.8 * rush ** 3
        else cost += 0.1 + 4.6 * rush ** 3
      }
    } else if (samePanel) {
      tags.push('Foot switch')
      if (verticalRepeat && !switchVertical) cost += 6
      if (side && run < 8) cost += tempo.rate <= limit ? (strat ? 1.5 : 6) : 0.8
      if (strat) cost -= 1.2
      // A short pair after a longer gap can switch feet on landing.
      const approach = prev.previous ? prev.row.time - prev.previous.row.time : 0
      cost += simple ? 1.05 : 0
      cost +=
        mineLanding || gallopGap
          ? 0.05
          : approach > dt * 1.45 && dt < 0.2 && prev.previous?.last !== -1
            ? -0.55
            : 0.95
    }
  }
  if (last === 2 && !bracket && !tags.includes('Footswitch freeze')) {
    tags.push('Jump')
    // Prefer the requested stance without overriding pins or hold constraints.
    if (
      opts.jumpUp &&
      hits.some((h) => h.lane === 1) &&
      hits.some((h) => h.lane === 2 && h.foot !== opts.jumpUp)
    )
      cost += 30
    if (save) cost += 1.1 + 1.6 * rush
  }
  if (hits.some((n) => n.end && !n.cue)) tags.push('Hold')
  const a = center(pos[0]),
    b = center(pos[1])
  let turn = Math.round((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI)
  const old = prev.row.turn
  const sideSwitch = tags.includes('Foot switch') && (hits[0].lane === 0 || hits[0].lane === 3)
  const path = hits[0].crossing
  const sideSign = hits[0].lane === 3 ? 1 : -1
  const behind = path ? path === 'under' : old * sideSign < 0
  if (sideSwitch) turn = (behind ? -1 : 1) * sideSign * 75
  if (Math.abs(turn) === 180) turn = old < 0 ? -180 : 180
  const twist = Math.abs(turn - old)
  // A signed turn going through the back of the pad cannot be solved by
  // rotating the hips further while gripping the bar. Reset the free foot.
  if (spin == null && twist > 180 && !(dt >= 0.65 && tags.includes('Footswitch freeze'))) {
    if (last < 2 && !holds.some((h) => h.foot === feetOrder[1 - last])) {
      pos[1 - last] = [5 - last]
      turn = 0
      tags.push('Reset')
      cost += 18 + 7 * rush
    } else {
      if (!forced) return
      issue = 'Check this turn with the bar.'
      cost += 80
    }
  }
  const lateral = pos[0].includes(3) && pos[1].includes(0)
  const cross = assigned[0].includes(3) || assigned[1].includes(0)
  const under = sideSwitch
    ? behind
    : cross &&
      !lateral &&
      ((assigned[0].includes(3) && pos[1].includes(2)) ||
        (assigned[1].includes(0) && pos[0].includes(2)))
  if (holds.some((h) => (h.lane === 0 && h.foot === 'R') || (h.lane === 3 && h.foot === 'L'))) cost += 9
  const scale = intended ? 0.22 : simple ? 2.35 : save ? 0.7 : tempo.fast ? 0.45 : 1
  if (spin != null) {
    tags.push('Spin')
    if (Math.abs(spin) === 360) turn = 0
  } else if (cross || sideSwitch) {
    tags.push(lateral ? 'Scoobie' : under ? 'Crossunder' : 'Crossover')
    cost += (scoobyRun && !tempo.fast ? Math.max(1, scale) : scale) * (lateral ? 2 : 1.4)
    if (prev.last === -1 || dt > 0.65) cost += 2.1
    if (dt > 0.3 && !holds.length && !hits.some((h) => h.cue)) cost += 4
  }
  if (spin == null)
    cost +=
      (scale * Math.max(0, Math.abs(turn) - 90)) / 110 + Math.min(180, twist) * (0.002 + rush * 0.002)
  cost += moved * (save ? 0.72 + 0.55 * rush : 0.18 + 0.16 * rush)
  if (save && !fresh) {
    cost += (twist / 180) * 0.6
    if (prev.row.tags.includes('Jump') && dt < 0.25) cost += 1.2 * rush
  }
  const effort = 1
  return {
    previous: priorState,
    cost: prev.cost + cost,
    last,
    holds: [...holds, ...hits.filter((h) => h.end)],
    row: {
      beat,
      time,
      hits,
      pos,
      turn,
      spin,
      scoobyRun,
      mineLanding: mineLanding || undefined,
      rate:
        !mineLanding &&
        prev.last >= 0 &&
        last < 2 &&
        prev.last < 2 &&
        !hits[0].cue &&
        !prev.row.hits[0]?.cue
          ? tempo.rate
          : undefined,
      tags: [...new Set(tags)],
      travel: [0, 0],
      effort,
      issue,
    },
  }
}
// Find where strict alternation from the opposite foot would require a
// turn through the back of the pad. Ignore the first step's free foot.
export function entryRisk(rows: Row[]) {
  if (
    rows.length < 4 ||
    rows.some(
      (r, i) =>
        r.hits.length !== 1 ||
        r.hits[0].end ||
        r.hits[0].cue ||
        (i &&
          (r.time - rows[i - 1].time > 0.28 ||
            r.hits[0].foot === rows[i - 1].hits[0].foot ||
            r.hits[0].lane === rows[i - 1].hits[0].lane)),
    )
  )
    return 0
  const pos = [4, 5]
  let facing = 0
  for (let i = 0; i < rows.length; i++) {
    const n = rows[i].hits[0]
    pos[n.foot === 'R' ? 0 : 1] = n.lane
    if (!i) continue
    const [a, b] = pos.map((l) => xy[l])
    let angle = Math.round((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI)
    if (Math.abs(angle) === 180) angle = facing < 0 ? -180 : 180
    if (i > 1 && Math.abs(angle - facing) > 180) return i + 1
    facing = angle
  }
  return 0
}

// Split ownership, not the scored note. For rapid side pairs under a
// vertical freeze the departing foot reaches the second side panel and
// the other returns to the freeze on the next open subdivision.
function handoffs(c: Chart, time: (b: number) => number, opts: Options) {
  const notes: Planned[] = sorted(c.notes).map((n) => ({ ...n }))

  const extra: Planned[] = []
  for (const h of notes) {
    if (!h.end) continue
    const run = notes.filter((n) => n.beat > h.beat && n.beat < h.end!)
    // The holding foot plays the second tap. The other foot takes over
    // one subdivision later if there's room before the next tap or tail.
    const beta = technique(c.strategies?.[Math.floor(h.beat / 4)] ?? opts.strategy) === 'Strat (Beta)'
    const quick = (i: number) =>
      i > 0 && i < run.length && time(run[i].beat) - time(run[i - 1].beat) < 0.14
    const pairs =
      beta &&
      run.length >= 4 &&
      run.every((n) => !n.foot && !n.end && n.lane === run[0].lane && n.lane < 4 && n.lane !== h.lane)
        ? run.flatMap((n, i) => {
            if (!quick(i) || quick(i - 1) || quick(i + 1)) return []
            const beat = snap(n.beat + (n.beat - run[i - 1].beat))
            const next = run[i + 1]?.beat ?? h.end!
            return [{ release: n.beat, beat: beat > n.beat && beat < next ? beat : n.beat }]
          })
        : []
    if (h.switches !== undefined || pairs.length >= 2) {
      const trades = h.switches?.map((beat) => ({ beat, release: beat })) ?? pairs
      const times = trades.map((trade) => trade.beat)
      if (times.length) {
        let active = h
        h.switches = times
        h.foot ??= h.lane < 2 ? 'L' : 'R'
        for (const { beat, release } of trades) {
          if (
            beat <= active.beat ||
            beat >= h.end ||
            notes.some((n) => n.lane === h.lane && n.beat === beat)
          )
            continue
          active.release = release
          active = {
            beat,
            lane: h.lane,
            end: h.end,
            foot: active.foot === 'L' ? 'R' : 'L',
            cue: 'transfer',
            switches: times,
          }
          extra.push(active)
        }
      }
      continue
    }
    const sidePairs =
      (h.lane === 1 || h.lane === 2) &&
      run.length >= 4 &&
      run.length % 2 === 0 &&
      run.every(
        (p, i) =>
          !p.end &&
          (p.lane === 0 || p.lane === 3) &&
          (!p.foot || p.foot === (p.lane === 0 ? 'L' : 'R')) &&
          (!(i % 2) || (p.lane !== run[i - 1].lane && time(p.beat) - time(run[i - 1].beat) < 0.19)) &&
          (!i || i % 2 || (p.lane === run[i - 1].lane && p.beat - run[i - 1].beat >= 0.5)),
      )
    if (sidePairs && (!h.foot || h.foot === (run[0].lane === 0 ? 'R' : 'L'))) {
      let active = h
      h.foot = run[0].lane === 0 ? 'R' : 'L'
      for (let i = 0; i < run.length; i++) {
        const n = run[i]
        n.foot = n.lane === 0 ? 'L' : 'R'
        if (!(i % 2)) continue
        active.release = n.beat
        const next = run[i + 1]?.beat ?? h.end
        const interval = n.beat - run[i - 1].beat
        if (next - n.beat <= interval) continue
        active = {
          lane: h.lane,
          beat: snap(n.beat + interval),
          foot: run[i - 1].foot,
          end: h.end,
          cue: 'transfer',
        }
        extra.push(active)
      }
    } else if (
      h.rehit &&
      h.end - h.beat >= 0.25 &&
      !notes.some((n) => n !== h && n.end && n.beat < h.end! && n.end > h.beat)
    ) {
      const middle = (h.beat + h.end) / 2
      const slots = Array.from({ length: Math.ceil((h.end - h.beat) * 4) - 1 }, (_, i) =>
        snap(h.beat + (i + 1) * 0.25),
      ).filter((b) => b < h.end! && !run.some((n) => Math.abs(n.beat - b) < 0.12))
      const beat = slots.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? snap(middle)
      if (beat <= h.beat || beat >= h.end || run.some((n) => n.beat === beat)) continue
      h.foot ??= h.lane < 2 ? 'L' : 'R'
      h.release = beat
      extra.push({ lane: h.lane, beat, end: h.end, cue: 'transfer', foot: h.foot === 'L' ? 'R' : 'L' })
    }
  }
  return [...notes, ...extra].sort((a, b) => a.beat - b.beat || a.lane - b.lane)
}

// Keep optional rhythm taps separate from scoring and from the route search.
// Only fill short, regular breaks when the feet can alternate into the exit.
function withGhosts(rows: Row[], timer: ReturnType<typeof clock>) {
  const out: Row[] = []
  let heldUntil = -1
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i],
      next = rows[i + 1]
    out.push(r)
    for (const h of r.hits) heldUntil = Math.max(heldUntil, h.end ?? -1)
    if (
      !next ||
      next.mineLanding ||
      r.hits.length !== 1 ||
      next.hits.length !== 1 ||
      r.hits[0].cue ||
      next.hits[0].cue ||
      r.beat < heldUntil
    )
      continue
    const gap = next.beat - r.beat
    if (
      gap < 1 ||
      gap > 4 ||
      timer.segments.some((s) => s.beat >= r.beat && s.beat < next.beat && s.stop)
    )
      continue
    const step = gap === 1 ? 0.5 : 1
    const count = gap / step - 1
    if (!Number.isInteger(count) || timer.time(r.beat + step) - r.time < 0.14) continue
    const first = feetOrder.indexOf(r.hits[0].foot)
    if (next.hits[0].foot !== feetOrder[(first + count + 1) % 2]) continue
    let pos = r.pos
    for (let k = 1; k <= count; k++) {
      const j = (first + k) % 2,
        beat = r.beat + step * k
      const lane =
        pos[j][0] < 4 ? pos[j][0] : [j * 3, j ? 2 : 1, 1, 2].find((l) => !pos[1 - j].includes(l))!
      pos = pos.map((p, t) => (t === j ? [lane] : p))
      out.push({
        beat,
        time: timer.time(beat),
        hits: [{ beat, lane, foot: feetOrder[j], cue: 'ghost' }],
        tags: ['Ghost step'],
        turn: r.turn,
        pos,
        effort: 1,
        travel: [0, 0],
      })
    }
  }
  return out
}

// All loads use the chart clock. A pause lets the player recover even at
// a high displayed BPM. The planner and the effort display share pace().
const rounded = (n: number) => Math.round(clamp(n, 0, 10) * 10) / 10
export function measureFactors(rows: Row[]) {
  const scores = { Speed: 0, Movement: 0, Technical: 0, Stamina: 0 }
  for (const row of rows)
    if (row.factors) {
      for (const key of Object.keys(scores) as (keyof typeof scores)[])
        scores[key] = Math.max(scores[key], row.factors[key])
    }
  return scores
}
// Blend adjacent measure peaks once. Never carry a previous score across a reset.
export function measureScores(rows: Row[], index: number) {
  const start = index * 4
  const current = rows.filter((r) => r.beat >= start && r.beat < start + 4)
  const previous = rows.filter((r) => r.beat >= start - 4 && r.beat < start)
  const first = current.find((r) => !r.tags.includes('Ghost step') && (!r.mines || r.hits.length))
  const last = previous
    .filter((r) => !r.tags.includes('Ghost step') && (!r.mines || r.hits.length))
    .at(-1)
  const blend = !!(first && last && first.beat - last.beat < 2)
  const peaks = (part: Row[]) => ({
    ...measureFactors(part),
    Effort: Math.max(0, ...part.map((r) => r.effort)),
  })
  const now = peaks(current),
    before = peaks(previous)
  const weighted = { ...now }
  if (blend)
    for (const key of Object.keys(now) as (keyof typeof now)[])
      weighted[key] = rounded((2 * now[key] + before[key]) / 3)
  return { now, before, weighted, blend }
}

export const staminaWeights = {
  Jump: 1.35,
  'Repeated jump': 0.35,
  'Moving double': 0.85,
  'Same-foot bracket shift': 1.1,
  'Step-jump': 0.75,
  Jack: 0.65,
  Shock: 1.35,
  'Vertical sweep': 0.35,
}
export const techniqueWeights = {
  Crossover: 0.8,
  Crossunder: 0.8,
  Scoobie: 1.15,
  'Foot switch': 0.55,
  'Footswitch freeze': 0.67,
  Bracket: 0.85,
  Shock: 0,
  Spin: 1.1,
}
export function overLimit(row: Row, threshold = defaultThreshold, scoobie = threshold) {
  return (
    row.tags.includes('Double step') &&
    !row.tags.includes('Jack') &&
    (row.rate ?? 0) > (row.scoobyRun ? scoobie : threshold)
  )
}
// A candle keeps the side foot in place while the other foot sweeps
// between Up and Down. Count each completed sweep, including mirrored runs.
function verticalSweep(rows: Row[], i: number) {
  if (i < 3) return false
  const run = rows.slice(i - 3, i + 1)
  if (
    run.some(
      (r, j) =>
        r.hits.length !== 1 ||
        r.hits[0].cue ||
        r.hits[0].end ||
        (j > 0 && (r.beat - run[j - 1].beat >= 2 || r.time - run[j - 1].time > 0.6)),
    )
  )
    return false
  const [anchor, from, repeat, to] = run.map((r) => r.hits[0])
  return (
    (anchor.lane === 0 || anchor.lane === 3) &&
    anchor.lane === repeat.lane &&
    anchor.foot === (anchor.lane === 0 ? 'L' : 'R') &&
    repeat.foot === anchor.foot &&
    from.foot === to.foot &&
    from.foot !== anchor.foot &&
    (from.lane === 1 || from.lane === 2) &&
    to.lane === 3 - from.lane
  )
}

function assess(rows: Row[], c: Chart, opts: Options) {
  let last = [-1, -1],
    fatigue = 0,
    sustainedWork = 0,
    stream = 0,
    streamWork = 0,
    recentTaps = 0,
    previousGap = Infinity,
    recentTravel = 0,
    prev: Row | undefined
  let lastScored = -Infinity
  let twist = 0,
    heldUntil = -Infinity
  let turnLoad = 0,
    lastTurn = '',
    lastTurnTime = -Infinity
  for (const [index, row] of rows.entries()) {
    const sweep = verticalSweep(rows, index)
    const dt = prev ? row.time - prev.time : 1
    const tag = (s: string) => row.tags.includes(s)
    const rest = row.beat - lastScored >= 2 && !tag('Ghost step')
    if (rest) {
      fatigue = 0
      twist = 0
      stream = 0
      streamWork = 0
      recentTaps = 0
      previousGap = Infinity
      recentTravel = 0
      sustainedWork = 0
      last = [-1, -1]
    }
    if (!tag('Ghost step')) lastScored = row.beat
    const cadence = rest ? 0 : 1 / Math.max(dt, 0.055)
    const tilt = rest ? 0 : Math.min(180, Math.abs(row.turn - (prev?.turn ?? 0))) / 180
    let peak = 0
    row.travel = row.pos.map((p, i) => {
      const travel = 0.64 * distance(center(prev?.pos[i] ?? [4 + i]), center(p))
      if (row.shock || row.hits.some((h) => h.foot === feetOrder[i]) || travel) {
        const elapsed = Math.max(0.045, row.time - last[i])
        peak = Math.max(peak, (travel + 0.39) / elapsed)
        last[i] = row.time
      }
      return travel
    })
    const travel = row.travel[0] + row.travel[1]
    const double = tag('Double step')
    const jack = tag('Jack'),
      moving = double && !jack && !rest && !row.mineLanding
    const jump = tag('Jump'),
      stepJump =
        !rest &&
        !!prev &&
        jump !== prev.tags.includes('Jump') &&
        dt < 0.35 &&
        !row.shock &&
        !prev.shock &&
        !row.hits[0]?.cue &&
        !prev.hits[0]?.cue
    const fastJump = jump && !!prev?.tags.includes('Jump') && !rest ? clamp((0.3 - dt) / 0.15, 0, 1) : 0
    const turn = ['Scoobie', 'Crossover', 'Crossunder'].find(tag)
    const speedScale = clamp(0.6 + cadence / 12, 0.65, 1.8)
    // Remember turns through intervening alternating steps. A rest or a
    // return to straightforward repeated footing ends the sequence.
    if (rest || double || jump || row.shock || row.time - lastTurnTime > 0.8) {
      turnLoad = 0
      lastTurn = ''
    }
    turnLoad *= Math.exp(-dt / 0.7)
    const change = !!turn && !!lastTurn && turn !== lastTurn
    const sustained = turn ? Math.min(2.5, turnLoad * 0.75) + Number(change) * 0.65 : 0
    if (turn) {
      turnLoad += 1 + Math.abs(row.turn) / 360
      lastTurn = turn
      lastTurnTime = row.time
    }
    const technique = Object.entries(techniqueWeights).reduce(
      (sum, [label, weight]) => sum + (tag(label) ? weight : 0),
      0,
    )
    const mode = c.strategies?.[Math.floor(row.beat / 4)]
    const limit = row.scoobyRun ? scoobieFor(opts, mode) : thresholdFor(opts, mode)
    const rating = pace(row.rate ? 30 / row.rate : dt, limit)
    // Fast jacks need repeated lifts even with zero horizontal travel.
    const repeated = jack && !rest ? clamp(3.5 * (cadence / 6) ** 1.6, 1, 10) : 0
    const speed = rounded(
      Math.max(0.31 * cadence + 0.37 * peak, repeated, moving ? 0.85 * rating.double : 0),
    )
    // Accumulate time spent facing sideways and turning through the back.
    const side = Math.max(0, Math.abs(row.turn) - 45) / 135
    // A planted drill can keep the same sideways stance indefinitely.
    // Only a change in footing builds new twist or travel demand.
    const planted = travel === 0 && tilt === 0
    twist = twist * Math.exp(-dt / 0.56) + (planted ? 0 : side * (1 + tilt))
    const landing = jump || !!row.shock || !!row.mineLanding
    const path = landing ? Math.max(...row.travel) : travel
    const compact = !turn && !landing && path < 1 && Math.abs(row.turn) <= 45 && tilt <= 0.25
    const stride = path * (compact ? 0.55 : 1)
    recentTravel = recentTravel * Math.exp(-dt / 0.65) + stride
    const movement = planted
      ? 0
      : rounded(
          stride +
            0.28 * recentTravel +
            (landing
              ? tilt + 1.3 * twist
              : (compact ? 0.7 : 1.5) * tilt +
                3.7 * Number(sweep) +
                (turn ? 1.5 * speedScale : 0) +
                3.1 * twist),
        )
    const follow = tag('Footswitch freeze')
      ? clamp((0.25 - (rows[index + 1]?.time ?? Infinity) + row.time) / 0.15, 0, 1)
      : 0
    const sideSwitch = tag('Foot switch') && row.hits.some((h) => h.lane === 0 || h.lane === 3)
    const quickSwitch = tag('Foot switch') && !rest ? 0.6 * clamp((0.25 - dt) / 0.15, 0, 1) : 0
    const technical =
      row.shock || ((double || jump) && !turn && !stepJump && !fastJump && !technique)
        ? 0
        : rounded(
            (4 * technique +
              (jump ? 0 : 1.6 * tilt) +
              1.5 * fastJump +
              follow +
              quickSwitch +
              (sideSwitch ? 0.45 : 0) +
              1.2 * Number(stepJump) +
              sustained +
              (turn ? 0.12 * movement : 0)) *
              speedScale,
          )
    const rebound = stepJump ? clamp((0.35 - dt) / 0.2, 0, 1) : 0
    // Integrate recent work across measure boundaries. A tap after a jump
    // requires a landing and immediate push-off, even on the same panel.
    const priorBracket = prev?.tags.includes('Bracket') && !rest ? prev.hits : undefined
    const changingCorner =
      tag('Bracket') &&
      row.hits.length === 2 &&
      priorBracket?.length === 2 &&
      row.hits.some((h) => !priorBracket.some((p) => p.lane === h.lane))
    const shift = changingCorner && row.hits[0].foot === priorBracket[0].foot
    const work =
      0.12 * Math.max(0, speed - 2) +
      0.09 * Math.max(0, movement - 2) +
      staminaWeights['Same-foot bracket shift'] * Number(shift) +
      staminaWeights['Vertical sweep'] * +sweep +
      staminaWeights['Moving double'] * +moving +
      staminaWeights.Jack * +jack +
      staminaWeights.Jump * +jump +
      (jump && prev?.tags.includes('Jump') && !rest
        ? staminaWeights['Repeated jump'] + 1.2 * fastJump
        : 0) +
      staminaWeights['Step-jump'] * +stepJump +
      0.35 * rebound +
      staminaWeights.Shock * Number(tag('Shock') || row.mineLanding === true)
    const holding = heldUntil > row.beat
    for (const hit of row.hits) heldUntil = Math.max(heldUntil, hit.end ?? -Infinity)
    // A freeze lets one leg rest, but the free leg may still be shuttling.
    const relief = holding ? (moving ? 0.9 : 0.55) : changingCorner && !shift ? 0.6 : 1
    const exertion = work * relief
    // Count excess taps over a relaxed pace. The decaying window bounds
    // slow streams while giving long, fast drills credit even at zero travel.
    stream = stream * Math.exp(-dt / 5) + (rest ? 0 : relief * Math.max(0, 1 - 3.5 * dt))
    // A cadence-only floor would lose the extra cost of turning and
    // landing whenever it overtakes the short burst score.
    const sprint = clamp((cadence - 9) / 4, 0, 1)
    const restart = !rest && previousGap < 0.5 && previousGap >= 1.5 * dt
    previousGap = rest ? Infinity : dt
    streamWork =
      streamWork * Math.exp(-dt / 2.5) +
      relief *
        (0.023 * Math.max(0, movement - 2) +
          0.2 * Number(landing) +
          0.18 * rebound +
          sprint * (restart ? 0.16 : 0.035))
    fatigue = fatigue * Math.exp(-dt / 0.94) + exertion
    // Duration adds a bounded bonus proportional to recent work. A steady
    // moderate stream plateaus well below a dense, high-impact sequence.
    sustainedWork = sustainedWork * Math.exp(-dt / 4) + Math.max(0, exertion - 0.25)
    const burst = 0.395 * fatigue + 0.1 * Math.max(0, speed - 2)
    const bonus = Math.min(1.5, burst * 0.25, sustainedWork * 0.06)
    const rhythm = 0.21 * stream
    const streamScore = rhythm + Math.min(streamWork, 2.5, Math.max(0, 10 - rhythm) * 0.5)
    const demandBeforeTaps = Math.max(streamScore, burst + bonus + 0.65 * Math.max(0, burst - 5))
    // A dense run of planted taps still costs energy. Fade the adjustment
    // out as the existing stream and burst scores take over.
    recentTaps = recentTaps * Math.exp(-dt) + (row.hits.some((h) => !h.cue) ? relief : 0)
    const densityBonus = Math.min(
      clamp((recentTaps - 3.9) * 0.42, 0, 1.05),
      0.8 * Math.max(0, 5.9 - demandBeforeTaps),
    )
    const stamina = rounded(demandBeforeTaps + densityBonus)
    row.factors = { Speed: speed, Movement: movement, Technical: technical, Stamina: stamina }
    const base = 1 + 0.51 * speed + 0.21 * movement + 0.14 * technical + 0.19 * stamina + technique
    // The technique curve rates an isolated pair. Extended bursts can
    // demand more effort when the cumulative load overtakes that pair.
    let demand = base
    if (!rest && row.rate) {
      if (moving) demand = rating.double
      else if (tag('Scoobie') || tag('Crossover')) demand = rating.cross
      else if (tag('Crossunder')) demand = rating.under
      // Keep the calibrated tie for an ordinary scoobie entry. Extra
      // effort from chaining turns increases above the break-even speed.
      if (turn && !moving) demand += sustained * clamp((rating.rate - limit) / 200, 0, 0.4)
      if (overLimit(row, limit))
        row.issue ??= 'Double step outside your range. Try a different entry foot.'
    }
    row.effort = rounded(Math.max(1, demand, repeated, 0.78 * stamina + 0.16 * speed))
    prev = row
  }
}
// In no-bar mode, find complete walks around the four compass points.
// Require room for five alternating steps, with no holds, jumps or pins.
function planSpins(notes: Planned[], time: (b: number) => number) {
  const circle = [0, 2, 3, 1]
  let held = -1
  for (let i = 0; i <= notes.length - 5; i++) {
    const n = notes[i]
    held = Math.max(held, n.end ?? 0)
    if (n.beat < held || notes[i - 1]?.beat === n.beat || notes[i + 5]?.beat === notes[i + 4].beat)
      continue
    const start = circle.indexOf(n.lane)
    if (n.lane !== 0 && n.lane !== 3) continue
    const dir = notes[i + 1].lane === circle[(start + 1) % 4] ? 1 : -1
    const run = notes.slice(i, i + 5)
    if (
      run.some(
        (h, k) =>
          h.end ||
          h.foot ||
          h.cue ||
          h.lane !== circle[(start + dir * k + 4) % 4] ||
          (k &&
            (time(h.beat) - time(run[k - 1].beat) < 0.145 ||
              time(h.beat) - time(run[k - 1].beat) > 0.56)),
      )
    )
      continue
    run.forEach((h, k) => {
      h.foot = feetOrder[((n.lane === 0 ? 0 : 1) + k) % 2]
      h.spin = dir * k * 90
    })
    i += 4
  }
}

export function solve(c: Chart, opts = defaultOptions) {
  const timer = clock(c)
  const groups = new Map<number, Planned[]>()
  const planned = handoffs(c, timer.time, opts)
  if (opts.fun) planSpins(planned, timer.time)
  for (const n of planned) {
    if (!groups.has(n.beat)) groups.set(n.beat, [])
    groups.get(n.beat)!.push(n)
  }
  // Only a full wall between hits frees both feet. Partial mines still
  // allow a planted foot and simultaneous taps on the other panels.
  const masks = new Map<number, number>()
  for (const { beat, lane } of c.mines ?? []) masks.set(beat, (masks.get(beat) ?? 0) | (1 << lane))
  const walls = [...masks]
    .filter(([, mask]) => mask === 15)
    .map(([beat]) => beat)
    .sort((a, b) => a - b)
  let wall = 0
  const beats = [...groups.keys()]
  // Recognize repeated-panel streams after applying turns. Never force
  // a foot away from an active hold to satisfy the run.
  for (let i = 0; i < beats.length; ) {
    const first = groups.get(beats[i])!
    if (first.length !== 1 || first[0].cue || first[0].lane === 4) {
      i++
      continue
    }
    let end = i + 1
    while (end < beats.length) {
      const next = groups.get(beats[end])!
      if (
        next.length !== 1 ||
        next[0].cue ||
        next[0].lane !== first[0].lane ||
        beats[end] - beats[end - 1] >= 2 ||
        timer.time(beats[end]) - timer.time(beats[end - 1]) > 0.42
      )
        break
      end++
    }
    if (end - i > 1) for (let j = i; j < end; j++) groups.get(beats[j])![0].repeatRun = end - i
    i = end
  }
  const runs = markRuns([...groups.values()], timer.time)
  let states: State[] = [
    {
      last: -1,
      row: {
        time: -2,
        beat: -1,
        hits: [],
        pos: [[4], [5]],
        turn: 0,
        tags: [],
        travel: [0, 0],
        effort: 1,
      },
      holds: [],
      cost: 0,
    },
  ]
  // Viterbi search over panel occupancy, active holds, facing and last foot.
  // Never commit to the first step until we can backtrack from the final row.
  for (const [index, beat] of beats.entries()) {
    const group = groups.get(beat)!
    const previous = beats[index - 1]
    while (wall < walls.length && walls[wall] <= previous) wall++
    const mineLanding = index > 0 && walls[wall] < beat
    const gap = index > 0 ? timer.time(beat) - timer.time(previous) : 0
    const gallopGap =
      index >= 2 &&
      index + 1 < beats.length &&
      gap >= 0.18 &&
      gap < 0.5 &&
      [previous, beats[index - 2], beat, beats[index + 1]].every((b) => groups.get(b)!.length === 1) &&
      Math.max(
        timer.time(previous) - timer.time(beats[index - 2]),
        timer.time(beats[index + 1]) - timer.time(beat),
      ) < Math.min(0.15, gap / 1.6)
    const local = c.strategies?.[Math.floor(beat / 4)]
    const options = local ? { ...opts, strategy: local } : opts
    const next = new Map<string, State>(),
      time = timer.time(beat)
    const choices: Hit[][] = []
    for (let mask = 0; mask < 1 << group.length; mask++) {
      const hits = group.map((n, i) => ({ ...n, foot: feetOrder[(mask >> i) & 1] }))
      if (!hits.some((h, i) => group[i].foot && group[i].foot !== h.foot)) choices.push(hits)
    }
    for (const p of states)
      for (const hits of choices) {
        const s = transition(
          p,
          hits,
          time,
          options,
          false,
          runs.has(beat),
          mineLanding,
          gallopGap,
          timer.time,
        )
        if (!s) continue
        const id = [
          s.row.pos[0].join(''),
          s.row.pos[1].join(''),
          s.last,
          s.row.turn,
          s.holds.map((h) => h.foot + h.lane).join(''),
        ].join('/')
        if (!next.has(id) || next.get(id)!.cost > s.cost) next.set(id, s)
      }
    if (!next.size) {
      for (const p of states)
        for (const hits of choices) {
          const s = transition(
            p,
            hits,
            time,
            options,
            true,
            runs.has(beat),
            mineLanding,
            gallopGap,
            timer.time,
          )!
          if (!next.size || s.cost < next.get('fallback')!.cost) next.set('fallback', s)
        }
    }
    states = [...next.values()]
  }
  const rows: Row[] = []
  let best: State | undefined = states.sort((a, b) => a.cost - b.cost)[0]
  while (best?.previous) {
    rows.push(best.row)
    best = best.previous
  }
  rows.reverse()
  for (const [i, r] of rows.entries())
    if (r.tags.includes('Early release')) {
      for (let j = i - 1; j >= 0; j--)
        for (const h of rows[j].hits)
          if (
            h.end &&
            h.end > r.beat &&
            !h.release &&
            r.hits.some((n) => n.foot === h.foot) &&
            timer.time(h.end) - r.time <= 0.06
          )
            h.release = r.beat
    }
  // Unwind crossed side freezes in the open space before the next note.
  // The free shoe takes the hold while the old shoe returns to center.
  for (let i = 0; i < rows.length - 1; i++) {
    const r = rows[i],
      next = rows[i + 1]
    const h = r.hits.find(
      (n) => n.end && !n.cue && ((n.lane === 0 && n.foot === 'R') || (n.lane === 3 && n.foot === 'L')),
    )
    if (
      !h ||
      h.release ||
      h.end! <= next.beat ||
      next.time - r.time < 0.65 ||
      r.hits.length !== 1 ||
      r.tags.includes('Footswitch freeze')
    )
      continue
    // Only insert if the solved exit actually uses the natural foot for the freeze.
    const natural = h.lane === 0 ? 'L' : 'R'
    const swap = next.hits.find((n) => n.cue === 'transfer' && n.foot === natural && n.lane === h.lane)
    if (!swap) continue
    const beat = snap(r.beat + Math.min(1, (next.beat - r.beat) / 2))
    h.release = beat
    next.hits = next.hits.filter((n) => n !== swap)
    next.tags = next.tags.filter((t) => t !== 'Footswitch freeze')
    rows.splice(++i, 0, {
      beat,
      time: timer.time(beat),
      hits: [{ ...swap, beat }],
      pos: h.lane === 0 ? [[0], [5]] : [[4], [3]],
      turn: 0,
      tags: ['Footswitch freeze'],
      effort: 1,
      travel: [0, 0],
    })
  }
  const result = opts.ghosts ? withGhosts(rows, timer) : rows
  assess(result, c, opts)
  return avoidMines(result, c, timer.time)
}

// Insert hazards after scoring so they never consume a step or split a run.
// Keep a displaced foot off its old lane until its next actual placement.
function avoidMines(rows: Row[], c: Chart, time: (b: number) => number) {
  if (!c.mines?.length) return rows
  const byBeat = new Map(rows.map((r) => [r.beat, r]))
  for (const { beat, lane } of c.mines) {
    let row = byBeat.get(beat)
    if (!row) {
      row = { beat, time: time(beat), hits: [], pos: [], turn: 0, tags: [], travel: [0, 0], effort: 0 }
      byBeat.set(beat, row)
    }
    if (!row.mines) row.tags.push('Mine')
    ;(row.mines ??= []).push(lane)
  }
  let last = [[4], [5]]
  const result = [...byBeat.values()].sort((a, b) => a.beat - b.beat)
  for (const [index, r] of result.entries()) {
    if (r.mines?.length === 4 && !r.hits.length) {
      const before = result[index - 1],
        after = result[index + 1]
      // Bridge a short wall in one jump. A sustained field needs a safe
      // landing instead of leaving the player suspended for several beats.
      if (before?.hits.length && after?.hits.length && after.time - before.time <= 0.48) {
        r.airborne = true
        r.pos = [[], []]
        r.turn = before.turn
        continue
      }
    }
    if (r.hits.some((h) => h.cue === 'ghost' && r.mines?.includes(h.lane))) {
      r.hits = []
      r.tags = ['Mine']
      r.pos = last
    }
    r.pos = feetOrder.map((foot, i) => {
      const placed = r.hits.some((h) => h.foot === foot)
      const planned = r.pos[i] ?? last[i]
      const remaining = planned.filter((l) => !r.mines?.includes(l) && (placed || last[i].includes(l)))
      return remaining.length ? remaining : [4 + i]
    })
    last = r.pos
  }
  return result
}

// The torso follows the stance independently of the planted shoes. Blend
// across nearby steps so a fast change of direction takes more than one tap.
export function barYaw(rows: Row[], index: number, time: number) {
  const facing = (i: number) => clamp((rows[i]?.turn ?? 0) / 135, -1, 1)
  const lead = 0.125,
    settle = 0.055
  while (index >= 0 && time - rows[index].time < settle) index--
  let yaw = facing(index)
  for (let i = index + 1; i < rows.length && rows[i].time - time < lead; i++) {
    const t = clamp((time - rows[i].time + lead) / (lead + settle), 0, 1)
    yaw += (facing(i) - facing(i - 1)) * t * t * (3 - 2 * t)
  }
  return yaw
}

export type Pose = { x: number; y: number; angle: number; lift: number; hit: number; lanes: number[] }
export function current(rows: Row[], time: number) {
  let l = 0,
    r = rows.length
  while (l < r) {
    const m = (l + r) >> 1
    if (rows[m].time <= time + 1e-6) l = m + 1
    else r = m
  }
  return l - 1
}
function lastHit(rows: Row[], index: number, foot: Foot) {
  while (index >= 0 && !rows[index].hits.some((n) => n.foot === foot)) index--
  return index
}

function pose(rows: Row[], index: number, i: number, p = lastHit(rows, index, feetOrder[i])): Pose {
  const row = rows[index]
  const lanes = row?.pos[i] ?? [4 + i]
  const [x, y] = center(lanes)
  const cross = (i === 0 && x > 0) || (i === 1 && x < 0)
  // Aim the supporting foot into the upcoming turn before it touches down.
  // Reuse that landing angle while the other shoe moves, including on seek.
  const planted = lanes.length === 1 && lanes[0] < 4 && rows[p]?.pos[i][0] === lanes[0]
  const placement = planted ? rows[p] : row
  const following = rows[p + 1]
  let turn = placement?.turn ?? 0
  if (
    planted &&
    following?.pos[i][0] === lanes[0] &&
    !following.hits.some((h) => h.foot === feetOrder[i]) &&
    following.time - placement.time <= 0.65 &&
    Math.abs(following.turn) >= Math.abs(turn)
  )
    turn = following.turn
  const side = x !== 0 && lanes.length === 1 && lanes[0] < 4
  const swap = row?.tags.includes('Foot switch') && [0, 3].includes(row.hits[0]?.lane)
  // Keep the planted shoe at its landing depth as the other foot moves.
  const depth = placement?.tags.includes('Crossunder') ? 1 : -1
  const offset =
    side &&
    (placement?.tags.includes('Foot switch') ||
      (cross && (placement?.tags.includes('Crossover') || placement?.tags.includes('Crossunder'))))
  const vertical = lanes.length === 1 && x === 0
  let px = x,
    py = y
  // The inner panel edge is 0.5 from center. Let the toe or heel reach
  // across it, allowing a little more travel for a sideways step.
  if (vertical) {
    px = i === 0 ? -0.3 : 0.3
    py = y * 0.46
  } else if (side) {
    px = x * (cross ? 0.49 : 0.56)
    if (offset) py = depth * 0.26
  } else if (swap && lanes.length === 1) {
    px = Math.sign(x) * 0.08
    py = -depth * 0.26
  }
  const angle =
    lanes.length === 2
      ? x * y > 0
        ? 45
        : -45
      : clamp(turn * (cross ? 0.39 : 0.28) + (i === 0 ? -12 : 12), -73, 73)
  return {
    x: px,
    y: py,
    angle: row?.spin != null ? row.spin + (i ? 10 : -10) : angle,
    lift: 0,
    hit: 0,
    lanes,
  }
}
export function frame(rows: Row[], time: number, beat: number) {
  const index = current(rows, time)
  const row = rows[index],
    next = rows[index + 1]
  const air = index + (next?.airborne ? 1 : 0)
  if (rows[air]?.airborne && (row?.airborne || time > row.time)) {
    const start = rows[air - 1],
      end = rows[air + 1]
    const u = clamp((time - start.time) / (end.time - start.time), 0, 1)
    const s = u * u * (3 - 2 * u)
    return feetOrder.map((_, i) => {
      const a = pose(rows, air - 1, i),
        b = pose(rows, air + 1, i)
      return {
        ...a,
        x: a.x + (b.x - a.x) * s,
        y: a.y + (b.y - a.y) * s,
        angle: a.angle + (b.angle - a.angle) * s,
        lift: Math.sin(Math.PI * u),
        hit: 0,
        lanes: [],
      }
    })
  }
  return feetOrder.map((f, i) => {
    const since = time - (row?.time ?? -10)
    const p = lastHit(rows, index, f)
    const from = pose(rows, index, i, p)
    const hit = rows[p]?.hits.find((n) => n.foot === f)
    const locked =
      !row?.shock && hit?.end && (hit.release ?? hit.end) > beat && from.lanes.includes(hit.lane)
    from.hit = locked ? 1 : clamp(1 - (time - (rows[p]?.time ?? -1)) / 0.2, 0, 1)
    const until = (next?.time ?? Infinity) - time
    const trading = locked && next?.hits.some((h) => h.cue === 'transfer' && h.lane === hit.lane)
    const move = Math.min(trading ? 0.055 : 0.17, (until + since) * 0.78)
    if (row?.shock) {
      from.hit = 0
      from.lift = 0.48 * clamp(1 - since / 0.1, 0, 1)
      if (since < 0.045) return from
    }
    if (!next || until > move) return from
    const stepping = next.hits.some((h) => h.foot === f)
    const to = pose(rows, index + 1, i, stepping ? index + 1 : p),
      u = clamp(1 - until / move, 0, 1),
      s = u * u * (3 - 2 * u)
    if (row?.spin != null && next.spin == null) from.angle %= 360
    if (!next.shock && !stepping && from.x === to.x && from.y === to.y) {
      if (row?.spin != null || next.spin != null) from.angle += (to.angle - from.angle) * s
      return from
    }
    return {
      ...from,
      x: from.x + (to.x - from.x) * s,
      y: from.y + (to.y - from.y) * s,
      angle: from.angle + (to.angle - from.angle) * s,
      lift: Math.sin(u * Math.PI),
      hit: from.hit * (1 - u),
    }
  })
}
