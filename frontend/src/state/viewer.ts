/** Viewer store: the loaded recording's data + load status + view options.
 * Bulk data (track/map/metrics/events) is loaded once per recording; all
 * scrubbing afterwards is pure client-side interpolation. */

import { create } from 'zustand'
import {
  api,
  type MapDto,
  type MetricSeries,
  type RecordingListItem,
  type SimEvent,
} from '../api'
import { prepareTrack, type PreparedTrack } from '../playback/interp'
import { usePlayback } from '../playback/clock'

export interface LoadState {
  phase: 'idle' | 'preparing' | 'fetching' | 'ready' | 'error'
  message?: string
  progress?: number | null
}

interface ViewerState {
  recordings: RecordingListItem[]
  selectedId: string | null
  loadState: LoadState
  track: PreparedTrack | null
  map: MapDto | null
  metrics: MetricSeries[]
  events: SimEvent[]
  followEgo: boolean
  fps: number
  setFollowEgo: (v: boolean) => void
}

export const useViewer = create<ViewerState>()((set) => ({
  recordings: [],
  selectedId: null,
  loadState: { phase: 'idle' },
  track: null,
  map: null,
  metrics: [],
  events: [],
  followEgo: false,
  fps: 0,
  setFollowEgo: (v) => set({ followEgo: v }),
}))

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function refreshRecordings(): Promise<RecordingListItem[]> {
  const recordings = await api.listRecordings()
  useViewer.setState({ recordings })
  return recordings
}

let loadToken = 0

/** Select a recording: trigger download/ingest on the backend, poll until
 * ready, then fetch the whole playback payload in parallel and autoplay. */
export async function selectRecording(id: string): Promise<void> {
  const token = ++loadToken
  useViewer.setState({
    selectedId: id,
    loadState: { phase: 'preparing', message: 'requesting…' },
    track: null,
    map: null,
    metrics: [],
    events: [],
  })
  usePlayback.getState().reset(0)
  try {
    for (;;) {
      const st = await api.meta(id) // first call kicks off download+ingest
      if (token !== loadToken) return
      if (st.status === 'ready') break
      if (st.status === 'error') throw new Error(st.error ?? 'ingest failed')
      const msg =
        st.status === 'downloading'
          ? `downloading from S3 · ${Math.round(st.progress * 100)}%`
          : st.status === 'ingesting'
            ? 'ingesting MCAP…'
            : st.status
      useViewer.setState({
        loadState: {
          phase: 'preparing',
          message: msg,
          progress: st.status === 'downloading' ? st.progress : null,
        },
      })
      await sleep(700)
    }

    useViewer.setState({ loadState: { phase: 'fetching', message: 'loading playback buffer…' } })
    const [trackDto, map, metricsRes, eventsRes] = await Promise.all([
      api.track(id),
      api.map(id),
      api.metrics(id),
      api.events(id),
    ])
    if (token !== loadToken) return

    useViewer.setState({
      track: prepareTrack(trackDto),
      map,
      metrics: metricsRes.metrics,
      events: eventsRes.events,
      loadState: { phase: 'ready' },
    })
    usePlayback.getState().reset(trackDto.duration_ms)
    usePlayback.getState().play()
    void refreshRecordings()
  } catch (err) {
    if (token === loadToken) {
      useViewer.setState({ loadState: { phase: 'error', message: String(err) } })
    }
  }
}
