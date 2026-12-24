function readAsDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader()
    // loadend also fires after an error, with a null result
    reader.onloadend = () => resolve(reader.result)
    reader.readAsDataURL(file)
  })
}

/**
 * Read image files into { filename: dataUrl } for addToPhotoMap. Files the
 * browser can't read are counted in `failed` instead of ending up as blank
 * photos. `onProgress({ loaded, total })` runs after each file.
 */
export async function readImages(files, onProgress) {
  const entries = {}
  let loaded = 0
  let failed = 0
  onProgress?.({ loaded, total: files.length })
  await Promise.all(files.map(async (file) => {
    const url = await readAsDataUrl(file)
    if (url) entries[file.name] = url
    else failed++
    onProgress?.({ loaded: ++loaded, total: files.length })
  }))
  return { entries, failed }
}

export const unreadPhotosMessage = (count) =>
  count === 1
    ? 'One photo couldn’t be read. The file may be damaged or no longer there.'
    : `${count} photos couldn’t be read. The files may be damaged or no longer there.`
