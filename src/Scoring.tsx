import { defaultThreshold } from './chart'
import { Row, measureScores, staminaWeights, techniqueWeights } from './solver'

export function Scoring({
  rows,
  measure,
  first,
  threshold = defaultThreshold,
  scoobie = threshold,
}: {
  rows: Row[]
  measure: number
  first: number
  threshold?: number
  scoobie?: number
}) {
  const { before, now, weighted, blend } = measureScores(rows, measure - first)
  return (
    <article className="scoring">
      <section className="card">
        <h2>Measure {measure} · How the score adds up</h2>
        <p>
          Each column uses the hardest moment for each rating. The peaks can happen on different steps.
          Ratings are estimates on a scale from 0 to 10.
        </p>
        <table>
          <thead>
            <tr>
              <th>Rating</th>
              <th>Previous</th>
              <th>Current</th>
              <th>Displayed</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(now) as (keyof typeof now)[]).map((key) => (
              <tr key={key}>
                <th>{key}</th>
                <td>{measure === first ? '—' : before[key].toFixed(1)}</td>
                <td>{now[key].toFixed(1)}</td>
                <td>{weighted[key].toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          {blend ? 'Displayed = (2 × current + previous) ÷ 3.' : 'Only the current peak counts here.'}{' '}
          The first measure and a gap of two beats or more start a fresh average. Empty measures score
          zero. Review cards show the peak for their entire range.
        </p>
      </section>
      <div className="scoreGrid">
        <section className="card">
          <h3>Speed</h3>
          <p>
            Quick taps matter even if the foot stays on one panel. A foot that just moved has less time
            to reach its next arrow.
          </p>
          <p>
            Start with 0.31 × steps per second + 0.37 × the faster foot’s travel rate. Use the higher
            score if a jack or 85% of the moving double step rating demands more.
          </p>
          <details>
            <summary>Foot speed and doubles</summary>
            <p>
              Each foot’s rate is (travel + 0.39) ÷ seconds since that foot last acted. The minimum
              intervals are 45 ms per foot and 55 ms per step. Jacks score 3.5 × (steps per second ÷ 6)
              raised to 1.6.
            </p>
            <p>
              Your crossover break-even point is {threshold} BPM in eighth notes. Scoobies use {scoobie}{' '}
              BPM. Divide 30 by the gap in seconds to get the equivalent BPM. Divide that BPM by the
              break-even point to get the speed ratio.
            </p>
            <p>
              Below the threshold, doubles score 5 × ratio raised to 1.48. Above it, multiply the excess
              ratio by 180. Each of the first 40 units adds 0.08 to 5, then each unit adds 0.065. Each
              technique uses its own slider for foot choices, scores and warnings.
            </p>
          </details>
        </section>
        <section className="card">
          <h3>Movement</h3>
          <p>
            Foot travel uses 64% of the distance between panel centers to reflect a compact stance. A
            half turn counts as 1 unit of rotation.
          </p>
          <p>
            A planted foot tapping in place adds no travel. If neither foot moves and your facing stays
            the same, movement is zero. A short step under one panel width counts at 55% when you stay
            within 45° of forward and rotate at most 45° without crossing.
          </p>
          <p>
            Add the current stride to 28% of recent strides, including this one. Each retains 37% of its
            weight after 0.65 seconds. Jumps and shocks use the longer leg path at full weight. Other
            steps use both paths combined.
          </p>
          <p>
            Add rotation × 0.7 for compact steps, × 1 for jumps and shocks, or × 1.5 otherwise. Vertical
            sweeps add 3.7 per sweep. Crossovers, crossunders and scoobies add 1.5 × the speed multiplier
            on single steps.
          </p>
          <p>
            Twists add 3.1 × turn load, or 1.3 × on jumps and shocks. Each change of footing adds
            (degrees turned beyond 45° ÷ 135) × (1 + rotation) to that load. It decays to 37% in 0.56
            seconds.
          </p>
        </section>
        <section className="card">
          <h3>Technical</h3>
          <p>
            Shocks, ordinary jumps and straight double steps add zero. Quick jump sequences, step-jumps
            and changes between turns take more coordination.
          </p>
          <div className="weights">
            {Object.entries(techniqueWeights).map(([name, value]) => (
              <div key={name}>
                {name}
                <b>+{value.toFixed(2)}</b>
              </div>
            ))}
          </div>
          <details>
            <summary>Speed multiplier and combinations</summary>
            <p>
              Multiply the listed weights by 4. Add 1.6 × rotation on non-jumps. Step-to-jump and
              jump-to-step gaps under 350 ms add 1.2. Repeated jumps add up to 1.5 as the gap shrinks
              from 300 to 150 ms. Left and Right switches add 0.45 before the speed multiplier. Foot
              switches add up to 0.6 as the gap shrinks from 250 to 100 ms. Footswitch freezes add up to
              1 more as the next gap falls from 250 to 100 ms.
            </p>
            <p>
              Turns add 12% of movement, up to 2.5 for recent turns, and 0.65 for changing turn type.
              Multiply the sum by 0.6 + steps per second ÷ 12, limited to 0.65–1.8.
            </p>
          </details>
        </section>
        <section className="card">
          <h3>Stamina</h3>
          <p>
            Easy alternating steps contribute little. Harder runs build fatigue over successive measures.
            Two beats of rest clear it. A freeze reduces work by 45%, or just 10% when the free foot
            double steps between panels. Repeated jumps add the listed bonus plus up to 1.2 as the gap
            drops from 300 to 150 ms. Quick transitions between steps and jumps add up to 0.35 more work
            as the gap falls from 350 to 150 ms. Changing bracket corners with the same foot adds work.
            Alternating feet between corners outside a freeze reduces the new work by 40%.
          </p>
          <p>
            Each step adds 0.12 for each speed point above 2 and 0.09 for each movement point above 2,
            plus the work below.
          </p>
          <div className="weights">
            {Object.entries(staminaWeights).map(([name, value]) => (
              <div key={name}>
                {name}
                <b>+{value.toFixed(2)}</b>
              </div>
            ))}
          </div>
          <details>
            <summary>Fatigue and recovery</summary>
            <p>
              Dense drills add up to 1.05 points after comparing burst and stream scores. Count each
              scored row once, applying the freeze discount. Its weight falls to 37% after one second.
              Each weighted row above 3.9 adds 0.42 points, capped at 80% of the remaining gap to 5.9.
              Scores of 5.9 or higher stay unchanged.
            </p>
            <p>
              Use the higher of the burst calculation below and the stream score. Each action after the
              first adds 0.21 × max(0, 1 − 3.5 × gap in seconds) to the stream score, with the same
              freeze discount. Only 37% remains after 5 seconds. This lets long drills build stamina even
              with no travel, while slower streams level off sooner.
            </p>
            <p>
              Turns, quick landings and restarts add to the stream score. This extra work decays to 37%
              in 2.5 seconds. It adds up to 2.5 points or half the remaining distance to 10, whichever is
              smaller.
            </p>
            <p>
              Each movement point above 2 adds 0.023, each jump or shock adds 0.20 and a step-jump
              transition adds up to 0.18 over the same 350–150 ms range. From 9 to 13 steps per second,
              the speed bonus rises from zero to 0.035 per step. It rises to 0.16 instead when the
              previous interval was at least 1.5 times as long and under half a second. Freeze discounts
              apply here too.
            </p>
            <p>
              Short fatigue includes all work. Longer fatigue counts only the part above 0.25 per step.
              Both decay continuously, retaining about 37% after 0.94 seconds and 4 seconds respectively.
            </p>
            <p>
              Burst = 0.395 × short fatigue + 0.10 × speed points above 2. Add 65% of the burst above 5.
              Longer fatigue adds 6% of its value, capped at 25% of the burst or 1.5 points, whichever is
              lower.
            </p>
          </details>
        </section>
      </div>
      <section className="card">
        <h3>Overall effort</h3>
        <p>
          For each step, start with 1 + 51% of speed + 21% of movement + 14% of technical + 19% of
          stamina + the listed technique weights. These coefficients are independent.
        </p>
        <p>
          Moving doubles use their speed curve. Crossovers, crossunders and scoobies all use 5 × (speed
          ratio to the power of 0.7). Sustained turns above the threshold add a bonus. Effort is at least
          the jack score or 78% of stamina plus 16% of speed, whichever is higher.
        </p>
      </section>
    </article>
  )
}
