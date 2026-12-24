import { createElement, lazy, useState } from 'react'
import { CHUNK_RETRY_DELAY_MS } from '@/utils/constants'

/** Part of the app's code didn't download (connection dropped, or a new version went out). */
export class ChunkLoadError extends Error {
  constructor(cause) {
    super('Part of the app didn’t download', { cause })
    this.name = 'ChunkLoadError'
  }
}

const failedChunks = new Set()

/**
 * React.lazy that can recover. React keeps a failed import forever, so a plain
 * lazy component stays broken even after the connection is back. This one tries
 * the download twice, and an error boundary calls resetFailedChunks() before
 * rendering again to start over. Code that's already here renders straight
 * away, without the Suspense fallback flashing.
 */
export function lazyChunk(load) {
  let Loaded = null
  const loadOnce = async () => {
    const module = await load()
    Loaded = module.default
    return module
  }
  const attempt = async () => {
    try {
      return await loadOnce()
    } catch {
      await new Promise((resolve) => setTimeout(resolve, CHUNK_RETRY_DELAY_MS))
    }
    try {
      return await loadOnce()
    } catch (err) {
      failedChunks.add(reset)
      throw new ChunkLoadError(err)
    }
  }
  let Current = lazy(attempt)
  const reset = () => {
    Current = lazy(attempt)
  }

  function Chunk(props) {
    // Fixed per mount: swapping lazy for the loaded component would remount it
    const [Component] = useState(() => Loaded || Current)
    return createElement(Component, props)
  }
  /** Fetch ahead of time. Rejects with ChunkLoadError when it can't. */
  Chunk.preload = () => (Loaded ? Promise.resolve() : attempt())
  return Chunk
}

/** Let every chunk that failed download again on its next render. */
export function resetFailedChunks() {
  for (const reset of failedChunks) reset()
  failedChunks.clear()
}
