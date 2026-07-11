/** Camera setup + optional follow-ego mode. On recording load the camera is
 * placed above/behind the ego's start pose; in follow mode the orbit target
 * tracks the ego while preserving the user's orbit offset. */

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { samplePose, type Pose, type PreparedTrack } from '../playback/interp'
import { usePlayback } from '../playback/clock'
import { useViewer } from '../state/viewer'

const pose: Pose = { x: 0, y: 0, z: 0, yaw: 0 }

export function CameraRig({ track }: { track: PreparedTrack | null }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
  const framedFor = useRef<PreparedTrack | null>(null)

  useEffect(() => {
    if (!track || !controls || framedFor.current === track) return
    framedFor.current = track
    if (!samplePose(track.ego, 0, pose, true)) return
    camera.up.set(0, 0, 1)
    // behind the ego relative to its initial heading, looking down at ~45°
    const back = 45
    camera.position.set(pose.x - Math.cos(pose.yaw) * back, pose.y - Math.sin(pose.yaw) * back, 55)
    controls.target.set(pose.x, pose.y, 0)
    controls.update()
  }, [track, controls, camera])

  useFrame(() => {
    if (!track || !controls) return
    if (!useViewer.getState().followEgo) return
    const tMs = usePlayback.getState().tMs
    if (!samplePose(track.ego, tMs, pose, true)) return
    const dx = pose.x - controls.target.x
    const dy = pose.y - controls.target.y
    if (dx === 0 && dy === 0) return
    camera.position.x += dx
    camera.position.y += dy
    controls.target.set(pose.x, pose.y, 0)
    controls.update()
  })

  return null
}
