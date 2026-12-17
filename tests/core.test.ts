import { zipSync, strToU8 } from 'fflate'
import { readPack } from '../src/pack'
import { suggestions, restoreCards } from '../src/review'
import { parseSM } from '../src/simfile'
import { encodeGuide, decodeGuide } from '../src/guides'
import { scoobieFor, thresholdFor, restoreOptions, turned, turns } from '../src/chart'
import { measureScores } from '../src/solver'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Chart,
  clock,
  countRows,
  defaultOptions,
  quant,
  totalBeats,
  technique,
  strategies,
} from '../src/chart'
import { barYaw, entryRisk, frame, solve, pace } from '../src/solver'
import { parseImage } from '../src/reader'
import charts from '../src/samples.json'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'

function phrase(s: string, bpm = 200): Chart {
  return {
    id: 'test',
    source: 'test',
    title: 'test',
    artist: '',
    level: '',
    bpm,
    first: 1,
    events: [],
    notes: [...s].map((c, i) => ({ lane: 'LDUR'.indexOf(c), beat: i / 2 })),
  }
}
const route = (c: Chart) =>
  solve(c)
    .map((r) => r.hits[0].foot)
    .join('')
test('subdivision palette includes triplets and 32nds', () => {
  assert.deepEqual([0, 1, 1 / 2, 1 / 4, 3 / 4, 1 / 3, 1 / 8, 1 / 6].map(quant), [0, 0, 1, 2, 2, 3, 3, 3])
})
test('stop is on the incoming beat and the change controls the next interval', () => {
  const c = phrase('LDUR', 120)
  c.events = [
    { beat: 2, bpm: 60 },
    { beat: 2, stop: 1.5 },
    { beat: 3, bpm: 240 },
  ]
  const t = clock(c)
  assert.equal(t.time(2), 1)
  assert.deepEqual(t.at(2.4), { beat: 2, bpm: 60, stopped: true })
  assert.equal(t.time(3), 3.5)
  assert.equal(t.time(4), 3.75)
  for (let i = 0; i < 200; i++) assert.ok(Math.abs(t.at(t.time(i / 48)).beat - i / 48) < 1e-8)
})
test('the solver looks ahead and can change its entry to avoid turning through the back', () => {
  const c = phrase('DLUR')
  assert.equal(route(c), 'RLRL')
  assert.equal(entryRisk(solve(c)), 3)
  c.notes[0].foot = 'L'
  assert.equal(route(c)[0], 'L')
  assert.ok(solve(c).some((r) => r.tags.includes('Double step')))
})
test('both mirrored scoobies alternate at speed, a slow run can double step', () => {
  assert.equal(route(phrase('LDRLUR')), 'LRLRLR')
  assert.equal(route(phrase('RDLRUL')), 'RLRLRL')
  assert.ok(solve(phrase('LDRLUR')).some((r) => r.tags.includes('Scoobie')))
  assert.ok(
    solve(phrase('LDRLUR', 70), { ...defaultOptions, strategy: 'Balanced' }).some((r) =>
      r.tags.includes('Double step'),
    ),
  )
})
test('hold locks its foot, also after scrubbing', () => {
  const c = phrase('LURD')
  c.notes[0].end = 3
  c.notes[0].foot = 'L'
  const rows = solve(c)
  for (const r of rows) {
    assert.deepEqual(r.pos[0], [0])
    assert.deepEqual(frame(rows, r.time, r.beat)[0].lanes, [0])
  }
})
test('brackets require opt-in and adjacent arrows', () => {
  const c = phrase('LU')
  c.notes[1].beat = 0
  assert.equal(new Set(solve(c)[0].hits.map((h) => h.foot)).size, 2)
  for (const n of c.notes) n.foot = 'L'
  assert.ok(solve(c)[0].issue)
  assert.ok(solve(c, { ...defaultOptions, brackets: true })[0].tags.includes('Bracket'))
  c.notes[1].lane = 3
  assert.ok(solve(c, { ...defaultOptions, brackets: true })[0].issue)
})
test('all sample routes cover each arrow exactly once and use valid frames', () => {
  for (const c of charts as Chart[]) {
    const rows = solve(c)
    const scored = rows.flatMap((r) =>
      r.shock
        ? [{ beat: r.beat, lane: 4 }]
        : r.hits.filter((h) => !h.cue).map((h) => ({ beat: h.beat, lane: h.lane })),
    )
    assert.deepEqual(
      scored,
      c.notes.map(({ beat, lane }) => ({ beat, lane })),
    )
    assert.equal(countRows(scored), countRows(c.notes))
    assert.ok(rows.every((r) => r.travel.every(Number.isFinite)))
    assert.ok(rows.every((r, i) => r.effort > 0 && r.effort <= 10 && (!i || r.time > rows[i - 1].time)))
    assert.ok(clock(c).duration > rows.at(-1)!.time)
    assert.equal(totalBeats(c) % 4, 0)
  }
})
test('unknown image fails visibly instead of creating demo notes', () => {
  assert.throws(() => parseImage({ width: 32, height: 32, data: new Uint8Array(4096) }), /four-panel/)
})

const imagePath = process.env.CHART_IMAGES || join(process.env.USERPROFILE ?? '.', 'Desktop', 'ddr')
test(
  'original exports including the long strip and both themes',
  { skip: !existsSync(imagePath) },
  () => {
    const files = readdirSync(imagePath).filter((p) => p.endsWith('.png'))
    const expected: Record<string, number[]> = {
      '5646': [596, 159, 9],
      '5647': [422, 185, 2],
      '5648': [426, 200, 3],
      '5649': [733, 160, 5],
      '5650': [370, 200, 7],
      '5651': [525, 180, 5],
      '5652': [721, 190, 9],
      '5653': [473, 165, 4],
      '5655': [607, 160, 9],
      '5657': [324, 177, 9],
      '5658': [872, 191, 12],
      '5659': [950, 236, 7],
      '5660': [503, 192, 2],
      '5661': [546, 400, 2],
      '5662': [712, 180, 5],
      '5663': [622, 175, 5],
      '5664': [708, 153, 5],
      '5665': [686, 180, 3],
    }
    for (const [id, wanted] of Object.entries(expected)) {
      const c = parseImage(PNG.sync.read(readFileSync(join(imagePath, 'IMG_' + id + '.png'))))
      assert.deepEqual([countRows(c.notes), c.bpm, c.first], wanted)
      assert.equal(
        c.notes.filter((n) => n.lane === 4).length,
        id === '5653' ? 37 : id === '5657' ? 46 : 0,
      )
      if (id === '5652')
        assert.deepEqual(c.events, [
          { beat: 64, bpm: 95 },
          { beat: 112, bpm: 190 },
        ])
      if (id === '5646')
        assert.deepEqual(c.events, [
          { beat: 32, stop: 0 },
          { beat: 281, stop: 0 },
        ])
    }
    for (const prefix of ['109P', '0bq9', '6bid', 'bIlq', '606b', '8D0O']) {
      const c = parseImage(
        PNG.sync.read(readFileSync(join(imagePath, files.find((f) => f.startsWith(prefix))!))),
      )
      assert.equal(c.source, '3icecream')
      assert.equal(c.bpm, 0)
      assert.ok(c.notes.length > 500)
      assert.ok(c.notes.some((n) => n.end))
      if (prefix === '109P') {
        const image = PNG.sync.read(
          readFileSync(join(imagePath, files.find((f) => f.startsWith(prefix))!)),
        )
        // Add a cyan 3icecream shock in the empty first bar. The
        // blue change line later in the chart must remain a tempo event.
        const w = 32,
          x0 = 16,
          y0 = 48
        for (let dy = -10; dy <= 10; dy++)
          for (let x = x0 + 2 + Math.abs(dy); x < x0 + 4 * w - 2 - Math.abs(dy); x++) {
            image.data.set([24, 225, 245, 255], ((y0 + dy) * image.width + x) * 4)
          }
        const hazard = parseImage(image)
        assert.deepEqual(
          hazard.notes.filter((n) => n.lane === 4),
          [{ beat: 0, lane: 4 }],
        )
        assert.deepEqual(hazard.events, c.events)
        const sample = charts.find((a) => a.id === '5651')!
        // Both independently exported Healing-D-Vision charts should agree.
        assert.deepEqual(
          c.notes.map((n) => [n.lane, Math.round((n.beat - 20) * 48)]),
          sample.notes.map((n) => [n.lane, Math.round(n.beat * 48)]),
        )
      }
    }
  },
)
test('Wadatsumi re-presses are performed by the opposite foot, with independent scored taps', () => {
  const c = charts.find((c) => c.id === '5646')! as Chart
  const rows = solve(c)
  for (const [beat, lane] of [
    [265, 2],
    [269, 1],
  ]) {
    const part = rows.filter((r) => r.beat >= beat && r.beat < beat + 3)
    assert.deepEqual(
      part.map((r) => r.hits[0].foot + r.hits[0].lane),
      ['R' + lane, 'L0', 'R3', 'L' + lane, 'R3', 'L0', 'R' + lane, 'L0', 'R3'],
    )
    assert.deepEqual(
      part.filter((r) => r.hits[0].cue === 'transfer').map((r) => r.beat),
      [beat + 1, beat + 2],
    )
    for (const r of part) {
      const h = r.hits[0],
        i = h.foot === 'L' ? 0 : 1
      const poses = frame(rows, r.time, r.beat)
      assert.deepEqual(poses[i].lanes, [h.lane])
      assert.ok(poses[i].hit > 0.99)
      if (h.cue) assert.ok(!poses[1 - i].lanes.includes(h.lane))
    }
  }
})
test('pinning two hits to one foot is a double step, switching feet on one panel is a foot switch', () => {
  const c = phrase('LLDRR', 120)
  c.notes.forEach((n, i) => (n.foot = i === 3 ? 'R' : 'L'))
  const rows = solve(c)
  assert.ok(rows[1].tags.includes('Double step') && rows[1].tags.includes('Jack'))
  assert.ok(rows[2].tags.includes('Double step'))
  assert.ok(rows[4].tags.includes('Foot switch') && !rows[4].tags.includes('Double step'))
  assert.ok(!rows.some((r) => r.tags.includes('Switch')))
  assert.equal(route(phrase('LL', 100)), 'LL')
  assert.equal(route(phrase('LDUR', 200)), 'LRLR')
  assert.equal(technique(['Crossovers', 'Double steps']), 'Least technical')
})
test('Bi alternates on rapid jacks, Butterfly Twist switches and Horatio clears all arrows', () => {
  const bi = solve(charts.find((c) => c.id === 'bi')! as Chart)
  assert.ok(
    bi.filter((r) => r.beat >= 222 && r.beat < 224 && r.tags.includes('Foot switch')).length >= 7,
  )
  const twist = solve(charts.find((c) => c.id === '5655')! as Chart)
  assert.ok(twist.some((r) => r.tags.includes('Foot switch')))
  const horatio = solve(charts.find((c) => c.id === '5653')! as Chart)
  assert.equal(horatio.filter((r) => r.shock).length, 37)
  for (const r of horatio.filter((r) => r.shock)) {
    assert.deepEqual(r.hits, [])
    assert.ok(frame(horatio, r.time, r.beat).every((p) => p.hit === 0 && p.lanes[0] >= 4))
  }
})
test('ghost taps are opt-in, preserve scored notes, alternate and avoid stops', () => {
  const c = phrase('LL', 110)
  c.notes[1].beat = 1
  c.notes.forEach((n) => (n.foot = 'L'))
  const opt = { ...defaultOptions, ghosts: true }
  assert.equal(solve(c).length, 2)
  const rows = solve(c, opt)
  assert.equal(rows[1].hits[0].cue, 'ghost')
  assert.equal(rows[1].hits[0].foot, 'R')
  assert.equal(rows[1].beat, 0.5)
  assert.equal(c.notes.length, 2)
  c.events = [{ beat: 0, stop: 1 }]
  assert.equal(solve(c, opt).length, 2)
})
test('effort responds to time and actual distance, and crossed feet turn independently', () => {
  const slow = phrase('LD', 80)
  for (const n of slow.notes) n.foot = 'L'
  const fast = { ...slow, bpm: 220 }
  const a = solve(slow),
    b = solve(fast)
  assert.ok(a[1].effort < b[1].effort)
  assert.deepEqual(b[1].travel, [Math.SQRT2 * 0.64, 0])
  const rows = solve(phrase('LDRLUR'))
  const cross = rows.find((r) => r.tags.includes('Scoobie'))!
  const shoes = frame(rows, cross.time, cross.beat)
  assert.ok(shoes.every((p) => Math.abs(p.angle) > 30))
  assert.ok(Math.abs(shoes[0].angle - shoes[1].angle) > 8)
})
test('red to blue is even at 180 and a full-beat break halves the equivalent speed', () => {
  const even = pace(30 / 180)
  assert.equal(even.double, even.cross)
  assert.equal(even.rate, 180)
  assert.equal(pace(30 / 220).double, 8.2)
  assert.equal(pace(30 / 240).double, 9.5)
  assert.equal(pace(0.3).rate, 100)
  assert.ok(pace(0.3).double < pace(0.3).cross)
  assert.ok(pace(0.14).double > pace(0.14).cross)
  assert.equal(pace(0.14, 230).fast, false)
  assert.equal(pace(30 / 360).double, 10)
  assert.equal(pace(30 / 180).under, even.cross)
})
test('Healing-D-Vision alternates through the 360 BPM ending in all four modes', () => {
  const c = charts.find((c) => c.id === '5651')! as Chart
  for (const strategy of strategies) {
    const run = solve(c, { ...defaultOptions, strategy }).filter((r) => r.beat >= 288 && r.beat < 320)
    assert.equal(run.length, 63)
    assert.ok(run.every((r, i) => !i || r.hits[0].foot !== run[i - 1].hits[0].foot))
    assert.ok(run.some((r) => r.tags.includes('Crossunder')))
    assert.ok(run.some((r) => r.tags.includes('Crossover')))
    assert.ok(run.some((r) => r.rate === 360))
  }
})
test('filled arrows are short freezes that signal a foot switch', () => {
  for (const [id, ms] of [
    ['5655', [43, 45, 47, 57, 58]],
    ['5649', [10]],
  ] as const) {
    const c = charts.find((c) => c.id === id)! as Chart
    const rows = solve(c)
    for (const m of ms)
      assert.ok(
        rows.some(
          (r) =>
            Math.floor(r.beat / 4) + c.first === m &&
            r.tags.includes('Foot switch') &&
            r.hits[0].end! - r.beat === 1 / 16,
        ),
      )
  }
})
test('spins require explicit no-bar mode, resting feet stay planted across breaks', () => {
  const c = charts.find((c) => c.id === '5657')! as Chart
  assert.ok(!solve(c).some((r) => r.spin != null))
  assert.ok(solve(c, { ...defaultOptions, fun: true }).some((r) => Math.abs(r.spin ?? 0) === 360))
  const rest = phrase('LR')
  rest.notes[1].beat = 4
  assert.deepEqual(solve(rest)[1].pos, [[0], [3]])
})
test('turns transform from the original lanes, preserve holds and leave shocks untouched', () => {
  const c = phrase('LDUR')
  c.notes[0].end = 0.25
  c.notes.push({ lane: 4, beat: 2 })
  for (const [i, t] of turns.entries()) {
    const d = turned(c, t)
    assert.deepEqual(
      d.notes.map((n) => n.lane),
      [
        [0, 1, 2, 3, 4],
        [3, 1, 2, 0, 4],
        [1, 3, 0, 2, 4],
        [2, 0, 3, 1, 4],
      ][i],
    )
    assert.equal(d.notes[0].end, 0.25)
    assert.deepEqual(
      turned(d, 'Normal').notes.map((n) => n.lane),
      [0, 1, 2, 3, 4],
    )
  }
})
test('seeds round trip custom charts, settings, pins, turn, shocks and freezes', () => {
  const c = turned(phrase('LDRLUR'), 'Right')
  c.title = '海神 ♥'
  c.notes[0].foot = 'R'
  c.notes[1].end = 0.75
  c.notes.push({ beat: 4, lane: 4 })
  c.events = [{ beat: 2, stop: 0.45 }]
  c.strategies = { 0: 'Balanced' }
  const o = { ...defaultOptions, ghosts: true, threshold: 225 }
  const seed = encodeGuide(c, o, solve(c, o))
  const d = decodeGuide(seed)
  assert.equal(d.turn, 'Right')
  assert.equal(d.title, c.title)
  assert.deepEqual(d.strategies, c.strategies)
  assert.equal(d.settings?.threshold, 225)
  const route = (c: Chart) =>
    solve(c, c.settings ?? o).map((r) => [r.beat, r.time, r.shock, r.hits.map((h) => h.foot + h.lane)])
  assert.deepEqual(route(d), route(c))
  assert.throws(() => decodeGuide('SL1.e30='))
  assert.throws(() => decodeGuide(seed.slice(0, -30)))
})
test('scoobie cutoff and balanced shortcuts follow the configured threshold', () => {
  assert.equal(defaultOptions.strategy, 'Play as intended')
  const pair = pace(30 / 180, scoobieFor({ ...defaultOptions, strategy: 'Balanced' }))
  assert.equal(pair.double, pair.cross)
  const fast = pace(30 / 200, scoobieFor({ ...defaultOptions, strategy: 'Balanced' }))
  assert.ok(fast.double > fast.cross)
  for (const s of ['LDRLUR', 'RDLRUL']) {
    const run = (threshold: number) =>
      solve(phrase(s, 180), { ...defaultOptions, strategy: 'Balanced', threshold })
    assert.ok(run(180).some((r) => r.tags.includes('Scoobie')))
    assert.ok(run(350).some((r) => r.tags.includes('Double step')))
    const c = phrase(s, 180)
    const alternative = solve(
      { ...c, notes: c.notes.map((n, i) => ({ ...n, foot: 'LRRLRL'[i] as 'L' | 'R' })) },
      { ...defaultOptions, strategy: 'Least technical', threshold: 180 },
    )
    assert.equal(
      solve(c, { ...defaultOptions, threshold: 180 }).find((r) => r.tags.includes('Scoobie'))!.effort,
      alternative.find((r) => r.tags.includes('Double step'))!.effort,
    )
  }
})
test('Cosy releases the crossed right foot during the break before the vertical freezes', () => {
  const c = charts.find((c) => c.id === '5665')! as Chart
  const rows = solve(c)
  const r = rows.find((r) => r.beat === 156)!
  assert.ok(r.tags.includes('Footswitch freeze'))
  assert.equal(r.hits[0].foot, 'L')
  assert.equal(r.hits[0].lane, 0)
  assert.ok(rows.filter((r) => r.beat >= 156 && r.beat < 171).every((r) => r.pos[0][0] === 0))
  assert.equal(rows.find((r) => r.beat === 163)!.hits[0].foot, 'R')
})
test('gallop pairs can reset across the gap', () => {
  const c = phrase('LDRDLD', 150)
  c.notes.forEach((n, i) => (n.beat = Math.floor(i / 2) + (i % 2) * 0.25))
  assert.equal(route(c), 'LRRLLR')
})

test('resized 13-column Ghoststep layout retains eighth-note offsets in both themes', () => {
  const width = 1024,
    height = 657
  for (const bg of [6, 250]) {
    const data = new Uint8Array(width * height * 4).fill(bg)
    for (let y = 55; y < 573; y++) data[y * width * 4] = bg === 6 ? 62 : 185
    for (const [col, lane, step] of [
      [0, 3, 0],
      [6, 1, 0.5],
      [11, 2, 31.5],
    ]) {
      const cx = Math.floor(((204 * col + 52 + lane * 24) * width) / 2640),
        cy = Math.floor(((158 + step * 40.8) * width) / 2640)
      for (let y = -3; y <= 3; y++)
        for (let x = -3; x <= 3; x++) {
          if (Math.abs(y) === 3 || Math.abs(x) === 3)
            data.set(step ? [20, 150, 240] : [240, 35, 32], 4 * ((cy + y) * width + cx + x))
        }
    }
    const c = parseImage({ width, height, data })
    assert.deepEqual(
      c.notes.map((n) => [n.beat, n.lane]),
      [
        [0, 3],
        [192.5, 1],
        [383.5, 2],
      ],
    )
    assert.equal(c.bpm, 0)
  }
})
test('moving doubles cost speed and stamina while turns cost technique', () => {
  for (const [bpm, score] of [
    [180, 5],
    [220, 8.2],
    [240, 9.5],
  ]) {
    const c = phrase('LDR', bpm)
    const calibrated = { ...defaultOptions, threshold: 180 }
    const cross = solve(c, calibrated)[2]
    c.notes[0].foot = 'L'
    c.notes[1].foot = 'R'
    c.notes[2].foot = 'R'
    const twice = solve(c, calibrated)[2]
    assert.equal(twice.effort, score)
    assert.equal(twice.factors!.Technical, 0)
    assert.ok(twice.factors!.Technical < cross.factors!.Technical)
    if (bpm > 180) {
      assert.ok(twice.factors!.Speed > cross.factors!.Speed)
      assert.ok(twice.factors!.Stamina > cross.factors!.Stamina)
    } else assert.equal(twice.effort, cross.effort)
  }
})
test('fast planted jacks cost speed and build stamina across measures until a break', () => {
  const jacks = (bpm: number, gap: number) => {
    const c = phrase('LLLLLLLLLL', bpm)
    c.notes.forEach((n) => (n.foot = 'L'))
    c.notes[9].beat = c.notes[8].beat + gap
    return solve(c)
  }
  const run = jacks(240, 0.5)
  assert.equal(run[8].travel[0], 0)
  assert.ok(run[8].factors!.Speed > jacks(100, 0.5)[8].factors!.Speed)
  assert.ok(run[8].factors!.Stamina > run[2].factors!.Stamina)
  for (const gap of [2, 4]) {
    const fresh = jacks(240, gap)[9]
    assert.ok(fresh.factors!.Stamina < 1)
    assert.ok(!fresh.tags.includes('Jack'))
  }
})
test('stamina mode can bracket adjacent simultaneous hits only with permission', () => {
  const c = phrase('LDLDLDLD', 160)
  c.notes.forEach((n, i) => (n.beat = Math.floor(i / 2) * 0.5))
  const opts = { ...defaultOptions, strategy: 'Preserve stamina' as const }
  const jumps = solve(c, opts),
    brackets = solve(c, { ...opts, brackets: true })
  assert.ok(jumps.every((r) => r.tags.includes('Jump') && !r.tags.includes('Bracket')))
  for (const r of brackets) {
    assert.ok(r.tags.includes('Bracket'))
    assert.equal(r.hits[0].foot, r.hits[1].foot)
    const p = frame(brackets, r.time, r.beat)[r.hits[0].foot === 'L' ? 0 : 1]
    assert.deepEqual(p.lanes, [0, 1])
    assert.equal(p.x, -0.5)
    assert.equal(p.y, 0.5)
  }
  assert.ok(jumps.at(-1)!.factors!.Stamina > brackets.at(-1)!.factors!.Stamina)
  const opposite = phrase('LR')
  opposite.notes[1].beat = 0
  assert.ok(solve(opposite, { ...opts, brackets: true })[0].tags.includes('Jump'))
})
test('least technical simplifies moderate turns but alternates when the shortcut is too fast', () => {
  const choose = (bpm: number) =>
    solve(phrase('LDR', bpm), { ...defaultOptions, strategy: 'Least technical' })
  assert.ok(choose(145).some((r) => r.tags.includes('Double step')))
  assert.ok(choose(240).some((r) => r.tags.includes('Double step')))
  assert.ok(choose(320).some((r) => r.tags.includes('Crossover')))
})
test('turns and switches scale with speed, changing the turn adds technical load', () => {
  const pinned = (pattern: string, bpm: number) => {
    const c = phrase(pattern, bpm)
    c.notes.forEach((n, i) => (n.foot = i % 2 ? 'R' : 'L'))
    return solve(c)
  }
  for (const pattern of ['LDR', 'LUR', 'LDRL', 'DD']) {
    const slow = pinned(pattern, 120).at(-1)!,
      fast = pinned(pattern, 240).at(-1)!
    assert.ok(fast.factors!.Technical > slow.factors!.Technical)
  }
  const chain = pinned('LDRUR', 180)
  assert.ok(chain[2].tags.includes('Crossover'))
  assert.ok(chain[4].tags.includes('Crossunder'))
  assert.ok(chain[4].factors!.Technical > pinned('LUR', 180)[2].factors!.Technical)
  const rest = phrase('LDRUR', 180)
  rest.notes.forEach((n, i) => {
    n.foot = i % 2 ? 'R' : 'L'
    if (i >= 3) n.beat += 2
  })
  assert.ok(solve(rest)[4].factors!.Technical < chain[4].factors!.Technical)
})
test('candles add travel and stamina without a crossover on either side', () => {
  for (const pattern of ['LDLULD', 'RURDRU']) {
    const rows = solve(phrase(pattern, 180))
    assert.ok(rows.every((r) => !r.tags.includes('Candle')))
    const sweep = rows[3]
    assert.equal(sweep.tags.includes('Crossover'), false)
    assert.ok(sweep.factors!.Movement > 6)
    assert.ok(sweep.factors!.Technical < 2)
    assert.ok(sweep.factors!.Stamina > rows[2].factors!.Stamina)
  }
})
test('jump movement follows the longer foot path and stationary jumps only cost effort', () => {
  const c = phrase('LRLRUD', 150)
  c.notes.forEach((n, i) => (n.beat = Math.floor(i / 2) * 0.5))
  const rows = solve(c)
  assert.equal(rows[1].factors!.Movement, 0)
  assert.ok(rows[1].factors!.Stamina > rows[0].factors!.Stamina)
  assert.ok(rows[2].factors!.Movement > 0 && rows[2].factors!.Movement < 4)
})
test('stamina keeps headroom for the fastest streams', () => {
  const run = (bpm: number) => solve(phrase('LDUR'.repeat(12), bpm)).at(-1)!.factors!.Stamina
  assert.ok(run(250) < 6)
  assert.ok(run(350) > run(250))
  assert.ok(run(350) < 10)
})
test('slow alternating steps recover while demanding streams can reach ten', () => {
  const peak = (s: string, bpm: number) =>
    Math.max(...solve(phrase(s.repeat(24), bpm)).map((r) => r.factors!.Stamina))
  assert.ok(peak('LR', 100) <= 0.5)
  assert.equal(peak('LDUR', 480), 10)
})
test('jumps have no baseline technique but fast jumps and step jumps add coordination', () => {
  const c = phrase('LRUDLRL', 120)
  c.notes.forEach((n, i) => (n.beat = Math.floor(i / 2)))
  const slow = solve(c)
  assert.ok(slow.slice(0, 3).every((r) => r.factors!.Technical === 0))
  c.bpm = 360
  const fast = solve(c)
  assert.ok(fast[1].factors!.Technical > 0)
  assert.ok(fast[3].factors!.Technical > 0)
})
test('measure averages weight only the previous peak and reset across breaks', () => {
  const rows = solve(phrase('LR'.repeat(12)))
  for (const r of rows) r.effort = r.factors!.Speed = [9, 3, 6][Math.floor(r.beat / 4)]
  assert.equal(measureScores(rows, 0).weighted.Effort, 9)
  assert.equal(measureScores(rows, 1).weighted.Speed, 5)
  assert.equal(measureScores(rows, 2).weighted.Effort, 5)
  assert.equal(
    measureScores(
      rows.filter((r) => r.beat <= 2 || r.beat >= 4),
      1,
    ).weighted.Speed,
    3,
  )
  assert.equal(measureScores(rows, 3).weighted.Effort, 0)
})
test('each technique follows its own slider and warns on real out-of-range doubles', () => {
  for (const strategy of strategies) {
    const c = phrase('LDRLURLDRLUR', 160)
    const run = (threshold: number) => solve(c, { ...defaultOptions, strategy, threshold })
    assert.notDeepEqual(
      run(80).map((r) => r.pos),
      run(350).map((r) => r.pos),
    )
    c.notes[0].foot = 'L'
    c.notes[1].foot = 'L'
    assert.match(run(80)[1].issue ?? '', /outside your range/)
    assert.ok(!run(350)[1].issue)
  }
})

test('sustained twists max out movement in Lachryma without inflating adjacent steps', () => {
  const chart = charts.find((c) => c.id === '5659')! as Chart
  const rows = solve(chart)
  for (let m = 104; m <= 109; m++)
    assert.equal(measureScores(rows, m - chart.first).weighted.Movement, 10)
  assert.ok(solve(phrase('LD'))[1].factors!.Movement < 3)
})
test('medium streams plateau and freezes ease the load on the other foot', () => {
  const run = solve(phrase('LDUR'.repeat(48), 250))
  const stamina = (i: number) => run.at(i)!.factors!.Stamina
  assert.ok(stamina(-1) < 6 && Math.abs(stamina(-1) - stamina(-33)) <= 0.2)
  const c = phrase('LRRRRRRRRRRR', 190)
  c.notes.forEach((n, i) => (n.foot = i ? 'R' : 'L'))
  const plain = solve(c).at(-1)!.factors!.Stamina
  c.notes[0].end = 6
  assert.ok(solve(c).at(-1)!.factors!.Stamina < plain)
})

test('a planted drill builds stamina from cadence and duration without adding movement', () => {
  for (const pair of ['DU', 'LR', 'LU']) {
    const run = solve(phrase(pair.repeat(50), 400))
    assert.ok(run.slice(2).every((r) => r.factors!.Movement === 0))
    assert.ok(run[99].factors!.Stamina >= 8)
    assert.ok(run[99].factors!.Stamina > run[31].factors!.Stamina)
    const slow = solve(phrase(pair.repeat(50), 200))
    assert.ok(slow[99].factors!.Stamina < 5)
  }
})
test('nearby one-foot steps stay compact but their pace and repeated push-offs count during a freeze', () => {
  const run = (bpm: number) => {
    const c = phrase('R' + 'LU'.repeat(30), bpm)
    c.notes[0].end = 32
    c.notes.forEach((n, i) => (n.foot = i ? 'L' : 'R'))
    return solve(c).at(-1)!.factors!
  }
  const fast = run(250)
  assert.ok(fast.Movement < 2 && fast.Movement > run(100).Movement)
  assert.ok(fast.Stamina > 6)
})
test('fast repeated jumps add stamina even when both feet land in place', () => {
  const jumps = (bpm: number) => {
    const c = phrase('LR'.repeat(24), bpm)
    c.notes.forEach((n, i) => (n.beat = Math.floor(i / 2) / 2))
    return solve(c)
  }
  const fast = jumps(180)
  assert.equal(fast[23].factors!.Movement, 0)
  assert.ok(fast[23].factors!.Stamina > fast[3].factors!.Stamina)
  assert.ok(fast[23].factors!.Stamina > 8 && jumps(100)[23].factors!.Stamina < 5)
})

test('3y3s retains the cost of the stream through jump transitions before the rest', () => {
  const c = charts.find((c) => c.id === '5658')! as Chart
  const rows = solve(c)
  const score = (m: number) => measureScores(rows, m - c.first).weighted.Stamina
  for (let m = 40; m <= 48; m++) assert.ok(score(m) >= 9, '3y3s M' + m)
  for (let m = 49; m <= 52; m++) assert.ok(score(m) >= 8.5, '3y3s M' + m)
  assert.equal(score(53), 0)
})
test('Gekkou Ranbu carries bursts through short gaps and the ending stays demanding', () => {
  const c = charts.find((c) => c.id === 'ranbu')! as Chart
  const rows = solve(c)
  const score = (m: number) => measureScores(rows, m - c.first).weighted.Stamina
  assert.ok(score(74) >= 7 && score(74) > score(66))
  for (let m = 80; m <= 85; m++) assert.ok(score(m) >= 8 && score(m) < 9.6, 'Ranbu M' + m)
})
test('an equally paced stream costs more when it turns or repeatedly lands on both feet', () => {
  const run = (s: string, jumps = false) => {
    const c = phrase(s.repeat(8), 310)
    c.notes.forEach((n, i) => (n.foot = i % 2 ? 'R' : 'L'))
    if (jumps) for (let i = 4; i < 32; i += 6) c.notes.push({ beat: i / 2, lane: 3, foot: 'R' })
    c.notes.sort((a, b) => a.beat - b.beat)
    return solve(c).at(-1)!.factors!.Stamina
  }
  const planted = run('LRLR')
  assert.ok(run('LDRU') > planted)
  assert.ok(run('LRLR', true) > planted)
})

test('ENDYMION Challenge 19 matches the supplied combo, freezes and measure numbering', () => {
  const c = charts.find((c) => c.id === 'endymion')! as Chart
  assert.equal(c.level, 'Challenge 19')
  assert.equal(c.first, 3)
  assert.equal(countRows(c.notes), 925)
  assert.equal(c.notes.filter((n) => n.end).length, 31)
  assert.equal(c.notes[0].beat, 2)
  const bpm = (m: number, b = 0) => {
    const t = clock(c)
    return t.at(t.time((m - c.first) * 4 + b)).bpm
  }
  assert.deepEqual(
    [bpm(3), bpm(18), bpm(54), bpm(58), bpm(99, 3), bpm(100), bpm(158, 1.5)],
    [220, 440, 880, 220, 110, 440, 440],
  )
  assert.deepEqual(
    c.notes.slice(-2).map((n) => [n.lane, n.beat, n.end]),
    [
      [0, 621.5, 639],
      [3, 621.5, 639],
    ],
  )
})

test('quick foot switches add coordination while quarter-second switches keep their baseline', () => {
  const rating = (bpm: number) => {
    const c = phrase('DD', bpm)
    c.notes[0].foot = 'L'
    c.notes[1].foot = 'R'
    const row = solve(c)[1]
    assert.ok(row.tags.includes('Foot switch'))
    return row.factors!.Technical
  }
  assert.equal(rating(120), 3.3)
  assert.equal(rating(240), 5.1)
})
test('dense level 14 and 15 passages gain about one stamina point', () => {
  for (const [id, m, previous] of [
    ['5648', 38, 2.4],
    ['5653', 10, 4.1],
    ['5660', 12, 3.7],
  ] as const) {
    const c = charts.find((c) => c.id === id)! as Chart
    const gain = measureScores(solve(c), m - c.first).weighted.Stamina - previous
    assert.ok(gain >= 0.7 && gain <= 1.2, id)
  }
})

test('ENDYMION M145 alternates heel-toe brackets, with the same-foot move costing more', () => {
  const c = charts.find((c) => c.id === 'endymion')! as Chart
  const opts = { ...defaultOptions, strategy: 'Preserve stamina' as const, brackets: true }
  const section = (chart: Chart) => solve(chart, opts).filter((r) => r.beat >= 568 && r.beat < 572)
  const rows = section(c)
  assert.deepEqual(
    rows.map((r) => r.hits.map((h) => h.foot).join('')),
    ['RR', 'LL', 'RR', 'LL'],
  )
  assert.ok(rows.every((r) => r.tags.includes('Bracket')))
  const forced = section({
    ...c,
    notes: c.notes.map((n) => (n.beat >= 568 && n.beat < 572 ? { ...n, foot: 'L' } : n)),
  })
  assert.ok(forced.at(-1)!.factors!.Stamina > rows.at(-1)!.factors!.Stamina)
})
test('threshold defaults migrate and survive seed import with per-measure strategy changes', () => {
  const old = restoreOptions({ ...defaultOptions, version: 3, threshold: 180 })
  assert.deepEqual(
    strategies.map((s) => thresholdFor(old, s)),
    [100, 180, 300, 200, 180],
  )
  const opts = restoreOptions({ ...old, version: 3, thresholds: undefined, threshold: 135 })
  assert.equal(thresholdFor(opts), 135)
  opts.thresholds = { ...opts.thresholds, Balanced: 240 }
  const c = phrase('LD', 180)
  c.notes.forEach((n) => (n.foot = 'L'))
  c.strategies = { 0: 'Balanced' }
  const rows = solve(c, opts)
  assert.ok(!rows[1].issue)
  const seed = decodeGuide(encodeGuide(c, opts, rows))
  assert.equal(thresholdFor(seed.settings!, 'Balanced'), 240)
  assert.equal(thresholdFor(seed.settings!), 135)
})

const simText = `#TITLE:Practice;#ARTIST:Test;#BPMS:0=120,4=240;#STOPS:2=0.5;
#NOTES:dance-double::Easy:5::00000000;
#NOTES:dance-single:Test:Hard:9::
1002
M100 // mine plus tap under a right hold
0M00
0003
,
0001
M000
0000
0000;
#NOTES:dance-single::Easy:1::1000;`
test('SM difficulty selection, timing and hold tails', () => {
  const sm = parseSM(simText)
  assert.equal(sm.skipped, 1)
  assert.deepEqual(
    sm.choices.map((c) => c.label),
    ['Hard 9 · Test', 'Easy 1'],
  )
  const c = sm.choices[0].read()
  assert.equal(c.notes[1].end, 3)
  assert.equal(clock(c).time(5), 2.75)
  assert.equal(countRows(c.notes), 3)
  assert.equal(sm.choices[1].read().notes.length, 1)
  assert.throws(
    () => parseSM(simText.replace('0003', '0000').replace('0001\nM000', '1000\nM000')).choices[0].read(),
    /unfinished/,
  )
  assert.throws(() => parseSM(simText.replace('0M00', '000M')).choices[0].read(), /Overlapping/)
})
test('Mines clear only their own lane and survive turns and seeds', () => {
  const c = parseSM(simText).choices[0].read()
  for (const turn of turns) {
    const t = turned(c, turn)
    const rows = solve(t)
    assert.equal(rows[1].hits.length, 1)
    assert.equal(rows[2].hits.length, 0)
    assert.ok(rows[2].pos.flat().includes(t.notes.find((n) => n.end)!.lane))
    for (const m of t.mines!) {
      const poses = frame(rows, clock(t).time(m.beat), m.beat)
      assert.ok(!poses.some((p) => p.lanes.includes(m.lane)))
    }
    assert.deepEqual(decodeGuide(encodeGuide(t, defaultOptions, rows)).mines, t.mines)
  }
})

test('Scoobie sliders only affect recognized runs and round-trip in seeds', () => {
  const c = phrase('LDRLUR', 200)
  for (const strategy of strategies) {
    const linked = { ...defaultOptions, strategy, threshold: 180 }
    const unlocked = { ...linked, scoobies: { [strategy]: 230 } }
    assert.equal(scoobieFor(linked), 180)
    assert.equal(scoobieFor({ ...unlocked, threshold: 240 }), 240)
    assert.ok(solve(c, linked).some((r) => r.tags.includes('Scoobie')))
    const rows = solve(c, unlocked)
    assert.ok(rows.some((r) => r.tags.includes('Double step')))
    assert.ok(!rows.some((r) => r.issue?.includes('outside')))
    const seed = decodeGuide(encodeGuide(c, unlocked, rows))
    assert.equal(scoobieFor(seed.settings!), 230)
    assert.equal(thresholdFor(seed.settings!), 180)
    const regular = phrase('LDUR', 200)
    assert.deepEqual(solve(regular, linked), solve(regular, unlocked))
  }
})

test('Review suggestions follow technical passages across measures, not basic jumps', () => {
  const c = charts.find((c) => c.title === 'AFRONOVA') as Chart
  const deck = suggestions(c, solve(c))
  assert.ok(
    deck.some((a) => a.start <= (19 - c.first) * 4 && a.end > (19 - c.first) * 4 && a.end - a.start > 4),
  )
  for (const a of deck) {
    assert.equal(a.start % 4, 0)
    assert.ok(a.end - a.start <= 16)
    assert.ok(!deck.some((b) => b !== a && b.start < a.end && b.end > a.start))
  }
  const easy = phrase('LLLL', 90)
  easy.notes.push(...easy.notes.map((n) => ({ ...n, lane: 3 })))
  assert.deepEqual(suggestions(easy, solve(easy)), [])
  const saved = { chart: c.id, id: '12345', start: 0, end: 8, name: 'My practice' }
  assert.deepEqual(
    restoreCards([{ ...saved, id: c.id + ':Jump' }, saved]).map((a) => a.id),
    ['12345'],
  )
})

test('SSC timing and media are scoped to their difficulty and ZIP folder', async () => {
  const grid = '#NOTEDATA:;#STEPSTYPE:dance-single;#DIFFICULTY:Hard;'
  const ssc =
    '#TITLE:Pack;#BPMS:0=120;#MUSIC:track.ogg;#JACKET:j.png;#BACKGROUND:bg.png;' +
    grid +
    '#NOTES:0100 1000;' +
    grid +
    '#OFFSET:-1.216;#BPMS:0=180,2=90;#STOPS:1=0.5;#NOTES:2000 0100 3000 00M1;'
  const zip = zipSync({
    'A/One.scc': strToU8(ssc),
    'A/Track.ogg': strToU8('one'),
    'A/j.png': strToU8('cover'),
    'A/bg.png': strToU8('stage'),
    'B/Two.ssc': strToU8(ssc),
    'B/track.ogg': strToU8('two'),
  })
  const songs = await readPack([Object.assign(new Blob([zip]), { name: 'songs.zip' }) as File])
  assert.equal(songs.length, 2)
  const [first, second] = songs[0].choices
  assert.equal(first.read().bpm, 120)
  assert.equal(first.read().events.length, 0)
  const c = second.read()
  assert.equal(c.bpm, 180)
  assert.deepEqual(c.events, [
    { beat: 1, stop: 0.5 },
    { beat: 2, bpm: 90 },
  ])
  assert.equal(c.notes[0].end, 2)
  assert.equal(c.mines?.[0].beat, 3)
  assert.equal(decodeGuide(encodeGuide(c, defaultOptions, solve(c, defaultOptions))).offset, -1.216)
  const media = songs[0].assets(second)
  assert.equal(await media.music?.text(), 'one')
  assert.equal(await media.cover?.text(), 'cover')
  assert.equal(await media.background?.text(), 'stage')
  assert.equal(await songs[1].assets(songs[1].choices[0]).music?.text(), 'two')
})

test('Dear Deer gallops land on the natural foot after a full mine wall at an 80 BPM threshold', () => {
  const c = phrase('LURDLDRU', 185)
  c.notes.forEach((n, i) => (n.beat = Math.floor(i / 2) + (i % 2) * 0.25))
  c.mines = [0.625, 1.625, 2.625].flatMap((beat) => [0, 1, 2, 3].map((lane) => ({ beat, lane })))
  const rows = solve(c, { ...defaultOptions, threshold: 80 })
  const hits = rows.filter((r) => r.hits.length)
  assert.equal(hits.map((r) => r.hits[0].foot).join(''), 'LRRLLRRL')
  assert.ok(hits[4].tags.includes('Double step'))
  assert.equal(hits[4].issue, undefined)
  const wall = rows.find((r) => r.beat === 1.625)!
  assert.equal(wall.turn, hits[3].turn)
  const air = frame(rows, wall.time, wall.beat)
  assert.ok(air.every((p) => p.lift > 0.95 && !p.lanes.length && !p.hit))
  assert.ok(air[1].x > 0.5, 'the right foot stays over the inside of Right')
  assert.ok(frame(rows, hits[4].time, 2)[0].lanes.includes(0))
  c.notes[4].foot = 'R'
  assert.equal(solve(c).find((r) => r.beat === 2)!.hits[0].foot, 'R')
})

test('a prolonged mine field leaves a safe place to land', () => {
  const c = phrase('LR', 150)
  c.notes[1].beat = 4
  c.mines = [1, 2, 3].flatMap((beat) => [0, 1, 2, 3].map((lane) => ({ beat, lane })))
  const rows = solve(c)
  for (const r of rows.filter((r) => r.mines)) assert.deepEqual(r.pos, [[4], [5]])
})

test('Bi long stream alternates even on the sides in every style', () => {
  const c = phrase('D'.repeat(125), 169)
  c.notes.forEach((n) => (n.beat /= 2))
  for (const turn of turns)
    for (const strategy of strategies) {
      const rows = solve(turned(c, turn), { ...defaultOptions, strategy, sideSwitch: 500 })
      assert.equal(rows.filter((r) => r.tags.includes('Foot switch')).length, 124, turn + ' ' + strategy)
    }
})
test('Healing-D-Vision Challenge measures 78-85 turn the torso while planted shoes stay fixed', () => {
  const c = phrase('LULURURULDLDRDRD'.repeat(2) + 'LURULDRD'.repeat(4), 360)
  c.notes.forEach((n, i) => (n.foot = i % 2 ? 'R' : 'L'))
  const rows = solve(c)
  for (let j = 0; j < rows.length - 1; j++) {
    const r = rows[j]
    const next = rows[j + 1]
    const foot = j % 2
    const landed = frame(rows, r.time, r.beat)[foot]
    const yaw = barYaw(rows, j, r.time)
    if (r.tags.includes('Crossunder')) assert.ok(yaw < -0.8)
    if (r.tags.includes('Crossover')) assert.ok(yaw > 0.8)
    assert.ok(Math.abs(yaw - barYaw(rows, j - 1, r.time - 0.0001)) < 0.003)
    for (const t of [0.5, 0.9, 1]) {
      const shoe = frame(rows, r.time + (next.time - r.time) * t, r.beat + 0.5 * t)[foot]
      assert.equal(shoe.angle, landed.angle)
      assert.equal(shoe.lift, 0)
    }
    if (next.tags.includes('Crossunder')) assert.ok(landed.angle < -20)
    if (next.tags.includes('Crossover')) assert.ok(landed.angle > 40)
  }
})
test('pad mirrors vertical landings and keeps crossed shoes above or below center', () => {
  for (const foot of ['L', 'R'] as const) {
    const i = foot === 'L' ? 0 : 1
    const sign = i === 0 ? -1 : 1
    for (const middle of ['U', 'D']) {
      const other = foot === 'L' ? 'R' : 'L'
      const c = phrase(other + middle + foot + middle)
      c.notes.forEach((n, j) => (n.foot = j % 2 ? foot : other))
      const rows = solve(c)
      const shoes = frame(rows, rows[2].time, rows[2].beat)
      const support = shoes[i]
      const crossing = shoes[1 - i]
      assert.equal(support.x, sign * 0.3)
      const reach = support.y * (middle === 'U' ? -1 : 1)
      assert.ok(reach >= 0.4 && reach <= 0.5)
      assert.ok(crossing.x * sign >= 0.4 && crossing.x * sign <= 0.5)
      const first = frame(rows, rows[0].time, rows[0].beat)[1 - i]
      assert.ok(first.x * -sign >= 0.5 && first.x * -sign <= 0.6)
      assert.ok(crossing.y * (middle === 'U' ? 1 : -1) > 0.2)
      assert.equal(frame(rows, rows[3].time, rows[3].beat)[1 - i].y, crossing.y)
    }
  }
})
test('Up and Down use a saved eighth-note limit only in supported playstyles', () => {
  for (const strategy of strategies) {
    for (const pattern of ['UU', 'DD']) {
      const pair = (bpm: number, verticalSwitch?: number) =>
        solve(phrase(pattern, bpm), { ...defaultOptions, strategy, verticalSwitch })[1].tags
      if (strategy === 'Least technical' || strategy === 'Preserve stamina') {
        assert.deepEqual(pair(338, 80), pair(338, 600))
        continue
      }
      assert.ok(pair(350).includes('Jack'))
      assert.ok(pair(355).includes('Foot switch'))
      assert.ok(pair(338, 300).includes('Foot switch'))
      assert.ok(pair(600, 600).includes('Jack'))
    }
  }
  const c = phrase('UU', 400)
  const opts = { ...defaultOptions, verticalSwitch: 600 }
  const copy = decodeGuide(encodeGuide(c, opts, solve(c, opts)))
  assert.equal(copy.settings?.verticalSwitch, 600)
  assert.ok(solve(copy, copy.settings)[1].tags.includes('Jack'))
  c.strategies = { 0: 'Least technical' }
  assert.ok(solve(c, opts)[1].tags.includes('Foot switch'))
})
test('short side pairs use their own limit and support both crossing paths', () => {
  const pair = phrase('LL', 338)
  const fast = { ...defaultOptions, sideSwitch: 180 }
  assert.ok(solve(pair)[1].tags.includes('Jack'))
  assert.ok(solve(pair, fast)[1].tags.includes('Foot switch'))
  const middle = solve(phrase('DD', 338), { ...fast, verticalSwitch: 300 })[1]
  assert.ok(middle.tags.includes('Foot switch'))
  for (const crossing of ['over', 'under'] as const) {
    pair.notes[1].crossing = crossing
    const rows = solve(pair)
    assert.ok(rows[1].tags.includes(crossing === 'over' ? 'Crossover' : 'Crossunder'))
    assert.ok(rows[1].factors!.Technical > middle.factors!.Technical)
    const [a, b] = frame(rows, rows[1].time, rows[1].beat)
    assert.ok(Math.abs(a.y - b.y) > 0.45)
    assert.equal(decodeGuide(encodeGuide(pair, fast, rows)).notes[1].crossing, crossing)
  }
})
test('Strat trades Bi hold after each pair and the editor can move or remove handoffs', () => {
  const c = phrase('UDDDDDDDD', 169)
  c.notes[0].end = 3
  c.notes.forEach((n, i) => (n.beat = [0, 0.5, 0.75, 1.25, 1.5, 2, 2.25, 2.75, 3][i]))
  const opts = { ...defaultOptions, strategy: 'Strat (Beta)' as const }
  const swaps = (rows: ReturnType<typeof solve>) =>
    rows.filter((r) => r.tags.includes('Footswitch freeze')).map((r) => r.beat)
  const rows = solve(c, opts)
  assert.deepEqual(swaps(rows), [1, 1.75, 2.5])
  assert.deepEqual(
    rows.flatMap((r) => r.hits.flatMap((h) => h.release ?? [])),
    [0.75, 1.5, 2.25],
  )
  assert.equal(
    rows.flatMap((r) => r.hits.filter((h) => !h.cue).map((h) => h.foot)).join(''),
    'RLRRLLRRL',
  )
  c.notes[0].switches = [0.75, 1, 2.25]
  const copy = decodeGuide(encodeGuide(c, opts, solve(c, opts)))
  assert.deepEqual(swaps(solve(copy, opts)), [0.75, 1, 2.25])
  c.notes[0].switches = []
  assert.deepEqual(swaps(solve(c, opts)), [])
})
test('automatic brackets require three contacts and easy holds stay split even with brackets on', () => {
  const triple = phrase('LDU')
  triple.notes.forEach((n) => (n.beat = 0))
  assert.ok(solve(triple)[0].tags.includes('Bracket'))
  const easy = phrase('LUR', 160)
  easy.notes[1].beat = 0
  easy.notes[1].end = 4
  easy.notes[2].beat = 2
  for (const brackets of [true, false]) {
    const rows = solve(easy, { ...defaultOptions, brackets })
    assert.ok(rows.every((r) => !r.tags.includes('Bracket') && !r.issue))
    assert.ok(rows[0].tags.includes('Jump'))
    assert.ok(rows[1].tags.includes('Crossunder'))
  }
})

test('release near a tail is a warned fallback after full holds and handoffs', () => {
  const c = phrase('LRU', 120)
  c.notes[0] = { beat: 0, lane: 0, foot: 'L', end: 1.1 }
  c.notes[1] = { beat: 1, lane: 3, foot: 'L' }
  c.notes[2] = { beat: 1, lane: 2, foot: 'R' }
  const fallback = solve(c)
  assert.ok(fallback[1].tags.includes('Early release') && fallback[1].issue)
  assert.equal(fallback[0].hits[0].release, 1)
  c.notes.pop()
  const full = solve(c)
  assert.equal(full[0].hits[0].release, undefined)
  assert.ok(full[1].tags.includes('Footswitch freeze'))
  assert.equal(full[1].issue, undefined)
})

test('a side freeze ending on the opposite tap leaves the free foot in place for the jump', () => {
  const c = phrase('RDULUDULL', 160)
  c.notes[0].end = 3.5
  c.notes.push({ beat: 4, lane: 3 })
  for (const threshold of [100, 180]) {
    const rows = solve(c, { ...defaultOptions, threshold })
    assert.equal(rows[7].hits[0].foot, 'L')
    assert.ok(rows[7].tags.includes('Double step'))
  }
})
test('vertical jump preference survives a shared guide and respects pins', () => {
  const c = phrase('DU')
  c.notes[1].beat = 0
  for (const jumpUp of ['L', 'R'] as const) {
    const opts = { ...defaultOptions, jumpUp }
    const rows = solve(c, opts)
    assert.equal(rows[0].hits.find((h) => h.lane === 2)?.foot, jumpUp)
    assert.equal(decodeGuide(encodeGuide(c, opts, rows)).settings?.jumpUp, jumpUp)
  }
  c.notes[1].foot = 'L'
  assert.equal(solve(c, { ...defaultOptions, jumpUp: 'R' })[0].hits.find((h) => h.lane === 2)?.foot, 'L')
})
test('automatic playstyles ignore both switch sliders', () => {
  for (const strategy of ['Least technical', 'Preserve stamina'] as const) {
    for (const pair of ['LL', 'RR', 'UU', 'DD']) {
      const run = (n: number) =>
        solve(phrase(pair, 300), { ...defaultOptions, strategy, sideSwitch: n, verticalSwitch: n })
      assert.deepEqual(run(80), run(500))
    }
  }
})
