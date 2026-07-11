"""Heuristic event tagging over the derived metric series.

- Turns: sustained yaw rate whose accumulated yaw change exceeds ~35°;
  sign gives direction (z-up, CCW positive = left).
- Stops: speed below 0.2 m/s for more than 1 s.
- Near miss: nearest-actor distance below 3 m.
"""

from __future__ import annotations

import math

from .metrics import interp_ego_xy
from .models import Event, MetricSeries

TURN_YAW_RATE_RAD_S = 0.12
TURN_MIN_YAW_RAD = math.radians(35)
STOP_SPEED_M_S = 0.2
STOP_MIN_MS = 1000.0
NEAR_MISS_M = 3.0


def _segments(t: list[float], mask: list[bool]) -> list[tuple[int, int]]:
    """Contiguous index ranges [i, j] where mask is true."""
    out, start = [], None
    for i, m in enumerate(mask):
        if m and start is None:
            start = i
        elif not m and start is not None:
            out.append((start, i - 1))
            start = None
    if start is not None:
        out.append((start, len(mask) - 1))
    return out


def _series(metrics: list[MetricSeries], name: str) -> MetricSeries:
    return next(m for m in metrics if m.name == name)


def tag_events(metrics: list[MetricSeries], ego: list[list[float]]) -> list[Event]:
    events: list[Event] = []

    def pos_at(t_ms: float) -> list[float]:
        x, y = interp_ego_xy(ego, t_ms)
        return [round(x, 2), round(y, 2)]

    yaw = _series(metrics, "yaw")
    yaw_rate = _series(metrics, "yaw_rate")
    for i0, i1 in _segments(yaw_rate.t, [abs(v) > TURN_YAW_RATE_RAD_S for v in yaw_rate.v]):
        dyaw = yaw.v[i1] - yaw.v[i0]
        if abs(dyaw) < TURN_MIN_YAW_RAD:
            continue
        kind = "left_turn" if dyaw > 0 else "right_turn"
        events.append(Event(
            t_start_ms=yaw.t[i0], t_end_ms=yaw.t[i1], type=kind,
            label=f"{'Left' if dyaw > 0 else 'Right'} turn ({math.degrees(abs(dyaw)):.0f}°)",
            position=pos_at(yaw.t[i0]),
        ))

    speed = _series(metrics, "speed")
    for i0, i1 in _segments(speed.t, [abs(v) < STOP_SPEED_M_S for v in speed.v]):
        if speed.t[i1] - speed.t[i0] < STOP_MIN_MS:
            continue
        events.append(Event(
            t_start_ms=speed.t[i0], t_end_ms=speed.t[i1], type="stop",
            label=f"Stopped for {(speed.t[i1] - speed.t[i0]) / 1000:.1f}s",
            position=pos_at(speed.t[i0]),
        ))

    dist = _series(metrics, "nearest_actor_distance")
    for i0, i1 in _segments(dist.t, [v < NEAR_MISS_M for v in dist.v]):
        events.append(Event(
            t_start_ms=dist.t[i0], t_end_ms=dist.t[i1], type="near_miss",
            label=f"Actor within {min(dist.v[i0:i1 + 1]):.1f}m of ego",
            position=pos_at(dist.t[i0]),
        ))

    events.sort(key=lambda e: e.t_start_ms)
    return events
