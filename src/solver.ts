import {
  Chart,
  Foot,
  Note,
  Options,
  clamp,
  clock,
  sorted,
  defaultOptions,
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
type Planned = Note & { cue?: 'transfer' | 'ghost'; release?: number; spin?: number }
export type Hit = Planned & { foot: Foot }
export type Row = {
  beat: number
  time: number
  hits: Hit[]
  pos: number[][]
  turn: number
  tags: string[]
  effort: number
  travel: number[]
  shock?: boolean
  spin?: number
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
export function pace(dt: number, threshold = 200) {
  const rate = 30 / Math.max(dt, 0.001)
  const ratio = rate / threshold
  const score = (power: number) => clamp(Math.round(50 * ratio ** power) / 10, 1, 10)
  return {
    rate: Math.round(rate * 10) / 10,
    double: score(1.48),
    cross: score(0.7),
    under: Math.max(1, Math.round((score(0.7) - 0.4) * 10) / 10),
    fast: ratio > 1.00001,
  }
}
function transition(
  prev: State,
  hits: Hit[],
  time: number,
  opts: Options,
  forced: boolean,
): State | undefined {
  const beat = hits[0].beat,
    dt = time - prev.row.time
  const mode = technique(opts.strategy)
  const double = mode === 'Double step'
  const light = mode === 'Least foot strain'
  const tempo = pace(dt, opts.threshold)
  const spin = hits[0].spin
  const holds = prev.holds.filter((h) => (h.release ?? h.end!) > beat)
  if (hits[0].lane === 4) {
    const pos = [[4], [5]]
    return {
      previous: prev,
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
  const rush = clamp(tempo.rate / (opts.threshold ?? 200), 0, 1.5)
  const pos: number[][] = []
  // If the held foot must leave, put the *other* foot on the hold.
  // Never send the departing foot back over its new assignment.
  for (let j = 0; j < holds.length; j++) {
    const h = holds[j],
      i = feetOrder.indexOf(h.foot)
    if (!assigned[i].length || assigned[1 - i].length || holds.length !== 1 || !opts.regrip) continue
    if (opts.brackets && corner([h.lane, ...assigned[i]])) continue
    const replacement: Hit = { ...h, beat, foot: feetOrder[1 - i], cue: 'transfer' }
    holds.splice(j, 1)
    hits = [...hits, replacement]
    assigned[1 - i].push(h.lane)
    cost += h.rehit ? 0.1 : 4.8
  }
  if (hits.some((h) => h.cue === 'transfer')) tags.push('Freeze-switch')
  let moved = 0
  for (let i = 0; i < 2; i++) {
    const target = assigned[i]
    const held = holds.filter((h) => h.foot === feetOrder[i]).map((h) => h.lane)
    if (target.length > 1) {
      if (!opts.brackets || !corner(target)) {
        if (!forced) return
        issue = 'This assignment needs an unavailable bracket.'
        cost += 500
      } else {
        cost += 5
        tags.push('Bracket')
      }
    }
    if (held.length && target.length) {
      const both = Array.from(new Set([...held, ...target]))
      if (opts.brackets && corner(both)) {
        tags.push('Bracket')
        cost += 2.9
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
  const last = assigned[0].length ? (assigned[1].length ? 2 : 0) : 1
  // Classify by consecutive *feet*. Panel repetition is independent.
  if (last < 2 && prev.last >= 0 && prev.last < 2 && !hits[0].cue && !prev.row.hits[0]?.cue) {
    const samePanel = prev.row.hits[0]?.lane === hits[0].lane
    if (prev.last === last) {
      tags.push('Double step')
      if (samePanel) {
        tags.push('Jack')
        const marked =
          (hits[0].end && hits[0].end - beat <= 0.1) ||
          (prev.row.hits[0].end && prev.row.hits[0].end! - prev.row.beat <= 0.1)
        cost += marked ? 48 : Math.max(0, (0.164 - dt) * 55)
      } else {
        // A foot already at its panel need only lift and tap. Moving
        // between panels in one short interval is substantially harder.
        cost += tempo.fast
          ? 22 + 4 * (rush - 1)
          : (0.1 + 4.6 * rush ** 3) * (double ? 0.16 : light ? 1.45 : 1)
      }
    } else if (samePanel) {
      tags.push('Foot switch')
      cost += 0.95
    }
  }
  if (last === 2 && !tags.includes('Freeze-switch')) tags.push('Jump')
  if (hits.some((n) => n.end && !n.cue)) tags.push('Hold')
  const a = center(pos[0]),
    b = center(pos[1])
  let turn = Math.round((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI)
  const old = prev.row.turn
  if (Math.abs(turn) === 180) turn = old < 0 ? -180 : 180
  const twist = Math.abs(turn - old)
  // A signed turn going through the back of the pad cannot be solved by
  // rotating the hips further while gripping the bar. Reset the free foot.
  if (spin == null && twist > 180 && dt < 0.56) {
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
  const under =
    cross &&
    !lateral &&
    ((assigned[0].includes(3) && pos[1].includes(2)) || (assigned[1].includes(0) && pos[0].includes(2)))
  const scale = tempo.fast ? 0.45 : double ? 2.35 : light ? 0.44 : 1
  if (spin != null) {
    tags.push('Spin')
    if (Math.abs(spin) === 360) turn = 0
  } else if (cross) {
    tags.push(lateral ? 'Scoobie' : under ? 'Crossunder' : 'Crossover')
    cost += scale * (lateral ? 1.9 : under ? 1.25 : 1.55)
    if (prev.last === -1 || dt > 0.65) cost += 2.1
  }
  if (spin == null)
    cost +=
      (scale * Math.max(0, Math.abs(turn) - 90)) / 110 + Math.min(180, twist) * (0.002 + rush * 0.002)
  cost += moved * ((light ? 0.48 : 0.18) + 0.16 * rush)
  const effort = 1
  return {
    previous: prev,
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
      rate:
        prev.last >= 0 && last < 2 && prev.last < 2 && !hits[0].cue && !prev.row.hits[0]?.cue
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
function handoffs(c: Chart, opts: Options, time: (b: number) => number) {
  const notes: Planned[] = sorted(c.notes).map((n) => ({ ...n }))
  if (!opts.regrip) return notes
  const extra: Planned[] = []
  for (const h of notes) {
    if (!h.end) continue
    const run = notes.filter((n) => n.beat > h.beat && n.beat < h.end!)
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

// Estimate travel in panel widths and time available to each shoe. The
// rating is a coaching heuristic, independent of the DP preference weights.
function assess(rows: Row[], threshold = 200) {
  let pos = [[4], [5]],
    last = [-1, -1],
    previous = -1
  for (const row of rows) {
    const dt = row.time - previous
    let peak = 0
    row.travel = row.pos.map((p, i) => {
      const distanceMoved = distance(center(pos[i]), center(p))
      const active = row.shock || row.hits.some((h) => h.foot === feetOrder[i])
      if (active || distanceMoved) {
        const elapsed = Math.max(0.045, row.time - last[i])
        peak = Math.max(peak, (distanceMoved + 0.39) / elapsed)
        last[i] = row.time
      }
      return distanceMoved
    })
    const cadence = 1 / Math.max(dt, 0.055)
    const tag = (name: string) => Number(row.tags.includes(name))
    row.effort = clamp(
      Math.round(
        10 *
          (1 +
            0.36 * cadence +
            0.4 * peak +
            0.25 * (row.travel[0] + row.travel[1]) +
            0.65 * tag('Crossover') +
            0.3 * tag('Crossunder') +
            1.25 * tag('Scoobie') +
            0.7 * tag('Freeze-switch') +
            0.85 * tag('Bracket') +
            0.5 * tag('Jump') +
            0.8 * tag('Shock') +
            0.45 * tag('Foot switch') +
            tag('Double step') * clamp((0.25 - dt) * 15, 0, 2.5)),
      ) / 10,
      1,
      10,
    )
    if (tag('Double step') && !tag('Jack') && row.rate && row.rate > threshold) {
      row.effort = Math.max(row.effort, pace(dt, threshold).double)
      row.issue ??= 'Too fast to double step comfortably. Try a different entry foot.'
    }
    pos = row.pos
    previous = row.time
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
  const planned = handoffs(c, opts, timer.time)
  if (opts.fun) planSpins(planned, timer.time)
  for (const n of planned) {
    if (!groups.has(n.beat)) groups.set(n.beat, [])
    groups.get(n.beat)!.push(n)
  }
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
  for (const [beat, group] of groups) {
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
        const s = transition(p, hits, time, options, false)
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
          const s = transition(p, hits, time, options, true)!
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
  const result = opts.ghosts ? withGhosts(rows.reverse(), timer) : rows.reverse()
  assess(result, opts.threshold)
  return result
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
function pose(row: Row | undefined, i: number): Pose {
  const lanes = row?.pos[i] ?? [4 + i]
  const [x, y] = center(lanes)
  const cross = (i === 0 && x > 0) || (i === 1 && x < 0)
  const turn = row?.turn ?? 0
  const angle =
    lanes.length === 2
      ? x * y > 0
        ? 45
        : -45
      : clamp(turn * (cross ? 0.44 : 0.4) + (i === 0 ? -12 : 12), -77, 77)
  return {
    x: x * (lanes[0] >= 4 ? 1 : 0.78) + (x === 0 ? (i === 0 ? -0.15 : 0.15) : 0),
    y: y * 0.76,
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
  return feetOrder.map((f, i) => {
    const from = pose(row, i)
    const since = time - (row?.time ?? -10)
    let p = index
    while (p >= 0 && !rows[p].hits.some((n) => n.foot === f)) p--
    const hit = rows[p]?.hits.find((n) => n.foot === f)
    const locked =
      !row?.shock && hit?.end && (hit.release ?? hit.end) > beat && from.lanes.includes(hit.lane)
    from.hit = locked ? 1 : clamp(1 - (time - (rows[p]?.time ?? -1)) / 0.2, 0, 1)
    const until = (next?.time ?? Infinity) - time
    const move = Math.min(0.17, (until + since) * 0.78)
    if (row?.shock) {
      from.hit = 0
      from.lift = 0.48 * clamp(1 - since / 0.1, 0, 1)
      if (since < 0.045) return from
    }
    if (!next || until > move) return from
    const to = pose(next, i),
      u = clamp(1 - until / move, 0, 1),
      s = u * u * (3 - 2 * u)
    if (row?.spin != null && next.spin == null) from.angle %= 360
    if (!next.shock && !next.hits.some((h) => h.foot === f) && from.x === to.x && from.y === to.y) {
      from.angle += (to.angle - from.angle) * s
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
