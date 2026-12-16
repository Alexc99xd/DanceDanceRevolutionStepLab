import { NoteMark, ShockStrip, MineMark } from './Notes'
import { memo, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, Grid2X2, PersonStanding } from 'lucide-react'
import { Chart, Foot, feet, clamp, dirs } from './chart'
import { Row, Pose, frame, feetOrder, current } from './solver'

const arrow = 'M50 85V18M25 46L50 18L75 46'
const angles = [-90, 180, 0, 90]
const panels = [-1, 2, -1, 0, -1, 3, -1, 1, -1]
const screws = [
  [8, 8],
  [92, 8],
  [8, 92],
  [92, 92],
]

function Gradient({
  id,
  stops,
  horizontal = false,
}: {
  id: string
  stops: string[]
  horizontal?: boolean
}) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={horizontal ? '1' : '.45'} y2={horizontal ? '.45' : '1'}>
      {stops.map((s, i) => (
        <stop key={i} offset={i / (stops.length - 1)} stopColor={s} />
      ))}
    </linearGradient>
  )
}

const Platform = memo(function Platform() {
  return (
    <g>
      <defs>
        <Gradient id="rim" stops={['#fff', '#898b90', '#46494e', '#fafafa', '#95979a', '#fff']} />
        <Gradient
          id="metal"
          stops={['#96989a', '#c1c2c1', '#eeeeea', '#bcbdbc', '#949696', '#d4d5d4']}
        />
        <Gradient id="edge" stops={['#55585b', '#dadada', '#46494c']} />
        <clipPath id="panelFace">
          <path d="M20 3H80L97 20V80L80 97H20L3 80V20Z" />
        </clipPath>
        {['pink', 'blue'].map((id, i) => (
          <g key={id}>
            <Gradient
              id={id + 'panel'}
              stops={
                i
                  ? ['#4898d5', '#63a9dd', '#deeff9', '#eff5fa']
                  : ['#d24982', '#e478a5', '#fae2eb', '#f9eef4']
              }
            />
          </g>
        ))}
        <pattern id="brush" width="9" height="3" patternUnits="userSpaceOnUse">
          <path d="M0 0h9M2 2h5" stroke="#eeefff" strokeOpacity=".12" strokeWidth=".5" />
        </pattern>
      </defs>
      <rect
        x="-5"
        y="-2"
        width="310"
        height="311"
        rx="10"
        fill="#111425"
        stroke="#0c0b1b"
        strokeWidth="3"
      />
      <rect
        x="-5"
        y="-6"
        width="310"
        height="312"
        rx="9"
        fill="url(#edge)"
        stroke="url(#rim)"
        strokeWidth="1.6"
      />
      <rect
        x="-4"
        y="-6"
        width="308"
        height="310"
        rx="8"
        fill="#090e20"
        stroke="url(#rim)"
        strokeWidth="2"
      />
      {panels.map((lane, j) => {
        const color = lane === 0 || lane === 3 ? 'pink' : 'blue'
        const ink = color === 'blue' ? '#0076c7' : '#c90054'
        const light = color === 'blue' ? '#56c7f9' : '#fa58ae'
        const face = color === 'blue' ? '#026ae9' : '#eb0347'
        return (
          <g key={j} transform={'translate(' + (j % 3) * 100 + ' ' + Math.floor(j / 3) * 100 + ')'}>
            <rect x="1.4" y="1.4" width="97.2" height="97.2" rx="4" fill="url(#edge)" stroke="#1a1e36" />
            <rect
              x="2"
              y="2"
              width="96"
              height="95"
              rx="3"
              fill="url(#metal)"
              stroke="url(#rim)"
              strokeWidth="1.35"
            />
            <rect x="3" y="3" width="94" height="94" fill="url(#brush)" />
            {lane >= 0 && (
              <g transform={'rotate(' + angles[lane] + ' 50 50)'} clipPath="url(#panelFace)">
                <rect width="100" height="100" fill={'url(#' + color + 'panel)'} />
                {[26, 38, 68, 75].map((y) => (
                  <path
                    key={y}
                    d={'M0 ' + y + ' q50 -22 100 0'}
                    stroke="white"
                    strokeOpacity=".6"
                    fill="none"
                  />
                ))}
                <path d="M7 0V100M93 0V100" stroke={ink} strokeWidth="9" />
                {[-1, 1].map((side) => (
                  <text
                    key={side}
                    transform={'translate(' + (50 + side * 43) + ' 50) rotate(' + 90 * side + ')'}
                    fontSize="4"
                    fill="white"
                    textAnchor="middle"
                    letterSpacing=".45"
                  >
                    SHOW ME YOUR MOVES
                  </text>
                ))}
                <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <path d={arrow} stroke="white" strokeWidth="22" />
                  <path d={arrow} stroke={ink} strokeWidth="19.5" />
                  <path d={arrow} stroke="white" strokeWidth="17" />
                  <path d={arrow} stroke={face} strokeWidth="14" />
                  <path
                    d="M50 11A7 7 0 0 0 44.8 13.3L19.8 41.3Q15 47 20 51L50 23V80H43V38L50 23Z"
                    fill={light}
                  />
                  <path d="M50 23L80 51Q74 56 69.8 50.7L57 36Z" fill="#000" opacity=".18" />
                </g>
                <circle cx="50" cy="153" r="83" stroke={ink} strokeWidth="2" fill="white" />
                {[76, 69].map((r) => (
                  <circle
                    key={r}
                    cx="50"
                    cy="153"
                    r={r}
                    fill="none"
                    stroke="#999"
                    strokeWidth={r === 76 ? 2 : 5}
                  />
                ))}
                <path d="M12 80V14L20 6H80L88 14V80" stroke={ink} fill="none" strokeWidth="1.6" />
              </g>
            )}
            {lane < 0 && (
              <svg x="1.5" y="1.5" width="97" height="97" viewBox="157 157 686 686">
                <rect
                  x="157"
                  y="157"
                  width="686"
                  height="686"
                  fill="#adadad"
                  stroke="white"
                  strokeWidth="3"
                />
                {[
                  [204, 204],
                  [796, 204],
                  [204, 796],
                  [796, 796],
                  [204, 270],
                  [730, 204],
                  [270, 796],
                  [796, 730],
                ].map(([x, y], i) => (
                  <circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={i < 4 ? 14 : 7}
                    fill="#090909"
                    stroke="white"
                    strokeWidth="1.5"
                  />
                ))}
              </svg>
            )}
            {lane >= 0 &&
              screws.map(([x, y], k) => (
                <g key={k} transform={'translate(' + x + ' ' + y + ')'}>
                  <circle r="2.75" fill="#252c43" stroke="#b6bdd3" strokeWidth=".7" />
                  <circle r="1.6" fill="#737b93" />
                  <path d="M-1 0H1 M0-1V1" stroke="#21283f" strokeWidth=".6" />
                </g>
              ))}
          </g>
        )
      })}
    </g>
  )
})

function Lights({ poses }: { poses: Pose[] }) {
  return (
    <>
      {poses.map((p, i) =>
        p.lanes.map((l) => {
          const j = panels.indexOf(l)
          if (j < 0) return null
          return (
            <g
              key={i + ':' + l}
              transform={'translate(' + (j % 3) * 100 + ' ' + Math.floor(j / 3) * 100 + ')'}
              opacity={p.hit}
            >
              <path
                d="M20 3H80L97 20V80L80 97H20L3 80V20Z"
                fill={feet[feetOrder[i]]}
                fillOpacity=".23"
                stroke="white"
                strokeWidth="3"
                style={{ filter: 'drop-shadow(0 0 6px ' + feet[feetOrder[i]] + ')' }}
              />
            </g>
          )
        }),
      )}
    </>
  )
}

function Shoe({ foot, p }: { foot: Foot; p: Pose }) {
  const outline =
    'M3 -49C-11 -49 -22 -36 -22 -15C-22 -2 -16 8 -16 21C-17 40 -14 48 0 48C13 48 18 40 16 26C14 15 12 11 16 0C24 -24 21 -49 3 -49Z'
  const left = foot === 'L',
    x = 150 + p.x * 100,
    y = 150 + p.y * 100
  return (
    <g transform={'translate(' + x + ' ' + y + ') rotate(' + p.angle + ')'}>
      <path
        d={outline}
        transform={'translate(1 ' + (3 + 7 * p.lift) + ')'}
        fill="#000"
        opacity=".65"
        stroke="#000"
        strokeWidth="4"
        style={{ filter: 'blur(3px)' }}
      />
      <g transform={'translate(0 ' + -4 * p.lift + ') scale(' + (1 + p.lift * 0.1) + ')'}>
        <g transform={'scale(' + (left ? 1 : -1) + ' 1)'}>
          <path d={outline} stroke="#080c1c" strokeWidth="6" />
          <path d={outline} fill={feet[foot]} stroke={left ? '#c3ffff' : '#ffd3e9'} strokeWidth="1.5" />
          <g fill="none" stroke="#121e3d" opacity=".29" strokeWidth="1.8" strokeLinecap="round">
            <path d="M-11 -37L2 -34L13 -37M-16 -30L1 -27L15 -30M-17 -23L1 -20L16 -23M-11 25L0 28L11 25M-11 32L0 35L11 32M-8 39L0 41L8 39" />
            <path d="M-15 -13L-10 14M15 -13L10 14" strokeDasharray="3 4" />
          </g>
        </g>
        <text
          fill="#0d1122"
          fontFamily="Inter Variable"
          fontSize="22"
          fontWeight="900"
          textAnchor="middle"
          y="8"
        >
          {foot}
        </text>
      </g>
    </g>
  )
}

function BarPlayer({ poses }: { poses: Pose[] }) {
  // Orthographic rear view. Hips turn with the stance, shoulders rotate
  // through a smaller arc, and both hand contacts stay fixed on the rail.
  const yaw = clamp((poses[0].angle + poses[1].angle) / 145, -1, 1)
  const cx = 200 + 18 * (poses[0].x + poses[1].x)
  const y = 177 + 7 * (poses[0].y + poses[1].y) - 4 * (poses[0].lift + poses[1].lift)
  const sx = cx + yaw * 13
  const hip = 21 * Math.cos(yaw * 1.12),
    shoulder = 36 * Math.cos(yaw * 0.79)
  const limbs = [-1, 1].map((s, i) => {
    const p = poses[i],
      f = feetOrder[i]
    const hx = cx + s * hip,
      hy = y + s * 12 * yaw
    const ax = 200 + 100 * p.x,
      ay = 279 + 51 * p.y - 15 * p.lift
    const bend = Math.sqrt(Math.max(0, 1 - ((ax - hx) ** 2 + (ay - hy) ** 2) / 178 ** 2))
    const kx = (hx + ax) / 2 + bend * (s * 12 + Math.sin((p.angle * Math.PI) / 180) * 30)
    const ky = (hy + ay) / 2 - bend * 20
    const leg = 'M' + hx + ' ' + hy + ' L' + kx + ' ' + ky + ' L' + ax + ' ' + (ay - 6)
    const ox = sx + s * shoulder,
      oy = y - 87 + s * 7 * yaw
    const arm =
      'M' +
      ox +
      ' ' +
      oy +
      ' L' +
      (cx + 65 * s + yaw * 10) +
      ' ' +
      (y - 52 + s * 4 * yaw) +
      ' L' +
      (200 + 82 * s) +
      ' 173'
    return { i, s, p, ax, ay, leg, arm, f, ox, oy, hx, hy }
  })
  return (
    <svg
      className="dancer"
      viewBox="0 0 400 370"
      aria-label="Player holding the support bar"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g transform="translate(50 203) scale(1 .51)">
        <Platform />
        <Lights poses={poses} />
      </g>
      {limbs
        .slice()
        .sort((a, b) => a.p.y - b.p.y)
        .map(({ p, leg, ax, ay, f }) => (
          <g key={f}>
            <ellipse cx={ax} cy={279 + 51 * p.y} rx="20" ry="12" fill="#090b23" opacity=".55" />
            <path d={leg} stroke="#0b0c21" strokeWidth="27" fill="none" />
            <path d={leg} stroke={f === 'L' ? '#8092b6' : '#b5b4d9'} strokeWidth="20" fill="none" />
            <g transform={'translate(' + ax + ' ' + ay + ') scale(.96 .64) rotate(' + p.angle + ')'}>
              <rect
                x="-17"
                y="-43"
                rx="16"
                width="34"
                height="78"
                fill={feet[f]}
                stroke="#080c22"
                strokeWidth="5"
              />
              <path
                d="M-10 -27H10 M-11 -20H11 M-9 24H9"
                stroke="#081221"
                strokeOpacity=".4"
                strokeWidth="3"
              />
            </g>
            <text x={ax} y={ay + 5} fontSize="17" textAnchor="middle" fontWeight="900" fill="#0a0e24">
              {f}
            </text>
          </g>
        ))}
      <path
        d={'M' + limbs[0].hx + ' ' + limbs[0].hy + 'L' + limbs[1].hx + ' ' + limbs[1].hy}
        stroke="#747fa8"
        strokeWidth="28"
      />
      <g transform={'translate(' + sx + ' ' + (y - 130) + ')'}>
        <path d="M0 14V44" stroke="#bbbddd" strokeWidth="18" />
        <circle r="24" fill="#e7e8fa" stroke="#14152c" strokeWidth="4" />
      </g>
      <path
        d={
          'M' +
          limbs[0].ox +
          ' ' +
          limbs[0].oy +
          ' Q' +
          sx +
          ' ' +
          (y - 112) +
          ' ' +
          limbs[1].ox +
          ' ' +
          limbs[1].oy +
          ' L' +
          limbs[1].hx +
          ' ' +
          limbs[1].hy +
          ' L' +
          limbs[0].hx +
          ' ' +
          limbs[0].hy +
          'Z'
        }
        fill="#494080"
        stroke="#494080"
        strokeWidth="17"
      />
      <g
        transform={
          'translate(' +
          (sx - 4 * yaw) +
          ' ' +
          (y - 65) +
          ') rotate(' +
          15 * yaw +
          ') scale(' +
          (1 - 0.3 * Math.abs(yaw)) +
          ' 1)'
        }
      >
        <use href="#receptor" transform="scale(.67)" />
      </g>
      {/* Use only the padded horizontal grip from the cabinet photograph. */}
      <svg x="90" y="160" width="220" height="28" viewBox="301 416 196 41" preserveAspectRatio="none">
        <clipPath id="grip">
          <path d="M302 451Q317 418 402 417Q474 416 495 442L483 456Q410 446 306 462Z" />
        </clipPath>
        <image href="./cabinet.png" width="1280" height="1024" clipPath="url(#grip)" />
      </svg>
      {limbs.map(({ arm, f, s, ox, oy }) => (
        <g key={f}>
          <path d={arm} fill="none" stroke="#1b1b38" strokeWidth="20" />
          <path d={arm} fill="none" stroke="#dfdef6" strokeWidth="14" />
          <circle cx={ox} cy={oy} r="13" fill="#51498c" />
          <circle cx={200 + s * 82} cy="173" r="10" fill="#dddff5" stroke="#17182e" strokeWidth="3" />
        </g>
      ))}
    </svg>
  )
}

export function Stage({
  rows,
  time,
  beat,
  fun,
}: {
  rows: Row[]
  time: number
  beat: number
  fun?: boolean
}) {
  const [view, setBar] = useState(false)
  const bar = view && !fun
  const poses = frame(rows, time, beat)
  const i = current(rows, time)
  const cue = rows[i]?.mines
    ? 'Mine · Avoid ' + rows[i].mines!.map((l) => dirs[l]).join(' + ')
    : rows[i]?.spin != null
      ? 'Spin · ' + (rows[i].spin! < 0 ? '↶' : '↷') + Math.abs(rows[i].spin!) + '°'
      : rows[i]?.shock
        ? 'Shock · Center both feet'
        : rows[i]?.tags.includes('Freeze-switch')
          ? 'Freeze-switch · Change feet'
          : rows[i]?.tags.includes('Bracket')
            ? 'Bracket · Press both panels'
            : rows[i]?.tags.includes('Ghost step')
              ? 'Ghost step'
              : ''
  const showCue = cue && time - rows[i].time < 0.35
  return (
    <section className="scene">
      <img className="cabinet" src="./cabinet.png" alt="" />
      {fun ? (
        <div className="viewselect">No bar · Pad view</div>
      ) : (
        <div className="viewselect">
          {bar ? <PersonStanding size={16} /> : <Grid2X2 size={15} />} {bar ? 'Bar view' : 'Pad view'}{' '}
          <ChevronDown size={14} />
          <select
            aria-label="Player view"
            value={bar ? 'Bar view' : 'Pad view'}
            onChange={(e) => setBar(e.target.value === 'Bar view')}
          >
            <option>Pad view</option>
            <option>Bar view</option>
          </select>
        </div>
      )}
      {bar ? (
        <BarPlayer poses={poses} />
      ) : (
        <svg className="pad" viewBox="-10 -10 320 324" aria-label="Pad with left and right feet">
          <Platform />
          <Lights poses={poses} />
          {feetOrder.map((f, i) => (
            <Shoe key={f} foot={f} p={poses[i]} />
          ))}
        </svg>
      )}
      {showCue && <div className={'motioncue ' + (cue === 'Ghost step' ? 'purple' : '')}>{cue}</div>}
      <div className="feetlegend">
        {feetOrder.map((f) => (
          <span key={f}>
            <b style={{ background: feet[f] }}>{f}</b> {f === 'L' ? 'Left' : 'Right'} foot
          </span>
        ))}
      </div>
    </section>
  )
}

// A 96 px lane in the 720 px reference corresponds to 64 units in a 480-unit field.
// The target line sits 125 px from the leading edge. Mirror it for downscroll.
const fieldWidth = 300
const fieldHeight = 480
const receptorInset = 83

export function Highway({
  c,
  rows,
  time,
  beat,
  reverse,
  labels = true,
  zoom = 1,
  onSeek,
}: {
  c: Chart
  rows: Row[]
  time: number
  beat: number
  reverse: boolean
  labels?: boolean
  zoom?: number
  onSeek?: (b: number) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const [height, setHeight] = useState(fieldHeight)
  useLayoutEffect(() => {
    // Use any extra height in portrait fullscreen to show more of the chart.
    const observer = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width > 0) {
        setHeight(Math.max(fieldHeight, (fieldWidth * contentRect.height) / contentRect.width))
      }
    })
    observer.observe(svg.current!)
    return () => observer.disconnect()
  }, [])
  const y0 = reverse ? height - receptorInset : receptorInset,
    spacing = 64 * zoom,
    sign = reverse ? -1 : 1
  const lookAhead = (height - receptorInset + 42) / spacing
  const pos = (b: number) => y0 + sign * (b - beat) * spacing
  const mid = current(rows, time)
  const laneX = (i: number) => 144 + i * 64
  const shown = rows.filter(
    (r) =>
      r.beat < beat + lookAhead &&
      (((r.shock || r.mines) && r.beat >= beat - 0.12) ||
        r.hits.some((n) => (n.end ?? n.beat) >= beat - 0.12)),
  )
  return (
    <section className="highway">
      <svg
        ref={svg}
        viewBox={`90 0 ${fieldWidth} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        aria-label={reverse ? 'Downscroll chart' : 'Upscroll chart'}
      >
        <defs>
          <pattern id="freeze" width="38" height="15" patternUnits="userSpaceOnUse">
            <rect width="38" height="15" fill="#389b7e" />
            <path d="M1 13 19 3 37 13" fill="none" stroke="#b5f484" strokeWidth="4" />
          </pattern>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M${112 + i * 64} 0v${height}`} stroke="#1d1e28" strokeWidth="1" />
        ))}
        {Array.from({ length: Math.ceil(lookAhead) + 2 }, (_, i) => Math.floor(beat) + i).map((b) => (
          <g key={b} transform={'translate(0 ' + pos(b) + ')'}>
            <line
              x1="112"
              x2="368"
              stroke={b % 4 ? '#292b39' : '#54546c'}
              strokeWidth={b % 4 ? 1 : 1.7}
            />
            {b % 4 === 0 && pos(b) > 8 && pos(b) < height - 8 && (
              <text x="109" y="4" fontWeight="600" fontSize="10" textAnchor="end" fill="#adaec3">
                {c.first + b / 4}
              </text>
            )}
          </g>
        ))}
        {shown.flatMap((r) =>
          r.hits.map((n) =>
            !n.cue && n.end && n.end > beat ? (
              <rect
                key={n.beat + ':' + n.lane}
                x={laneX(n.lane) - 19}
                y={Math.min(pos(Math.max(beat, n.beat)), pos(n.end))}
                width="38"
                rx="10"
                height={(n.end - Math.max(beat, n.beat)) * spacing}
                fill="url(#freeze)"
                stroke="#9eed94"
                strokeWidth="2"
              />
            ) : null,
          ),
        )}
        {angles.map((angle, i) => {
          const active =
            mid >= 0 && time - rows[mid].time < 0.095 && rows[mid].hits.some((h) => h.lane === i)
          return (
            <g key={i} transform={'translate(' + laneX(i) + ' ' + y0 + ') rotate(' + angle + ')'}>
              <use
                href={active ? '#receptor' : '#receptorDim'}
                style={{ filter: active ? 'brightness(1.45)' : 'none' }}
              />
            </g>
          )
        })}
        {shown
          .slice()
          .reverse()
          .map((r) => (
            <g
              key={r.beat}
              onClick={() => onSeek?.(r.beat)}
              style={{ cursor: onSeek ? 'pointer' : 'default' }}
            >
              {r.beat >= beat - 0.12 &&
                r.mines?.map((l) => (
                  <MineMark
                    key={'m' + l}
                    lane={l}
                    x={laneX(l)}
                    y={pos(r.beat)}
                    size={Math.min(48, spacing)}
                  />
                ))}
              {r.shock && (
                <g transform={'translate(240 ' + pos(r.beat) + ')'}>
                  <ShockStrip width={258} />
                </g>
              )}
              {r.hits
                .filter(
                  (n) =>
                    n.beat >= beat - 0.12 ||
                    (n.end &&
                      (n.release ?? n.end) > beat &&
                      !shown.some(
                        (t) =>
                          t.beat > n.beat &&
                          t.beat <= beat &&
                          t.hits.some((h) => h.lane === n.lane && h.cue === 'transfer'),
                      )),
                )
                .map((n) => (
                  <g
                    key={n.lane}
                    transform={'translate(' + laneX(n.lane) + ' ' + pos(Math.max(n.beat, beat)) + ')'}
                  >
                    <NoteMark
                      lane={n.lane}
                      beat={n.beat}
                      cue={n.cue}
                      size={Math.min(n.cue ? 44 : 60, Math.max(10, spacing * 1.03))}
                      foot={labels ? n.foot : undefined}
                    />
                    {n.end && n.end - n.beat <= 0.1 && (
                      <path d="M-15 27H15L0 35Z" fill="#7fffad" stroke="#183f34" strokeWidth="2" />
                    )}
                    {n.cue && (
                      <text
                        x="0"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="800"
                        y="-26"
                        fill={n.cue === 'ghost' ? '#dfbaff' : '#94ffcf'}
                        stroke="#101121"
                        strokeWidth="3"
                        paintOrder="stroke"
                      >
                        {n.cue === 'ghost' ? 'Ghost step' : 'Freeze-switch'}
                      </text>
                    )}
                  </g>
                ))}
            </g>
          ))}
      </svg>
    </section>
  )
}
