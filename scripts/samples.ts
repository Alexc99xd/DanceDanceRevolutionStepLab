import { PNG } from 'pngjs'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseImage } from '../src/reader'
import { countRows, quant } from '../src/chart'
const path = process.argv[2] || join(process.env.USERPROFILE ?? '.', 'Desktop', 'ddr')
const examples: Record<string, string[]> = {
  '5657': ['smooooch・∀・', 'kors k'],
  '5658': ['3y3s', ''],
  '5659': ['Lachryma《Re:Queen’M》', 'かねこちはる'],
  '5660': ['SILVER☆DREAM', 'jun'],
  '5661': ['Pluto Relinquish', '2MB'],
  '5662': ['ナイト・オブ・ナイツ (Night of Knights)', ''],
  '5663': ['Air Heroes', ''],
  '5664': ["Yuni's Nocturnal Days", 'かめりあ'],
  '5665': ['Cosy Catastrophe', 'SYUNN'],
  para: ['PARANOiA Revolution', 'CLIMAX of MAXX 360'],
  ranbu: ['月光乱舞 (Gekkou Ranbu)', 'P*Light'],
  '5653': ['Horatio', 'OR-IF-IS'],
  '5655': ['Butterfly Twist', 'Yooh'],
  '5650': ['AFRONOVA', 'RE-VENGE'],
  '5647': ['SUNKiSS ♥ DROP', 'jun with Alison'],
  '5652': ['Boss Rush', 'USAO'],
  '5651': ['Healing-D-Vision', 'DE-STRAD'],
  '5648': ['幸せのマ法は解けなイ.', ''],
  '5649': ['Scarlet Police', ''],
  '5646': ['海神 (Wadatsumi)', '兎々'],
}
const samples = []
for (const file of readdirSync(path).filter((f) => /^(IMG_\d+|\w+-4-x[\w-]+)\.png$/.test(f))) {
  const c = parseImage(PNG.sync.read(readFileSync(join(path, file))), file)
  const holds = c.notes.filter((n) => n.end)
  console.log(
    file.slice(0, 9),
    c.first,
    c.level,
    c.bpm,
    JSON.stringify(c.events),
    c.notes.length,
    countRows(c.notes),
    'shocks',
    c.notes.filter((n) => n.lane === 4).length,
    'holds',
    holds.length,
    'max',
    c.notes.at(-1)?.beat,
    'quants',
    [0, 1, 2, 3].map((i) => c.notes.filter((n) => quant(n.beat) === i).length),
  )
  if (process.env.VERBOSE)
    console.log(
      holds.map((n) => [n.lane, n.beat, n.end]),
      c.notes.slice(0, 8),
    )
  const id = file.startsWith('606b') ? 'para' : file.startsWith('8D0O') ? 'ranbu' : file.slice(4, 8)
  if (examples[id]) {
    const [title, artist] = examples[id]
    // In the supplied Wadatsumi execution clip, the red stop lines
    // correspond to approximately three beats and one beat of stillness.
    if (id === '5646') {
      c.events = [
        { beat: 32, stop: 1.132 },
        { beat: 281, stop: 0.377 },
      ]
      c.warnings = [
        'The two sample stops are estimated from the execution video. Check their lengths before practicing.',
      ]
    }
    // Fill timing values not printed on the PNG from the corresponding
    // 3icecream charts, rebased to the first displayed measure.
    if (id === 'para' || id === 'ranbu') {
      c.bpm = id === 'para' ? 360 : 186
      c.level = id === 'para' ? 'Challenge 19' : 'Challenge 18'
      c.events =
        id === 'para'
          ? [
              { beat: 264, bpm: 180 },
              { beat: 328, bpm: 360 },
              { beat: 390, stop: 0.167 },
            ]
          : []
      c.warnings = []
    }
    if (id === '5657') {
      c.warnings = []
      c.events = [173.077, 173.077, 180, 177.023]
        .map((bpm, i) => ({ beat: 220 + i * 0.5, bpm, stop: i === 3 ? 0.173 : 0.167 }))
        .flatMap(({ beat, bpm, stop }) => [
          { beat, bpm },
          { beat, stop },
        ])
    }
    if (id === '5660') {
      c.warnings = []
      c.events = c.events.map((e) => (e.stop === 0 ? { beat: e.beat, stop: 1.247 } : e))
    }
    if (id === '5665') c.bpm = 90
    samples.push({ ...c, title, artist, id })
  }
}
// Singles Challenge, matching the supplied 3icecream export.
const bi: string[][] = JSON.parse(readFileSync('scripts/bi.json', 'utf8'))
function singles(bars: string[][]) {
  const notes: import('../src/chart').Note[] = []
  bars.forEach((bar, m) =>
    bar.forEach((line, i) => {
      const beat = m * 4 + (4 * i) / bar.length
      Array.from(line).forEach((ch, lane) => {
        if (ch === '1' || ch === '2') notes.push({ beat, lane })
        if (ch === '3') notes.filter((n) => n.lane === lane).at(-1)!.end = beat
      })
    }),
  )
  return notes
}
samples.push({
  id: 'bi',
  title: 'び (Bi)',
  artist: '立秋 feat.ちょこ',
  level: 'Challenge 18',
  first: 1,
  bpm: 169,
  source: '3icecream',
  notes: singles(bi),
  events: [],
})
// ENDYMION CSP starts in M3 in the supplied chart. The source BPM
// timestamps include the three empty measures before it.
const endymion: { measures: string[][]; bpms: [number, number][] } = JSON.parse(
  readFileSync('scripts/endymion.json', 'utf8'),
)
const first = 3
samples.push({
  id: 'endymion',
  title: 'ENDYMION',
  artist: 'fallen shepherd ft. RabbiTon Strings',
  level: 'Challenge 19',
  first,
  bpm: endymion.bpms[0][1],
  source: '3icecream',
  notes: singles(endymion.measures),
  events: endymion.bpms.slice(1).map(([beat, bpm]) => ({ beat: beat - first * 4, bpm })),
})
writeFileSync('src/samples.json', JSON.stringify(samples.sort((a, b) => a.id.localeCompare(b.id))))
