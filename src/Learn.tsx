import { ArrowIcon, TimingChart } from './Notes'
import { useState, useEffect } from 'react'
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
import { Chart, Note, measure, totalBeats, feet, dirs, snap, clamp, sorted } from './chart'
import { Row, entryRisk } from './solver'
import { Range, sectionInfo, hint } from './Practice'
import { Modal, Techniques } from './Dialogs'

export type Card = Range & { chart: string; id: string; name: string; due: number; interval: number }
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

export function Editor({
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
  const { section, tag, effort } = sectionInfo(rows, start, start + 4)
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
            ? tag + ' · peak effort ' + effort + '/10 · ' + hint[tag]
            : 'No notes here yet.'}
        </p>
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
                            : 'Freeze-switch · Take over the hold'}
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
                            if (n.end !== end) edit(n, { end })
                            e.target.value = String(end ? end - n.beat : 0)
                          }}
                        />
                        {n.end && (
                          <label className="relift">
                            <input
                              type="checkbox"
                              checked={!!n.rehit}
                              onChange={(e) => edit(n, { rehit: e.target.checked })}
                            />
                            Switch feet
                          </label>
                        )}
                      </div>
                      <span className={r.issue ? 'warntext' : 'small'}>
                        {r.issue || r.tags.join(' · ') || 'Alternate'}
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

export function suggestions(c: Chart, rows: Row[]) {
  const list: Card[] = []
  for (let i = 0; i < rows.length - 5 && list.length < 2; i++) {
    const run = rows.slice(i, i + 6)
    if (entryRisk(run)) {
      const start = run[0].beat
      list.push({
        chart: c.id,
        id: c.id + ':entry' + i,
        name: 'Entry foot · M' + measure(c, start),
        start,
        end: rows[i + 6]?.beat ?? totalBeats(c),
        due: 0,
        interval: 0,
      })
      i += 16
    }
  }
  const entryCount = list.length
  for (const tag of [
    'Shock',
    'Freeze-switch',
    'Foot switch',
    'Crossunder',
    'Scoobie',
    'Crossover',
    'Double step',
    'Jump',
    'Hold',
  ]) {
    const hit = rows.find(
      (r) =>
        r.tags.includes(tag) && !list.slice(entryCount).some((l) => r.beat >= l.start && r.beat < l.end),
    )
    if (!hit) continue
    const start = clamp(Math.floor((hit.beat - 1) / 4) * 4, 0, totalBeats(c) - 4)
    list.push({
      chart: c.id,
      id: c.id + ':' + tag,
      name: tag + ' · M' + measure(c, start),
      start,
      end: Math.min(start + 8, totalBeats(c)),
      due: 0,
      interval: 0,
    })
    if (list.length >= entryCount + 3) break
  }
  return list
}
export function Deck({
  c,
  rows,
  cards,
  setCards,
  watch,
}: {
  c: Chart
  rows: Row[]
  cards: Card[]
  setCards: (a: Card[]) => void
  watch: (range: Range) => void
}) {
  const [selected, setSelected] = useState(''),
    [show, setShow] = useState(false)
  const list = cards.filter((a) => a.chart === c.id).sort((a, b) => a.due - b.due)
  const [, refresh] = useState(0)
  const now = Date.now(),
    due = list.filter((a) => a.due <= now)
  const nextDue = list.find((a) => a.due > now)?.due
  useEffect(() => {
    if (!nextDue) return
    const id = setTimeout(() => refresh((n) => n + 1), clamp(nextDue - Date.now() + 50, 50, 86400000))
    return () => clearTimeout(id)
  }, [nextDue, now])
  const card = list.find((a) => a.id === selected) ?? due[0]
  const info = card && sectionInfo(rows, card.start, card.end)
  const answer = info?.section.find((r) => r.hits.some((h) => !h.cue))?.hits.filter((h) => !h.cue)
  const risk = info && entryRisk(info.section)
  const grade = (interval: number) => {
    setCards(
      cards.map((a) =>
        a.id === card.id ? { ...card, due: Date.now() + interval * 86400000, interval } : a,
      ),
    )
    setShow(false)
    setSelected('')
  }
  function pick(id: string) {
    setShow(false)
    setSelected(id)
  }
  const days = Math.max(1, Math.round((card?.interval || 0) * 2.5))
  return (
    <div className="editgrid deck">
      <section className="card">
        <h2>Review deck</h2>
        <p>
          {due.length} due · {list.length} cards for this chart
        </p>
        {list.map((a) => (
          <button
            key={a.id}
            className={'deckitem ' + (card?.id === a.id ? 'selected' : '')}
            onClick={() => pick(a.id)}
          >
            {a.name}
            <small>
              {a.due <= now
                ? 'Due now'
                : new Date(a.due).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
            </small>
          </button>
        ))}
        <button
          onClick={() => {
            setCards([
              ...cards.filter((a) => a.chart !== c.id || !a.id.startsWith(c.id + ':')),
              ...suggestions(c, rows),
            ])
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
                  setCards(cards.filter((a) => a.id !== card.id))
                  pick('')
                }}
              >
                <Trash2 />
              </button>
            </div>
            <p>
              Measures {measure(c, card.start)}–{measure(c, card.end - 0.01)} · peak effort {info.effort}
              /10
            </p>
            <div className="study">
              <TimingChart
                key={card.id}
                c={c}
                rows={rows}
                start={card.start}
                end={card.end}
                reveal={show}
              />
              <div>
                <h3>
                  {info.section[0]?.shock
                    ? 'How do you clear the shock and enter?'
                    : 'Which foot starts this pattern?'}
                </h3>
                <div className="pattern">
                  {info.section.map((r) => (
                    <div key={r.beat}>
                      {r.mines?.map((l) => <span key={'m' + l}>× Avoid {dirs[l]}</span>)}
                      {r.shock && (
                        <span className="electric">
                          ⚡<small>Shock</small>
                        </span>
                      )}
                      {r.hits.map((h) => (
                        <span key={h.lane}>
                          <ArrowIcon lane={h.lane} beat={h.beat} cue={h.cue} size={35} />
                          {h.cue && <small>{h.cue === 'ghost' ? 'Ghost step' : 'Freeze-switch'}</small>}
                          <small style={{ color: show ? feet[h.foot] : undefined }}>
                            {show ? h.foot : '?'}
                          </small>
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
                {!show ? (
                  <button className="primary" onClick={() => setShow(true)}>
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
                      · {hint[info.tag]}
                    </p>
                    {!!risk && (
                      <p className="entryTip">
                        Starting on the {answer?.[0].foot === 'L' ? 'right' : 'left'} and alternating
                        would turn you away from the bar at step {risk}. Change the entry foot or break
                        the run with a double step.
                      </p>
                    )}
                    <button onClick={() => watch({ start: card.start, end: card.end })}>
                      <Play />
                      Practice loop
                    </button>
                    <h3>How did it feel?</h3>
                    <div className="line">
                      <button onClick={() => grade(1 / 1440)}>Again · 1 min</button>
                      <button onClick={() => grade(1)}>Hard · 1 day</button>
                      <button className="primary" onClick={() => grade(days)}>
                        Good · {days}d
                      </button>
                      <button onClick={() => grade(days * 3)}>Easy · {days * 3}d</button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            <Check size={42} />
            <h2>{list.length ? 'All caught up' : 'No cards yet'}</h2>
            <p>
              {list.length
                ? 'Pick a card to review early.'
                : 'Choose Save to deck below the replay to add a section.'}
            </p>
          </>
        )}
      </section>
    </div>
  )
}
