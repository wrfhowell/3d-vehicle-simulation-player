/** Playback clock: single source of truth for sim time. Advanced by the
 * render loop (ClockDriver's useFrame) while playing; seek sets it directly.
 * The 3D scene reads tMs imperatively via usePlayback.getState() each frame,
 * so per-frame updates never re-render the scene graph. */

import { create } from 'zustand'

interface PlaybackState {
  tMs: number
  durationMs: number
  playing: boolean
  speed: number
  play: () => void
  pause: () => void
  toggle: () => void
  seek: (tMs: number) => void
  seekBy: (deltaMs: number) => void
  setSpeed: (speed: number) => void
  /** Advance by a wall-clock delta (ms); pauses at the end. */
  tick: (dtMs: number) => void
  reset: (durationMs: number) => void
}

const clamp = (t: number, max: number) => Math.min(Math.max(t, 0), max)

export const usePlayback = create<PlaybackState>()((set, get) => ({
  tMs: 0,
  durationMs: 0,
  playing: false,
  speed: 1,
  play: () => {
    const { tMs, durationMs } = get()
    // pressing play at the end restarts, like a video player
    set(tMs >= durationMs && durationMs > 0 ? { playing: true, tMs: 0 } : { playing: true })
  },
  pause: () => set({ playing: false }),
  toggle: () => (get().playing ? get().pause() : get().play()),
  seek: (tMs) => set({ tMs: clamp(tMs, get().durationMs) }),
  seekBy: (deltaMs) => get().seek(get().tMs + deltaMs),
  setSpeed: (speed) => set({ speed }),
  tick: (dtMs) => {
    const { tMs, durationMs, speed, playing } = get()
    if (!playing || durationMs <= 0) return
    const t = tMs + dtMs * speed
    if (t >= durationMs) set({ tMs: durationMs, playing: false })
    else set({ tMs: t })
  },
  reset: (durationMs) => set({ durationMs, tMs: 0, playing: false }),
}))

export function formatTime(tMs: number): string {
  const ms = Math.max(0, Math.round(tMs))
  const m = Math.floor(ms / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const frac = ms % 1000
  return `${m}:${String(s).padStart(2, '0')}.${String(frac).padStart(3, '0')}`
}
