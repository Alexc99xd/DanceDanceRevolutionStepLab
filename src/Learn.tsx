import { Highway, Stage } from './Stage'
import { ArrowIcon, TimingChart } from './Notes'
import { useState, useMemo, useRef, useLayoutEffect } from 'react'
import {
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Play,
  Trash2,
  Plus,
  RotateCcw,
  Repeat2,
  LockKeyhole,
  Check,
  Eye,
} from 'lucide-react'
import { clock, Chart, Note, measure, totalBeats, feet, dirs, snap, clamp, sorted } from './chart'
import { Row, entryRisk } from './solver'
import { Range, sectionInfo, hint, MeasureStrip } from './Practice'
import { Modal, Techniques } from './Dialogs'

import { suggestions, type Card } from './review'

function MeasureWindow({
  c,
  rows,
  reverse,
  first,
  last,
  active,
  select,
  labels = false,
}: {
  c: Chart
  rows: Row[]
  reverse: boolean
  first: number
  last: number
  active: number
  select: (m: number) => void
  labels?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = ref.current!
    const button = box.querySelector<HTMLElement>('.active')
    if (button)
      box.scrollLeft +=
        button.getBoundingClientRect().left -
        box.getBoundingClientRect().left -
        (box.clientWidth - button.offsetWidth) / 2
  }, [active, first])
  return (
    <div className="measureWindow">
      <div className="readGuide">
        <strong>{reverse ? 'Downscroll' : 'Upscroll'}</strong> · Read each measure{' '}
        {reverse ? 'bottom to top' : 'top to bottom'}, then move right. Arrows on the same line land
        together.
      </div>
      <div ref={ref} className="mini vertical">
        {Array.from({ length: last - first + 1 }, (_, i) => first + i).map((m) => (
          <button
            key={m}
            className={m === active ? 'active' : ''}
            aria-pressed={m === active}
            aria-label={'View measure ' + m}
            onClick={() => select(m)}
          >
            <span>{m}</span>
            <MeasureStrip rows={rows} j={m - c.first} reverse={reverse} labels={labels} />
          </button>
        ))}
      </div>
    </div>
  )
}

export function RangeDialog({
  c,
  rows,
  initial,
  save,
  close,
  mode,
  remove,
}: {
  c: Chart
  rows: Row[]
  initial: Range
  save: (r: Range, name: string) => void
  close: () => void
  mode: 'save' | 'loop'
  remove?: () => void
}) {
  const [from, setFrom] = useState(String(measure(c, initial.start))),
    [to, setTo] = useState(String(measure(c, initial.end - 0.01)))
  const [name, setName] = useState('')
  const start = (+from - c.first) * 4,
    end = (+to - c.first + 1) * 4
  const { section, tag, effort } = sectionInfo(rows, start, end)
  const last = c.first + totalBeats(c) / 4 - 1
  const label = tag + ' · M' + from + (from === to ? '' : '–' + to)
  return (
    <Modal title={mode === 'save' ? 'Save to review deck' : 'Loop measures'} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save({ start, end }, name.trim() || label)
        }}
      >
        <p>
          {c.title} · measures {c.first}–{last}
        </p>
        <div className="formrow">
          <label>
            First measure
            <input
              type="number"
              min={c.first}
              max={last}
              value={from}
              required
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            Last measure
            <input
              type="number"
              min={Math.max(c.first, +from)}
              max={last}
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        {mode === 'save' && (
          <label>
            Card name
            <input placeholder={label} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <p>
          {section.length
            ? tag + ' · ' + section.length + ' steps · peak effort ' + effort + '/10'
            : 'No steps in this range'}
        </p>
        <div className="actions">
          {remove && (
            <button type="button" onClick={remove}>
              Turn loop off
            </button>
          )}
          <button className="primary" disabled={mode === 'save' && !section.length}>
            {mode === 'save' ? (
              <>
                <BookmarkPlus /> Save card
              </>
            ) : (
              <>
                <Repeat2 /> Set loop
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function HoldTools({
  note,
  c,
  rows,
  start,
  change,
}: {
  note: Note
  c: Chart
  rows: Row[]
  start: number
  change: (d: Partial<Note>) => void
}) {
  const end = note.end!
  const first = Math.max(start, note.beat + 1 / 48)
  const stop = Math.min(end, start + 4)
  const auto = rows
    .filter(
      (r) =>
        r.beat > note.beat &&
        r.beat < end &&
        r.hits.some((h) => h.cue === 'transfer' && h.lane === note.lane),
    )
    .map((r) => r.beat)
  const selected = note.switches ?? auto
  const grid = new Set(selected.filter((b) => b >= first && b < stop))
  for (let b = Math.ceil(first * 4) / 4; b < stop; b += 0.25) grid.add(b)
  for (const n of c.notes) if (n.beat >= first && n.beat < stop) grid.add(n.beat)
  const beats = [...grid].sort((a, b) => a - b)
  function toggle(b: number) {
    const switches = selected.includes(b)
      ? selected.filter((x) => x !== b)
      : [...selected, b].sort((a, b) => a - b)
    change({ switches, rehit: false })
  }
  return (
    <details className="holdTools">
      <summary>
        {dirs[note.lane]} · Footswitch freeze ·{' '}
        {note.switches === undefined ? 'Auto' : selected.length ? 'Custom' : 'Keep hold'} (
        {selected.length})
      </summary>
      <p>
        Choose one or more beats in this measure. Keep hold clears all markers on this freeze. Each
        marker hands the hold to the other foot. A dot marks a simultaneous tap. Pin the starting foot on
        the hold head.
      </p>
      <div className="line">
        <button onClick={() => change({ switches: undefined, rehit: false })}>Auto</button>
        <button onClick={() => change({ switches: [], rehit: false })}>Keep hold</button>
      </div>
      <div className="freezeSlots">
        {beats.map((b) => {
          const notes = c.notes.filter((n) => n.beat === b)
          const active = selected.includes(b)
          const blocked =
            notes.length > 1 ||
            notes.some((n) => n.lane === 4 || n.lane === note.lane) ||
            c.notes.some((n) => n !== note && n.end && n.beat <= b && n.end > b)
          return (
            <button
              key={b}
              disabled={!active && (blocked || selected.length >= 64)}
              aria-pressed={active}
              onClick={() => toggle(b)}
            >
              {+(b - start + 1).toFixed(3)}
              {notes.length ? ' •' : ''}
            </button>
          )
        })}
      </div>
    </details>
  )
}

export function Editor({
  reverse,
  c,
  rows,
  m,
  update,
  seek,
  preview,
  save,
  undo,
}: {
  c: Chart
  rows: Row[]
  reverse: boolean
  m: number
  update: (c: Chart) => void
  seek: (b: number) => void
  preview: (b: number) => void
  save: () => void
  undo?: () => void
}) {
  const [lane, setLane] = useState(0),
    [beat, setBeat] = useState('1')
  const [error, setError] = useState('')
  const start = (m - c.first) * 4,
    last = c.first + totalBeats(c) / 4 - 1
  const { section, tag, summary, effort } = sectionInfo(rows, start, start + 4)
  function edit(n: Note, d: Partial<Note> | null) {
    const notes = c.notes.flatMap((o) =>
      o.beat === n.beat && o.lane === n.lane ? (d ? [{ ...o, ...d }] : []) : [o],
    )
    if (notes.length) update({ ...c, notes })
  }
  return (
    <div className="editgrid">
      <section className="card measures">
        <h2>Measures</h2>
        <div>
          {Array.from({ length: last - c.first + 1 }, (_, i) => (
            <button key={i} className={i + c.first === m ? 'selected' : ''} onClick={() => seek(i * 4)}>
              {c.first + i}
            </button>
          ))}
        </div>
      </section>
      <section className="card edit">
        <div className="line spread">
          <div className="line tight">
            <button className="icon" disabled={m === c.first} onClick={() => seek(start - 4)}>
              <ChevronLeft />
            </button>
            <h2>Measure {m}</h2>
            <button className="icon" disabled={m === last} onClick={() => seek(start + 4)}>
              <ChevronRight />
            </button>
          </div>
          <div className="line">
            <button title="Undo last edit" disabled={!undo} onClick={undo}>
              <RotateCcw />
              Undo
            </button>
            <button onClick={save}>
              <BookmarkPlus />
              Save to deck
            </button>
            <button className="primary" onClick={() => preview(start)}>
              <Play />
              Replay
            </button>
          </div>
        </div>
        <p>
          {section.length
            ? summary + ' · peak effort ' + effort + '/10 · ' + hint[tag]
            : 'No notes here yet.'}
        </p>
        <MeasureWindow
          c={c}
          rows={rows}
          reverse={reverse}
          active={m}
          first={Math.max(c.first, m - 3)}
          last={Math.min(last, m + 4)}
          select={(v) => seek((v - c.first) * 4)}
        />
        <div className="localstrategy">
          <strong>Preferred techniques for this measure</strong>
          <Techniques
            local
            value={c.strategies?.[start / 4]}
            change={(v) => {
              const map = { ...c.strategies }
              if (v) map[start / 4] = v
              else delete map[start / 4]
              update({ ...c, strategies: map })
            }}
          />
        </div>
        <p className="small">
          Choose L or R to lock a foot. Auto lets the planner adapt the surrounding steps. A positive
          hold length is in beats.
        </p>
        {c.notes
          .filter((n) => n.end && n.beat < start + 4 && n.end > start)
          .map((n) => (
            <HoldTools
              key={n.beat + ':' + n.lane}
              note={n}
              start={start}
              rows={rows}
              c={c}
              change={(d) => edit(n, d)}
            />
          ))}
        <div className="editorTable">
          <div className="editrow small">
            <span>Beat</span>
            <span>Panel</span>
            <span>Foot</span>
            <span>Hold</span>
            <span>Technique</span>
          </div>
          {section.map((r) =>
            r.shock ? (
              <div key={r.beat} className="editrow">
                <button className="bare" onClick={() => preview(r.beat)}>
                  {+(r.beat - start + 1).toFixed(3)}
                </button>
                <strong className="electric">⚡ Shock</strong>
                <span style={{ gridColumn: '3 / 6' }}>Clear all arrows · Center both feet</span>
                <button
                  className="icon"
                  aria-label="Delete shock"
                  disabled={c.notes.length === 1}
                  onClick={() => edit({ beat: r.beat, lane: 4 }, null)}
                >
                  <Trash2 />
                </button>
              </div>
            ) : (
              [
                r.mines?.map((l) => (
                  <div className="editrow" key={'mine' + r.beat + ':' + l}>
                    <button className="bare" onClick={() => preview(r.beat)}>
                      {+(r.beat - start + 1).toFixed(3)}
                    </button>
                    <strong className="warning">× {dirs[l]}</strong>
                    <span style={{ gridColumn: '3 / 6' }}>Mine · Keep this panel clear</span>
                    <button
                      className="icon"
                      aria-label={'Delete ' + dirs[l] + ' mine'}
                      onClick={() =>
                        update({
                          ...c,
                          mines: c.mines?.filter((m) => m.beat !== r.beat || m.lane !== l),
                        })
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                )),
                r.hits.map((h) => {
                  if (h.cue)
                    return (
                      <div className="editrow cueRow" key={h.beat + ':' + h.lane}>
                        <button className="bare" onClick={() => preview(h.beat)}>
                          {+(h.beat - start + 1).toFixed(3)}
                        </button>
                        <span>
                          <ArrowIcon lane={h.lane} cue={h.cue} /> {dirs[h.lane]}
                        </span>
                        <strong style={{ color: feet[h.foot] }}>{h.foot} foot</strong>
                        <span style={{ gridColumn: '4 / 7' }}>
                          {h.cue === 'ghost'
                            ? 'Ghost step · Optional'
                            : 'Footswitch freeze · Take over the hold'}
                        </span>
                      </div>
                    )
                  const n = c.notes.find((n) => n.beat === h.beat && n.lane === h.lane)!
                  return (
                    <div key={n.beat + ':' + n.lane} className="editrow">
                      <button
                        className="bare"
                        title="Preview from this step"
                        onClick={() => preview(n.beat)}
                      >
                        {+(n.beat - start + 1).toFixed(3)}
                      </button>
                      <span>
                        <ArrowIcon lane={h.lane} beat={h.beat} /> {dirs[n.lane]}
                      </span>
                      <div className="footchoice">
                        {(['Auto', 'L', 'R'] as const).map((k) => (
                          <button
                            key={k}
                            className={k === (n.foot ?? 'Auto') ? 'selected' : ''}
                            onClick={() => edit(n, { foot: k === 'Auto' ? undefined : k })}
                          >
                            {k === 'Auto' ? 'Auto · ' + h.foot : k}
                          </button>
                        ))}
                        {n.foot && <LockKeyhole size={13} />}
                      </div>
                      <div>
                        <input
                          aria-label="Hold length"
                          key={n.end}
                          type="number"
                          min="0"
                          max="128"
                          step="any"
                          defaultValue={n.end ? +(n.end - n.beat).toFixed(5) : 0}
                          onBlur={(e) => {
                            const length = snap(clamp(+e.target.value, 0, 128))
                            const next = c.notes.find(
                              (o) => (o.lane === n.lane || o.lane === 4) && o.beat > n.beat,
                            )
                            const end = length
                              ? Math.min(
                                  n.beat + length,
                                  next?.beat ?? Infinity,
                                  ...(c.mines ?? [])
                                    .filter((m) => m.lane === n.lane && m.beat > n.beat)
                                    .map((m) => m.beat),
                                )
                              : undefined
                            if (n.end !== end)
                              edit(n, {
                                end,
                                switches: end ? n.switches?.filter((b) => b < end) : undefined,
                                rehit: false,
                              })
                            e.target.value = String(end ? end - n.beat : 0)
                          }}
                        />
                        {(n.lane === 0 || n.lane === 3) &&
                          c.notes[c.notes.indexOf(n) - 1]?.lane === n.lane && (
                            <select
                              aria-label="Side footswitch path"
                              value={n.crossing ?? ''}
                              onChange={(e) =>
                                edit(n, { crossing: (e.target.value || undefined) as Note['crossing'] })
                              }
                            >
                              <option value="">Auto path</option>
                              <option value="over">Crossover</option>
                              <option value="under">Crossunder</option>
                            </select>
                          )}
                      </div>
                      <span className={r.issue ? 'warntext' : 'small'}>
                        {r.issue || r.tags.join(' · ') || 'Static'}
                      </span>
                      <button
                        className="icon"
                        aria-label="Delete note"
                        disabled={c.notes.length === 1}
                        onClick={() => edit(n, null)}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  )
                }),
              ]
            ),
          )}
        </div>
        <form
          className="line addnote"
          onSubmit={(e) => {
            e.preventDefault()
            const b = snap(start + Number(beat) - 1)
            if (
              b >= start + 4 ||
              c.mines?.some((m) => m.beat === b && (lane === 4 || lane === m.lane)) ||
              c.notes.some(
                (n) =>
                  (n.lane === lane || n.lane === 4 || lane === 4) &&
                  n.beat <= b &&
                  (n.beat === b || (n.end && n.end > b)),
              )
            ) {
              setError('Choose an unoccupied panel and beat in this measure.')
              return
            }
            update({ ...c, notes: sorted([...c.notes, { lane, beat: b }]) })
            setError('')
          }}
        >
          <label>
            Beat
            <input
              type="number"
              min="1"
              max="4.99"
              step="any"
              required
              value={beat}
              onChange={(e) => setBeat(e.target.value)}
            />
          </label>
          <label>
            Panel
            <select value={lane} onChange={(e) => setLane(+e.target.value)}>
              {dirs.map((d, i) => (
                <option key={i} value={i}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <button>
            <Plus />
            Add note
          </button>
        </form>
        {error && <p className="warntext">{error}</p>}
      </section>
    </div>
  )
}

export function Deck({
  reverse,
  c,
  rows,
  cards,
  setCards,
  watch,
}: {
  c: Chart
  rows: Row[]
  reverse: boolean
  cards: Card[]
  setCards: (a: Card[]) => void
  watch: (range: Range) => void
}) {
  const [selected, setSelected] = useState(''),
    [show, setShow] = useState(false)
  const [focus, setFocus] = useState<number>()
  const [running, run] = useState(false)
  const timer = useMemo(() => clock(c), [c])
  const suggested = useMemo(() => suggestions(c, rows), [c, rows])
  const local = cards.filter((a) => a.chart === c.id)
  const list = [
    ...suggested.filter((a) => !local.some((b) => b.id === a.id)),
    ...local.filter((a) => !a.hidden),
  ]
  const card = list.find((a) => a.id === selected) ?? list[0]
  const info = card && sectionInfo(rows, card.start, card.end)
  const answer = info?.section.find((r) => r.hits.some((h) => !h.cue))?.hits.filter((h) => !h.cue)
  const risk = info && entryRisk(info.section)
  const beat = focus ?? card?.start ?? 0
  const end = card?.end
  const start = card?.start
  useLayoutEffect(() => {
    if (!running || end === undefined || start === undefined) return
    let frame: number
    const origin = performance.now()
    const initial = timer.time(beat)
    const from = timer.time(start)
    const duration = timer.time(end) - from
    if (duration <= 0) return
    function tick(now: number) {
      const t = from + ((initial - from + (now - origin) / 1000) % duration)
      setFocus(timer.at(t).beat)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [running, start, end, timer])
  function pick(id: string) {
    run(false)
    setShow(false)
    setSelected(id)
    setFocus(undefined)
  }
  const playback = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (show) playback.current?.scrollIntoView({ block: 'nearest' })
  }, [show])
  const controls = card && (
    <div className="line reviewControls">
      <button onClick={() => run(!running)}>{running ? 'Pause pattern' : 'Play pattern'}</button>
      <input
        aria-label="Pattern position"
        type="range"
        min={card.start}
        max={card.end}
        step="0.01"
        value={beat}
        onChange={(e) => {
          run(false)
          setFocus(+e.target.value)
        }}
      />
    </div>
  )
  const index = list.indexOf(card)
  return (
    <div className="editgrid deck">
      <section className="card">
        <h2>Review deck</h2>
        <p>Technical passages and saved cards · {list.length}</p>
        {list.map((a) => (
          <button
            key={a.id}
            className={'deckitem ' + (card?.id === a.id ? 'selected' : '')}
            onClick={() => pick(a.id)}
          >
            {a.focus ?? a.name}
            <small>
              {a.focus ? 'Suggested' : 'Saved'} · M{measure(c, a.start)}
              {a.end - a.start > 4 ? '–' + measure(c, a.end - 0.01) : ''}
            </small>
          </button>
        ))}
        <button
          onClick={() => {
            setCards(cards.filter((a) => a.chart !== c.id || !a.hidden))
            pick('')
          }}
        >
          <RotateCcw /> Reset suggested cards
        </button>
      </section>
      <section className="card review">
        {card && info ? (
          <>
            <div className="line spread">
              <h2>{card.name}</h2>
              <button
                className="icon"
                aria-label="Delete review card"
                onClick={() => {
                  setCards(
                    card.focus
                      ? [...cards, { ...card, hidden: true }]
                      : cards.filter((a) => a.id !== card.id),
                  )
                  pick('')
                }}
              >
                <Trash2 />
              </button>
            </div>
            <p>
              {card.end - card.start > 4
                ? 'Measures ' + measure(c, card.start) + '–' + measure(c, card.end - 0.01)
                : 'Measure ' + measure(c, card.start)}{' '}
              · Peak Technical {Math.max(0, ...info.section.map((r) => r.factors?.Technical ?? 0))}/10
            </p>
            <div className="study">
              <TimingChart
                key={card.id}
                c={c}
                rows={rows}
                start={card.start}
                end={card.end}
                reveal={show}
                reverse={reverse}
                focus={focus ?? card.start}
              />
              <div>
                <h3>
                  {info.section[0]?.shock
                    ? 'How do you clear the shock and enter?'
                    : 'Which foot starts this pattern?'}
                </h3>
                <MeasureWindow
                  c={c}
                  rows={rows}
                  reverse={reverse}
                  first={measure(c, card.start)}
                  last={measure(c, card.end - 0.01)}
                  active={measure(c, focus ?? card.start)}
                  labels={show}
                  select={(m) => {
                    run(false)
                    setFocus(Math.max(card.start, (m - c.first) * 4))
                  }}
                />
                {!show && controls}
                {!show ? (
                  <button
                    className="primary"
                    onClick={() => {
                      setShow(true)
                      setFocus(card.start)
                      run(true)
                    }}
                  >
                    <Eye />
                    Reveal route
                  </button>
                ) : (
                  <>
                    <p>
                      <strong>
                        {answer
                          ?.map((h) => (h.foot === 'L' ? 'Left' : 'Right') + ' foot on ' + dirs[h.lane])
                          .join(' + ') || 'Rest'}
                      </strong>{' '}
                      · {hint[card.focus ?? info.tag]}
                    </p>
                    {!!risk && (
                      <p className="entryTip">
                        Starting on the {answer?.[0].foot === 'L' ? 'right' : 'left'} and alternating
                        would turn you away from the bar at step {risk}. Change the entry foot or break
                        the run with a double step.
                      </p>
                    )}
                    <div className="line">
                      <button onClick={() => watch({ start: card.start, end: card.end })}>
                        <Play />
                        Practice loop
                      </button>
                      {list.length > 1 && (
                        <button
                          className="primary"
                          onClick={() => pick(list[(index + 1) % list.length].id)}
                        >
                          Next card <ChevronRight />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
            {show && (
              <div ref={playback}>
                {controls}
                <div className="reviewPlayback">
                  <Stage both rows={rows} beat={beat} time={timer.time(beat)} />
                  <Highway
                    c={c}
                    rows={rows.filter(
                      (r) =>
                        r.beat < card.end &&
                        (r.beat >= card.start || r.hits.some((h) => h.end && h.end > card.start)),
                    )}
                    beat={beat}
                    time={timer.time(beat)}
                    reverse={reverse}
                    zoom={1.8}
                    onSeek={(b) => {
                      run(false)
                      setFocus(Math.max(card.start, b))
                    }}
                  />
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <Check size={42} />
            <h2>No cards yet</h2>
            <p>Use Save to deck in Practice or Chart editor to add a section.</p>
          </>
        )}
      </section>
    </div>
  )
}
