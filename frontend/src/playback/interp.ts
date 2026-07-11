/** Keyframe interpolation: columnar sample buffers + binary-search pose
 * sampling. Positions lerp; yaw takes the shortest arc. */

import type { TrackDto, ActorTrackDto } from '../api'

export interface Samples {
  n: number
  times: Float64Array
  xs: Float64Array
  ys: Float64Array
  zs: Float64Array
  yaws: Float64Array
}

export interface PreparedActor {
  id: string
  category: string
  size: [number, number, number]
  color: [number, number, number]
  samples: Samples
}

export interface PreparedTrack {
  durationMs: number
  ego: Samples
  actors: PreparedActor[]
}

export interface Pose {
  x: number
  y: number
  z: number
  yaw: number
}

/** Actors stay visible this long past their first/last keyframe (actor
 * keyframes are 2Hz, so tracks rarely start exactly at t=0). */
const EDGE_TOLERANCE_MS = 300

export function toSamples(rows: number[][]): Samples {
  const n = rows.length
  const s: Samples = {
    n,
    times: new Float64Array(n),
    xs: new Float64Array(n),
    ys: new Float64Array(n),
    zs: new Float64Array(n),
    yaws: new Float64Array(n),
  }
  for (let i = 0; i < n; i++) {
    const [t, x, y, z, yaw] = rows[i]
    s.times[i] = t
    s.xs[i] = x
    s.ys[i] = y
    s.zs[i] = z
    s.yaws[i] = yaw
  }
  return s
}

function prepareActor(a: ActorTrackDto): PreparedActor {
  return {
    id: a.id,
    category: a.category,
    size: [a.size[0], a.size[1], a.size[2]],
    color: [a.color[0], a.color[1], a.color[2]],
    samples: toSamples(a.keyframes),
  }
}

export function prepareTrack(dto: TrackDto): PreparedTrack {
  return {
    durationMs: dto.duration_ms,
    ego: toSamples(dto.ego),
    actors: dto.actors.map(prepareActor),
  }
}

/** First index i with arr[i] >= t (arr sorted ascending). */
export function lowerBound(arr: ArrayLike<number>, t: number): number {
  let lo = 0
  let hi = arr.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (arr[mid] < t) lo = mid + 1
    else hi = mid
  }
  return lo
}

function lerpYaw(a: number, b: number, f: number): number {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f
}

function fill(out: Pose, s: Samples, i: number): void {
  out.x = s.xs[i]
  out.y = s.ys[i]
  out.z = s.zs[i]
  out.yaw = s.yaws[i]
}

/** Sample the interpolated pose at tMs. With clampEnds the pose clamps to
 * the first/last sample (ego); without, returns false once tMs is more than
 * EDGE_TOLERANCE_MS outside the track (actor hidden). */
export function samplePose(s: Samples, tMs: number, out: Pose, clampEnds: boolean): boolean {
  const n = s.n
  if (n === 0) return false
  if (tMs <= s.times[0]) {
    if (!clampEnds && s.times[0] - tMs > EDGE_TOLERANCE_MS) return false
    fill(out, s, 0)
    return true
  }
  if (tMs >= s.times[n - 1]) {
    if (!clampEnds && tMs - s.times[n - 1] > EDGE_TOLERANCE_MS) return false
    fill(out, s, n - 1)
    return true
  }
  const hi = lowerBound(s.times, tMs)
  const lo = hi - 1
  const f = (tMs - s.times[lo]) / (s.times[hi] - s.times[lo])
  out.x = s.xs[lo] + (s.xs[hi] - s.xs[lo]) * f
  out.y = s.ys[lo] + (s.ys[hi] - s.ys[lo]) * f
  out.z = s.zs[lo] + (s.zs[hi] - s.zs[lo]) * f
  out.yaw = lerpYaw(s.yaws[lo], s.yaws[hi], f)
  return true
}

/** Interpolated metric value at tMs, or NaN outside the series. */
export function sampleSeries(t: ArrayLike<number>, v: ArrayLike<number>, tMs: number): number {
  const n = t.length
  if (n === 0 || tMs < t[0] || tMs > t[n - 1]) return NaN
  const hi = lowerBound(t, tMs)
  if (hi === 0) return v[0]
  if (hi >= n) return v[n - 1]
  const lo = hi - 1
  const f = (tMs - t[lo]) / (t[hi] - t[lo] || 1)
  return v[lo] + (v[hi] - v[lo]) * f
}
