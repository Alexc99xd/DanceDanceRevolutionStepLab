import { readPack, type PackSong, type Media } from './pack'
import { encodeGuide, decodeGuide, discord } from './guides'
import type { Row } from './solver'
import { ArrowIcon } from './Notes'
import { ThresholdGuide } from './ThresholdGuide'
import { useState, ReactNode, useRef, useEffect } from 'react'
import { X, Upload, Plus, Trash2, Music2, Check, FileImage, TriangleAlert } from 'lucide-react'
import {
  Chart,
  Options,
  technique,
  Preferences,
  Timing,
  strategies,
  thresholds,
  defaultSideSwitch,
  defaultVerticalSwitch,
  usesVerticalSwitch,
  thresholdFor,
  scoobieFor,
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

export function Import({
  close,
  ready,
}: {
  close: () => void
  ready: (c: Chart, media?: Media) => void
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [songs, setSongs] = useState<PackSong[]>([])
  const [selected, select] = useState(0)
  const sim = songs[selected]
  async function upload(input: FileList | null) {
    const files = Array.from(input ?? [])
    if (!files.length || busy) return
    setBusy(true)
    setError('')
    try {
      setSongs([])
      select(0)
      if (files.some((file) => /\.(sm|ssc|scc|zip)$/i.test(file.name))) {
        setSongs(await readPack(files))
        setBusy(false)
        return
      }
      const c = await readFile(files[0])
      ready(c)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to open that chart.')
      setBusy(false)
    }
  }
  return (
    <Modal title="Import chart" close={close}>
      <p>Choose a four-panel Singles chart. For the best results, include the song files.</p>
      <ol className="formats">
        <li>
          <strong>ZIP pack · Recommended</strong> — chart timing, music and artwork when included.
        </li>
        <li>
          <strong>SM or SSC</strong> — exact note rows and timing. Select matching audio and images with
          the chart to include them.
        </li>
        <li>
          <strong>Ghoststep</strong> — reads printed BPM changes and estimates holds. No audio.
        </li>
        <li>
          <strong>3icecream</strong> — enter BPM manually. Short holds can be missed. No audio.
        </li>
      </ol>
      <label
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          upload(e.dataTransfer.files)
        }}
      >
        <FileImage size={38} />
        <strong>{busy ? 'Reading arrows…' : 'Drop a pack, simfile or chart image here'}</strong>
        <span>ZIP · SM · SSC · SCC · PNG · JPEG · WebP</span>
        <span className="button primary">
          <Upload /> Choose file
        </span>
        <input
          disabled={busy}
          multiple
          aria-label="Chart, pack or song files"
          type="file"
          accept=".zip,.sm,.ssc,.scc,.ogg,.opus,.flac,.mp3,.wav,.m4a,image/png,image/jpeg,image/webp"
          onChange={(e) => {
            upload(e.target.files)
            e.target.value = ''
          }}
        />
      </label>
      {sim && (
        <section>
          {songs.length > 1 && (
            <select
              aria-label="Song in pack"
              value={selected}
              onChange={(e) => {
                select(+e.target.value)
                setError('')
              }}
            >
              {songs.map((s, i) => (
                <option key={i} value={i}>
                  {s.title} · {s.filename}
                </option>
              ))}
            </select>
          )}
          <h3>{sim.title} · Singles</h3>
          <div style={{ display: 'grid', gap: 6 }}>
            {sim.choices.map((choice, i) => (
              <button
                key={i}
                onClick={() => {
                  try {
                    const chart = choice.read()
                    const assets = sim.assets(choice)
                    if (assets.music || assets.cover || assets.background) chart.mediaId = chart.id
                    ready(chart, chart.mediaId ? assets : undefined)
                  } catch (e) {
                    setError((e as Error).message)
                  }
                }}
              >
                {choice.label}
                {sim.assets(choice).music ? ' · Audio' : ''}
              </button>
            ))}
          </div>
          {!!sim.skipped && (
            <p className="small">
              Skipped {sim.skipped} charts for other modes. Only dance-single is supported.
            </p>
          )}
        </section>
      )}
      {error && <p className="warning">{error}</p>}
      <p className="small">
        Your file stays on this device. Check the timing before opening your chart.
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
          {!!c.mines?.length && <> · {c.mines.length} mines</>}
        </p>
        {c.offset !== undefined && (
          <label>
            Music offset (seconds)
            <input
              type="number"
              required
              step="any"
              min="-9999"
              max="9999"
              defaultValue={c.offset}
              onChange={(e) => set({ ...c, offset: +e.target.value })}
            />
          </label>
        )}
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

export function Techniques({
  value,
  change,
  local = false,
  options,
  adjust,
}: {
  value?: Preferences
  change: (s: Preferences | undefined) => void
  local?: boolean
  options?: Options
  adjust?: (s: Preferences, bpm: number, kind?: 'scoobie' | 'link' | 'reset') => void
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
        const button = (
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
                    'Follow hard turns and scoobies while alternating feet.',
                    'Use your speed threshold to simplify slower patterns.',
                    'Avoid tricky turns and switches unless repeating a foot gets too fast.',
                    'Reduce travel and jumping. Use heel-toe brackets when enabled. Accuracy may suffer.',
                    'Try more foot switches on repeated taps and trade holds during fast pairs.',
                  ][i]
                }
              </span>
            )}
          </button>
        )
        if (!options || !adjust) return button
        const bpm = thresholdFor(options, s)
        const linked = options.scoobies?.[s] === undefined
        const scoobie = scoobieFor(options, s)
        return (
          <div key={s} className={'techOption' + (on ? ' chosen' : '')}>
            {button}
            <label>
              Double step
              <input
                type="range"
                min="80"
                max="350"
                step="5"
                aria-label={s + ' double step threshold'}
                aria-valuetext={bpm + ' BPM'}
                value={bpm}
                onChange={(e) => adjust(s, +e.target.value)}
              />
              <strong>{bpm} BPM</strong>
            </label>
            <label>
              Scoobie
              <input
                type="range"
                min="80"
                aria-valuemin={bpm}
                max="350"
                step="5"
                disabled={linked}
                aria-label={s + ' Scoobie threshold'}
                aria-valuetext={scoobie + ' BPM'}
                value={scoobie}
                onChange={(e) => adjust(s, +e.target.value, 'scoobie')}
              />
              <strong>{scoobie} BPM</strong>
            </label>
            <label className="linkThresholds">
              <input
                type="checkbox"
                checked={linked}
                aria-label={s + ' lock Scoobie to double step'}
                onChange={(e) => adjust(s, bpm, e.target.checked ? 'link' : 'scoobie')}
              />
              Lock Scoobie to double step
            </label>
          </div>
        )
      })}
    </div>
  )
}
export function Settings({
  reverse,
  opts,
  save,
  close,
  labels,
  setLabels,
}: {
  reverse: boolean
  opts: Options
  save: (o: Options) => void
  close: () => void
  labels: boolean
  setLabels: (b: boolean) => void
}) {
  const [o, set] = useState<Options>(() => ({
    ...opts,
    threshold: undefined,
    thresholds: Object.fromEntries(strategies.map((s) => [s, thresholdFor(opts, s)])),
  }))
  const adjust = (strategy: Preferences, bpm: number, kind?: 'scoobie' | 'link' | 'reset') => {
    const scoobies = { ...o.scoobies }
    const limits = { ...o.thresholds }
    if (kind === 'scoobie') scoobies[strategy] = Math.max(bpm, thresholdFor(o, strategy))
    else {
      limits[strategy] = bpm
      if (kind === 'link' || kind === 'reset') delete scoobies[strategy]
      else if (scoobies[strategy] !== undefined) scoobies[strategy] = Math.max(bpm, scoobies[strategy]!)
    }
    set({ ...o, strategy, thresholds: limits, scoobies })
  }
  const [labelDraft, changeLabels] = useState(labels)
  const [extras, setExtras] = useState(false)
  const limit = o.sideSwitch ?? defaultSideSwitch
  const vertical = o.verticalSwitch ?? defaultVerticalSwitch
  const disabled = !usesVerticalSwitch(o.strategy)

  return (
    <Modal title="Footwork settings" close={close}>
      <div className="line footTabs" role="group" aria-label="Footwork settings sections">
        <button aria-pressed={!extras} onClick={() => setExtras(false)}>
          Playstyle
        </button>
        <button aria-pressed={extras} onClick={() => setExtras(true)}>
          Options
        </button>
      </div>
      {!extras ? (
        <>
          <h3>Preferred techniques</h3>
          <p>
            Set the eighth-note BPM where you prefer alternating feet. Unlock Scoobie to double step
            those patterns at higher speeds. Moving a slider selects that playstyle.
          </p>

          <Techniques
            value={o.strategy}
            options={o}
            adjust={adjust}
            change={(strategy) => set({ ...o, strategy: strategy ?? 'Play as intended' })}
          />
          <div className="setting">
            <button className="bare" onClick={() => adjust(o.strategy, thresholds[o.strategy], 'reset')}>
              Reset {o.strategy} to {thresholds[o.strategy]} BPM
            </button>
            <ThresholdGuide reverse={reverse} settings threshold={thresholdFor(o)} />
            <ThresholdGuide reverse={reverse} settings scooby threshold={scoobieFor(o)} />
          </div>
        </>
      ) : (
        <>
          <div className="setting">
            <label>
              Left / Right footswitch · {limit} BPM
              <input
                aria-label="Left and right footswitch threshold"
                type="range"
                min="80"
                max="500"
                step="5"
                value={limit}
                onChange={(e) => set({ ...o, sideSwitch: +e.target.value })}
              />
            </label>
            <div className="pairExample">
              <div
                className="pairNotes"
                style={{ flexDirection: reverse ? 'column-reverse' : 'column' }}
              >
                <ArrowIcon lane={0} beat={0} />
                <ArrowIcon lane={0} beat={0.5} />
              </div>
              <div>
                At {limit} BPM, would you switch feet on two Left eighth notes{' '}
                {Math.round(30000 / limit)} ms apart?
                <p>
                  Raise this if you prefer tapping twice with the same foot. Lower it to switch sooner.
                  Long fast runs still alternate, and Strat tries switches more often.
                </p>
              </div>
            </div>
            <button className="bare" onClick={() => set({ ...o, sideSwitch: defaultSideSwitch })}>
              Reset to {defaultSideSwitch} BPM
            </button>
          </div>
          <div className="setting">
            <label>
              Up / Down footswitch · {vertical} BPM
              <input
                aria-label="Up and down footswitch threshold"
                aria-describedby="verticalSwitchHelp"
                type="range"
                min="80"
                max="600"
                step="5"
                value={vertical}
                disabled={disabled}
                onChange={(e) => set({ ...o, verticalSwitch: +e.target.value })}
              />
            </label>
            <div className="pairExample" id="verticalSwitchHelp">
              <div
                className="pairNotes"
                style={{ flexDirection: reverse ? 'column-reverse' : 'column' }}
              >
                <ArrowIcon lane={2} beat={0} />
                <ArrowIcon lane={2} beat={0.5} />
              </div>
              {disabled ? (
                <div>
                  {o.strategy} chooses when to switch feet automatically to
                  {o.strategy === 'Least technical' ? ' simplify footwork' : ' reduce movement'}. Your Up
                  / Down setting is saved for other playstyles.
                </div>
              ) : (
                <div>
                  At {vertical} BPM, two Up eighth notes are {Math.round(30000 / vertical)} ms apart.
                  <p>
                    Above this speed, favor switching feet on repeated Up or repeated Down taps. Long
                    fast runs still alternate.
                  </p>
                </div>
              )}
            </div>
            <button
              className="bare"
              disabled={disabled}
              onClick={() => set({ ...o, verticalSwitch: defaultVerticalSwitch })}
            >
              Reset to {defaultVerticalSwitch} BPM
            </button>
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
            <p>
              By default, bracket only when at least three panels need pressure at once. Enable this to
              use heel and toe for two adjacent arrows too.
            </p>
          </div>
          <div className="setting">
            <label>
              <input
                type="checkbox"
                checked={labelDraft}
                onChange={(e) => changeLabels(e.target.checked)}
              />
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
              Purple cues suggest extra taps to keep time during breaks. These taps do not affect the
              chart count.
            </p>
          </div>
        </>
      )}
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
        <strong>Footswitch freeze</strong> means transfer pressure to the other foot at the mint marker.
        Choose transfer beats in the chart editor, including beats with another tap. A purple{' '}
        <strong>ghost step</strong> is an optional rhythm tap. A red × <strong>mine</strong> means keep
        both feet off the marked panel. Jump over a short row of four mines and land on the next step.
        You can stay turned and use the same foot again. A <strong>shock</strong> means clear all four
        arrows. Move both feet to the center until it passes.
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
        If the song sounds early, press + to delay it. If it sounds late, press − to play it earlier.
        Each press changes all songs by 5 ms. Reset restores the file timing. Imported song audio and art
        stay in this browser. The step sound button toggles a recorded clap separately.
      </p>
    </Modal>
  )
}

export function Library({
  selected,
  charts,
  active,
  load,
  close,
  open,
}: {
  selected: Chart
  charts: Chart[]
  active: string
  load: (c: Chart) => void
  close: () => void
  open: () => void
}) {
  const [q, search] = useState(''),
    [level, setLevel] = useState(''),
    [folder, setFolder] = useState(''),
    [diff, setDiff] = useState('')
  const number = (c: Chart) => Number(c.level.match(/\d+/)?.[0] ?? 0)
  const difficulty = (c: Chart) => c.level.split(' ')[0]
  const group = (c: Chart) =>
    c.guide
      ? 'Community'
      : c.source === 'Seed'
        ? 'Seeds'
        : c.id.startsWith('local-')
          ? 'Imports'
          : c.source
  const visible = charts
    .filter(
      (c) =>
        (!folder || group(c) === folder) &&
        (!diff || difficulty(c) === diff) &&
        (!level || number(c) === +level) &&
        [c.title, c.alias, c.artist, c.guide, c.level]
          .join(' ')
          .normalize('NFKC')
          .toLowerCase()
          .includes(q.trim().normalize('NFKC').toLowerCase()),
    )
    .sort((a, b) => a.title.localeCompare(b.title) || number(a) - number(b))
  const grouped = new Map<string, Chart[]>()
  for (const chart of visible) {
    const key = chart.pack ?? chart.id
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key)!.push(chart)
  }
  return (
    <Modal title="Choose a chart" close={close}>
      <div className="filters">
        <input
          type="search"
          aria-label="Search songs"
          placeholder="Search songs, artists or guides"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">All levels</option>
          {[...new Set(charts.map(number))]
            .filter(Boolean)
            .sort((a, b) => a - b)
            .map((n) => (
              <option key={n} value={n}>
                Lv {n}
              </option>
            ))}
        </select>
        <select aria-label="Difficulty" value={diff} onChange={(e) => setDiff(e.target.value)}>
          <option value="">All difficulties</option>
          {[...new Set(charts.map(difficulty))].filter(Boolean).map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select aria-label="Folder" value={folder} onChange={(e) => setFolder(e.target.value)}>
          <option value="">All folders</option>
          {[...new Set(charts.map(group))].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </div>
      {charts.some((a) => a.guide && a.title === selected.title) && (
        <button
          onClick={() => {
            search(selected.title)
            setFolder('Community')
            setLevel('')
            setDiff('')
          }}
        >
          Community guides for this song
        </button>
      )}
      <div className="library">
        {!visible.length && <p>No charts match these filters.</p>}
        {[...grouped.values()].map((group) => {
          const c = group[0]
          if (c.pack)
            return (
              <article className="packRow" key={c.pack}>
                <img
                  width="76"
                  height="76"
                  loading="lazy"
                  alt=""
                  src={'./guides/' + c.pack + '-cover.png'}
                />
                <div>
                  <strong>{c.title}</strong>
                  <small>
                    {c.artist} · {c.bpm} BPM
                  </small>
                  <div className="packDiffs">
                    {group.map((d) => (
                      <button
                        key={d.id}
                        aria-pressed={d.id === active || d.id === selected.baseId}
                        title={countRows(d.notes) + ' steps'}
                        onClick={() => load(d)}
                      >
                        {d.level}
                      </button>
                    ))}
                  </div>
                </div>
              </article>
            )
          return (
            <button key={c.id} onClick={() => load(c)}>
              <Music2 />
              <span>
                <strong>{c.title}</strong>
                {(c.guide || c.source === 'Seed') && (
                  <small>
                    {c.guide ?? 'Shared seed'} · {c.turn}
                  </small>
                )}
                <small>
                  {c.level} · {c.bpm} BPM · {countRows(c.notes)} steps
                </small>
              </span>
              {c.id === active || c.id === selected.baseId ? (
                <Check />
              ) : (
                c.events.some((e) => e.stop === 0) && <small>Check timing</small>
              )}
            </button>
          )
        })}
      </div>
      <button onClick={open}>
        <Upload />
        Import chart
      </button>
    </Modal>
  )
}
export function GuideDialog({
  c,
  opts,
  rows,
  load,
  close,
}: {
  c: Chart
  opts: Options
  rows: Row[]
  load: (a: Chart) => void
  close: () => void
}) {
  const [value, setValue] = useState(''),
    [message, setMessage] = useState('')
  const seed = encodeGuide(c, opts, rows)
  const link = 'data:text/plain;charset=utf-8,' + encodeURIComponent(seed)
  return (
    <Modal title="Share or load a guide" close={close}>
      <p>
        {c.title} · {c.turn ?? 'Normal'} · {opts.strategy}
      </p>
      <p>
        The seed includes the chart, timing, foot choices and guide settings. Download the text file for
        longer guides.
      </p>
      <div className="line">
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(seed)
              setMessage('Seed copied')
            } catch {
              setValue(seed)
              setMessage('Select and copy the seed below.')
            }
          }}
        >
          Copy seed
        </button>
        <a download="steplab.txt" href={link}>
          Download seed
        </a>
      </div>
      <p>
        Bad step guide? Edit the steps and{' '}
        <a href={discord} target="_blank" rel="noreferrer">
          send the fixed seed on Discord
        </a>
        . Nobore reviews and names published guides.
      </p>
      <textarea
        aria-label="Guide seed"
        placeholder="Paste an SL1 seed here"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <div role="status">{message}</div>
      <div className="actions">
        <button
          className="primary"
          disabled={!value.trim()}
          onClick={() => {
            try {
              load(decodeGuide(value.trim()))
            } catch {
              setMessage('Invalid guide. Paste the complete SL1 seed.')
            }
          }}
        >
          Load seed
        </button>
      </div>
    </Modal>
  )
}
