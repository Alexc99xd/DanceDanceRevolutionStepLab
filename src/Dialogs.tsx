import { ArrowIcon } from './Notes'
import { useState, ReactNode, useRef, useEffect } from 'react'
import { X, Upload, Plus, Trash2, Music2, Check, FileImage, TriangleAlert } from 'lucide-react'
import {
  Chart,
  Options,
  technique,
  Preferences,
  Timing,
  Strategy,
  totalBeats,
  snap,
  measure,
  countRows,
} from './chart'
import { readFile } from './reader'

export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="dialogBody">
        <div className="line spread">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Import({ close, ready }: { close: () => void; ready: (c: Chart) => void }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function upload(file?: File) {
    if (!file || busy) return
    setBusy(true)
    setError('')
    try {
      const c = await readFile(file)
      ready(c)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to open that chart.')
      setBusy(false)
    }
  }
  return (
    <Modal title="Import chart" close={close}>
      <p>
        We recommend <strong>Ghoststep</strong> because it includes BPM. For 3icecream, have your tempo
        changes and stop durations ready.
      </p>
      <label
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          upload(e.dataTransfer.files[0])
        }}
      >
        <FileImage size={38} />
        <strong>{busy ? 'Reading arrows…' : 'Drop a stepchart image here'}</strong>
        <span>Full-size four-panel PNG · single or multiple columns</span>
        <span className="button primary">
          <Upload /> Choose file
        </span>
        <input
          disabled={busy}
          aria-label="Chart image"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => upload(e.target.files?.[0])}
        />
      </label>
      {error && <p className="warning">{error}</p>}
      <p className="small">
        Your image stays on this device. You can check timing and correct notes after recognition.
      </p>
    </Modal>
  )
}

export function TimingForm({
  initial,
  close,
  save,
  importing,
  currentMeasure,
}: {
  initial: Chart
  currentMeasure: number
  close: () => void
  save: (c: Chart) => void
  importing: boolean
}) {
  const [c, set] = useState(initial)
  const [events, setEvents] = useState(() =>
    initial.events.map((e, i) => ({
      id: i,
      type: e.stop === undefined ? 'bpm' : 'stop',
      measure: String(measure(initial, e.beat)),
      beat: String(+((e.beat % 4) + 1).toFixed(5)),
      value: String(e.stop || e.bpm || ''),
    })),
  )
  const change = (i: number, d: Partial<(typeof events)[number]>) =>
    setEvents(events.map((e, j) => (i === j ? { ...e, ...d } : e)))
  const add = (type: 'bpm' | 'stop') => {
    setEvents([
      ...events,
      {
        id: Date.now(),
        type,
        measure: String(c.first + currentMeasure - initial.first),
        beat: '1',
        value: '',
      },
    ])
    requestAnimationFrame(() =>
      document.querySelector<HTMLInputElement>('.event:last-child input')?.focus(),
    )
  }
  const missing = events.some((e) => !+e.value) || !c.bpm
  return (
    <Modal title={importing ? 'Check your chart' : 'Chart timing'} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const timing: Timing[] = events.map((e) => ({
            beat: snap((+e.measure - c.first) * 4 + +e.beat - 1),
            [e.type]: +e.value,
          }))
          if (!missing)
            save({
              ...c,
              title: c.title.trim() || 'Untitled',
              events: timing.sort((a, b) => a.beat - b.beat),
              warnings: [],
            })
        }}
      >
        <p>
          {c.source} · {countRows(c.notes)} steps · {c.notes.filter((n) => n.end).length} holds
        </p>
        {c.warnings?.map((w) => (
          <div className="warning" key={w}>
            <TriangleAlert size={17} />
            {w}
          </div>
        ))}
        <div className="formrow">
          <label>
            Chart title
            <input required value={c.title} onChange={(e) => set({ ...c, title: e.target.value })} />
          </label>
          <label>
            Difficulty
            <input
              value={c.level}
              placeholder="Expert 13"
              onChange={(e) => set({ ...c, level: e.target.value })}
            />
          </label>
        </div>
        <div className="formrow">
          <label>
            Starting BPM
            <input
              autoFocus={!c.bpm}
              type="number"
              step="any"
              min=".01"
              max="9999"
              placeholder="Enter BPM"
              required
              value={c.bpm || ''}
              onChange={(e) => set({ ...c, bpm: +e.target.value })}
            />
          </label>
          <label>
            First measure
            <input
              type="number"
              min="0"
              max="9999"
              required
              value={c.first}
              onChange={(e) => {
                const first = +e.target.value
                setEvents(events.map((v) => ({ ...v, measure: String(+v.measure + first - c.first) })))
                set({ ...c, first })
              }}
            />
          </label>
        </div>
        <h3>Tempo changes & stops</h3>
        <p className="small">
          Use beats 1 through 4 within each measure. For a freeze after a half beat, enter 1.5. Stops
          pause the scroll after the note lands.
        </p>
        <div className="eventlist">
          {events.map((e, i) => {
            return (
              <div key={e.id} className="event">
                <label>
                  Measure
                  <input
                    type="number"
                    min={c.first}
                    max={c.first + totalBeats(c) / 4 - 1}
                    required
                    value={e.measure}
                    onChange={(v) => change(i, { measure: v.target.value })}
                  />
                </label>
                <label>
                  Beat
                  <input
                    type="number"
                    min="1"
                    step="any"
                    max="4.989"
                    required
                    value={e.beat}
                    onChange={(v) => change(i, { beat: v.target.value })}
                  />
                </label>
                <label>
                  {e.type === 'stop' ? 'Stop (seconds)' : 'New BPM'}
                  <input
                    type="number"
                    min=".001"
                    step="any"
                    max="9999"
                    placeholder="Required"
                    required
                    value={e.value}
                    onChange={(v) => change(i, { value: v.target.value })}
                  />
                </label>
                <button
                  className="icon"
                  type="button"
                  aria-label="Remove event"
                  onClick={() => setEvents(events.filter((_, j) => i !== j))}
                >
                  <Trash2 />
                </button>
              </div>
            )
          })}
        </div>
        <div className="line">
          <button type="button" onClick={() => add('bpm')}>
            <Plus /> BPM change
          </button>
          <button type="button" onClick={() => add('stop')}>
            <Plus /> Stop
          </button>
        </div>
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" type="submit">
            <Check />
            {importing ? 'Open chart' : 'Save timing'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

const strategies: Strategy[] = ['Balanced', 'Double step', 'Least foot strain']
export function Techniques({
  value,
  change,
  local = false,
}: {
  value?: Preferences
  change: (s: Preferences | undefined) => void
  local?: boolean
}) {
  return (
    <div
      className={local ? 'measureChoices' : 'choices'}
      role="group"
      aria-label={local ? 'Preferred techniques for this measure' : 'Preferred techniques'}
    >
      {local && (
        <button
          className={value == null ? 'selected' : ''}
          aria-pressed={value == null}
          onClick={() => change(undefined)}
        >
          Follow settings
        </button>
      )}
      {strategies.map((s, i) => {
        const on = value != null && technique(value) === s
        return (
          <button
            key={s}
            aria-label={s}
            aria-pressed={on}
            className={on ? 'selected' : ''}
            onClick={() => change(s)}
          >
            <strong>
              {on ? '✓ ' : ''}
              {s}
            </strong>
            {!local && (
              <span>
                {
                  [
                    'Mix alternating steps, foot switches and scoobies.',
                    'Favor the same foot when the gap allows it.',
                    'Keep planted feet in place and minimize travel through fast patterns.',
                  ][i]
                }
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
export function Settings({
  opts,
  save,
  close,
  labels,
  setLabels,
}: {
  opts: Options
  save: (o: Options) => void
  close: () => void
  labels: boolean
  setLabels: (b: boolean) => void
}) {
  const [o, set] = useState(opts)
  const [labelDraft, changeLabels] = useState(labels)

  return (
    <Modal title="Footwork settings" close={close}>
      <h3>Preferred techniques</h3>

      <Techniques
        value={o.strategy}
        change={(strategy) => set({ ...o, strategy: strategy ?? 'Balanced' })}
      />
      <div className="setting">
        <label>
          Double step threshold · {o.threshold ?? 200} BPM
          <input
            aria-label="Double step threshold"
            type="range"
            min="80"
            max="350"
            step="5"
            value={o.threshold ?? 200}
            onChange={(e) => set({ ...o, threshold: +e.target.value })}
          />
        </label>
        <p>
          At {o.threshold ?? 200} BPM, a red to blue pair gives{' '}
          {Math.round(30000 / (o.threshold ?? 200))} ms between hits. Double steps and crossovers score
          equally here. Above that speed, the planner favors alternating feet.
        </p>
        <button className="bare" onClick={() => set({ ...o, threshold: 200 })}>
          Reset to 200 BPM
        </button>
      </div>
      <div className="setting">
        <label>
          <input
            type="checkbox"
            checked={!!o.fun}
            onChange={(e) => set({ ...o, fun: e.target.checked })}
          />
          Fun play · No bar
        </label>
        <p>Show 360° spins on circular runs in Pad view. Try smooooch・∀・ around measure 77.</p>
      </div>
      <div className="setting">
        <label>
          <input
            type="checkbox"
            checked={o.brackets}
            onChange={(e) => set({ ...o, brackets: e.target.checked })}
          />
          Allow brackets
        </label>
        <p>Use heel and toe for adjacent panels only when it saves a difficult transition.</p>
      </div>
      <div className="setting">
        <label>
          <input
            type="checkbox"
            checked={o.regrip}
            onChange={(e) => set({ ...o, regrip: e.target.checked })}
          />
          Allow freeze-switches
        </label>
        <p>A mint cue shows when the other foot takes over a hold. Check release timing on your pad.</p>
      </div>
      <div className="setting">
        <label>
          <input type="checkbox" checked={labelDraft} onChange={(e) => changeLabels(e.target.checked)} />
          Show foot labels on notes
        </label>
      </div>
      <div className="setting">
        <label>
          <input
            type="checkbox"
            checked={!!o.ghosts}
            onChange={(e) => set({ ...o, ghosts: e.target.checked })}
          />{' '}
          Ghost steps · Beta
        </label>
        <p>
          Purple cues suggest extra taps to keep time during breaks. These taps do not affect the chart
          count.
        </p>
      </div>
      <div className="actions">
        <button
          className="primary"
          onClick={() => {
            setLabels(labelDraft)
            save(o)
          }}
        >
          Apply footwork
        </button>
      </div>
    </Modal>
  )
}

export function Help({ close }: { close: () => void }) {
  return (
    <Modal title="Practice guide" close={close}>
      <p>
        Follow the <b style={{ color: '#45edf0' }}>L</b> and <b style={{ color: '#ff68b0' }}>R</b> shoe
        labels. In Pad view you face the up arrow. Switch to Bar view to watch the body position.
      </p>
      <div className="colorlist">
        {['Quarter', 'Eighth', 'Sixteenth', 'Other · often 12ths'].map((s, i) => (
          <span key={s}>
            <ArrowIcon lane={2} tone={i} size={26} /> {s}
          </span>
        ))}
      </div>
      <p>
        Arrow color marks the beat subdivision. A striped tail means hold the panel until the tail
        reaches the target. A stop freezes the chart clock.
      </p>
      <h3>Reading a route</h3>
      <p>
        <strong>Crossover</strong> moves a foot to the opposite side. With the other foot on Up, the
        crossing foot passes behind in a <strong>crossunder</strong>. A <strong>scoobie</strong> briefly
        puts both feet on opposite side panels. A <strong>double step</strong> means consecutive hits
        with one foot, L then L or R then R. A repeat on the same panel with that foot is also a{' '}
        <strong>jack</strong>. A <strong>foot switch</strong> changes feet on the same panel. Two very
        short freeze arrows on one panel are a cue to switch feet.
      </p>
      <p>
        <strong>Freeze-switch</strong> means release a hold and press it with the other foot at the mint
        marker. A purple <strong>ghost step</strong> is an optional rhythm tap. A cyan{' '}
        <strong>shock</strong> means clear all four arrows. Move both feet to the center until it passes.
      </p>
      <p>
        The planner compares entries and exits across the whole chart. It favors alternating at speed and
        avoids spinning while holding the bar. Effort estimates run from 1 to 10 at the song’s tempo.
        They use time between hits, travel in panel widths for each foot, and turns. Scroll speed changes
        the distance between notes. Playback speed slows or speeds up practice.
      </p>
      <h3>Shortcuts</h3>
      <p>
        Space plays or pauses. ← and → move by one step. Shift with ← or → skips five seconds. Home
        returns to the start. Use Loop to repeat a section, or save it to Review deck.
      </p>
      <p className="small">
        Charts contain no recording. The sound button plays a synthesized tap for each row. All charts
        and reviews are stored in this browser.
      </p>
    </Modal>
  )
}

export function Library({
  charts,
  active,
  load,
  close,
  open,
}: {
  charts: Chart[]
  active: string
  load: (c: Chart) => void
  close: () => void
  open: () => void
}) {
  return (
    <Modal title="Choose a chart" close={close}>
      <div className="library">
        {charts.map((c) => (
          <button key={c.id} onClick={() => load(c)}>
            <Music2 />
            <span>
              <strong>{c.title}</strong>
              <small>
                {c.level} · {c.bpm} BPM · {countRows(c.notes)} steps
              </small>
            </span>
            {c.id === active ? (
              <Check />
            ) : (
              c.events.some((e) => e.stop === 0) && <small>Check timing</small>
            )}
          </button>
        ))}
      </div>
      <button onClick={open}>
        <Upload />
        Import chart
      </button>
    </Modal>
  )
}
