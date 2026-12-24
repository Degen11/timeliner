import { it, expect, vi, afterEach } from 'vitest'
import { readImages } from '../readImages'

afterEach(() => vi.unstubAllGlobals())

it('counts files the browser can’t read instead of adding blank photos', async () => {
  const Real = FileReader
  vi.stubGlobal('FileReader', class extends Real {
    readAsDataURL(file) {
      // What browsers do for a file that's gone: loadend with a null result
      if (file.name === 'gone.png') setTimeout(() => this.onloadend())
      else super.readAsDataURL(file)
    }
  })
  const onProgress = vi.fn()
  const files = [new File(['a'], 'ok.png', { type: 'image/png' }), new File(['b'], 'gone.png', { type: 'image/png' })]
  const { entries, failed } = await readImages(files, onProgress)
  expect(Object.keys(entries)).toEqual(['ok.png'])
  expect(failed).toBe(1)
  expect(onProgress).toHaveBeenLastCalledWith({ loaded: 2, total: 2 })
})
