import { mediaStore, type Media } from './pack'
import { useSongMedia } from './media'
import { packMediaUrl } from './mediaUrls'
import { Algorithm } from './Algorithm'
import { Home } from './Home'
import { Route } from 'lucide-react'
import { Scoring } from './Scoring'
import { ChartNoAxesColumn } from 'lucide-react'
import { decodeGuide, Published } from './guides'
import { restoreOptions, thresholdFor, scoobieFor, turned, turns, Turn } from './chart'
import { GuideDialog } from './Dialogs'
import { NoteDefs } from './Notes'
import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  Timer,
  Upload,
  SlidersHorizontal,
  CircleHelp,
  Layers,
  PlayCircle,
  Grid2X2,
  Music2,
  AudioLines,
  Check,
} from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import './style.css'
import {
  Chart,
  clock,
  clamp,
  defaultOptions,
  measure,
  totalBeats,
  countRows,
  isLocalImport,
  Options,
  technique,
} from './chart'
import { current, solve } from './solver'

import { Deck, Editor, RangeDialog } from './Learn'
import { type Card, restoreCards } from './review'
import { Player, Overview, Playback, Range } from './Practice'
import { Import, TimingForm, Settings, Help } from './Dialogs'
import { Library, initialLibrary } from './Library'

let defaults: Chart[] = []
const demo: Chart = {
  id: 'demo',
  title: 'Practice',
  artist: '',
  level: '',
  first: 1,
  bpm: 120,
  events: [],
  source: 'Example',
  notes: [0, 1, 2, 3].map((lane, beat) => ({ lane, beat })),
}
type ModalType = 'seed' | 'help' | 'import' | 'timing' | 'settings' | 'library' | 'loop' | 'save' | null
const pages = ['Practice', 'Chart editor', 'Review deck', 'Scoring', 'Step algorithm']
const icons = [PlayCircle, Grid2X2, Layers, ChartNoAxesColumn, Route]
function useStored<T>(
  key: string,
  initial: () => T,
  migrate?: (saved: T) => T,
  toStored?: (value: T) => T,
) {
  const [v, set] = useState<T>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('sl-' + key) ?? 'null')
      return saved == null ? initial() : migrate ? migrate(saved) : saved
    } catch {
      return initial()
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('sl-' + key, JSON.stringify(toStored ? toStored(v) : v))
    } catch {
      window.dispatchEvent(new Event('storage-full'))
    }
  }, [key, v, toStored])
  return [v, set] as const
}

// Older saves include the entire published catalog. Keep only imports, variants and edits.
function personalCharts(charts: Chart[]) {
  const catalog = new Map(defaults.map((chart) => [chart.id, chart]))
  return charts.filter((chart) => {
    const original = catalog.get(chart.id)
    return !original || (original !== chart && JSON.stringify(original) !== JSON.stringify(chart))
  })
}

function App() {
  const [charts, setCharts] = useStored<Chart[]>(
    'charts',
    () => defaults,
    (saved) => {
      const ids = new Set(defaults.map((d) => d.id))
      const personal = saved.filter(
        (a) =>
          !/^(56\d\d|bi|endymion|para|ranbu|demo)(~|$)/.test(a.id) &&
          (!a.pack || defaults[0].id === 'demo' || ids.has(a.baseId ?? a.id)),
      )
      return [
        ...defaults.map((d) => personal.find((a) => a.id === d.id) ?? d),
        ...personal.filter((a) => !ids.has(a.id)),
      ]
    },
    personalCharts,
  )
  const [active, setActive] = useStored('active', () => defaults[0].id)
  const c = charts.find((a) => a.id === active) ?? charts[0]
  const [preferences, setOpts] = useStored<Options>('options', () => defaultOptions, restoreOptions)
  const [reverse, setReverse] = useStored('reverse', () => false)
  const [zoom, setZoom] = useStored('zoom', () => 1.75)
  const [labels, setLabels] = useStored('labels', () => true)
  const [centeredLabels, setCenteredLabels] = useStored('centered-labels', () => false)
  const timer = useMemo(() => clock(c), [c])
  const opts = c.settings ?? preferences
  const [library, setLibrary] = useState(initialLibrary)
  const [published, setPublished] = useState<Chart[]>([])
  useEffect(() => {
    fetch('./guides/index.json', { cache: 'no-cache' })
      .then((r) => r.json())
      .then((list: Published[]) => {
        setPublished(
          list.map((g) => ({ ...decodeGuide(g.seed, g.id), guide: g.name, source: 'Community' })),
        )
      })
      .catch(() => {}) // Offline and Vite dev still have bundled charts.
  }, [])
  const rows = useMemo(() => solve(c, opts), [c, opts])
  const [cards, setCards] = useStored<Card[]>('cards', () => [], restoreCards)
  const [undoStack, setUndo] = useState<Chart[]>([])
  const [time, setTime] = useState(() =>
    c.id === '5650' && totalBeats(c) > 48.5 ? timer.time(48.5) : 0,
  )
  const [playing, play] = useState(false),
    [speed, setSpeed] = useState(1)
  const [loop, setLoop] = useState<Range | null>(null)
  const [modal, open] = useState<ModalType>(null),
    [pending, pendingSet] = useState<Chart | null>(null)
  const [page, setPage] = useState(-1),
    [sound, setSound] = useState(false)
  const audio = useRef<AudioContext>(),
    last = useRef(time)
  const [toast, notify] = useState('')
  const { beat, bpm } = timer.at(time)
  const m = measure(c, Math.min(beat, totalBeats(c) - 0.001))
  const pendingMedia = useRef<Media>()
  const localMedia = useSongMedia(c.mediaId)
  const media = c.pack
    ? {
        cover: packMediaUrl(c.pack, '-cover.png'),
        background: packMediaUrl(c.pack, '-background.png'),
        music: packMediaUrl(c.pack, '-music.ogg'),
      }
    : localMedia
  const [volume, setVolume] = useStored('volume', () => 0.5)
  useEffect(() => {
    if (music.current) music.current.volume = volume
  }, [volume, media.music])
  const music = useRef<HTMLAudioElement>(null)
  const [muted, setMuted] = useState(false)
  const [delay, setDelay] = useStored('audio-delay-ms', () => 0)
  const offset = (c.offset ?? 0) + delay / 1000
  const seekVersion = useRef(0)
  useEffect(() => {
    if (!playing) syncMusic(last.current, false)
  }, [offset, playing])
  function syncMusic(t: number, run: boolean) {
    const el = music.current
    if (!el || el.error) return
    const position = t - offset
    el.playbackRate = speed
    el.currentTime = Math.max(0, position)
    if (!run || position < 0 || position >= el.duration) el.pause()
    else
      el.play().catch((err) => {
        if (err.name !== 'AbortError') notify('Unable to play song audio in this browser.')
      })
  }
  function close() {
    pendingMedia.current = undefined
    open(null)
    pendingSet(null)
  }
  function dialog(name: ModalType) {
    play(false)
    open(name)
  }
  function seek(t: number) {
    seekVersion.current++
    if (loop && (t < timer.time(loop.start) || t >= timer.time(loop.end))) setLoop(null)
    last.current = clamp(t, 0, timer.duration)
    syncMusic(last.current, playing)
    setTime(last.current)
  }
  function toggle() {
    if (!playing && time >= timer.duration - 0.001) seek(0)
    play(!playing)
  }
  function step(delta: number) {
    play(false)
    const i = current(rows, time)
    const j = delta > 0 ? i + 1 : i >= 0 && time - rows[i].time > 0.01 ? i : i - 1
    seek(j < 0 ? 0 : j >= rows.length ? timer.duration : rows[j].time)
  }
  const clap = useRef<AudioBuffer>()
  function beep(when = 0) {
    const ctx = audio.current
    if (!ctx || !clap.current) return
    const source = ctx.createBufferSource()
    source.buffer = clap.current
    source.connect(ctx.destination)
    source.start(when)
    return source
  }
  async function clickTrack() {
    if (sound) {
      setSound(false)
      return
    }
    try {
      const ctx = (audio.current ??= new AudioContext({ latencyHint: 'interactive' }))
      await ctx.resume()
      clap.current ??= await ctx.decodeAudioData(await (await fetch('./clap.wav')).arrayBuffer())
      beep()
      setSound(true)
    } catch {
      notify('Could not load step sounds.')
    }
  }
  useEffect(() => {
    if (!playing) return
    const el = music.current
    syncMusic(last.current, true)
    const pending = new Set<AudioBufferSourceNode>()
    let version = seekVersion.current
    let cursor = current(rows, last.current - 0.0001) + 1
    function clearClaps() {
      for (const source of pending) source.stop()
      pending.clear()
    }
    let id: number,
      start = performance.now()
    const tick = (now: number) => {
      let t = last.current + Math.max(0, now - start) * 0.001 * speed
      start = now
      if (el && !el.error) {
        if (!el.paused && !el.ended) t = el.currentTime + offset
        else if (last.current < offset && t >= offset) syncMusic(t, true)
      }
      if (loop && t >= timer.time(loop.end)) {
        t =
          timer.time(loop.start) +
          ((t - timer.time(loop.end)) % (timer.time(loop.end) - timer.time(loop.start)))
        syncMusic(t, true)
        seekVersion.current++
      }
      if (sound) {
        const ctx = audio.current!
        if (version !== seekVersion.current) {
          clearClaps()
          cursor = current(rows, last.current - 0.0001) + 1
          if (loop && t < last.current) cursor = current(rows, timer.time(loop.start) - 0.0001) + 1
          version = seekVersion.current
        }
        // Queue one clap per scoring row ahead of the render frame.
        const latency = Math.min(0.15, (ctx.baseLatency || 0) + (ctx.outputLatency || 0))
        const horizon = t + speed * (0.1 + latency)
        const end = loop ? timer.time(loop.end) : Infinity
        while (cursor < rows.length && rows[cursor].time <= horizon && rows[cursor].time < end) {
          const row = rows[cursor++]
          if (!row.hits.some((h) => !h.cue) || row.time < t - 0.06 * speed) continue
          const source = beep(ctx.currentTime + Math.max(0, (row.time - t) / speed - latency))
          if (source) {
            pending.add(source)
            source.onended = () => pending.delete(source)
          }
        }
      }
      last.current = Math.min(t, timer.duration)
      setTime(last.current)
      if (t >= timer.duration) play(false)
      else id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => {
      clearClaps()
      cancelAnimationFrame(id)
      el?.pause()
    }
  }, [playing, speed, timer, sound, loop, rows, media.music, offset])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        modal ||
        page ||
        (e.target as HTMLElement).closest?.('#chart-editor') ||
        /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey
      )
        return
      if (e.code === 'Space') toggle()
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const d = e.key === 'ArrowRight' ? 1 : -1
        if (e.shiftKey) seek(time + 5 * d)
        else step(d)
      } else if (e.key === 'Home') seek(0)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => notify(''), 3500)
      return () => clearTimeout(id)
    }
  }, [toast])
  useEffect(() => {
    function error() {
      notify('Browser storage full. Changes are only in memory.')
    }
    window.addEventListener('storage-full', error)
    return () => window.removeEventListener('storage-full', error)
  }, [])
  function nav(n: number) {
    setPage(n === 1 ? 0 : n)
    play(false)
    if (n === 1) {
      requestAnimationFrame(() => document.getElementById('chart-editor')?.scrollIntoView())
      return
    }
    window.scrollTo(0, 0)
  }
  function inspect(a: Chart, assets?: Media) {
    pendingMedia.current = assets
    // Use metadata from a bundled chart only when every recognized panel
    // and note offset agrees. Preserve the new reading and all timing prompts.
    const match =
      !a.source.startsWith('StepMania') &&
      defaults.find(
        (b) =>
          a.notes.length === b.notes.length &&
          a.notes.every(
            (n, i) =>
              n.lane === b.notes[i].lane &&
              Math.abs(n.beat - a.notes[0].beat - (b.notes[i].beat - b.notes[0].beat)) < 0.0001,
          ),
      )
    pendingSet(
      match ? { ...a, title: match.title, artist: match.artist, level: a.level || match.level } : a,
    )
    open('timing')
  }
  function load(a: Chart, preserve = false) {
    if (!a.bpm || a.events.some((e) => !e.bpm && !e.stop)) {
      pendingSet(a)
      open('timing')
      return
    }
    const exists = charts.some((d) => d.id === a.id)
    setCharts(exists ? charts.map((d) => (d.id === a.id ? a : d)) : [a, ...charts])
    setUndo([])
    setLoop(null)
    setActive(a.id)
    last.current = preserve ? clock(a).time(beat) : 0
    setTime(last.current)
    close()
    nav(0)
  }
  async function deleteImport(target: Chart) {
    if (!isLocalImport(target) || !charts.includes(target)) return
    const base = target.baseId ?? target.id
    const removed = new Set(
      charts.filter((d) => isLocalImport(d) && (d.baseId ?? d.id) === base).map((d) => d.id),
    )
    const remaining = charts.filter((d) => !removed.has(d.id))
    const nextCards = cards.filter((card) => !removed.has(card.chart))
    // Check persistence before dropping the only browser copy of the media.
    const previous = localStorage.getItem('sl-charts')
    localStorage.setItem('sl-charts', JSON.stringify(personalCharts(remaining)))
    if (target.mediaId && !remaining.some((d) => d.mediaId === target.mediaId)) {
      try {
        await mediaStore(target.mediaId, null)
      } catch (err) {
        if (previous !== null) localStorage.setItem('sl-charts', previous)
        throw err
      }
    }
    setCharts(remaining)
    setCards(nextCards)
    if (removed.has(c.id)) {
      const fallback = remaining.find((d) => d.id === defaults[0].id) ?? remaining[0]
      setActive(fallback.id)
      setUndo([])
      setLoop(null)
      last.current = 0
      setTime(0)
      nav(0)
    }
  }
  function changeTurn(turn: Turn) {
    play(false)
    const base = charts.find((a) => a.id === c.baseId) ?? c
    const variant = charts.find(
      (a) => (a.baseId ?? a.id) === (c.baseId ?? c.id) && (a.turn ?? 'Normal') === turn,
    )
    const next = variant ?? turned(base, turn)
    load(next, true)
  }
  function update(a: Chart, undo = false) {
    play(false)
    if (!undo) setUndo([...undoStack.slice(-29), c])
    setCharts(charts.map((d) => (d.id === a.id ? a : d)))
    setLoop(null)
    if (time > clock(a).duration) seek(Math.max(0, clock(a).duration - 0.01))
  }
  const showSave = () => dialog('save')
  const p: Playback = {
    background: media.background,
    c,
    rows,
    time,
    playing,
    seek,
    toggle,
    step,
    speed,
    setSpeed,
    reverse,
    flip: () => setReverse(!reverse),
    loop,
    onLoop: () => dialog('loop'),
    sound,
    audio: clickTrack,
    song: media.music ? { volume, setVolume, muted, setMuted, delay, setDelay } : undefined,
    zoom,
    setZoom,
    opts,
    labels,
    centeredLabels,
    timer,
  }
  const start = (m - c.first) * 4
  const hasEvents = c.events.length > 0
  return (
    <>
      <NoteDefs />
      <header>
        <div className="shell headerinner">
          <button className="brand bare" onClick={() => nav(-1)} aria-label="StepLab home">
            <span className="tempMark" title="Temporary StepLab logo">
              <img src="./receptor.png" alt="" />
            </span>
            StepLab
          </button>
          <nav>
            {pages.map((a, i) => {
              const Icon = icons[i]
              return (
                <button key={a} className={page === i ? 'active' : ''} onClick={() => nav(i)}>
                  <Icon />
                  {a}
                </button>
              )
            })}
          </nav>
          <div className="line actionsTop">
            <button
              className="icon help"
              aria-label="Practice guide"
              title="Practice guide"
              onClick={() => dialog('help')}
            >
              <CircleHelp />
            </button>
            <button className="primary" onClick={() => dialog('import')}>
              <Upload /> Import chart
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        {page === -1 ? <Home practice={() => nav(0)} /> : <>
        <div className="song">
          <button className="songselect bare" title="Choose a chart" aria-label={'Choose a chart. Current song: ' + c.title} onClick={() => dialog('library')}>
            {media.cover ? (
              <img src={media.cover} alt="Song jacket" />
            ) : c.id === '5650' || c.title === 'AFRONOVA' ? (
              <img src="./afronova.jpg" alt="" />
            ) : (
              <span className="art">
                <Music2 size={30} />
              </span>
            )}
            <div className="songname">
              <span className="chooseChartLabel">Choose a chart <ChevronDown size={15} /></span>
              <div className="line">
                <h1>{c.title}</h1>
                <ChevronDown size={20} />
              </div>
              <div className="meta">
                {c.artist && <span>{c.artist}</span>}
                {c.level && <strong>{c.level}</strong>}
                <span>
                  <AudioLines size={16} />
                  {+bpm.toFixed(2)} BPM
                </span>
                <span className="stepcount">{countRows(c.notes)} steps</span>
              </div>
            </div>
          </button>
          <div className="line settings">
            <button title="Chart timing" onClick={() => dialog('timing')}>
              <Timer /> Timing{hasEvents ? ' (' + c.events.length + ')' : ''}
            </button>
            <button title="Footwork settings" onClick={() => dialog('settings')}>
              <SlidersHorizontal /> Footwork<span> settings</span>
            </button>
          </div>
        </div>
        <div className="line guideBar">
          <label>
            Turn{' '}
            <select
              aria-label="Turn mod"
              value={c.turn ?? 'Normal'}
              onChange={(e) => changeTurn(e.target.value as Turn)}
            >
              {turns.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <button onClick={() => dialog('seed')}>Share / load seed</button>
          <small>
            {c.guide ??
              (c.source === 'Seed'
                ? 'Shared guide'
                : technique(c.strategies?.[m - c.first] ?? opts.strategy))}{' '}
            · Double step {thresholdFor(opts, c.strategies?.[m - c.first])} BPM · Scoobie{' '}
            {scoobieFor(opts, c.strategies?.[m - c.first])} BPM
          </small>
          {media.music && (
            <audio
              key={media.music}
              ref={music}
              src={media.music}
              muted={muted}
              preload="auto"
              onLoadedMetadata={() => syncMusic(last.current, playing)}
              onError={() => notify('This browser cannot decode the song audio.')}
            />
          )}
        </div>
        {page === 4 && <Algorithm opts={opts} settings={() => dialog('settings')} />}
        {page === 3 && (
          <Scoring
            rows={rows}
            measure={m}
            first={c.first}
            threshold={thresholdFor(opts, c.strategies?.[m - c.first])}
            scoobie={scoobieFor(opts, c.strategies?.[m - c.first])}
          />
        )}
        {page === 0 && (
          <div className="practiceDesk">
            <Player {...p} />
            <Overview p={p} save={showSave} edit={() => nav(1)} />
          </div>
        )}
        {page === 0 && (
          <section id="chart-editor">
            <h2>Chart editor</h2>
            <Editor
              reverse={reverse}
              c={c}
              rows={rows}
              m={m}
              seek={(b) => {
                play(false)
                seek(timer.time(b))
              }}
              update={(a) => update(a)}
              preview={(b) => {
                seek(timer.time(b))
                nav(0)
                play(true)
              }}
              save={showSave}
              undo={
                undoStack.length
                  ? () => {
                      update(undoStack.at(-1)!, true)
                      setUndo(undoStack.slice(0, -1))
                    }
                  : undefined
              }
            />
          </section>
        )}
        {page === 2 && (
          <Deck
            key={c.id}
            reverse={reverse}
            c={c}
            rows={rows}
            cards={cards}
            setCards={setCards}
            watch={(range) => {
              nav(0)
              seek(timer.time(range.start))
              setLoop(range)
              play(true)
            }}
          />
        )}
        </>}
        <footer>
          <span>StepLab</span>
          <a href="https://ko-fi.com/alexc99xd" target="_blank" rel="noopener noreferrer">
            help me keep the servers up
          </a>
          <a href="https://discord.gg/saBvb4Dnt" target="_blank" rel="noopener noreferrer">
            Discord community ↗
          </a>
        </footer>
      </main>
      {modal === 'seed' && <GuideDialog c={c} opts={opts} rows={rows} close={close} load={load} />}
      {modal === 'library' && (
        <Library
          remove={deleteImport}
          view={library}
          setView={setLibrary}
          charts={[
            ...charts.filter(
              (a) =>
                !a.guide &&
                (!a.baseId ||
                  (a.source === 'Seed' && a.baseId === a.id + '-base') ||
                  (a.id === a.baseId && !a.id.endsWith('-base'))),
            ),
            ...published,
          ]}
          selected={c}
          load={load}
          close={close}
          open={() => open('import')}
        />
      )}
      {modal === 'import' && <Import close={close} ready={inspect} />}
      {modal === 'help' && <Help close={close} />}
      {modal === 'timing' && (
        <TimingForm
          initial={pending ?? c}
          currentMeasure={pending?.first ?? m}
          importing={!!pending}
          close={close}
          save={async (a) => {
            if (pending && a.mediaId && pendingMedia.current) {
              try {
                await mediaStore(a.mediaId, pendingMedia.current)
              } catch {
                notify('Could not save media. Check browser storage or import just the simfile.')
                return
              }
            }
            load(a, !pending)
            notify(pending ? 'Chart ready' : 'Timing updated')
          }}
        />
      )}
      {modal === 'settings' && (
        <Settings
          reverse={reverse}
          opts={opts}
          labels={labels}
          setLabels={setLabels}
          centeredLabels={centeredLabels}
          setCenteredLabels={setCenteredLabels}
          close={close}
          save={(o) => {
            if (c.settings) update({ ...c, settings: o })
            else setOpts(o)
            close()
            notify('Route updated · ' + technique(o.strategy))
          }}
        />
      )}
      {(modal === 'loop' || modal === 'save') && (
        <RangeDialog
          c={c}
          rows={rows}
          close={close}
          mode={modal}
          initial={loop ?? { start, end: Math.min(start + 8, totalBeats(c)) }}
          remove={
            modal === 'loop' && loop
              ? () => {
                  setLoop(null)
                  close()
                }
              : undefined
          }
          save={(r, name) => {
            if (modal === 'loop') {
              seek(timer.time(r.start))
              setLoop(r)
              nav(0)
            } else {
              setCards([...cards, { ...r, chart: c.id, name, id: String(Date.now()) }])
              notify('Saved to Review deck')
            }
            close()
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Check />
          {toast}
        </div>
      )}
    </>
  )
}
async function start() {
  try {
    const res = await fetch('./guides/catalog.json', { cache: 'no-cache' })
    if (res.ok) defaults = await res.json()
  } catch {}
  if (!defaults.length) defaults = [demo]
  defaults.sort((a, b) => Number(b.id === '5650') - Number(a.id === '5650'))
  createRoot(document.getElementById('root')!).render(<App />)
}
start()
