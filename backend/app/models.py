"""Data model for a preprocessed recording.

Everything the frontend needs for playback, derived once from the MCAP file
and cached as JSON (+ a PNG for the raster map). All timestamps are
milliseconds from the start of the recording; all poses are in the `map`
frame.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class ActorTrack:
    id: str
    category: str
    size: list[float]                 # [length, width, height] (cube size x/y/z)
    color: list[float]                # [r, g, b, a] 0-1
    keyframes: list[list[float]]      # [[t_ms, x, y, z, yaw], ...] sorted by t


@dataclass
class MetricSeries:
    name: str
    unit: str
    t: list[float]                    # ms from start
    v: list[float]


@dataclass
class Polyline:
    points: list[list[float]]         # [[x, y, z], ...]
    color: list[float]                # [r, g, b, a] 0-1
    thickness: float


@dataclass
class RasterMap:
    origin_x: float                   # world position of pixel (row 0, col 0)
    origin_y: float
    cell_size: float                  # meters per pixel
    width: int                        # columns (x direction)
    height: int                       # rows (y direction)
    # PNG row 0 corresponds to y = origin_y (world y grows with pixel row),
    # so the texture must be flipped vertically for conventional image display.


@dataclass
class Event:
    t_start_ms: float
    t_end_ms: float
    type: str                         # left_turn | right_turn | stop | near_miss
    label: str
    position: list[float]             # [x, y] ego position at event start


@dataclass
class Recording:
    id: str
    duration_ms: float
    start_time_ns: int
    end_time_ns: int
    keyframe_count: int               # number of /markers/annotations messages
    category_counts: dict[str, int]   # distinct actors per category
    ego: list[list[float]]            # [[t_ms, x, y, z, yaw], ...] ~130Hz
    actors: list[ActorTrack] = field(default_factory=list)
    metrics: list[MetricSeries] = field(default_factory=list)
    semantic_map: list[Polyline] = field(default_factory=list)
    raster_map: RasterMap | None = None
    events: list[Event] = field(default_factory=list)

    @property
    def meta(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "duration_ms": self.duration_ms,
            "start_time_ns": self.start_time_ns,
            "end_time_ns": self.end_time_ns,
            "keyframe_count": self.keyframe_count,
            "actor_count": len(self.actors),
            "category_counts": self.category_counts,
            "ego_sample_count": len(self.ego),
            "metric_names": [m.name for m in self.metrics],
            "event_count": len(self.events),
        }
