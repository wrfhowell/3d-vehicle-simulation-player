/** Typed client for the playback backend. All data endpoints return 202
 * while a recording is downloading/ingesting; callers poll `meta` until
 * status === "ready" before fetching data. */

export interface RecordingListItem {
  id: string
  size_bytes: number | null
  status: 'available' | 'downloading' | 'downloaded' | 'ingesting' | 'ready' | 'error'
  progress: number
  error: string | null
}

export interface RecordingMeta {
  id: string
  duration_ms: number
  keyframe_count: number
  actor_count: number
  category_counts: Record<string, number>
  ego_sample_count: number
  metric_names: string[]
  event_count: number
}

export interface RecordingStatus {
  id: string
  status: RecordingListItem['status']
  progress: number
  error: string | null
  meta?: RecordingMeta
}

export interface ActorTrackDto {
  id: string
  category: string
  size: number[] // [length, width, height]
  color: number[] // [r, g, b, a] 0-1
  keyframes: number[][] // [[t_ms, x, y, z, yaw], ...]
}

export interface TrackDto {
  duration_ms: number
  ego: number[][] // [[t_ms, x, y, z, yaw], ...]
  actors: ActorTrackDto[]
}

export interface MetricSeries {
  name: string
  unit: string
  t: number[]
  v: number[]
}

export interface Polyline {
  points: number[][]
  color: number[]
  thickness: number
}

export interface RasterMeta {
  origin_x: number
  origin_y: number
  cell_size: number
  width: number
  height: number
  url: string
}

export interface MapDto {
  semantic: Polyline[]
  raster: RasterMeta | null
}

export interface SimEvent {
  t_start_ms: number
  t_end_ms: number
  type: string
  label: string
  position: number[]
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`)
  if (res.status === 202) throw new Error('recording not ready')
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`)
  return res.json()
}

export const api = {
  listRecordings: () => get<RecordingListItem[]>('/recordings'),
  meta: (id: string) => get<RecordingStatus>(`/recordings/${id}`),
  track: (id: string) => get<TrackDto>(`/recordings/${id}/track`),
  map: (id: string) => get<MapDto>(`/recordings/${id}/map`),
  metrics: (id: string) => get<{ metrics: MetricSeries[] }>(`/recordings/${id}/metrics`),
  events: (id: string) => get<{ events: SimEvent[] }>(`/recordings/${id}/events`),
}
