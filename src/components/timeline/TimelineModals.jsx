import BatchActionBar from './BatchActionBar'
import ReviewPanel from '@/components/review/ReviewPanel'
import PhotoLibrary from './PhotoLibrary'
import ImportFlow from '@/components/import/ImportFlow'
import AddEventModal from './AddEventModal'
import EditEventModal from './EditEventModal'
import ShortcutsModal from './ShortcutsModal'
import InsightsPanel from './InsightsPanel'

function TimelineModals({
  showImport,
  setShowImport,
  sharedFile,
  timelineName,
  onRenameTimeline,
  addEventOpen,
  setAddEventOpen,
  photoLibOpen,
  setPhotoLibOpen,
  editingEvent,
  setEditingEvent,
  showShortcuts,
  setShowShortcuts,
}) {
  return (
    <>
      <BatchActionBar />
      <ReviewPanel onEditEvent={setEditingEvent} />
      <PhotoLibrary open={photoLibOpen} onClose={() => setPhotoLibOpen(false)} />
      <ImportFlow
        open={Boolean(showImport)}
        start={showImport === 'file' ? 'file' : 'paste'}
        onClose={() => setShowImport(false)}
        sharedFile={sharedFile}
        timelineName={timelineName}
        onRenameTimeline={onRenameTimeline}
      />
      <AddEventModal open={addEventOpen} onClose={() => setAddEventOpen(false)} />
      <EditEventModal event={editingEvent} onClose={() => setEditingEvent(null)} />
      <ShortcutsModal open={showShortcuts} onClose={() => setShowShortcuts(false)} onImportText={() => setShowImport('paste')} />
      <InsightsPanel onEditEvent={setEditingEvent} />
    </>
  )
}

export default TimelineModals
