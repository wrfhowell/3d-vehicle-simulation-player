/** ClockDriver advances the playback clock from the render loop; FpsMeter
 * publishes a rolling render-FPS (required by the spec) twice a second. */

import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { usePlayback } from '../playback/clock'
import { useViewer } from '../state/viewer'

export function ClockDriver() {
  useFrame((_, delta) => {
    // clamp huge deltas (tab was backgrounded) so time doesn't jump
    usePlayback.getState().tick(Math.min(delta, 0.25) * 1000)
  })
  return null
}

export function FpsMeter() {
  const frames = useRef(0)
  const windowStart = useRef(performance.now())

  useFrame(() => {
    frames.current++
    const now = performance.now()
    const elapsed = now - windowStart.current
    if (elapsed >= 500) {
      useViewer.setState({ fps: Math.round((frames.current * 1000) / elapsed) })
      frames.current = 0
      windowStart.current = now
    }
  })
  return null
}
