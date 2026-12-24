import { useState, useEffect, useRef } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { haptic } from '@/utils/haptics'
import { uniquePhotoName } from '@/utils/readImages'
import useTimelineStore from '@/store/useTimelineStore'

export default function PhotoUpload({ photos, onPhotosChange }) {
  const [isDragging, setIsDragging] = useState(false)
  const objectUrlsRef = useRef([])

  // Track all created object URLs and revoke on unmount
  useEffect(() => {
    const urls = objectUrlsRef.current
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  const handleFiles = (fileList) => {
    const taken = new Set([...Object.keys(useTimelineStore.getState().photoMap), ...photos.map((p) => p.name)])
    const newPhotos = Array.from(fileList)
      .filter((f) => f.type.startsWith('image/'))
      .map((file) => {
        const objectUrl = URL.createObjectURL(file)
        objectUrlsRef.current.push(objectUrl)
        const name = uniquePhotoName(file.name, taken)
        taken.add(name)
        return { file, name, objectUrl }
      })
    if (newPhotos.length > 0) haptic('light')
    onPhotosChange([...photos, ...newPhotos])
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragging(false)
    handleFiles(e.dataTransfer.files)
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = () => {
    setIsDragging(false)
  }

  const removePhoto = (index) => {
    const updated = photos.filter((_, i) => i !== index)
    URL.revokeObjectURL(photos[index].objectUrl)
    onPhotosChange(updated)
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="text-base font-semibold text-text-strong">
        Photos <span className="text-text-muted font-normal">(optional)</span>
      </label>

      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-all ${
          isDragging
            ? 'border-secondary bg-soft-accent/50'
            : 'border-sky-line bg-surface-raised'
        }`}
      >
        <ImagePlus size={24} className="text-text-muted mb-2" />
        <p className="text-base text-text-default">
          <span className="[@media(hover:none)]:hidden">Drag photos here, or </span>
          <label className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-text-strong underline underline-offset-[3px] rounded-lg focus-within:ring-2 focus-within:ring-highlight/50">
            choose photos
            <input
              type="file"
              multiple
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                handleFiles(e.target.files)
                e.target.value = '' // so the same photo can be picked again after removing it
              }}
            />
          </label>
        </p>
        <p className="text-sm text-text-muted mt-1">
          Dates or names in the file names help match them to events
        </p>
      </div>

      {photos.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {photos.map((photo, i) => (
            <div
              key={photo.name + i}
              className="relative group rounded-lg overflow-hidden border border-gray-200"
            >
              <img src={photo.objectUrl} alt={photo.name} className="h-16 w-16 object-cover" />
              <button
                onClick={() => removePhoto(i)}
                className="absolute top-0.5 right-0.5 rounded-full bg-gray-900/60 p-1.5 text-white [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100 transition-opacity"
                aria-label={`Remove ${photo.name}`}
              >
                <X size={12} />
              </button>
              <div
                className="absolute bottom-0 left-0 right-0 bg-gray-900/60 px-1 py-0.5"
                title={photo.name}
              >
                <p className="text-[11px] text-white truncate">{photo.name}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
