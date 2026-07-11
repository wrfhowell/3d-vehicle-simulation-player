/** Recording picker: the 10 S3 scenes with status; selecting one triggers
 * the backend download/ingest pipeline and loads the playback buffer. */

import { useViewer, selectRecording } from '../state/viewer'

function label(status: string, sizeBytes: number | null): string {
  if (status === 'ready') return 'ready'
  if (status === 'downloaded') return 'cached'
  const gb = sizeBytes ? ` · ${(sizeBytes / 1e9).toFixed(1)} GB` : ''
  return `on S3${gb}`
}

export function RecordingPicker() {
  const recordings = useViewer((s) => s.recordings)
  const selectedId = useViewer((s) => s.selectedId)
  const loadState = useViewer((s) => s.loadState)

  return (
    <div className="picker">
      <select
        value={selectedId ?? ''}
        onChange={(e) => void selectRecording(e.target.value)}
      >
        <option value="" disabled>
          select a recording…
        </option>
        {recordings.map((r) => (
          <option key={r.id} value={r.id}>
            {r.id} ({label(r.status, r.size_bytes)})
          </option>
        ))}
      </select>
      {(loadState.phase === 'preparing' || loadState.phase === 'fetching') && (
        <span className="load-status">{loadState.message}</span>
      )}
      {loadState.phase === 'error' && <span className="load-status error">{loadState.message}</span>}
    </div>
  )
}
