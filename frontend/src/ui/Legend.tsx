/** Category → color legend, derived from the loaded actor tracks. */

import { useMemo } from 'react'
import { useViewer } from '../state/viewer'

export function Legend() {
  const track = useViewer((s) => s.track)

  const entries = useMemo(() => {
    if (!track) return []
    const byCategory = new Map<string, { color: [number, number, number]; count: number }>()
    for (const a of track.actors) {
      const e = byCategory.get(a.category)
      if (e) e.count++
      else byCategory.set(a.category, { color: a.color, count: 1 })
    }
    return [...byCategory.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .map(([category, { color, count }]) => ({
        category: category.split('.').slice(-2).join('.'),
        css: `rgb(${color.map((c) => Math.round(c * 255)).join(',')})`,
        count,
      }))
  }, [track])

  if (entries.length === 0) return null

  return (
    <div className="legend overlay">
      {entries.map((e) => (
        <div key={e.category}>
          <span className="chip" style={{ background: e.css }} />
          {e.category} <span className="count">×{e.count}</span>
        </div>
      ))}
    </div>
  )
}
