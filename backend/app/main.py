"""FastAPI app for the simulation playback viewer.

GET /api/recordings                     → list with download/ingest status
GET /api/recordings/{id}                → meta (kicks off download+ingest; poll while not ready)
GET /api/recordings/{id}/map            → semantic polylines + raster metadata
GET /api/recordings/{id}/map/raster.png → PNG texture for the raster map
GET /api/recordings/{id}/track          → bulk playback buffer (ego + actor tracks)
GET /api/recordings/{id}/metrics        → all metric series
GET /api/recordings/{id}/events         → heuristically tagged events

While a recording is downloading/ingesting, data endpoints return 202 with
the current status so the frontend can poll.
"""

from __future__ import annotations

import logging
from bisect import bisect_left, bisect_right
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from .cache import RecordingStore

logging.basicConfig(level=logging.INFO)

app = FastAPI(title="Simulation Playback Viewer API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

store = RecordingStore()


def _get_ready(rid: str) -> dict[str, Any]:
    """The derived recording, or raise 404 (unknown) / 202-ish (in flight)."""
    rec = store.get_recording(rid)
    if rec is not None:
        return rec
    status = store.status(rid)
    if status is None:
        raise HTTPException(404, f"unknown recording: {rid}")
    if status["status"] == "error":
        raise HTTPException(500, f"ingest failed: {status['error']}")
    raise NotReady(status)


class NotReady(Exception):
    def __init__(self, status: dict[str, Any]):
        self.status = status


@app.exception_handler(NotReady)
async def not_ready_handler(_, exc: NotReady):
    return JSONResponse(status_code=202, content=exc.status)


@app.get("/api/recordings")
def list_recordings():
    return store.list_recordings()


@app.get("/api/recordings/{rid}")
def recording_meta(rid: str):
    rec = store.get_recording(rid)
    status = store.status(rid)
    if status is None:
        raise HTTPException(404, f"unknown recording: {rid}")
    body: dict[str, Any] = dict(status)
    if rec is not None:
        body["meta"] = _meta(rec)
    return body


def _meta(rec: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": rec["id"],
        "duration_ms": rec["duration_ms"],
        "start_time_ns": rec["start_time_ns"],
        "end_time_ns": rec["end_time_ns"],
        "keyframe_count": rec["keyframe_count"],
        "actor_count": len(rec["actors"]),
        "category_counts": rec["category_counts"],
        "ego_sample_count": len(rec["ego"]),
        "metric_names": [m["name"] for m in rec["metrics"]],
        "event_count": len(rec["events"]),
    }


@app.get("/api/recordings/{rid}/map")
def recording_map(rid: str):
    rec = _get_ready(rid)
    raster = dict(rec["raster_map"]) if rec["raster_map"] else None
    if raster:
        raster["url"] = f"/api/recordings/{rid}/map/raster.png"
    return {"semantic": rec["semantic_map"], "raster": raster}


@app.get("/api/recordings/{rid}/map/raster.png")
def raster_png(rid: str):
    _get_ready(rid)
    path = store.png_path(rid)
    if not path.exists():
        raise HTTPException(404, "no raster map for this recording")
    return FileResponse(path, media_type="image/png")


def _window(samples: list[list[float]], start_ms: float | None, end_ms: float | None) -> list[list[float]]:
    """Slice [t, ...] rows to the window, keeping one bracketing sample on
    each side so the client can still interpolate at the window edges."""
    if start_ms is None and end_ms is None:
        return samples
    times = [row[0] for row in samples]
    lo = max(0, bisect_left(times, start_ms) - 1) if start_ms is not None else 0
    hi = min(len(samples), bisect_right(times, end_ms) + 1) if end_ms is not None else len(samples)
    return samples[lo:hi]


@app.get("/api/recordings/{rid}/track")
def track(rid: str, start_ms: float | None = None, end_ms: float | None = None):
    rec = _get_ready(rid)
    actors = [
        {**a, "keyframes": kf}
        for a in rec["actors"]
        if (kf := _window(a["keyframes"], start_ms, end_ms))
    ]
    return {
        "duration_ms": rec["duration_ms"],
        "ego": _window(rec["ego"], start_ms, end_ms),
        "actors": actors,
    }


@app.get("/api/recordings/{rid}/metrics")
def metrics(rid: str):
    return {"metrics": _get_ready(rid)["metrics"]}


@app.get("/api/recordings/{rid}/events")
def events(rid: str):
    return {"events": _get_ready(rid)["events"]}
