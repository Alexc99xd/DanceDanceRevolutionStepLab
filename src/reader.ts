import digits from './digits.json'
import { Chart, Note, sorted, Timing, snap, countRows } from './chart'

type Pixels = { width: number; height: number; data: ArrayLike<number> }
type Test = (x: number, y: number) => boolean
function runs(a: number, b: number, yes: (i: number) => boolean, bridge = 0) {
  const out: number[][] = []
  let s = -1,
    last = -1
  for (let i = a; i < b; i++) {
    if (yes(i)) {
      if (s < 0) s = i
      last = i
    } else if (s >= 0 && i - last > bridge) {
      out.push([s, last + 1])
      s = -1
    }
  }
  if (s >= 0) out.push([s, last + 1])
  return out
}
// Normalize each printed digit to an 8 by 12 mask. The templates are digit
// samples from the supplied exports, independent of song and filename.
function readDigits(x: number, X: number, y: number, Y: number, ink: Test) {
  let result = ''
  for (const [l, r] of runs(x, X, (i) => {
    for (let j = y; j < Y; j++) if (ink(i, j)) return true
    return false
  })) {
    const lines = runs(y, Y, (j) => {
      for (let i = l; i < r; i++) if (ink(i, j)) return true
      return false
    })
    if (!lines.length) continue
    const t = lines[0][0],
      b = lines.at(-1)![1]
    if (b - t < 5 || r - l < 2) continue
    const bits = Array.from({ length: 12 }, (_, j) => {
      let v = 0
      for (let i = 0; i < 8; i++)
        v =
          2 * v +
          Number(
            ink(l + Math.floor(((i + 0.5) * (r - l)) / 8), t + Math.floor(((j + 0.5) * (b - t)) / 12)),
          )
      return v
    })
    let best = 32,
      digit = '?'
    for (const [d, ratio, ref] of digits as [number, number, number[]][]) {
      let score = Math.abs(ratio - (r - l) / (b - t)) * 34
      for (let j = 0; j < 12; j++) for (let k = bits[j] ^ ref[j]; k; k &= k - 1) score++
      if (score < best) {
        best = score
        digit = String(d)
      }
    }
    result += digit
  }
  return Number(result) || 0
}
function nearest(raw: number, color: number) {
  if (color === 0) return Math.round(raw)
  if (color === 1) return Math.round(raw - 0.5) + 0.5
  if (color === 2) return Math.round(raw * 2 - 0.5) / 2 + 0.25
  const green = [6, 8, 16, 18, 30, 32, 40, 42]
  const frac = (raw - Math.floor(raw)) * 48
  // Prefer twelfths, twenty-fourths and thirty-seconds on low-resolution grids.
  const score = (n: number) => Math.abs(n - frac) + (n % 8 === 0 ? 0 : n % 6 === 0 ? 0.4 : 1.7)
  return Math.floor(raw) + green.reduce((a, b) => (score(a) <= score(b) ? a : b)) / 48
}
export function parseImage(img: Pixels, name = 'Chart'): Chart {
  return readGrid(img, name, false)
}
function readGrid(img: Pixels, name: string, scaled: boolean): Chart {
  const { width: w, height: h, data } = img
  const off = (x: number, y: number) => (y * w + x) * 4
  const R = (x: number, y: number) => data[off(x, y)]
  const G = (x: number, y: number) => data[off(x, y) + 1]
  const B = (x: number, y: number) => data[off(x, y) + 2]
  const ice = Math.abs(R(1, 1) - 56) < 8 && Math.abs(G(1, 1) - 72) < 8
  const light = R(0, 0) > 170
  const notes: Note[] = [],
    events: Timing[] = [],
    warnings: string[] = []
  let expected = 0
  let first = 1,
    bpm = 0,
    level = '',
    cols = 1,
    top = 32,
    bottom = h,
    laneWidth = 32,
    pitch = 80,
    span = 0
  function fail(): never {
    throw Error(
      'No four-panel grid found. Try an original full-size Ghoststep or 3icecream PNG with its margins intact.',
    )
  }
  if (ice) {
    const isGrid = (y: number) => {
      for (let x = 0; x < Math.min(w, 192); x++) if (R(x, y) === 30 && G(x, y) === 47) return true
      return false
    }
    top = Array.from({ length: Math.min(256, h) }, (_, i) => i).find(isGrid) ?? 0
    laneWidth = top
    if (top < 12) fail()
    cols = Math.floor(w / (5 * laneWidth))
    if (!cols) fail()
    const left = cols < 4 ? laneWidth : laneWidth / 2
    bottom = top
    while (bottom < h - 3) {
      if ([0, 1, 2].every((n) => R(left, bottom + n) === 56 && G(left, bottom + n) === 72)) break
      bottom++
    }
    const lines = runs(top, Math.min(h, top + laneWidth * 12), (y) => {
      let count = 0
      for (let x = left; x < Math.min(w, left + laneWidth * 14); x++) {
        if ((R(x, y) === 40 && B(x, y) === 75) || (R(x, y) === 39 && B(x, y) === 71)) count++
      }
      return count > laneWidth * 0.8
    })
    if (!lines.length) fail()
    pitch = (lines[0][0] + lines[0][1]) / 2 - top - laneWidth / 2
    if (pitch < 10) fail()
    span = Math.round((bottom - top) / pitch / 4) * 4
    warnings.push(
      '3icecream omits BPM values. Enter the starting tempo and confirm all marked changes and stop lengths.',
    )
  } else {
    // Messaging apps often shrink a full export. Locate the continuous left
    // border before inferring the 204px column pitch from the header.
    if (!scaled) {
      const bands = runs(0, h, (y) => Math.abs(R(0, y) - R(0, 0)) > 20)
      const band = bands.sort((a, b) => b[1] - b[0] - a[1] + a[0])[0]
      if (band && band[0] > 15 && band[1] - band[0] > 100) {
        const n = w < band[0] * 1.5 ? 1 : Math.round(((142 * w) / band[0] + 12) / 204)
        const width = n * 204 - 12,
          scale = width / w,
          height = Math.round(h * scale)
        if (
          n >= 1 &&
          n <= 60 &&
          Math.abs(w - width) > 3 &&
          scale <= 4 &&
          scale >= 0.25 &&
          width * height <= 48e6
        ) {
          const out = new Uint8Array(width * height * 4)
          for (let y = 0; y < height; y++) {
            const srcY = Math.floor(((y + 0.5) * h) / height)
            for (let x = 0; x < width; x++) {
              const src = off(Math.floor((x + 0.5) / scale), srcY)
              const dst = (y * width + x) * 4
              for (let k = 0; k < 3; k++) out[dst + k] = data[src + k]
            }
          }
          const chart = readGrid({ width, height, data: out }, name, true)
          chart.warnings?.unshift(
            'Resized image. Check the first measure, BPM, step count and holds against the original.',
          )
          return chart
        }
      }
    }
    const border = (y: number) =>
      scaled
        ? Math.abs(R(0, y) - R(0, 0)) > 20
        : Math.abs(R(0, y) - (light ? 168 : 80)) < 5 && Math.abs(G(0, y) - (light ? 175 : 56)) < 5
    const bounds = runs(0, h, border).sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0]
    if (!bounds || bounds[1] - bounds[0] < 140) fail()
    ;[top, bottom] = bounds
    cols = Math.round((w + 12) / 204)
    if (Math.abs(w - (204 * cols - 12)) > 3) fail()
    if (scaled && cols > 1) {
      top = 142
      bottom = top + 30 + Math.round((bottom - top - 30) / 163.2) * 163.2
      bottom = Math.round(bottom)
    }
    const ink: Test = (x, y) => (light ? R(x, y) < 155 : R(x, y) > 100)
    const narrow = cols === 1
    const hasLabel = (x: number, y: number) => (light ? R(x, y) < 95 : R(x, y) > 140)
    first = readDigits(4, 36, top + 6, top + 26, hasLabel)
    if (!first) {
      first = 1
      warnings.push('Check the first measure number.')
    }
    // Headers wrap on the narrow single strip export. The Lv and BPM groups
    // shift to the right when the difficulty name is longer.
    if (narrow) {
      const challenge = runs(128, 153, (x) => ink(x, top - 47)).length > 0
      expected = readDigits(118, 181, top - 33, top - 12, ink)
      bpm = readDigits(challenge ? 69 : 43, challenge ? 107 : 81, top - 57, top - 39, ink)
      const lv = readDigits(challenge ? 31 : 4, challenge ? 58 : 32, top - 57, top - 39, ink)
      level = (challenge ? 'Challenge ' : 'Expert ') + (lv || '')
    } else {
      const challenge = w > 380 && runs(228, 232, (x) => ink(x, top - 48)).length > 0
      const dx = challenge ? 43 : 0
      if (w >= 620 + dx) expected = readDigits(556 + dx, Math.min(w, 642 + dx), top - 56, top - 31, ink)
      bpm = readDigits(267 + dx, Math.min(319 + dx, w), top - 56, top - 31, ink)
      const lv = readDigits(216 + dx, 249 + dx, top - 56, top - 31, ink)
      level = (challenge ? 'Challenge ' : 'Expert ') + (lv || '')
    }
    if (scaled) {
      // Tiny header digits are easily confused. Leave tempo for confirmation.
      bpm = 0
      expected = 0
      first = 1
      warnings.push('Enter the starting BPM and first measure from the header.')
    }
    if (bpm < 20 || bpm > 1000) bpm = 0
    laneWidth = 24
    span = Math.round((bottom - top - 30) / 163.2) * 4
    pitch = (bottom - top - 30) / span
  }
  const size = laneWidth
  const y0 = top + (ice ? size / 2 : 16)
  for (let col = 0; col < cols; col++) {
    const x0 = ice ? size * (5 * col + (cols < 4 ? 1 : 0.5)) : col * 204 + 40
    const base = span * col
    const toBeat = (y: number) => base + (y - y0) / pitch
    // Both exports draw one cyan hazard across all four panels.
    const shocks = runs(
      top,
      bottom,
      (y) => {
        let count = 0
        for (let x = x0; x < x0 + 4 * size; x++) {
          const r = R(x, y),
            g = G(x, y),
            b = B(x, y)
          if (r < 160 && g > 155 && b > 170 && g - r > 40 && b - g < 55) count++
        }
        return count > size * 1.75
      },
      1,
    )
    for (const [a, b] of shocks) {
      // Tempo markers are solid rules without the electric fringe.
      if (!ice) {
        let fringe = 0
        for (const y of [a - 3, b + 2])
          for (let x = x0; x < x0 + 4 * size; x++)
            if (G(x, y) > 155 && B(x, y) > 170 && G(x, y) - R(x, y) > 40) fringe++
        if (fringe < 7) continue
      }
      const beat = Math.round(toBeat((a + b) / 2) * 12) / 12
      if (beat >= 0) notes.push({ beat, lane: 4 })
    }
    if (!ice) {
      const gold: Test = (x, y) => R(x, y) > 180 && G(x, y) > 115 && B(x, y) < 106
      const pink: Test = (x, y) => R(x, y) > 210 && G(x, y) < 115 && B(x, y) > 79
      for (const [a, b] of runs(
        top,
        bottom,
        (y) => {
          for (let x = x0 + 99; x < x0 + 148; x++) if (gold(x, y) || pink(x, y)) return true
          return false
        },
        1,
      )) {
        if (b - a < 6) continue
        const beat = Math.round(toBeat((a + b) / 2) * 24) / 24
        if (pink(x0 + 107, Math.floor((a + b) / 2))) {
          events.push({ beat, stop: 0 })
          // A stop rule can obscure the horizontal center of a shock.
          let fringe = 0
          for (let y = a; y < b; y++)
            for (let x = x0; x < x0 + 96; x++)
              if (G(x, y) > 155 && B(x, y) > 170 && G(x, y) - R(x, y) > 40 && B(x, y) - G(x, y) < 55)
                fringe++
          if (fringe > 75) notes.push({ beat, lane: 4 })
        } else {
          const change = readDigits(x0 + 97, x0 + 150, a, b, gold)
          if (change !== bpm || events.length) events.push({ beat, bpm: change })
        }
      }
    } else {
      for (const key of ['stop', 'bpm'] as const) {
        for (const [a, b] of runs(top, bottom, (y) => {
          let count = 0
          for (let x = x0; x < x0 + size * 4; x += 2) {
            if (
              key === 'stop'
                ? R(x, y) > 225 && G(x, y) < 35
                : B(x, y) > 228 && G(x, y) > 65 && G(x, y) < 160 && R(x, y) < 125
            )
              count++
          }
          return count > size * 0.9
        })) {
          const raw = toBeat((a + b) / 2)
          const beat =
            Math.abs(raw - Math.round(raw)) < 0.065 ? Math.round(raw) : Math.round(raw * 24) / 24
          if (beat >= 0) events.push({ beat, [key]: 0 })
        }
      }
    }
    for (let lane = 0; lane < 4; lane++) {
      const x0lane = Math.round(x0 + lane * size)
      const counts = Array.from({ length: 5 }, () => new Uint8Array(bottom - top))
      for (let y = top; y < bottom; y++)
        for (let x = x0lane + 1; x < x0lane + size - 1; x++) {
          const p = off(x, y),
            r = data[p],
            g = data[p + 1],
            b = data[p + 2]
          let type = -1
          if (ice) {
            if (r > 175 && g < 82 && b < 82) type = 0
            else if (b > 165 && r < 80 && g < 80) type = 1
            else if (r > 158 && g > 145 && b < 66) type = 2
            else if (g > 134 && r < 80 && b < 80) type = 3
            else if (Math.abs(r - 200) < 6 && Math.abs(g - 208) < 6 && Math.abs(b - 80) < 5) type = 4
          } else if (scaled) {
            if (r - g > 56 && r - b > 55 && g - b < 50) type = 0
            else if (b - r > 65 && g - r > 27 && b - g > 20) type = 1
            else if (r - b > 65 && g - b > 48 && r - g > 16) type = 2
            else if (g - r > 82 && g - b > 74 && Math.abs(b - r) < 28) type = 3
            else if (g - b > 40 && g - r > -6 && r > 54) type = 4
          } else {
            if (r > 182 && g < 108 && b < 94) type = 0
            else if (b > 185 && r < 100 && g > 86 && g < 198) type = 1
            else if (r > 184 && g > 137 && b < 78 && r - g > 26) type = 2
            else if (g > 143 && r < 95 && b < 90 && g - r > 103) type = 3
            else if (g > 90 && b < 104 && g - b > 49 && g - r > -5 && g < 198) type = 4
          }
          if (type >= 0) counts[type][y - top]++
        }
      for (let color = 0; color < 4; color++) {
        const hit = counts[color]
        for (const [l, r] of runs(0, hit.length, (i) => hit[i] >= 1, scaled ? 3 : 1)) {
          const len = r - l
          if (len < size * 0.43) continue
          let sum = 0
          for (let y = l; y < r; y++) sum += hit[y]
          if (sum < size * 1.65) continue
          // At low BPM, consecutive green arrows overlap. On vertical
          // lanes their wide shoulders still form separate density peaks.
          if (!ice && !scaled && color === 3 && (lane === 1 || lane === 2)) {
            const candidates: number[] = []
            for (let y = l; y < r; y++) if (hit[y] >= 13) candidates.push(y)
            const peaks: number[] = []
            for (const y of candidates.sort((a, b) => hit[b] - hit[a])) {
              if (!peaks.some((k) => Math.abs(k - y) < 8)) peaks.push(y)
            }
            if (peaks.length) {
              for (const peak of peaks) {
                let total = 0,
                  wt = 0
                for (let y = Math.max(l, peak - 3); y < Math.min(r, peak + 4); y++) {
                  const w = hit[y] ** 3
                  total += (y + 0.5) * w
                  wt += w
                }
                const raw = toBeat(top + total / wt + (lane === 1 ? 1.35 : -1.35))
                const beat = snap(nearest(raw, 3))
                if (beat >= 0) notes.push({ beat, lane })
              }
              continue
            }
          }
          if (!ice && color === 3 && (lane === 0 || lane === 3) && len >= 45 && sum / len > 7.7) {
            // Close horizontal jacks can leave just one combined outline.
            const first = Math.round((toBeat(top + l + 10) - 0.125) * 4) / 4 + 0.125
            for (let k = 0; k < Math.round((len - 17) / (pitch / 4)) + 1; k++)
              notes.push({ beat: first + k * 0.25, lane })
            continue
          }
          const n = Math.max(1, Math.round(len / (size * 0.86)))
          for (let k = 0; k < n; k++) {
            const raw = toBeat(top + l + ((k + 0.5) * len) / n)
            const beat = snap(nearest(raw, color))
            if (beat < 0 || Math.abs(raw - beat) > 0.22) continue
            // Sub-pixel freeze tails use a graphite-filled arrow instead
            // of the hollow tap. Preserve a 1/16-beat head for foot switches.
            let graphite = 0
            if (!ice) {
              const cy = Math.round(y0 + (beat - base) * pitch)
              for (let y = cy - 8; y <= cy + 8; y++)
                for (let x = x0lane + 4; x < x0lane + 20; x++)
                  if (
                    Math.abs(R(x, y) - 57) < 3 &&
                    Math.abs(G(x, y) - 60) < 3 &&
                    Math.abs(B(x, y) - 67) < 3
                  )
                    graphite++
            }
            notes.push(graphite >= 12 ? { beat, lane, end: beat + 1 / 16 } : { beat, lane })
          }
        }
      }
      const body = counts[4]
      for (const [a, b] of runs(0, body.length, (i) => body[i] >= size * 0.24, ice ? 5 : 4)) {
        if (b - a < size * 0.39) continue
        const head = toBeat(top + a)
        // A Ghoststep tail points beyond the release beat. Use the last
        // full-width scanline so the four different tips yield the same beat.
        let edge = b
        if (!ice) while (edge > a && body[edge - 1] < size * 0.43) edge--
        const end = toBeat(top + edge - (ice ? size * 0.16 : 1))
        const prior = notes
          .filter((n) => n.lane === lane && n.beat <= head + 0.14)
          .sort((a, b) => b.beat - a.beat)[0]
        if (
          !prior ||
          ((head - prior.beat) * pitch > size * 0.8 &&
            !(a <= size * 0.85 && (prior.end ?? 0) >= base - 0.75))
        )
          continue
        const tail = Math.round(end * 4) / 4
        if (tail > prior.beat + 0.1) prior.end = tail
      }
    }
  }
  if (!notes.length) fail()
  const ordered = sorted(notes).filter(
    (n, i, arr) => i === 0 || n.beat !== arr[i - 1].beat || n.lane !== arr[i - 1].lane,
  )
  for (const n of ordered) {
    if (n.end && n.end > span * cols) n.end = span * cols
  }
  if (expected && expected !== countRows(ordered))
    warnings.push(
      'The printed count appears to be ' + expected + '. Check the detected steps in Chart editor.',
    )
  if (events.some((e) => e.stop === 0))
    warnings.push('A stop marker has no readable duration. Enter its length in seconds.')
  return {
    id: 'local-' + Date.now(),
    title: name.replace(/\.[^.]+$/, ''),
    artist: '',
    level,
    first,
    bpm,
    notes: ordered,
    source: ice ? '3icecream' : 'Ghoststep',
    events: events.sort((a, b) => a.beat - b.beat),
    warnings,
  }
}

export async function readFile(file: File) {
  const img = await createImageBitmap(file)
  try {
    if (img.width * img.height > 48e6)
      throw Error('Please export a smaller chart (under 48 megapixels).')
    // Tile the readback to support strips taller than a single browser canvas.
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = Math.min(1536, img.height)
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    const data = new Uint8ClampedArray(img.width * img.height * 4)
    for (let y = 0; y < img.height; y += c.height) {
      const rows = Math.min(c.height, img.height - y)
      ctx.drawImage(img, 0, y, c.width, rows, 0, 0, c.width, rows)
      data.set(ctx.getImageData(0, 0, c.width, rows).data, y * c.width * 4)
    }
    return parseImage({ width: img.width, height: img.height, data }, file.name)
  } finally {
    img.close()
  }
}
