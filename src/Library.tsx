import { useRef, useState } from 'react'
import {
  ArrowDownUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Music2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react'
import { type Chart, countRows, isLocalImport } from './chart'
import { Modal } from './Dialogs'
import { packMediaUrl } from './mediaUrls'
import './library.css'

export const initialLibrary = { query: '', level: '', diff: '', folder: '', sort: 'title', page: 1 }
type View = typeof initialLibrary

const level = (c: Chart) => Number(c.level.match(/\d+/)?.[0] ?? 0)
const difficulty = (c: Chart) => c.level.split(' ')[0]
const normalize = (s: string) => s.normalize('NFKC').toLowerCase()
function folder(c: Chart) {
  if (c.guide) return 'Community'
  if (c.source === 'Seed') return 'Seeds'
  return c.id.startsWith('local-') ? 'Imports' : c.source
}

function browse(charts: Chart[], view: View) {
  const words = normalize(view.query).trim().split(/\s+/).filter(Boolean)
  const byLevel = view.sort === 'low' || view.sort === 'high'
  const matches = charts.filter((c) => {
    if (view.folder && folder(c) !== view.folder) return false
    if (view.diff && difficulty(c) !== view.diff) return false
    if (view.level && level(c) !== +view.level) return false
    if (!words.length) return true
    const text = normalize([c.title, c.alias, c.artist, c.guide, c.level, folder(c)].join(' '))
    return words.every((word) => text.includes(word))
  })
  // A single song can span many levels. Sort individual charts in level order.
  const groups = new Map<string, Chart[]>()
  for (const c of matches) {
    const key = byLevel ? c.id : (c.pack ?? c.id)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(c)
  }
  const cards = [...groups.values()].sort(([a], [b]) => {
    let order = 0
    if (byLevel) {
      const x = level(a),
        y = level(b)
      if (!x || !y) order = y - x
      else order = view.sort === 'low' ? x - y : y - x
    } else if (view.sort === 'artist') order = a.artist.localeCompare(b.artist)
    else if (view.sort === 'bpm') order = b.bpm - a.bpm
    return order || a.title.localeCompare(b.title) || level(a) - level(b)
  })
  const size = byLevel || view.diff ? 24 : 12
  const pages = Math.max(1, Math.ceil(cards.length / size))
  const page = Math.min(pages, view.page)
  return {
    rows: cards.slice((page - 1) * size, page * size),
    total: matches.length,
    songs: new Set(matches.map((c) => c.pack ?? c.id)).size,
    page,
    pages,
  }
}

function SongCard({
  group,
  selected,
  load,
  requestRemoval,
}: {
  requestRemoval: (chart: Chart) => void
  group: Chart[]
  selected: Chart
  load: (c: Chart) => void
}) {
  const c = group[0]
  const current = (d: Chart) => d.id === selected.id || d.id === selected.baseId
  const heading = (
    <>
      {c.pack ? (
        <img width="52" height="52" loading="lazy" alt="" src={packMediaUrl(c.pack, '-cover.png')} />
      ) : (
        <span className="noCover">
          <Music2 />
        </span>
      )}
      <span className="songInfo">
        <strong title={c.title}>{c.title}</strong>
        {(c.guide || c.source === 'Seed') && (
          <small>
            {c.guide ?? 'Shared seed'} · {c.turn}
          </small>
        )}
        <small>
          {c.artist && <span title={c.artist}>{c.artist}</span>}
          {c.bpm} BPM
        </small>
        {!c.pack && (
          <small>
            {c.level} · {countRows(c.notes)} steps
            {c.events.some((e) => e.stop === 0) && ' · Check timing'}
          </small>
        )}
      </span>
    </>
  )
  if (!c.pack) {
    const select = (
      <button className="songCard" aria-pressed={current(c)} onClick={() => load(c)}>
        {heading}
        {current(c) && <Check />}
      </button>
    )
    if (!isLocalImport(c)) return select
    return (
      <div className="localEntry">
        {select}
        <button
          className="icon deleteImport"
          title="Delete local import"
          aria-label={'Delete local import ' + c.title + ' ' + c.level}
          onClick={() => requestRemoval(c)}
        >
          <Trash2 />
        </button>
      </div>
    )
  }
  return (
    <article className={'songCard' + (group.length === 1 ? ' singleChart' : '')} aria-label={c.title}>
      {heading}
      <div className="packDiffs">
        {group.map((d) => (
          <button
            key={d.id}
            data-difficulty={difficulty(d)}
            aria-label={d.title + ' · ' + d.level}
            aria-pressed={current(d)}
            title={d.level + ' · ' + countRows(d.notes) + ' steps'}
            onClick={() => load(d)}
          >
            <b>{level(d) || '–'}</b>
            {difficulty(d)}
          </button>
        ))}
      </div>
    </article>
  )
}

export function Library({
  charts,
  selected,
  view,
  setView,
  remove,
  load,
  close,
  open,
}: {
  charts: Chart[]
  remove: (c: Chart) => Promise<void>
  selected: Chart
  view: View
  setView: (view: View) => void
  load: (c: Chart) => void
  close: () => void
  open: () => void
}) {
  const [target, confirm] = useState<Chart>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  function cancel() {
    if (!busy) {
      confirm(undefined)
      setError('')
    }
  }
  async function removeConfirmed(chart: Chart) {
    setBusy(true)
    try {
      await remove(chart)
      const rest = charts.filter((d) => d !== chart)
      if (
        (view.folder && !rest.some((d) => folder(d) === view.folder)) ||
        (view.diff && !rest.some((d) => difficulty(d) === view.diff)) ||
        (view.level && !rest.some((d) => level(d) === +view.level))
      )
        change(initialLibrary)
      confirm(undefined)
    } catch {
      setError('Could not finish deleting this import. Check browser storage permissions and try again.')
    } finally {
      setBusy(false)
    }
  }
  const results = useRef<HTMLDivElement>(null)
  const { rows, total, songs, page, pages } = browse(charts, view)
  function change(update: Partial<View>) {
    setView({ ...view, page: 1, ...update })
    results.current?.scrollTo(0, 0)
  }
  const filtered = view.query || view.level || view.diff || view.folder
  const nearby = Math.max(2, Math.min(page - 1, pages - 3))
  return (
    <>
      <Modal
        title="Choose a chart"
        className="chartPicker"
        close={close}
        action={
          <button className="pickerImport" onClick={open} aria-label="Import chart">
            <Upload /> Import<span> chart</span>
          </button>
        }
      >
        <div className="pickerFilters">
          <label className="songSearch">
            <Search size={17} />
            <input
              type="search"
              aria-label="Search songs"
              placeholder="Search songs, artists or guides"
              value={view.query}
              onChange={(e) => change({ query: e.target.value })}
            />
          </label>
          <select
            aria-label="Level"
            value={view.level}
            onChange={(e) => change({ level: e.target.value })}
          >
            <option value="">All levels</option>
            {[...new Set(charts.map(level))]
              .filter(Boolean)
              .sort((a, b) => a - b)
              .map((n) => (
                <option key={n} value={n}>
                  Lv {n}
                </option>
              ))}
          </select>
          <select
            aria-label="Difficulty"
            value={view.diff}
            onChange={(e) => change({ diff: e.target.value })}
          >
            <option value="">All difficulties</option>
            {[...new Set(charts.map(difficulty))].filter(Boolean).map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <select
            aria-label="Folder"
            value={view.folder}
            onChange={(e) => change({ folder: e.target.value })}
          >
            <option value="">All folders</option>
            {[...new Set(charts.map(folder))].sort().map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <label className="songSort">
            <ArrowDownUp size={16} />
            <select
              aria-label="Sort by"
              value={view.sort}
              onChange={(e) => change({ sort: e.target.value })}
            >
              <option value="title">Title A–Z</option>
              <option value="artist">Artist A–Z</option>
              <option value="low">Level ↑</option>
              <option value="high">Level ↓</option>
              <option value="bpm">BPM ↓</option>
            </select>
          </label>
        </div>
        <div className="pickerSummary">
          <span role="status">
            {songs} {songs === 1 ? 'song' : 'songs'} · {total.toLocaleString()}{' '}
            {total === 1 ? 'chart' : 'charts'}
          </span>
          {filtered && (
            <button className="bare" onClick={() => change({ ...initialLibrary, sort: view.sort })}>
              Clear filters
            </button>
          )}
          {charts.some((a) => a.guide && a.title === selected.title) && (
            <button
              className="bare"
              onClick={() => change({ ...initialLibrary, query: selected.title, folder: 'Community' })}
            >
              Community guides for this song
            </button>
          )}
        </div>
        <div className="library" ref={results}>
          {!total && <p>No charts match these filters.</p>}
          {rows.map((group) => (
            <SongCard
              requestRemoval={confirm}
              key={group[0].id}
              group={group}
              selected={selected}
              load={load}
            />
          ))}
        </div>
        {pages > 1 && (
          <div className="pickerPages" role="navigation" aria-label="Chart pages">
            <button
              disabled={page === 1}
              aria-label="Previous page"
              onClick={() => change({ page: page - 1 })}
            >
              <ChevronLeft />
              <span>Previous</span>
            </button>
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => {
              if (pages > 7 && n !== 1 && n !== pages && (n < nearby || n > nearby + 2))
                return n === 2 || n === pages - 1 ? <span key={n}>…</span> : null
              return (
                <button
                  key={n}
                  aria-label={'Page ' + n}
                  aria-current={page === n ? 'page' : undefined}
                  onClick={() => change({ page: n })}
                >
                  {n}
                </button>
              )
            })}
            <button
              disabled={page === pages}
              aria-label="Next page"
              onClick={() => change({ page: page + 1 })}
            >
              <span>Next</span>
              <ChevronRight />
            </button>
          </div>
        )}
      </Modal>
      {target && (
        <Modal title="Delete local import?" close={cancel}>
          <p className="deleteTitle">
            <strong>{target.title}</strong> {target.level}
          </p>
          <p>
            This removes the chart, its edits, turns, saved media and review cards from this browser.
            Your original files stay on your computer.
          </p>
          {error && (
            <div className="warning" role="alert">
              {error}
            </div>
          )}
          <div className="actions">
            <button disabled={busy} onClick={cancel}>
              Cancel
            </button>
            <button disabled={busy} className="confirmDelete" onClick={() => removeConfirmed(target)}>
              Delete import
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
