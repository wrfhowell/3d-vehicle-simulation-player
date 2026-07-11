/** The 3D viewport: r3f Canvas composing map layers, actors, ego, camera
 * rig, clock driver and FPS meter. World coords = map frame (z-up). */

import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useViewer } from '../state/viewer'
import { Actors } from './Actors'
import { EgoVehicle } from './EgoVehicle'
import { RasterMap } from './RasterMap'
import { SemanticMap } from './SemanticMap'
import { CameraRig } from './CameraRig'
import { ClockDriver, FpsMeter } from './ClockDriver'

export function Viewport() {
  const track = useViewer((s) => s.track)
  const map = useViewer((s) => s.map)

  return (
    <Canvas
      camera={{ fov: 55, near: 0.5, far: 8000, up: [0, 0, 1], position: [0, -50, 55] }}
      dpr={[1, 2]}
    >
      <color attach="background" args={['#14161c']} />
      <ambientLight intensity={1.1} />
      <directionalLight position={[200, 100, 300]} intensity={1.6} />
      <Suspense fallback={null}>
        {map?.raster && <RasterMap raster={map.raster} />}
      </Suspense>
      {map && map.semantic.length > 0 && <SemanticMap lines={map.semantic} />}
      {track && (
        <>
          <Actors track={track} />
          <EgoVehicle track={track} />
        </>
      )}
      <OrbitControls makeDefault maxPolarAngle={Math.PI / 2 - 0.02} />
      <CameraRig track={track} />
      <ClockDriver />
      <FpsMeter />
    </Canvas>
  )
}
