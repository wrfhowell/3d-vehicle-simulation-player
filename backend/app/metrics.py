"""Derived metric computation.

Metric series come from two places:
- /odom messages (~49Hz): speed, longitudinal accel, yaw, yaw rate
- actor tracks vs. the ego track (2Hz keyframes): nearest-actor distance,
  nearby-actor count

Every series has the same shape {name, unit, t, v} so adding new derived
metrics later is just another append.
"""

from __future__ import annotations

import math
from bisect import bisect_left

import numpy as np

from .models import ActorTrack, MetricSeries

NEARBY_RADIUS_M = 20.0


def quat_to_yaw(x: float, y: float, z: float, w: float) -> float:
    """Yaw (rotation about z, radians) of a quaternion."""
    return math.atan2(2.0 * (w * z + x * y), 1.0 - 2.0 * (y * y + z * z))


def interp_ego_xy(ego: list[list[float]], t_ms: float) -> tuple[float, float]:
    """Linearly interpolated ego (x, y) at t_ms. Ego rows are [t, x, y, z, yaw]."""
    times = [row[0] for row in ego]
    i = bisect_left(times, t_ms)
    if i <= 0:
        return ego[0][1], ego[0][2]
    if i >= len(ego):
        return ego[-1][1], ego[-1][2]
    a, b = ego[i - 1], ego[i]
    f = (t_ms - a[0]) / (b[0] - a[0]) if b[0] > a[0] else 0.0
    return a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])


def odom_metrics(odom: list[tuple[float, dict]]) -> list[MetricSeries]:
    """Series straight out of /odom. `odom` is [(t_ms, decoded_json), ...]."""
    t = [round(tm, 1) for tm, _ in odom]
    speed = [m["vel"]["x"] for _, m in odom]
    accel = [m["accel"]["x"] for _, m in odom]
    yaw_rate = [m["rotation_rate"]["z"] for _, m in odom]
    yaw = np.unwrap(
        [quat_to_yaw(m["orientation"]["x"], m["orientation"]["y"],
                     m["orientation"]["z"], m["orientation"]["w"]) for _, m in odom]
    )
    r = lambda vs: [round(float(v), 4) for v in vs]
    return [
        MetricSeries("speed", "m/s", t, r(speed)),
        MetricSeries("accel_longitudinal", "m/s²", t, r(accel)),
        MetricSeries("yaw", "rad", t, r(yaw)),
        MetricSeries("yaw_rate", "rad/s", t, r(yaw_rate)),
    ]


def actor_metrics(actors: list[ActorTrack], ego: list[list[float]]) -> list[MetricSeries]:
    """Nearest-actor distance and nearby-actor count at each annotation keyframe."""
    # Group actor positions by keyframe timestamp.
    by_time: dict[float, list[tuple[float, float]]] = {}
    for a in actors:
        for t_ms, x, y, *_ in a.keyframes:
            by_time.setdefault(t_ms, []).append((x, y))

    t_out, nearest, nearby = [], [], []
    for t_ms in sorted(by_time):
        ex, ey = interp_ego_xy(ego, t_ms)
        dists = [math.hypot(x - ex, y - ey) for x, y in by_time[t_ms]]
        t_out.append(t_ms)
        nearest.append(round(min(dists), 3))
        nearby.append(sum(1 for d in dists if d <= NEARBY_RADIUS_M))
    return [
        MetricSeries("nearest_actor_distance", "m", t_out, nearest),
        MetricSeries("nearby_actor_count", f"count ≤{NEARBY_RADIUS_M:.0f}m", t_out, nearby),
    ]
