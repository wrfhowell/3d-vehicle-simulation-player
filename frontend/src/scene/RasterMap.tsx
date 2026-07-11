/** Raster map: one textured plane. PNG row 0 corresponds to world
 * y = origin_y (y grows with pixel row), which matches WebGL's flipY=false
 * texture orientation with PlaneGeometry's uv(0,0) at min-x/min-y. */

import { useLayoutEffect } from 'react'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import type { RasterMeta } from '../api'

export function RasterMap({ raster }: { raster: RasterMeta }) {
  const texture = useTexture(raster.url)

  useLayoutEffect(() => {
    texture.flipY = false
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    texture.needsUpdate = true
  }, [texture])

  const w = raster.width * raster.cell_size
  const h = raster.height * raster.cell_size

  return (
    <mesh position={[raster.origin_x + w / 2, raster.origin_y + h / 2, -0.15]}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  )
}
