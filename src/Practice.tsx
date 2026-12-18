import { NoteMark, ArrowIcon, ShockStrip, MineMark, ReviewFoot } from './Notes'
import { ThresholdGuide } from './ThresholdGuide'
import { useEffect, useMemo, useRef, useState, memo } from 'react'
import {
  Chart,
  Options,
  thresholdFor,
  scoobieFor,
  technique,
  feet,
  formatTime,
  measure,
  clamp,
  totalBeats,
  clock,
  dirs,
} from './chart'
import { Row, current, measureScores, overLimit, pace } from './solver'
import { Stage, Highway } from './Stage'
import {
  ArrowUp,
  ArrowDown,
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Grid3X3,
  RotateCcw,
  Hand,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Repeat2,
  BookmarkPlus,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  SquarePen,
} from 'lucide-react'

export type Range = { start: number; end: number }
export type Playback = {
  background?: string
  c: Chart
  rows: Row[]
  time: number
  playing: boolean
  seek: (t: number) => void
  toggle: () => void
  step: (n: number) => void
  speed: number
  setSpeed: (x: number) => void
  reverse: boolean
  flip: () => void
  loop: Range | null
  onLoop: () => void
  sound: boolean
  audio: () => void
  song?: {
    volume: number
    setVolume: (n: number) => void
    muted: boolean
    setMuted: (m: boolean) => void
    delay: number
    setDelay: (n: number) => void
  }
  labels: boolean
  centeredLabels: boolean
  zoom: number
  setZoom: (n: number) => void
  opts: Options
  timer: ReturnType<typeof clock>
}
function Timeline({ c, time, timer, seek, loop }: Playback) {
  const b = timer.at(time).beat
  return (
    <div className="timeline">
      <div className="rail">
        <div className="progress" style={{ width: (time / timer.duration) * 100 + '%' }} />
        {loop && (
          <i
            style={{
              left: (timer.time(loop.start) / timer.duration) * 100 + '%',
              width: ((timer.time(loop.end) - timer.time(loop.start)) / timer.duration) * 100 + '%',
            }}
          />
        )}
        {c.events.map((e, i) => (
          <span
            key={i}
            title={e.bpm ? e.bpm + ' BPM' : e.stop + 's stop'}
            style={{ left: (timer.time(e.beat) / timer.duration) * 100 + '%' }}
          />
        ))}
        <b style={{ left: (time / timer.duration) * 100 + '%' }} />
      </div>
      <input
        type="range"
        aria-label="Seek replay"
        value={time}
        min={0}
        max={timer.duration}
        step="any"
        aria-valuetext={'Measure ' + measure(c, b) + ' at ' + formatTime(time)}
        onChange={(e) => seek(+e.target.value)}
      />
    </div>
  )
}
export function Player(p: Playback) {
  const {
    c,
    rows,
    time,
    timer,
    seek,
    toggle,
    playing,
    step,
    sound,
    audio,
    speed,
    setSpeed,
    reverse,
    flip,
    onLoop,
    loop,
    labels,
    zoom,
  } = p
  const { beat, bpm, stopped } = timer.at(time)
  const ref = useRef<HTMLDivElement>(null)
  const clapButton = (
    <button
      aria-label="Step sounds"
      aria-pressed={sound}
      className={sound ? 'clap on' : 'clap'}
      onClick={audio}
    >
      <Hand />
      {p.song ? 'Clap ' : ''}
      {sound ? 'on' : 'off'}
    </button>
  )
  const [full, setFull] = useState(false)
  useEffect(() => {
    const f = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  return (
    <div className={'player' + (full ? ' full' : '')} ref={ref}>
      <div className="screens">
        <Stage background={p.background} fun={p.opts.fun} rows={rows} time={time} beat={beat} />
        <div className="laneView">
          <Highway
            c={c}
            rows={rows}
            time={time}
            beat={beat}
            reverse={reverse}
            labels={labels}
            centeredLabels={p.centeredLabels}
            zoom={zoom}
            onSeek={(b) => seek(timer.time(b))}
          />
          {rows[0]?.time > time + 1.5 && (
            <button className="skipintro" onClick={() => seek(Math.max(0, rows[0].time - 1))}>
              Skip intro
              <SkipForward />
            </button>
          )}
          {(stopped || full) && (
            <div className={'fieldStatus' + (reverse ? ' down' : '')}>
              {stopped ? (
                <span className="stopped">STOP</span>
              ) : (
                <>
                  M{measure(c, beat)} · {bpm} BPM
                </>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="controls">
        <Timeline {...p} />
        <div className="controlrow">
          <div className="transport">
            <button
              title="Back to start (Home)"
              aria-label="Back to start"
              className="icon restart"
              onClick={() => seek(0)}
            >
              <RotateCcw />
            </button>
            <button
              title="Previous step (←)"
              aria-label="Previous step"
              className="icon"
              onClick={() => step(-1)}
            >
              <SkipBack fill="currentColor" />
            </button>
            <button
              title={playing ? 'Pause (Space)' : 'Play (Space)'}
              aria-label={playing ? 'Pause' : 'Play'}
              className="mainplay"
              onClick={toggle}
            >
              {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
            <button
              title="Next step (→)"
              aria-label="Next step"
              className="icon"
              onClick={() => step(1)}
            >
              <SkipForward fill="currentColor" />
            </button>
            <span className="times">
              {formatTime(time)} <em>/</em> <span>{formatTime(timer.duration)}</span>
            </span>
            {!p.song && clapButton}
          </div>
          <div className="modes">
            <div className="selectlike scrollChoice" title="Scroll speed · note spacing">
              <span>Scroll speed</span> {zoom.toFixed(2)}× <ChevronDown />
              <select
                aria-label="Scroll speed"
                value={zoom}
                onChange={(e) => p.setZoom(+e.target.value)}
              >
                {Array.from({ length: 200 }, (_, i) => (i + 1) / 20).map((x) => (
                  <option value={x} key={x}>
                    {x.toFixed(2)}×
                  </option>
                ))}
              </select>
            </div>
            <div className="selectlike" title="Playback speed">
              <span>{Number.isInteger(speed) ? speed.toFixed(1) : speed}×</span>
              <ChevronDown />
              <select
                aria-label="Playback speed"
                value={speed}
                onChange={(e) => setSpeed(+e.target.value)}
              >
                {Array.from({ length: 36 }, (_, i) => (i + 5) / 20).map((x) => (
                  <option key={x} value={x}>
                    {x}×
                  </option>
                ))}
              </select>
            </div>
            <button className={loop ? 'on' : ''} onClick={onLoop} title="Loop measures">
              <Repeat2 />{' '}
              {loop ? 'M' + measure(c, loop.start) + '–' + measure(c, loop.end - 0.01) : 'Loop'}
            </button>
            <button onClick={flip} title="Switch scroll direction">
              {reverse ? <ArrowDown /> : <ArrowUp />}
              {reverse ? 'Downscroll' : 'Upscroll'}
            </button>
            <button
              className="icon expand"
              aria-label="Toggle fullscreen"
              onClick={() =>
                document.fullscreenElement ? document.exitFullscreen() : ref.current?.requestFullscreen()
              }
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          </div>
        </div>
        {p.song && (
          <div className="audioBar">
            {clapButton}
            <SongControls {...p.song} />
          </div>
        )}
      </div>
    </div>
  )
}
function SongControls({
  volume,
  setVolume,
  muted,
  setMuted,
  delay,
  setDelay,
}: NonNullable<Playback['song']>) {
  const pct = Math.round(volume * 100)
  const adjust = (ms: number) => setDelay(clamp(Math.round(ms), -2000, 2000))
  return (
    <>
      <div className="songLevel">
        <button
          aria-label="Mute song"
          aria-pressed={muted}
          title={muted ? 'Unmute song' : 'Mute song'}
          onClick={() => setMuted(!muted)}
        >
          {muted || !pct ? <VolumeX /> : <Volume2 />}
        </button>
        <input
          type="range"
          aria-label="Song volume"
          min="0"
          max="100"
          value={pct}
          onChange={(e) => {
            setMuted(false)
            setVolume(+e.target.value / 100)
          }}
        />
        <output>{muted ? 'Muted' : pct + '%'}</output>
      </div>
      <div
        className="songDelay"
        title="Song early? Press +. Song late? Press −. Changes all songs by 5 ms."
      >
        <details className="delayHelp">
          <summary>Song offset ⓘ</summary>
          <p>
            Music early? Press + to delay it. Music late? Press − to hear it sooner. Each press adjusts
            all songs by 5 ms. Reset returns to the original timing.
          </p>
        </details>
        <button aria-label="Play song 5 ms earlier" onClick={() => adjust(delay - 5)}>
          −
        </button>
        <label>
          {delay > 0 ? '+' : ''}
          <input
            aria-label="Song offset in milliseconds"
            type="number"
            min="-2000"
            max="2000"
            value={delay}
            onChange={(e) => adjust(+e.target.value)}
          />{' '}
          ms
        </label>
        <button aria-label="Play song 5 ms later" onClick={() => adjust(delay + 5)}>
          +
        </button>
        <button
          title="Reset song offset"
          aria-label="Reset song offset"
          disabled={!delay}
          onClick={() => adjust(0)}
        >
          <RotateCcw />
        </button>
      </div>
    </>
  )
}
export const hint: Record<string, string> = {
  Spin: 'No bar · Turn through the four panels and finish facing forward.',
  Crossunder: 'Keep one foot on Up. Pass the other behind it to the opposite side.',
  Crossover: 'Let the moving foot cross to the opposite side. Keep the other foot planted.',
  Scoobie: 'Cross both feet briefly, then step out through the next vertical panel.',
  'Double step': 'Hit two steps in a row with the same foot, L then L or R then R.',
  Hold: 'Keep pressure on the striped panel through the tail.',
  Jack: 'Tap the same panel again with the same foot.',
  Jump: 'Land both notes together.',
  Bracket: 'Use heel and toe on the two adjacent panels.',
  'Foot switch': 'Change feet on the same panel.',
  'Footswitch freeze': 'Transfer pressure to the other foot at each mint cue.',
  'Ghost step': 'Tap the purple arrow to keep time. This step is optional.',
  Mine: 'Avoid marked panels. Jump over a single full row and land in position for the next step. Stay in the center for a long run of full rows.',
  Shock: 'Clear all four arrows. Bring both feet to the center until the shock passes.',
  Reset: 'Recenter the free foot to avoid turning away from the bar.',
  'Early release':
    'Lift just before the hold ends to reach the next step. Check the timing on your pad.',
  Static: 'Stay centered and use the inside edges of the panels.',
}
export function sectionInfo(rows: Row[], start: number, end: number) {
  const section = rows.filter((r) => r.beat >= start && r.beat < end)
  const tags = [
    'Spin',
    'Mine',
    'Shock',
    'Footswitch freeze',
    'Early release',
    'Foot switch',
    'Bracket',
    'Scoobie',
    'Crossunder',
    'Crossover',
    'Double step',
    'Ghost step',
    'Reset',
    'Jump',
    'Hold',
    'Jack',
  ].filter((t) => section.some((r) => r.tags.includes(t)))
  const tag = tags[0] ?? 'Static'
  return {
    tag,
    summary: tags.join(' · ') || tag,
    effort: Math.max(0, ...section.map((r) => r.effort)),
    section,
  }
}
const Comparisons = memo(function Comparisons({
  reverse,
  c,
  m,
  opts,
  rows,
}: {
  c: Chart
  m: number
  reverse: boolean
  opts: Options
  rows: Row[]
}) {
  const totals = useMemo(
    () =>
      [
        'Crossover',
        'Crossunder',
        'Foot switch',
        'Scoobie',
        'Double step',
        'Jack',
        'Footswitch freeze',
        'Jump',
        'Bracket',
        'Mine',
        'Shock',
        'Ghost step',
        'Spin',
      ].map((label) => {
        const hits = rows.filter(
          (r) => r.tags.includes(label) && (label !== 'Spin' || Math.abs(r.spin ?? 0) === 360),
        )
        return { label, hits }
      }),
    [rows],
  )
  const at = (r: Row) => r.beat >= 4 * m && r.beat < 4 * m + 4
  const selected = technique(c.strategies?.[m] ?? opts.strategy)
  const section = rows.filter(at)
  const travel = (i: number) => section.reduce((sum, r) => sum + r.travel[i], 0).toFixed(1)
  const { weighted, blend } = measureScores(rows, m)
  const limit = thresholdFor(opts, selected)
  const scoobie = scoobieFor(opts, selected)
  const outside = section.find((r) => overLimit(r, limit, scoobie))
  const fastest =
    outside ??
    section
      .filter(
        (r) =>
          r.rate &&
          !r.tags.includes('Jack') &&
          !r.tags.includes('Foot switch') &&
          r.tags.some((t) => ['Scoobie', 'Double step', 'Crossover', 'Crossunder'].includes(t)),
      )
      .sort((a, b) => b.rate! - a.rate!)[0]
  const threshold = fastest?.scoobyRun ? scoobie : limit
  const maxRate = fastest?.rate ?? 0
  const score = pace(30 / maxRate, threshold)
  // The planner times scored notes before inserting optional ghost steps.
  let previous = fastest ? rows.indexOf(fastest) - 1 : -1
  while (previous >= 0 && (rows[previous].hits[0]?.cue === 'ghost' || !rows[previous].hits.length))
    previous--
  const pair =
    previous >= 0 && (outside || at(rows[previous]))
      ? { first: rows[previous].hits[0], second: fastest.hits[0], rate: maxRate }
      : undefined
  return (
    <div className="compare">
      {!!section.length && (
        <>
          <div className="line spread">
            <strong>
              Measure {m + c.first} · {selected}
            </strong>
            <span>
              Travel · <b style={{ color: feet.L }}>L {travel(0)}</b> ·{' '}
              <b style={{ color: feet.R }}>R {travel(1)}</b> panel widths
            </span>
          </div>
          <div className="loads">
            {Object.entries(weighted)
              .filter(([k]) => k !== 'Effort')
              .map(([name, value], i) => (
                <div key={name}>
                  <div className="line spread">
                    <strong>{name}</strong>
                    <b>
                      {value.toFixed(1)}
                      <small>/10</small>
                    </b>
                  </div>
                  <div className="loadBar">
                    <div
                      style={{
                        width: value * 10 + '%',
                        background: ['#56d9fa', '#b19aff', '#ff92be', '#ffc370'][i],
                      }}
                    />
                  </div>
                  <small>
                    {
                      [
                        'Foot speed and rapid taps',
                        'Travel and body turns',
                        'Turn speed and switches',
                        'Repeated effort and jumps',
                      ][i]
                    }
                  </small>
                </div>
              ))}
          </div>
          <p>
            {blend
              ? 'Two-thirds of this measure’s peak and one-third of the previous peak.'
              : 'Current measure peaks. A two-beat break resets the average.'}
          </p>
          {pair && (
            <>
              <details className="intervalDetails">
                <summary>Double step timing</summary>
                <ThresholdGuide
                  reverse={reverse}
                  threshold={threshold}
                  pair={pair}
                  scooby={fastest?.scoobyRun}
                />
              </details>
              {score.fast && (
                <p className="warntext">
                  {outside
                    ? 'Double step outside your range · ' + maxRate + ' BPM in eighth notes'
                    : 'Too fast to double step at your setting'}{' '}
                  · <strong>Double step {score.double}/10</strong> (estimate)
                </p>
              )}
            </>
          )}
        </>
      )}
      <div className="techCounts">
        <strong>Technique counts</strong>
        <span>Measure / song</span>
        {totals
          .filter((v, i) => i < 7 || v.hits.length)
          .map(({ label, hits }) => (
            <div key={label}>
              {label} <b>{hits.filter(at).length}</b> / {hits.length}
            </div>
          ))}
      </div>
    </div>
  )
})
export const MeasureStrip = memo(function MeasureStrip({
  rows,
  j,
  reverse,
  joined = false,
  labels = false,
}: {
  rows: Row[]
  j: number
  reverse: boolean
  joined?: boolean
  labels?: boolean
}) {
  const y = (b: number) => (reverse ? 154 - (b - j * 4) * 35 : 12 + (b - j * 4) * 35)
  const selected = rows.filter(
    (r) => r.beat < (j + 1) * 4 && (r.beat >= j * 4 || r.hits.some((h) => h.end && h.end > j * 4)),
  )
  const hits = selected.flatMap((r) => r.hits)
  return (
    <svg
      viewBox={joined ? (reverse ? '0 14 98 140' : '0 12 98 140') : '0 0 98 166'}
      aria-label={reverse ? 'Downscroll measure' : 'Upscroll measure'}
    >
      {[0, 1, 2, 3, 4].map((v) => (
        <line
          key={v}
          x1="0"
          x2="98"
          y1={y(j * 4 + v)}
          y2={y(j * 4 + v)}
          stroke={v ? '#2e3040' : '#676788'}
        />
      ))}
      {hits.map(
        (n) =>
          n.end &&
          !n.cue && (
            <rect
              key={n.beat + ':' + n.lane}
              x={7 + 24 * n.lane}
              width="11"
              y={Math.min(y(Math.max(j * 4, n.beat)), y(Math.min(j * 4 + 4, n.end)))}
              height={Math.max(5, (Math.min(j * 4 + 4, n.end) - Math.max(j * 4, n.beat)) * 35)}
              fill="#77bb7e"
            />
          ),
      )}
      {selected.map((r) =>
        r.mines?.map((l) => (
          <MineMark key={r.beat + ':' + l} lane={l} x={13 + 24 * l} y={y(r.beat)} size={16} />
        )),
      )}
      {selected.map(
        (r) =>
          r.shock && (
            <g key={r.beat} transform={'translate(49 ' + y(r.beat) + ')'}>
              <ShockStrip width={94} />
            </g>
          ),
      )}
      {hits
        .filter((n) => n.beat >= j * 4)
        .map((n) => (
          <g
            key={n.beat + ':' + n.lane}
            transform={'translate(' + (13 + 24 * n.lane) + ' ' + y(n.beat) + ')'}
          >
            <NoteMark lane={n.lane} beat={n.beat} cue={n.cue} size={17} />
            {labels && <ReviewFoot foot={n.foot} lane={n.lane} size={6.5} />}
          </g>
        ))}
    </svg>
  )
})
export function Overview({ p, save, edit }: { p: Playback; save: () => void; edit: () => void }) {
  const { c, rows, time, timer, seek } = p,
    beat = timer.at(time).beat
  const length = totalBeats(c),
    m = Math.min(length / 4 - 1, measure(c, beat) - c.first)
  const ref = useRef<HTMLDivElement>(null)
  const [all, setAll] = useState(false)
  const [offset, setOffset] = useState<number | null>(null)
  const [width, setWidth] = useState(1000)
  useEffect(() => {
    const obs = new ResizeObserver((entries) => setWidth(entries[0].contentRect.width))
    obs.observe(ref.current!)
    return () => obs.disconnect()
  }, [])
  const count = Math.min(length / 4, Math.max(3, Math.floor(width / 106)))
  const first = clamp(offset ?? m - Math.floor(count / 3), 0, length / 4 - count)
  const { tag, section, summary } = sectionInfo(rows, m * 4, m * 4 + 4)
  const effort = useMemo(() => measureScores(rows, m).weighted.Effort, [rows, m])
  const now = rows[current(rows, time)]
  useEffect(() => setOffset(null), [m, c.id])
  function skip(b: number) {
    seek(timer.time(b))
  }
  return (
    <section className="overview card">
      <div className="line spread">
        <div className="line title">
          <ChartNoAxesColumn />
          <h2>Chart overview</h2>
          <span className="count">
            Measure {c.first + m} <em>/</em> {c.first + length / 4 - 1}
          </span>
        </div>
        <div className="line tight">
          <button onClick={save}>
            <BookmarkPlus /> Save to deck
          </button>
          <button
            title={all ? 'Compact view' : 'View full chart'}
            className={'icon' + (all ? ' on' : '')}
            aria-label="View full chart"
            aria-pressed={all}
            onClick={() => {
              if (p.playing && !all) p.toggle()
              setAll(!all)
            }}
          >
            <Grid3X3 />
          </button>
          <button
            title="Previous measures"
            aria-label="Previous measures"
            className="icon"
            disabled={first === 0}
            onClick={() => setOffset(first - count)}
          >
            <ChevronLeft />
          </button>
          <button
            title="Next measures"
            aria-label="Next measures"
            className="icon"
            disabled={first + count === length / 4}
            onClick={() => setOffset(first + count)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="mini vertical" ref={ref}>
        {Array.from({ length: count }, (_, i) => i + first).map((j) => (
          <button
            key={j}
            title={'Seek to measure ' + (j + c.first)}
            className={j === m ? 'active' : ''}
            onClick={() => skip(j * 4)}
          >
            <span>{c.first + j}</span>
            <MeasureStrip rows={rows} j={j} reverse={p.reverse} />
            {m === j && (
              <i
                style={{
                  top: (p.reverse ? 154 - (beat - j * 4) * 35 : 12 + (beat - j * 4) * 35) + 22 + 'px',
                }}
              />
            )}
          </button>
        ))}
      </div>
      {all && (
        <>
          <p className="readOrder">
            {p.reverse
              ? 'Downscroll · Read each column from bottom to top.'
              : 'Upscroll · Read each column from top to bottom.'}{' '}
            Select a measure to practice it.
          </p>
          <div className={'fullChart' + (p.reverse ? ' down' : '')}>
            {Array.from({ length: Math.ceil(length / 20) }, (_, col) => (
              <div key={col} className="measureColumn">
                {Array.from({ length: Math.min(5, length / 4 - col * 5) }, (_, k) => {
                  const i = col * 5 + k
                  return (
                    <button
                      className={i === m ? 'selected' : ''}
                      key={i}
                      onClick={() => {
                        setAll(false)
                        skip(i * 4)
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                      aria-label={'Jump to measure ' + (c.first + i)}
                    >
                      <span>{c.first + i}</span>
                      <MeasureStrip rows={rows} j={i} reverse={p.reverse} joined />
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </>
      )}
      <div className="analysis">
        <div>
          <strong>{section.length ? summary : 'Rest'}</strong>
          {!!effort && <span className="count">Effort {effort}/10</span>}
          <p>
            {now?.issue ||
              (section.length
                ? hint[(now && section.includes(now) && now.tags.find((t) => hint[t])) || tag]
                : 'No steps in this measure.')}
          </p>
          {section.some((r) => r.tags.includes('Ghost step')) && tag !== 'Ghost step' && (
            <p className="ghostText">Purple · Ghost step</p>
          )}
        </div>
        <div className="steps">
          {section.map((r) => (
            <button key={r.beat} className={now === r ? 'current' : ''} onClick={() => skip(r.beat)}>
              {r.mines?.map((l) => (
                <span key={'m' + l} className="warning">
                  ×<small>Avoid {dirs[l]}</small>
                </span>
              ))}
              {r.shock && (
                <span className="electric">
                  ⚡<small>Shock</small>
                </span>
              )}
              {r.hits.map((n) => (
                <span key={n.lane} title={n.foot + ' foot on ' + dirs[n.lane]}>
                  <ArrowIcon lane={n.lane} beat={n.beat} cue={n.cue} size={25} />
                  <small style={{ color: feet[n.foot] }}>{n.foot}</small>
                </span>
              ))}
            </button>
          ))}
        </div>
        <button onClick={edit}>
          <SquarePen />
          Edit steps
        </button>
      </div>
      <Comparisons reverse={p.reverse} c={c} m={m} rows={rows} opts={p.opts} />
    </section>
  )
}
