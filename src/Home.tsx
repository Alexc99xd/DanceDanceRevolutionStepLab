import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, BookOpen, Footprints, SlidersHorizontal } from 'lucide-react'
import { Stage } from './Stage'
import { defaultOptions, type Chart } from './chart'
import { solve } from './solver'

const example: Chart = {
  id: 'home-demo', title: 'Example pattern', artist: '', level: '', source: 'Example',
  bpm: 200, first: 1, events: [],
  notes: [...'LDRLURLLDRR'].map((direction, i) => ({
    lane: 'LDUR'.indexOf(direction), beat: i / 2,
    ...(i >= 6 ? { foot: (i === 9 ? 'R' : 'L') as 'L' | 'R' } : {}),
  })),
}
export function Home({ practice }: { practice: () => void }) {
  const rows = useMemo(() => solve(example, defaultOptions), [])
  const [time, setTime] = useState(0)
  useEffect(() => {
    let frame = 0, start = performance.now()
    const tick = (now: number) => { setTime((((now - start) / 1000) * 0.65) % 2.1); frame = requestAnimationFrame(tick) }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
  return <div className="homePage">
    <section className="homeHero">
      <div><span className="homeEyebrow">DDR FOOTWORK & CHART PRACTICE</span>
        <h1>Learn the steps. Find your flow.</h1>
        <p>StepLab is a Dance Dance Revolution practice tool for exploring Singles charts, understanding footwork, and practicing tricky patterns at your own pace.</p>
        <button className="primary homeAction" onClick={practice}>Go to practice <ArrowRight /></button>
        <p className="homeHint">Choose a song, follow the feet, and loop the parts you want to learn.</p>
      </div>
      <div className="homeDemo"><div className="homeDemoTitle"><strong>See the footwork</strong><span>Crossover · Crossunder · Scoobie · Foot switch</span></div>
        <Stage rows={rows} time={time} beat={time * example.bpm / 60} initialBar />
      </div>
    </section>
    <section className="homeGuide"><div><span className="homeEyebrow">GETTING STARTED</span><h2>How to use StepLab</h2><p>Start with a chart, then explore a route that works for you.</p></div>
      <div className="homeCards">
        <article><BookOpen /><h3>Choose a song</h3><p>In practice, select the song title to browse the library. Search by title or artist, filter by folder, difficulty or level, and choose a chart.</p></article>
        <article><Footprints /><h3>Read the chart</h3><p>Arrows show which panel to hit. Cyan L means left foot and pink R means right foot. Long bars are holds. The pad and bar views show the suggested foot positions.</p></article>
        <article><SlidersHorizontal /><h3>Make it yours</h3><p>Open Footwork settings to choose a playstyle and adjust techniques. Change playback speed, scroll direction, or loop a measure to practice a difficult section.</p></article>
      </div>
    </section>
    <section className="homeMore"><h2>Explore DDR charts at your own pace</h2><p>Watch suggested routes for crossovers, crossunders, jumps and holds. Use the chart overview to find difficult measures, edit steps, and save patterns to your review deck. Footwork is a guide: adjust it to suit how you play.</p><button onClick={practice}>Go to practice <ArrowRight /></button></section>
  </div>
}
