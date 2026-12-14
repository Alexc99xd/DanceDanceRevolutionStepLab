import { NoteMark } from './Notes'
import type { Note } from './chart'

type Pair = { first: Note; second: Note; rate: number }

// Show the actual elapsed time in the same scale as the configured eighth note.
// In settings, compare the eighth note to the full beat a player gets after a rest.
export function ThresholdGuide({
  threshold = 200,
  pair,
  settings = false,
  scooby = false,
}: {
  threshold?: number
  pair?: Pair
  settings?: boolean
  scooby?: boolean
}) {
  const limit = 30000 / threshold
  const gap = pair ? 30000 / pair.rate : limit * 2
  const scale = 122 / Math.max(limit, gap)
  const left = { lane: 0, beat: 0 }
  const down = { lane: 1, beat: 0.5 }
  const lines = [
    { label: 'Threshold', first: left, second: down, ms: limit },
    {
      label: pair ? 'Step pair' : 'Full beat',
      first: pair?.first ?? left,
      second: pair?.second ?? { lane: 1, beat: 1 },
      ms: gap,
    },
  ]

  return (
    <figure className="thresholdGuide">
      <svg
        role="img"
        viewBox="0 0 300 76"
        aria-label={lines.map((line) => line.label + ' ' + Math.round(line.ms) + ' ms').join(', ')}
      >
        {lines.map(({ label, first, second, ms }, i) => {
          const x = 97 + Math.max(28, ms * scale)
          return (
            <g key={label} transform={'translate(0 ' + (19 + i * 38) + ')'}>
              <text x="0" y="4" fontSize="12" fill="#c5c6da">
                {label}
              </text>
              <line x1="97" x2="219" stroke="#393c50" strokeDasharray="2 4" />
              <line x1="97" x2={x} stroke={i ? '#9aa2bb' : '#b49bff'} strokeWidth="2" />
              <g transform="translate(97 0)">
                <NoteMark lane={first.lane} beat={first.beat} size={25} />
              </g>
              <g transform={'translate(' + x + ' 0)'}>
                <NoteMark lane={second.lane} beat={second.beat} size={25} />
              </g>
              <text
                x="299"
                textAnchor="end"
                y="4"
                fontSize="12"
                fontWeight="700"
                fill={i ? '#f4f4fa' : '#c2acff'}
              >
                {Math.round(ms)} ms
              </text>
            </g>
          )
        })}
      </svg>
      <figcaption>
        {!settings && (
          <strong>
            {scooby ? 'Scoobie' : 'Double step'} threshold · {threshold} BPM
          </strong>
        )}
        <span>
          A double step uses the same foot twice. At {threshold} BPM, a red-to-blue pair gives you{' '}
          {Math.round(limit)} ms. That’s where a double step and a {scooby ? 'scoobie' : 'crossover'}{' '}
          score equally.
        </span>
        <span>
          {settings
            ? 'Raise the threshold if you can double step faster. Lower it to favor alternating sooner. Scoobies use 80% of this speed (' +
              threshold * 0.8 +
              ' BPM) because the shortcut takes repeated moves.'
            : pair && pair.rate > threshold
              ? 'This pair gives you less time. Alternating feet is easier.'
              : pair && pair.rate === threshold
                ? 'This pair matches your threshold.'
                : 'A longer gap gives the same foot more time to move.'}
        </span>
      </figcaption>
    </figure>
  )
}
