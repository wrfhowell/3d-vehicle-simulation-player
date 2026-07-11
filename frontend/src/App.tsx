import { useEffect } from 'react'
import { Viewport } from './scene/Viewport'
import { TransportBar } from './ui/TransportBar'
import { MetricsSidebar } from './ui/MetricsSidebar'
import { RecordingPicker } from './ui/RecordingPicker'
import { EventsPanel } from './ui/EventsPanel'
import { Legend } from './ui/Legend'
import { useViewer, refreshRecordings, selectRecording } from './state/viewer'
import { usePlayback } from './playback/clock'

function FpsOverlay() {
  const fps = useViewer((s) => s.fps)
  return (
    <div className="fps overlay mono" data-low={fps > 0 && fps < 30}>
      {fps} FPS
    </div>
  )
}

export default function App() {
  // load the recording list once; auto-select the first already-ingested scene
  useEffect(() => {
    void refreshRecordings().then((recs) => {
      if (useViewer.getState().selectedId) return
      const first = recs.find((r) => r.status === 'ready') ?? recs[0]
      if (first) void selectRecording(first.id)
    })
  }, [])

  // keyboard transport: space = play/pause, ←/→ = ±1s
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const pb = usePlayback.getState()
      if (e.code === 'Space') {
        e.preventDefault()
        pb.toggle()
      } else if (e.code === 'ArrowLeft') {
        pb.seekBy(-1000)
      } else if (e.code === 'ArrowRight') {
        pb.seekBy(1000)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const loadState = useViewer((s) => s.loadState)

  return (
    <div className="app">
      <div className="viewport">
        <Viewport />
        <div className="topbar overlay">
          <h1>Sim Playback</h1>
          <RecordingPicker />
        </div>
        <FpsOverlay />
        <Legend />
        {loadState.phase !== 'ready' && loadState.phase !== 'idle' && (
          <div className="loading overlay">
            <div>
              {loadState.phase === 'error' ? `⚠ ${loadState.message}` : loadState.message}
              {typeof loadState.progress === 'number' && (
                <progress value={loadState.progress} max={1} />
              )}
            </div>
          </div>
        )}
      </div>
      <aside className="sidebar">
        <MetricsSidebar />
        <EventsPanel />
      </aside>
      <TransportBar />
    </div>
  )
}
