/** Ego vehicle: distinct box + heading arrow at the interpolated 130Hz tf
 * pose. Pose z is base_link (ground), so geometry is lifted by half height. */

import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { samplePose, type Pose, type PreparedTrack } from '../playback/interp'
import { usePlayback } from '../playback/clock'

const EGO_SIZE = { length: 4.1, width: 1.7, height: 1.5 }
const pose: Pose = { x: 0, y: 0, z: 0, yaw: 0 }

export function EgoVehicle({ track }: { track: PreparedTrack }) {
  const group = useRef<THREE.Group>(null!)

  useFrame(() => {
    const tMs = usePlayback.getState().tMs
    if (samplePose(track.ego, tMs, pose, true)) {
      group.current.position.set(pose.x, pose.y, pose.z)
      group.current.rotation.set(0, 0, pose.yaw)
    }
  })

  return (
    <group ref={group}>
      <mesh position={[0, 0, EGO_SIZE.height / 2]}>
        <boxGeometry args={[EGO_SIZE.length, EGO_SIZE.width, EGO_SIZE.height]} />
        <meshLambertMaterial color="#00e5ff" emissive="#005a66" />
      </mesh>
      {/* heading arrow (cone default points +y; yaw 0 = +x forward) */}
      <mesh position={[EGO_SIZE.length / 2 + 0.7, 0, EGO_SIZE.height / 2]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.5, 1.2, 12]} />
        <meshLambertMaterial color="#00e5ff" emissive="#005a66" />
      </mesh>
    </group>
  )
}
