/** Metrics sidebar: one uPlot chart per series (canvas — fast), with a
 * playhead line synced to the playback clock, a live value readout, hover
 * crosshair synced across charts, and click-to-seek. */

import { useEffect, useRef } from 'react'
import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'
import type { MetricSeries } from '../api'
import { usePlayback } from '../playback/clock'
import { sampleSeries } from '../playback/interp'
import { useViewer } from '../state/viewer'

const STROKES = ['#4fc3f7', '#ffb74d', '#aed581', '#f06292', '#ba68c8', '#4db6ac', '#fff176']

function MetricChart({ series, durationMs, stroke }: { series: MetricSeries; durationMs: number; stroke: string }) {
  const holder = useRef<HTMLDivElement>(null)
  const valueEl = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = holder.current!
    const u = new uPlot(
      {
        width: el.clientWidth || 300,
        height: 96,
        scales: { x: { time: false, range: [0, durationMs / 1000] } },
        series: [{}, { stroke, width: 1.5, points: { show: false } }],
        axes: [
          { stroke: '#8b93a7', size: 26, grid: { stroke: '#262a35' }, ticks: { stroke: '#262a35' } },
          { stroke: '#8b93a7', size: 42, grid: { stroke: '#262a35' }, ticks: { stroke: '#262a35' } },
        ],
        cursor: { y: false, points: { show: false }, sync: { key: 'metrics' } },
        legend: { show: false },
      },
      [series.t.map((t) => t / 1000), series.v],
      el,
    )

    const playhead = document.createElement('div')
    playhead.className = 'playhead'
    u.over.appendChild(playhead)

    const update = (tMs: number) => {
      playhead.style.transform = `translateX(${u.valToPos(tMs / 1000, 'x')}px)`
      if (valueEl.current) {
        const v = sampleSeries(series.t, series.v, tMs)
        valueEl.current.textContent = Number.isNaN(v) ? '—' : v.toFixed(2)
      }
    }
    update(usePlayback.getState().tMs)
    const unsub = usePlayback.subscribe((s) => update(s.tMs))

    const onClick = (e: MouseEvent) => {
      usePlayback.getState().seek(u.posToVal(e.offsetX, 'x') * 1000)
    }
    u.over.addEventListener('click', onClick)

    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0) u.setSize({ width: el.clientWidth, height: 96 })
    })
    ro.observe(el)

    return () => {
      ro.disconnect()
      unsub()
      u.over.removeEventListener('click', onClick)
      u.destroy()
    }
  }, [series, durationMs, stroke])

  return (
    <div className="chart">
      <header>
        <span className="chart-name">{series.name.replaceAll('_', ' ')}</span>
        <span className="chart-value mono">
          <span ref={valueEl}>—</span> {series.unit}
        </span>
      </header>
      <div ref={holder} />
    </div>
  )
}

export function MetricsSidebar() {
  const metrics = useViewer((s) => s.metrics)
  const track = useViewer((s) => s.track)

  return (
    <div className="metrics">
      <h2>Metrics</h2>
      {metrics.length === 0 && <p className="hint">No recording loaded.</p>}
      {track &&
        metrics.map((m, i) => (
          <MetricChart
            key={`${m.name}`}
            series={m}
            durationMs={track.durationMs}
            stroke={STROKES[i % STROKES.length]}
          />
        ))}
    </div>
  )
}
