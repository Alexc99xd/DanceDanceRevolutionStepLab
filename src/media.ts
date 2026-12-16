import { useEffect, useState } from 'react'
import { mediaStore } from './pack'

type Sources = { music?: string; cover?: string; background?: string }
export function useSongMedia(id?: string): Sources {
  const [state, set] = useState<{ id: string; urls: Sources }>()
  useEffect(() => {
    if (!id) return
    let active = true
    const urls: Sources = {}
    mediaStore(id)
      .then((media) => {
        if (!active || !media) return
        for (const key of ['music', 'cover', 'background'] as const) {
          const blob = media[key]
          if (blob) urls[key] = URL.createObjectURL(blob)
        }
        set({ id, urls })
      })
      .catch(() => {
        if (active) window.dispatchEvent(new Event('storage-full'))
      })
    return () => {
      active = false
      Object.values(urls).forEach((url) => URL.revokeObjectURL(url))
      set(undefined)
    }
  }, [id])
  return state && state.id === id ? state.urls : {}
}
