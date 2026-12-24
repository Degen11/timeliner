function readAsDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader()
    // loadend also fires after an error, with a null result
    reader.onloadend = () => resolve(reader.result)
    reader.readAsDataURL(file)
  })
}

/**
 * A photo's file name is also its key in storage, so two different photos may
 * never share one (phones call every picked photo "image.jpg"): the second
 * becomes "image-2.jpg". `taken` is a Set of names in use.
 */
export function uniquePhotoName(name, taken) {
  if (!taken.has(name)) return name
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ''
  let n = 2
  while (taken.has(`${base}-${n}${extension}`)) n++
  return `${base}-${n}${extension}`
}

/**
 * The names from `filenames` that an extracted event refers to. The parse API
 * swaps unusual characters for "_" before the model sees a name, so compare
 * without them; names that were never sent are dropped.
 */
export function matchPhotoNames(names, filenames) {
  const plain = (name) => name.replace(/[^\w.]/g, '_')
  const byPlainName = new Map(filenames.map((name) => [plain(name), name]))
  const known = new Set(filenames)
  const matched = (names || []).map((name) => (known.has(name) ? name : byPlainName.get(plain(name))))
  return [...new Set(matched.filter(Boolean))]
}

/**
 * Read image files into { filename: dataUrl } for addToPhotoMap, each under a
 * name that isn't in `taken` (the names already in the library). Files the
 * browser can't read are counted in `failed` instead of ending up as blank
 * photos. `onProgress({ loaded, total })` runs after each file.
 */
export async function readImages(files, onProgress, taken = []) {
  const used = new Set(taken)
  const names = files.map((file) => {
    const name = uniquePhotoName(file.name, used)
    used.add(name)
    return name
  })
  const entries = {}
  let loaded = 0
  let failed = 0
  onProgress?.({ loaded, total: files.length })
  await Promise.all(files.map(async (file, i) => {
    const url = await readAsDataUrl(file)
    if (url) entries[names[i]] = url
    else failed++
    onProgress?.({ loaded: ++loaded, total: files.length })
  }))
  return { entries, failed }
}

export const unreadPhotosMessage = (count) =>
  count === 1
    ? 'One photo couldn’t be read. The file may be damaged or no longer there.'
    : `${count} photos couldn’t be read. The files may be damaged or no longer there.`
