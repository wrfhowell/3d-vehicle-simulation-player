/** All dynamic actors as a single InstancedMesh (one draw call for ~226
 * boxes). Per-instance matrix is rebuilt every frame from the interpolated
 * pose; actors with no bracketing keyframes at t are collapsed to scale 0. */

import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { samplePose, type Pose, type PreparedTrack } from '../playback/interp'
import { usePlayback } from '../playback/clock'

const pose: Pose = { x: 0, y: 0, z: 0, yaw: 0 }

export function Actors({ track }: { track: PreparedTrack }) {
  const mesh = useMemo(() => {
    const geometry = new THREE.BoxGeometry(1, 1, 1)
    const material = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.95 })
    const m = new THREE.InstancedMesh(geometry, material, track.actors.length)
    m.frustumCulled = false
    const color = new THREE.Color()
    track.actors.forEach((a, i) => {
      m.setColorAt(i, color.setRGB(a.color[0], a.color[1], a.color[2]))
    })
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    return m
  }, [track])

  useEffect(() => {
    return () => {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
      mesh.dispose()
    }
  }, [mesh])

  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame(() => {
    const tMs = usePlayback.getState().tMs
    for (let i = 0; i < track.actors.length; i++) {
      const actor = track.actors[i]
      if (samplePose(actor.samples, tMs, pose, false)) {
        dummy.position.set(pose.x, pose.y, pose.z)
        dummy.rotation.set(0, 0, pose.yaw)
        dummy.scale.set(actor.size[0], actor.size[1], actor.size[2])
      } else {
        dummy.position.set(0, 0, -1000)
        dummy.scale.setScalar(0.0001)
      }
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return <primitive object={mesh} />
}
