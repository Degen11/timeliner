import { saveAs } from 'file-saver'
import { isIOS } from './platform'

/**
 * Hand a finished file to the person. An iPhone or iPad gets the share sheet
 * (Save to Files, AirDrop, Print), because a download started from the home
 * screen app opens a preview with no clear way back. Everything else downloads.
 * Resolves with 'saved', 'shared' or 'cancelled'.
 */
export async function saveFile(blob, name) {
  if (isIOS() && navigator.canShare) {
    const file = new File([blob], name, { type: blob.type.split(';')[0] })
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] })
        return 'shared'
      } catch (err) {
        if (err?.name === 'AbortError') return 'cancelled'
        // Too long since the tap (a big PDF), so fall back to a download
      }
    }
  }
  saveAs(blob, name)
  return 'saved'
}
