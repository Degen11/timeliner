import { it, expect, vi, afterEach } from 'vitest'
import { readImages, uniquePhotoName, matchPhotoNames } from '../readImages'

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

const png = (body, name) => new File([body], name, { type: 'image/png' })

it('keeps two photos with the same name apart', async () => {
  const { entries } = await readImages([png('a', 'image.jpg'), png('b', 'image.jpg')])
  expect(Object.keys(entries)).toEqual(['image.jpg', 'image-2.jpg'])
  expect(entries['image.jpg']).not.toBe(entries['image-2.jpg'])
})

it('never reuses the name of a photo that’s already here', async () => {
  const { entries } = await readImages([png('b', 'image.jpg')], undefined, ['image.jpg', 'image-2.jpg'])
  expect(Object.keys(entries)).toEqual(['image-3.jpg'])
})

it('names files without an extension too', () => {
  expect(uniquePhotoName('scan', new Set(['scan']))).toBe('scan-2')
  expect(uniquePhotoName('scan', new Set())).toBe('scan')
})

it('matches the names that come back to the ones that were sent', () => {
  const names = ['Été 1994.jpg', 'boat.png']
  expect(matchPhotoNames(['_t_ 1994.jpg', 'boat.png', 'made-up.jpg'], names)).toEqual(names)
})
