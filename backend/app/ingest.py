"""MCAP → Recording preprocessing.

One pass over the file restricted to the topics that matter for playback
(everything else — cameras, lidar, radar, diagnostics — is ~99% of the file
size and is skipped by the reader). Produces a compact Recording that the
frontend loads in one bulk call.
"""

from __future__ import annotations

import json
import logging
import math
from pathlib import Path
from typing import BinaryIO

import numpy as np
from mcap.decoder import DecoderFactory as McapDecoderFactory
from mcap.reader import make_reader
from mcap_protobuf.decoder import DecoderFactory as ProtobufDecoderFactory
from PIL import Image

from . import metrics as metrics_mod
from .events import tag_events
from .models import ActorTrack, Polyline, RasterMap, Recording

log = logging.getLogger(__name__)

TOPIC_ANNOTATIONS = "/markers/annotations"
TOPIC_TF = "/tf"
TOPIC_ODOM = "/odom"
TOPIC_SEMANTIC_MAP = "/semantic_map"
TOPIC_MAP = "/map"
TOPICS = [TOPIC_ANNOTATIONS, TOPIC_TF, TOPIC_ODOM, TOPIC_SEMANTIC_MAP, TOPIC_MAP]

EGO_PARENT_FRAME = "map"
EGO_CHILD_FRAME = "base_link"


class JsonDecoderFactory(McapDecoderFactory):
    """The /odom and /imu channels are json-encoded; mcap-protobuf only
    handles protobuf, so plug in a trivial json decoder alongside it."""

    def decoder_for(self, message_encoding, schema):
        if message_encoding == "json":
            return lambda data: json.loads(data)
        return None


def _yaw(q) -> float:
    return metrics_mod.quat_to_yaw(q.x, q.y, q.z, q.w)


def _grid_to_png(grid, png_path: Path) -> RasterMap:
    """Render a foxglove.Grid (A,B,G,R uint8 cells) to an RGBA PNG."""
    offsets = {f.name: f.offset for f in grid.fields}
    cols = grid.column_count
    stride = grid.row_stride
    rows = len(grid.data) // stride
    arr = np.frombuffer(grid.data, dtype=np.uint8).reshape(rows, stride)
    cells = arr[:, : cols * grid.cell_stride].reshape(rows, cols, grid.cell_stride)
    rgba = cells[..., [offsets["red"], offsets["green"], offsets["blue"], offsets["alpha"]]]
    Image.fromarray(rgba, "RGBA").save(png_path, optimize=True)
    return RasterMap(
        origin_x=grid.pose.position.x,
        origin_y=grid.pose.position.y,
        cell_size=grid.cell_size.x,
        width=cols,
        height=rows,
    )


def ingest(recording_id: str, mcap_path: Path, png_path: Path) -> Recording:
    with open(mcap_path, "rb") as f:
        return _ingest(recording_id, f, png_path)


def _ingest(recording_id: str, f: BinaryIO, png_path: Path) -> Recording:
    reader = make_reader(f, decoder_factories=[ProtobufDecoderFactory(), JsonDecoderFactory()])
    stats = reader.get_summary().statistics
    t0_ns = stats.message_start_time

    def to_ms(log_time_ns: int) -> float:
        return round((log_time_ns - t0_ns) / 1e6, 1)

    actors: dict[str, ActorTrack] = {}
    ego: list[list[float]] = []
    odom: list[tuple[float, dict]] = []
    semantic: list[Polyline] = []
    raster: RasterMap | None = None
    keyframe_count = 0

    for _, channel, message, decoded in reader.iter_decoded_messages(topics=TOPICS):
        t_ms = to_ms(message.log_time)
        topic = channel.topic

        if topic == TOPIC_ANNOTATIONS:
            keyframe_count += 1
            for e in decoded.entities:
                if not e.cubes:
                    continue
                cube = e.cubes[0]
                track = actors.get(e.id)
                if track is None:
                    meta = {kv.key: kv.value for kv in e.metadata}
                    track = actors[e.id] = ActorTrack(
                        id=e.id,
                        category=meta.get("category", "unknown"),
                        size=[round(cube.size.x, 3), round(cube.size.y, 3), round(cube.size.z, 3)],
                        color=[round(c, 4) for c in (cube.color.r, cube.color.g, cube.color.b, cube.color.a)],
                        keyframes=[],
                    )
                p = cube.pose.position
                track.keyframes.append(
                    [t_ms, round(p.x, 3), round(p.y, 3), round(p.z, 3), round(_yaw(cube.pose.orientation), 4)]
                )

        elif topic == TOPIC_TF:
            if decoded.parent_frame_id == EGO_PARENT_FRAME and decoded.child_frame_id == EGO_CHILD_FRAME:
                tr = decoded.translation
                ego.append([t_ms, round(tr.x, 3), round(tr.y, 3), round(tr.z, 3),
                            round(_yaw(decoded.rotation), 4)])

        elif topic == TOPIC_ODOM:
            odom.append((t_ms, decoded))

        elif topic == TOPIC_SEMANTIC_MAP:
            for e in decoded.entities:
                for line in e.lines:
                    semantic.append(Polyline(
                        points=[[round(p.x, 3), round(p.y, 3), round(p.z, 3)] for p in line.points],
                        color=[round(c, 4) for c in (line.color.r, line.color.g, line.color.b, line.color.a)],
                        thickness=line.thickness,
                    ))

        elif topic == TOPIC_MAP:
            raster = _grid_to_png(decoded, png_path)

    category_counts: dict[str, int] = {}
    for track in actors.values():
        category_counts[track.category] = category_counts.get(track.category, 0) + 1

    all_metrics = metrics_mod.odom_metrics(odom) + metrics_mod.actor_metrics(list(actors.values()), ego)

    rec = Recording(
        id=recording_id,
        duration_ms=round((stats.message_end_time - t0_ns) / 1e6, 1),
        start_time_ns=t0_ns,
        end_time_ns=stats.message_end_time,
        keyframe_count=keyframe_count,
        category_counts=category_counts,
        ego=ego,
        actors=sorted(actors.values(), key=lambda a: a.id),
        metrics=all_metrics,
        semantic_map=semantic,
        raster_map=raster,
        events=tag_events(all_metrics, ego),
    )
    log.info(
        "ingested %s: %d actors (%d categories), %d keyframes, %d ego samples, %.0fms",
        recording_id, len(rec.actors), len(category_counts), keyframe_count, len(ego), rec.duration_ms,
    )
    return rec
