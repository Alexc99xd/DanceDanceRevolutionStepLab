import { NoteMark } from './Notes'
import { type Note, defaultThreshold } from './chart'
import { scoobyLimit } from './solver'

type Pair = { first: Note; second: Note; rate: number }

// Show the actual elapsed time in the same scale as the configured eighth note.
// In settings, compare the eighth note to the full beat a player gets after a rest.
export function ThresholdGuide({
  threshold = defaultThreshold,
  reverse = false,
  pair,
  settings = false,
  scooby = false,
}: {
  reverse?: boolean
  threshold?: number
  pair?: Pair
  settings?: boolean
  scooby?: boolean
}) {
  const limit = 30000 / threshold
  const gap = pair ? 30000 / pair.rate : limit * 2
  const scale = 80 / Math.max(limit, gap)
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
        viewBox="0 0 300 164"
        aria-label={lines.map((line) => line.label + ' ' + Math.round(line.ms) + ' ms').join(', ')}
      >
        {lines.map(({ label, first, second, ms }, i) => {
          const start = reverse ? 118 : 38
          const end = start + (reverse ? -1 : 1) * ms * scale
          return (
            <g key={label} transform={'translate(' + (i * 152 + 2) + ' 0)'}>
              <text x="72" y="13" textAnchor="middle" fontSize="12" fill="#d9daeb">
                {label}
              </text>
              <rect x="6" width="132" y="20" height="116" rx="5" fill="#090a11" stroke="#333344" />
              {[1, 2, 3].map((k) => (
                <path key={k} stroke="#202230" d={'M' + (6 + 33 * k) + ' 21v114'} />
              ))}
              {[start, end].map((y, k) => (
                <g key={k} transform={'translate(0 ' + y + ')'}>
                  <path
                    d="M7 0H137"
                    stroke={k ? '#575a70' : '#9598aa'}
                    strokeDasharray={k ? '3 3' : undefined}
                  />
                  <g transform={'translate(' + (22.5 + 33 * (k ? second : first).lane) + ' 0)'}>
                    <NoteMark
                      lane={(k ? second : first).lane}
                      beat={(k ? second : first).beat}
                      size={29}
                    />
                  </g>
                </g>
              ))}
              <text x="72" y="154" textAnchor="middle" fontSize="13" fontWeight="700" fill="#d6c5ff">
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
            ? 'Raise the threshold if you can double step faster. Lower it to favor alternating sooner. Scoobies break even at ' +
              scoobyLimit(threshold) +
              ' BPM.'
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
