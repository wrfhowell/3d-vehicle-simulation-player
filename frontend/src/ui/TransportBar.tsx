/** Transport bar: play/pause, ms-precision scrubber with event markers,
 * time readout, speed selector, follow-ego toggle. */

import { useViewer } from '../state/viewer'
import { usePlayback, formatTime } from '../playback/clock'

const SPEEDS = [0.25, 0.5, 1, 2, 4]

const EVENT_COLORS: Record<string, string> = {
  left_turn: '#ffca28',
  right_turn: '#ffca28',
  stop: '#90a4ae',
  near_miss: '#ef5350',
}

export function TransportBar() {
  const tMs = usePlayback((s) => s.tMs)
  const durationMs = usePlayback((s) => s.durationMs)
  const playing = usePlayback((s) => s.playing)
  const speed = usePlayback((s) => s.speed)
  const { toggle, seek, setSpeed } = usePlayback.getState()
  const events = useViewer((s) => s.events)
  const followEgo = useViewer((s) => s.followEgo)
  const setFollowEgo = useViewer((s) => s.setFollowEgo)
  const disabled = durationMs <= 0

  return (
    <footer className="transport">
      <button className="play-btn" onClick={toggle} disabled={disabled} title="Play/pause (space)">
        {playing ? '⏸' : '▶'}
      </button>
      <span className="time mono">{formatTime(tMs)}</span>
      <div className="scrubber">
        <input
          type="range"
          min={0}
          max={Math.max(durationMs, 1)}
          step={1}
          value={tMs}
          disabled={disabled}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <div className="markers">
          {durationMs > 0 &&
            events.map((ev, i) => (
              <div
                key={i}
                className="marker"
                title={`${ev.label} @ ${formatTime(ev.t_start_ms)}`}
                style={{
                  left: `${(ev.t_start_ms / durationMs) * 100}%`,
                  width: `${Math.max(((ev.t_end_ms - ev.t_start_ms) / durationMs) * 100, 0.4)}%`,
                  background: EVENT_COLORS[ev.type] ?? '#7e57c2',
                }}
                onClick={() => seek(ev.t_start_ms)}
              />
            ))}
        </div>
      </div>
      <span className="time mono">{formatTime(durationMs)}</span>
      <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} disabled={disabled}>
        {SPEEDS.map((s) => (
          <option key={s} value={s}>
            {s}×
          </option>
        ))}
      </select>
      <label className="follow">
        <input type="checkbox" checked={followEgo} onChange={(e) => setFollowEgo(e.target.checked)} />
        follow ego
      </label>
    </footer>
  )
}
