import { unzipSync } from 'fflate'
import { parseSM } from './simfile'

export type Media = { music?: Blob; cover?: Blob; background?: Blob }
type Song = ReturnType<typeof parseSM>
export type PackSong = Song & { filename: string; assets: (choice: Song['choices'][number]) => Media }
const chartFile = /\.(?:sm|ssc|scc)$/i
const songFile = /\.(?:ogg|mp3|wav|opus|m4a|flac)$/i
const picture = /\.(?:png|webp|jpe?g)$/i
const mb = 1024 * 1024
function path(name: string) {
  const parts: string[] = []
  for (const p of name.replaceAll('\\', '/').toLowerCase().split('/')) {
    if (p === '..') parts.pop()
    else if (p && p !== '.') parts.push(p)
  }
  return parts.join('/')
}

export async function readPack(files: File[]) {
  const entries = new Map<string, Blob>()
  if (files.reduce((t, f) => t + f.size, 0) > 256 * mb) throw Error('Choose a song pack under 256 MB.')
  let size = 0,
    count = 0
  for (const file of files) {
    if (!/\.zip$/i.test(file.name)) {
      entries.set(path(file.name), file)
      continue
    }
    const data = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) => {
        if (/(^|\/)__MACOSX\/|(^|\/)\._/.test(f.name)) return false
        if (!chartFile.test(f.name) && !songFile.test(f.name) && !picture.test(f.name)) return false
        size += f.originalSize
        if (++count > 2000 || size > 384 * mb || f.originalSize > 80 * mb)
          throw Error('Pack too large. Import one song folder at a time.')
        return true
      },
    })
    for (const [name, bytes] of Object.entries(data)) {
      const ext = name.split('.').pop()!.toLowerCase()
      const mime = picture.test(name)
        ? 'image/' + (ext === 'jpg' ? 'jpeg' : ext)
        : 'audio/' + (ext === 'mp3' ? 'mpeg' : ext)
      entries.set(path(name), new Blob([bytes], { type: mime }))
    }
  }
  const songs: PackSong[] = []
  let failure = 'No .sm or .ssc Singles chart found.'
  for (const [filename, file] of entries) {
    if (!chartFile.test(filename)) continue
    if (file.size > 8 * mb) throw Error('Choose a simfile under 8 MB.')
    const dir = filename.slice(0, filename.lastIndexOf('/') + 1)
    const base = filename.replace(chartFile, '')
    const siblings = [...entries.keys()].filter(
      (p) => p.startsWith(dir) && !p.slice(dir.length).includes('/'),
    )
    try {
      const song = parseSM(await file.text(), filename)
      songs.push({
        ...song,
        filename,
        assets: ({ media }) => {
          const find = (name: string | undefined, re: RegExp) =>
            name && re.test(name) ? entries.get(path(dir + name)) : undefined
          const fallback = (re: RegExp) => entries.get(siblings.find((p) => re.test(p)) ?? '')
          const audio = siblings.filter((p) => songFile.test(p))
          return {
            music:
              find(media.music, songFile) ?? (audio.length === 1 ? entries.get(audio[0]) : undefined),
            cover:
              find(media.jacket, picture) ??
              find(base.slice(dir.length) + '-jacket.png', picture) ??
              fallback(/[-_ ]jacket\.(png|jpe?g|webp)$/i) ??
              find(media.banner, picture) ??
              entries.get(base + '.png'),
            background:
              find(media.background, picture) ?? fallback(/[-_ ](?:bg|background)\.(png|jpe?g|webp)$/i),
          }
        },
      })
    } catch (err) {
      failure = (err as Error).message
    }
  }
  if (!songs.length) throw Error(failure)
  return songs
}

// Omit media to read, pass a recording to save, or explicitly pass null to delete.
export function mediaStore(id: string, media?: Media | null) {
  return new Promise<Media | undefined>((resolve, reject) => {
    const open = indexedDB.open('steplab-media', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('songs')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('songs', media === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('songs')
      const req =
        media === undefined ? store.get(id) : media === null ? store.delete(id) : store.put(media, id)
      tx.oncomplete = () => resolve(media === undefined ? req.result : (media ?? undefined))
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })
}
