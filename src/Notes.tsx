import { Chart, Foot, feet, measure, quant, clock } from './chart'
import { Hit, Row } from './solver'
const hues = [
  ['#ff292f', '#9d0013', '#ffaaaa', '#ffe3e3'],
  ['#3849ff', '#071488', '#939fff', '#e7ecff'],
  ['#ffe016', '#937500', '#fff272', '#fffac7'],
  ['#32ed63', '#007734', '#a1ffac', '#e3ffef'],
  ['#b680ff', '#582ca8', '#dcbfff', '#f5eeff'],
  ['#31eac3', '#06643e', '#9cffe1', '#eaffff'],
]
export function NoteDefs() {
  return (
    <svg style={{ position: 'absolute', width: 0, height: 0 }} aria-hidden="true">
      <defs>
        <clipPath id="arrowCrop">
          <rect x="-32" y="-32" width="64" height="64" />
        </clipPath>
        <g id="receptor" clipPath="url(#arrowCrop)">
          <image href="./receptor.png" width="128" height="64" x="-32" y="-32" transform="rotate(180)" />
        </g>
        <g id="receptorDim" clipPath="url(#arrowCrop)">
          <image href="./receptor.png" width="128" height="64" x="-96" y="-32" transform="rotate(180)" />
        </g>
        <mask
          id="noteBody"
          maskUnits="userSpaceOnUse"
          x="-32"
          y="-32"
          width="64"
          height="64"
          style={{ maskType: 'alpha' }}
        >
          <use href="#receptor" />
        </mask>
        {hues.map(([base, deep, light, shine], i) => (
          <g key={i}>
            <linearGradient id={'gem' + i} x2="0%" y2="100%">
              <stop stopColor={light} />
              <stop offset=".44" stopColor={base} />
              <stop offset=".47" stopColor={deep} />
              <stop offset=".78" stopColor={base} />
              <stop offset="1" stopColor={light} />
            </linearGradient>
            <g id={'step' + i} strokeLinejoin="round">
              <path
                d="M-31 -10L-11 -30H11L31 -10V5L25 11H20L11 2V22L6 30H-6L-11 22V2L-20 11H-25L-31 5Z"
                stroke="#09091b"
                strokeWidth="2"
                fill={deep}
              />
              <use href="#receptor" />
              <rect
                x="-32"
                y="-32"
                width="64"
                height="64"
                fill={'url(#gem' + i + ')'}
                mask="url(#noteBody)"
                opacity=".92"
              />
              <path d="M-27 -7L-10 -24H10L27 -7V4L24 7H21L0 -14L-21 7H-24L-27 4Z" fill={deep} />
              <path d="M-26 -7L-10 -23H10L26 -7V2L23 5L3 -15H-3L-23 5L-26 2Z" fill={light} />
              <path d="M-4 -6L0 -10L4 -6V18L0 22L-4 18Z" fill={shine} />
            </g>
          </g>
        ))}
      </defs>
    </svg>
  )
}
type Props = { lane: number; beat?: number; cue?: Hit['cue']; tone?: number; size?: number; foot?: Foot }
export function NoteMark({ lane, beat = 0, tone, cue, size = 56, foot }: Props) {
  return (
    <g transform={'scale(' + size / 64 + ')'} data-cue={cue}>
      {cue && (
        <circle
          r="32"
          stroke={cue === 'ghost' ? '#d0a1ff' : '#a7ffdc'}
          fill="#16132b"
          strokeWidth="2.6"
          strokeDasharray={cue === 'ghost' ? '6 4' : undefined}
        />
      )}
      <use
        href={'#step' + (cue === 'ghost' ? 4 : cue === 'transfer' ? 5 : (tone ?? quant(beat)))}
        transform={'rotate(' + [-90, 180, 0, 90][lane] + ')'}
      />
      {foot && (
        <g transform="translate(25 19)">
          <circle r="13" fill={feet[foot]} stroke="#0c0c17" strokeWidth="2" />
          <text textAnchor="middle" fontSize="16" fontWeight="900" fill="#11121e" y="6">
            {foot}
          </text>
        </g>
      )}
    </g>
  )
}
export function ArrowIcon(p: Props) {
  return (
    <svg
      className="noteIcon"
      viewBox="-34 -34 68 68"
      width={p.size ?? 28}
      height={p.size ?? 28}
      aria-hidden="true"
    >
      <NoteMark {...p} size={64} />
    </svg>
  )
}
export function ShockStrip({ width = 338 }: { width?: number }) {
  return (
    <g transform={'scale(' + width / 338 + ')'} aria-label="Shock arrow">
      <path
        d="M-168 0L-150 -16H150L168 0L150 16H-150Z"
        fill="#43e5fb"
        stroke="#151633"
        strokeWidth="3"
      />
      <path
        d="M-146 0H-123L-116 -7L-110 7L-105 0H-87 M87 0H107L112 -7L118 7L124 0H146"
        fill="none"
        stroke="#007284"
        strokeWidth="3"
      />
      <text textAnchor="middle" fontWeight="900" letterSpacing="1" fontSize="16" fill="#0c1c32" y="6">
        SHOCK · CENTER
      </text>
    </g>
  )
}

// A proportional four-lane strip. The head and label stay on the same beat,
// including jumps. Crop hold bodies at both ends of the review range.
export function TimingChart({
  c,
  rows,
  start,
  end,
  reveal,
}: {
  c: Chart
  rows: Row[]
  start: number
  end: number
  reveal: boolean
}) {
  const timer = clock(c),
    p = 84
  const y = (b: number) => 24 + (b - start) * p
  const height = y(end) + 14
  const startBpm = timer.at(timer.time(start)).bpm
  const displayed = rows.filter(
    (r) => r.beat < end && (r.beat >= start || r.hits.some((n) => n.end && n.end > start)),
  )
  const hits = displayed.flatMap((r) => r.hits)
  return (
    <aside className="timingChart">
      <div>
        {startBpm} BPM · {+(timer.time(end) - timer.time(start)).toFixed(2)} s
      </div>
      <div className="strip">
        <svg
          width="240"
          height={height}
          viewBox={'0 0 240 ' + height}
          aria-label="Step chart with beat spacing"
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <line key={i} x1={42 + i * 39} x2={42 + i * 39} y2={height} stroke="#2a2c3f" />
          ))}
          {Array.from({ length: Math.ceil(end) - Math.ceil(start) }, (_, i) => Math.ceil(start) + i).map(
            (b) => (
              <g transform={'translate(0 ' + y(b) + ')'} key={b}>
                <line
                  x1="42"
                  x2="198"
                  stroke={b % 4 ? '#393950' : '#8c8ca7'}
                  strokeWidth={b % 4 ? 1 : 2}
                />
                <text x="34" textAnchor="end" y="4" fontSize="11" fill={b % 4 ? '#9494b3' : '#fff'}>
                  {b % 4 ? (b % 4) + 1 : 'M' + measure(c, b)}
                </text>
              </g>
            ),
          )}
          {c.events
            .filter((e) => e.beat >= start && e.beat < end)
            .map((e, i) => (
              <g key={i} transform={'translate(0 ' + y(e.beat) + ')'}>
                <path d="M42 0H198" stroke={e.stop ? '#ff6a95' : '#6be7db'} />
                <text x="200" y="4" fill="#faf8ff" fontSize="10">
                  {e.stop ? +e.stop.toFixed(2) + 's' : e.bpm}
                </text>
              </g>
            ))}
          {hits.map(
            (h) =>
              h.end &&
              !h.cue && (
                <rect
                  key={h.beat + ':' + h.lane}
                  x={54 + 39 * h.lane}
                  y={y(Math.max(h.beat, start))}
                  width="15"
                  height={Math.max(0, (Math.min(end, h.end) - Math.max(start, h.beat)) * p)}
                  rx="5"
                  fill="#479676"
                />
              ),
          )}
          {displayed.map(
            (r) =>
              r.shock && (
                <g key={r.beat} transform={'translate(120 ' + y(r.beat) + ')'}>
                  <ShockStrip width={184} />
                </g>
              ),
          )}
          {hits
            .filter((h) => h.beat >= start)
            .map((h) => (
              <g
                key={h.beat + ':' + h.lane}
                transform={'translate(' + (61.5 + h.lane * 39) + ' ' + y(h.beat) + ')'}
              >
                <NoteMark
                  lane={h.lane}
                  beat={h.beat}
                  cue={h.cue}
                  size={24}
                  foot={reveal ? h.foot : undefined}
                />
              </g>
            ))}
        </svg>
      </div>
    </aside>
  )
}
