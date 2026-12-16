import { type Chart, type Note, type Timing, snap } from './chart'

type Fields = Map<string, string>

function timing(fields: Fields) {
  if (['WARPS', 'DELAYS', 'FAKES'].some((k) => fields.get(k)))
    throw Error('Warps, delays and fake timing regions are unsupported.')
  const offset = Number(fields.get('OFFSET') || 0)
  if (!Number.isFinite(offset) || Math.abs(offset) > 9999) throw Error('Invalid music offset.')
  const events: Timing[] = []
  let bpm = 0
  for (const key of ['BPMS', 'STOPS', 'FREEZES']) {
    for (const pair of (fields.get(key) || '').split(',').filter((s) => s.trim())) {
      const [beat, value] = pair.split('=').map(Number)
      if (
        !(beat >= 0 && beat <= 9999 && value >= 0 && value <= 9999) ||
        (key === 'BPMS' && value < 0.01)
      )
        throw Error('Unsupported ' + key + ' timing. Use positive BPMs and nonnegative stops.')
      if (key === 'BPMS' && beat === 0) bpm = value
      else if (value) events.push(key === 'BPMS' ? { beat, bpm: value } : { beat, stop: value })
    }
  }
  if (!bpm) throw Error('Missing starting BPM at beat zero.')
  if (events.length > 500) throw Error('This chart exceeds 500 timing events.')
  events.sort((a, b) => a.beat - b.beat)

  return { bpm, events, offset }
}

// SSC starts a separate metadata block for each difficulty. SM packs the
// chart fields and its grid into a single NOTES tag.
export function parseSM(text: string, filename = 'Untitled.sm') {
  const song: Fields = new Map()
  let block: Fields | undefined
  const singles: { parts: string[]; block?: Fields }[] = []
  let skipped = 0
  const clean = text.replace(/^\uFEFF/, '').replace(/\/\/[^\r\n]*/g, '')
  for (const match of clean.matchAll(/#([\w]+)\s*:((?:\\[\s\S]|[^;\\])*);/g)) {
    const key = match[1].toUpperCase()
    const value = match[2].trim()
    if (key === 'NOTEDATA') {
      block = new Map()
      continue
    }
    if (key === 'NOTES' || key === 'NOTES2') {
      const parts = block
        ? ['STEPSTYPE', 'DESCRIPTION', 'DIFFICULTY', 'METER', 'RADARVALUES']
            .map((k) => block!.get(k) || '')
            .concat(value)
        : value.split(/(?<!\\):/).map((v) => v.trim())
      if (parts[0].toLowerCase() === 'dance-single') singles.push({ parts, block })
      else skipped++
    } else (block ?? song).set(key, value.replace(/\\([:;\\])/g, '$1'))
  }
  if (!singles.length) throw Error('No dance-single chart found. StepLab supports four-panel Singles.')
  const title =
    song.get('TITLE') || song.get('TITLETRANSLIT') || filename.replace(/\.(sm|ssc|scc)$/i, '')
  const artist = song.get('ARTIST') || song.get('ARTISTTRANSLIT') || ''
  return {
    title,
    skipped,
    choices: singles.map(({ parts: [, author, difficulty, meter, , data], block }, index) => {
      const fields = new Map([...song, ...(block ?? [])])
      const media = {
        music: fields.get('MUSIC'),
        jacket: fields.get('JACKET'),
        banner: fields.get('BANNER'),
        background: fields.get('BACKGROUND'),
      }
      const level = [difficulty, meter].filter(Boolean).join(' ') || 'Edit'
      return {
        media,
        label: [level, author].filter(Boolean).join(' · '),
        read(): Chart {
          const { events, bpm, offset } = timing(fields)
          const notes: Note[] = []
          const mines: NonNullable<Chart['mines']> = []
          const holds = new Map<number, Note>()
          const warnings = new Set<string>()
          if (
            fields
              .get('TIMESIGNATURES')
              ?.split(',')
              .some((t) => t.trim() && !/=4=4$/.test(t.trim()))
          )
            warnings.add(
              'Time signature changes are shown on the four-beat simfile grid. Note timing is preserved.',
            )
          if (!data) throw Error('Missing note data.')
          for (const [m, measure] of data.split(',').entries()) {
            const rows = measure.trim().split(/\s+/)
            if (!measure.trim()) continue
            if (rows.length > 192 || m >= 2500) throw Error('Chart exceeds the supported beat grid.')
            for (const [j, row] of rows.entries()) {
              const beat = snap(4 * m + (4 * j) / rows.length)
              if (!/^[01234MFK]{4}$/i.test(row))
                throw Error(
                  'Unsupported Singles row at measure ' +
                    (m + 1) +
                    '. Use taps, holds, rolls and mines.',
                )
              for (const [lane, code] of [...row.toUpperCase()].entries()) {
                if ('0FK'.includes(code)) continue
                const hold = holds.get(lane)
                if (code === '3') {
                  if (!hold) throw Error('Unmatched hold end at measure ' + (m + 1))
                  if (beat - hold.beat > 512) throw Error('Hold exceeds 512 beats.')
                  hold.end = beat
                  holds.delete(lane)
                } else if (hold)
                  throw Error('Overlapping note or mine inside a hold at measure ' + (m + 1))
                else if (code === 'M') mines.push({ beat, lane })
                else {
                  const note = { beat, lane }
                  notes.push(note)
                  if (code !== '1') holds.set(lane, note)
                  if (code === '4')
                    warnings.add('Rolls appear as holds. Tap repeatedly on the roll panel.')
                }
              }
              if (holds.size + [...row].filter((v) => v === '1').length > 2)
                warnings.add(
                  'Some rows require three or four panels. The planner allows required brackets. Review flagged steps.',
                )
              if (notes.length + mines.length > 6000) throw Error('Chart exceeds 6,000 notes and mines.')
            }
          }
          if (holds.size || !notes.length)
            throw Error('This chart has an unfinished hold or no playable notes.')
          return {
            id: 'local-sm-' + Date.now() + '-' + index,
            title,
            artist,
            level,
            bpm,
            offset,
            events,
            first: 1,
            notes,
            mines,
            source: block ? 'StepMania .ssc' : 'StepMania .sm',
            warnings: [...warnings],
          }
        },
      }
    }),
  }
}
