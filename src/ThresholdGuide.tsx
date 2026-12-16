import { NoteMark } from './Notes'
import { type Note, defaultThreshold } from './chart'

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
  const example = settings && scooby
  const run = [left, down, { lane: 3, beat: 1 }, { lane: 0, beat: 1.5 }]
  const lines = example
    ? [
        { label: 'Scoobie', notes: run, route: 'LRLR', ms: limit },
        { label: 'Double step', notes: run, route: 'LRRL', ms: limit },
      ]
    : settings
      ? [
          { label: 'Crossover', notes: [left, down, { lane: 3, beat: 1 }], route: 'LRL', ms: limit },
          { label: 'Double step', notes: [left, down, { lane: 3, beat: 1 }], route: 'LLR', ms: limit },
          { label: 'Full beat', notes: [left, { lane: 1, beat: 1 }], route: 'LL', ms: gap },
        ]
      : [
          { label: 'Threshold', notes: [left, down], route: '', ms: limit },
          {
            label: pair ? 'Step pair' : 'Full beat',
            notes: [pair?.first ?? left, pair?.second ?? { lane: 1, beat: 1 }],
            route: '',
            ms: gap,
          },
        ]

  return (
    <figure className={example ? 'thresholdGuide scoobieExample' : 'thresholdGuide'}>
      <svg
        role="img"
        viewBox={example ? '0 0 300 204' : settings ? '0 0 454 164' : '0 0 300 164'}
        aria-label={lines
          .map((line) => line.label + ' ' + line.route + ' ' + Math.round(line.ms) + ' ms')
          .join(', ')}
      >
        {lines.map(({ label, notes, route, ms }, i) => {
          const height = example ? 156 : 116
          const start = reverse ? height + 2 : 38
          const step = (reverse ? -1 : 1) * ms * scale
          return (
            <g key={label} transform={'translate(' + (i * 152 + 2) + ' 0)'}>
              <text x="72" y="13" textAnchor="middle" fontSize="12" fill="#d9daeb">
                {label}
              </text>
              <rect x="6" width="132" y="20" height={height} rx="5" fill="#090a11" stroke="#333344" />
              {[1, 2, 3].map((k) => (
                <path key={k} stroke="#202230" d={'M' + (6 + 33 * k) + ' 21v' + (height - 2)} />
              ))}
              {notes.map((note, k) => (
                <g key={k} transform={'translate(0 ' + (start + k * step) + ')'}>
                  <path
                    d="M7 0H137"
                    stroke={k ? '#575a70' : '#9598aa'}
                    strokeDasharray={k ? '3 3' : undefined}
                  />
                  <g transform={'translate(' + ((settings ? 20 : 22.5) + 33 * note.lane) + ' 0)'}>
                    <NoteMark lane={note.lane} beat={note.beat} size={settings ? 27 : 29} />
                    {route && (
                      <g transform="translate(11 8)">
                        <circle r="8" fill={route[k] === 'L' ? '#39e6ed' : '#ff6caf'} stroke="#090a11" />
                        <text y="4" fontWeight="900" fontSize="11" fill="#090a11" textAnchor="middle">
                          {route[k]}
                        </text>
                      </g>
                    )}
                  </g>
                </g>
              ))}
              <text
                x="72"
                y={height + 38}
                textAnchor="middle"
                fontSize="13"
                fontWeight="700"
                fill="#d6c5ff"
              >
                {Math.round(ms)} ms
              </text>
            </g>
          )
        })}
      </svg>
      <figcaption>
        {example ? (
          <>
            <strong>At {threshold} BPM, would you double step or do the Scoobie?</strong>
            <span>
              Read {reverse ? 'bottom to top' : 'top to bottom'}. Each step is {Math.round(limit)} ms
              apart. For the Scoobie, alternate feet and turn so your right foot can reach Left while
              your left foot stays on Right.
            </span>
            <span>
              To skip the turn, use your right foot on Down and Right. Above {threshold} BPM, the guide
              favors alternating. Below it, a double step costs less.
            </span>
          </>
        ) : settings ? (
          <>
            <strong>At {threshold} BPM, would you double step or cross over?</strong>
            <span>
              Read {reverse ? 'bottom to top' : 'top to bottom'}. Each red-to-blue gap is{' '}
              {Math.round(limit)} ms. At your threshold the two moves tie.
            </span>
            <span>
              For a continuing run, I’d cross over. Step Left with L, Down with R, then cross L in front
              of R to hit Right.
            </span>
            <span>
              For a double step, use L on Left and Down, then R on Right. A full beat gives you{' '}
              {Math.round(gap)} ms to move the same foot.
            </span>
            <span>Raise the slider to double step at faster speeds. Lower it to alternate sooner.</span>
          </>
        ) : (
          <>
            <strong>
              {scooby ? 'Scoobie' : 'Double step'} threshold · {threshold} BPM
            </strong>
            <span>
              A double step uses the same foot twice. At {threshold} BPM, a red-to-blue pair gives you{' '}
              {Math.round(limit)} ms. That’s where a double step and a {scooby ? 'scoobie' : 'crossover'}{' '}
              score equally.
            </span>
            <span>
              {pair && pair.rate > threshold
                ? 'This pair gives you less time. Alternating feet is easier.'
                : pair && pair.rate === threshold
                  ? 'This pair matches your threshold.'
                  : 'A longer gap gives the same foot more time to move.'}
            </span>
          </>
        )}
      </figcaption>
    </figure>
  )
}
