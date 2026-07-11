/** Tagged events (turns, stops, near-misses): clicking one seeks there. */

import { useViewer } from '../state/viewer'
import { usePlayback, formatTime } from '../playback/clock'

const BADGES: Record<string, string> = {
  left_turn: '↰',
  right_turn: '↱',
  stop: '⏹',
  near_miss: '⚠',
}

export function EventsPanel() {
  const events = useViewer((s) => s.events)
  const seek = usePlayback((s) => s.seek)
  if (events.length === 0) return null

  return (
    <div className="events">
      <h2>Events</h2>
      <ul>
        {events.map((ev, i) => (
          <li key={i} onClick={() => seek(ev.t_start_ms)} title="Click to seek">
            <span className={`badge ${ev.type}`}>{BADGES[ev.type] ?? '•'}</span>
            <span className="ev-label">{ev.label}</span>
            <span className="ev-time mono">{formatTime(ev.t_start_ms)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
