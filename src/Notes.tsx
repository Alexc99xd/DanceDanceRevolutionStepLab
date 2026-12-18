import { memo, useEffect, useState, useRef, useLayoutEffect } from 'react'
import { Chart, Foot, dirs, feet, measure, quant, clock } from './chart'
import { Hit, Row } from './solver'

// Each pair maps the PNG's bright rim and darker bevel to a subdivision color.
const tints = [
  [0xff3036, 0xff988b],
  [0x3844ff, 0xaaaaff],
  [0xffdf10, 0xfffa9b],
  [0x1ae654, 0x99ffa6],
  [0xa269ff, 0xe1c2ff],
  [0x16dcb1, 0xacfbe6],
]

// Color the first frame of the supplied two-frame PNG once at native resolution.
// The moving notes fill the transparent pockets inside the rim. The background
// and the notch at the tail stay transparent. Receptors use the original PNG.
function makeNoteSheet(sprite: HTMLImageElement) {
  const size = sprite.naturalHeight
  const canvas = document.createElement('canvas')
  canvas.width = size * tints.length
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(sprite, 0, 0, size, size, 0, 0, size, size)
  const frame = ctx.getImageData(0, 0, size, size)
  const pixels = frame.data
  const outside = new Uint8Array(size * size)
  const queue = [0]
  outside[0] = 1
  for (let j = 0; j < queue.length; j++) {
    const i = queue[j]
    for (const n of [i - size, i + size, i - 1, i + 1]) {
      if (n < 0 || n >= outside.length || outside[n] || pixels[4 * n + 3]) continue
      if (Math.abs((n % size) - (i % size)) > 1) continue
      outside[n] = 1
      queue.push(n)
    }
  }
  // The grayscale frame runs from about 160 (bevel) to 224 (rim).
  const shade = Float32Array.from(outside, (_, i) => {
    const k = 4 * i
    if (!outside[i] && !pixels[k + 3]) {
      pixels[k + 3] = 255
      return 0.94
    }
    return (224 - pixels[k]) / 64
  })
  tints.forEach(([rim, bevel], index) => {
    for (let channel = 0; channel < 3; channel++) {
      const shift = (2 - channel) * 8
      const from = (rim >> shift) & 255
      const to = (bevel >> shift) & 255
      for (let i = 0; i < shade.length; i++) {
        pixels[i * 4 + channel] = from + (to - from) * shade[i]
      }
    }
    ctx.putImageData(frame, index * size, 0)
  })
  return canvas.toDataURL()
}

export const NoteDefs = memo(function NoteDefs() {
  const [sheet, setSheet] = useState('')
  useEffect(() => {
    const sprite = new Image()
    sprite.onload = () => setSheet(makeNoteSheet(sprite))
    sprite.src = './receptor.png'
    return () => {
      sprite.onload = null
    }
  }, [])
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
        {sheet && <image id="noteSheet" href={sheet} width={64 * tints.length} height="64" />}
        {tints.map((_, i) => (
          <g key={i} id={'step' + i} clipPath="url(#arrowCrop)">
            {sheet ? (
              <use href="#noteSheet" x={-32 - 64 * i} y="-32" transform="rotate(180)" />
            ) : (
              <use href="#receptor" />
            )}
          </g>
        ))}
      </defs>
    </svg>
  )
})
type Props = { lane: number; beat?: number; cue?: Hit['cue']; tone?: number; size?: number; foot?: Foot; centered?: boolean }
export function NoteMark({ lane, beat = 0, tone, cue, size = 56, foot, centered = false }: Props) {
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
        <g transform={centered ? 'translate(0 0)' : 'translate(23 23)'}>
          <circle r="15" fill={feet[foot]} stroke="#0c0c17" strokeWidth="2" />
          <text textAnchor="middle" fontSize="21" fontWeight="900" fill="#11121e" y="7.5">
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
export function MineMark({ lane, x, y, size }: { lane: number; x: number; y: number; size: number }) {
  return (
    <g
      transform={'translate(' + x + ' ' + y + ') scale(' + size / 40 + ')'}
      role="img"
      aria-label={'Mine · Avoid ' + dirs[lane]}
    >
      <circle r="18" fill="#200e19" stroke="#ff5566" strokeWidth="3" />
      <path d="M-8 -8L8 8M-8 8L8 -8" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    </g>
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
export function ReviewFoot({ foot, lane, size }: { foot: Foot; lane: number; size: number }) {
  return (
    <g transform={'translate(' + (lane < 2 ? -size : size) + (size < 10 ? ' 6)' : ' 0)')}>
      <circle r="5.8" stroke="#10111b" fill={feet[foot]} />
      <text fontSize="8.5" fontWeight="900" textAnchor="middle" fill="#090916" y="3">
        {foot}
      </text>
    </g>
  )
}

export function TimingChart({
  c,
  rows,
  start,
  end,
  reveal,
  reverse,
  focus,
}: {
  c: Chart
  rows: Row[]
  start: number
  end: number
  reverse: boolean
  focus: number
  reveal: boolean
}) {
  const timer = clock(c),
    p = 84
  const height = 48 + (end - start) * p
  const y = (b: number) => 24 + (reverse ? end - b : b - start) * p
  const strip = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = strip.current!
    const from = ((24 + (focus - start) * p) * el.scrollHeight) / height - el.clientHeight * 0.4
    el.scrollTop = reverse ? el.scrollHeight - el.clientHeight - from : from
  }, [focus, reverse, start, height])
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
      <div className="strip" ref={strip}>
        <svg
          width="240"
          height={height}
          viewBox={'0 0 240 ' + height}
          aria-label="Step chart with beat spacing"
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <line key={i} x1={42 + i * 39} x2={42 + i * 39} y2={height} stroke="#2a2c3f" />
          ))}
          <line x1="35" x2="205" y1={y(focus)} y2={y(focus)} stroke="var(--accent)" strokeWidth="4" />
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
                  y={y(reverse ? Math.min(end, h.end) : Math.max(h.beat, start))}
                  width="15"
                  height={Math.max(0, (Math.min(end, h.end) - Math.max(start, h.beat)) * p)}
                  rx="5"
                  fill="#479676"
                />
              ),
          )}
          {displayed.map((r) =>
            r.mines?.map((l) => (
              <MineMark key={r.beat + ':' + l} lane={l} x={61.5 + l * 39} y={y(r.beat)} size={24} />
            )),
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
                <NoteMark lane={h.lane} beat={h.beat} cue={h.cue} size={24} />
                {reveal && <ReviewFoot foot={h.foot} lane={h.lane} size={15} />}
              </g>
            ))}
        </svg>
      </div>
    </aside>
  )
}
