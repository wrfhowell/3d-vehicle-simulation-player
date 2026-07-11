/** Semantic map: all lane-boundary polylines merged into one LineSegments
 * (single draw call), vertex-colored, floated slightly above the raster. */

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Polyline } from '../api'

const Z_OFFSET = 0.03

export function SemanticMap({ lines }: { lines: Polyline[] }) {
  const geometry = useMemo(() => {
    const positions: number[] = []
    const colors: number[] = []
    for (const line of lines) {
      const [r, g, b] = line.color
      for (let i = 0; i + 1 < line.points.length; i++) {
        const a = line.points[i]
        const c = line.points[i + 1]
        positions.push(a[0], a[1], (a[2] ?? 0) + Z_OFFSET, c[0], c[1], (c[2] ?? 0) + Z_OFFSET)
        colors.push(r, g, b, r, g, b)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    return geo
  }, [lines])

  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <lineSegments geometry={geometry} frustumCulled={false}>
      <lineBasicMaterial vertexColors />
    </lineSegments>
  )
}
