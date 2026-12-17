import { useState } from 'react'
import {
  Options,
  strategies,
  thresholdFor,
  scoobieFor,
  defaultSideSwitch,
  defaultVerticalSwitch,
  usesSwitchThresholds,
  dirs,
  feet,
} from './chart'
import { solve } from './solver'
import { ArrowIcon } from './Notes'

const examples = {
  Crossunder: [3, 2, 0, 2, 3],
  Crossover: [0, 1, 3, 1, 0],
  'Repeated Left': [0, 0],
  'Repeated Up': [2, 2],
  Scoobie: [0, 1, 3, 0, 2, 3],
}
export function Algorithm({ opts, settings }: { opts: Options; settings: () => void }) {
  const [example, choose] = useState<keyof typeof examples>('Crossunder')
  const [bpm, speed] = useState(160)
  const sample = {
    id: 'test',
    title: example,
    artist: '',
    source: 'Example',
    level: '',
    first: 1,
    bpm,
    events: [],
    notes: examples[example].map((lane, i) => ({ beat: i / 2, lane })),
  }
  return (
    <section className="algorithm">
      <div className="card">
        <h2>How StepLab picks a foot</h2>
        <p>
          StepLab tries both feet for each arrow. It keeps the cheapest way to reach each stance, then
          traces back from the best finish. That’s why a jump three steps ahead can change which foot
          starts a run.
        </p>
        <p>
          Try Right → Up → Left. Starting R, L, R sends the right foot behind the left for a crossunder.
          R, L, L avoids that turn by moving the left foot twice. Raise the tempo and compare the routes
          below.
        </p>
        <div className="line">
          <label>
            Pattern
            <select value={example} onChange={(e) => choose(e.target.value as keyof typeof examples)}>
              {Object.keys(examples).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Eighth notes · {bpm} BPM · {Math.round(30000 / bpm)} ms apart
            <input
              type="range"
              min="60"
              max="450"
              step="5"
              value={bpm}
              onChange={(e) => speed(+e.target.value)}
            />
          </label>
        </div>
        <p>These examples use your saved settings. Changing the test tempo leaves your song alone.</p>
        {strategies.map((strategy, i) => {
          const options = { ...opts, strategy, ghosts: false }
          const rows = solve(sample, options)
          return (
            <div key={strategy} className="routeExample">
              <div>
                <strong>{strategy}</strong> · {thresholdFor(options)} / {scoobieFor(options)} BPM
                <p>
                  {
                    [
                      'Favors alternating through turns even when a slower double step is possible.',
                      'Weighs turns against the time available to double step.',
                      'Avoids complex turns and switches when the same foot can keep up.',
                      'Penalizes travel and jumps. Enable brackets to let one foot cover adjacent panels.',
                      'Tries more switches and hold transfers. Check unusual results before practicing.',
                    ][i]
                  }
                </p>
              </div>
              <div className="line">
                {rows.map((r) => {
                  const h = r.hits[0]
                  return (
                    <b
                      key={r.beat}
                      style={{ color: feet[h.foot] }}
                      title={dirs[h.lane] + ' · ' + r.tags.join(', ')}
                    >
                      <ArrowIcon lane={h.lane} beat={r.beat} size={26} />
                      {h.foot}
                    </b>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <div className="card">
        <h2>Reading the sliders</h2>
        <h3>Double step · {thresholdFor(opts)} BPM</h3>
        <p>
          The first number beside each playstyle is its double step threshold. Above it, moving the same
          foot twice gets a large penalty. Raise it to allow faster doubles or lower it to favor
          alternating sooner. The spacing matters. Sixteenths at 90 BPM arrive as fast as eighths at 180
          BPM.
        </p>
        <h3>Scoobie · {scoobieFor(opts)} BPM</h3>
        <p>
          The second number applies to runs that would put both feet on opposite sides. Unlock it and
          raise it above the first number to allow more double steps through those runs.
        </p>
        <h3>Footswitches</h3>
        <p>
          On two Left arrows, L then L is a jack. L then R is a switch. Lower the side threshold to
          switch sooner on Left or Right. The vertical threshold works on repeated Up or Down taps. Long
          runs and holds can change the choice.
        </p>
        <p>
          {usesSwitchThresholds(opts.strategy)
            ? 'Your side threshold is ' +
              (opts.sideSwitch ?? defaultSideSwitch) +
              ' BPM and your vertical threshold is ' +
              (opts.verticalSwitch ?? defaultVerticalSwitch) +
              ' BPM.'
            : 'Your current playstyle handles switches automatically.'}{' '}
          Least technical and Preserve stamina ignore both sliders.
        </p>
        <h3>What takes priority?</h3>
        <p>
          Manual foot assignments constrain the route. A hold keeps its foot occupied until release or a
          transfer. If a Right hold ends exactly on a Left tap, the planner favors tapping Left again
          over crossing the entire pad instantly. Up / Down jump preferences guide the choice when both
          landings are possible.
        </p>
        <p>
          Measure overrides in Chart editor take priority over the global playstyle. The Scoring tab
          breaks down speed, movement, technical difficulty and stamina for the resulting route.
        </p>
        <button onClick={settings}>Adjust footwork</button>
      </div>
    </section>
  )
}
