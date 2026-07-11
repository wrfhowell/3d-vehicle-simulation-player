"""Recording store: S3 listing/download, ingest pipeline, derived cache.

Lifecycle of a recording id:
  available (on S3) → downloading → ingesting → ready
Local .mcap files pre-placed in data/ skip the download. The derived output
is cached to data/<id>.derived.json (+ <id>.map.png) so re-ingestion after a
restart is instant.
"""

from __future__ import annotations

import dataclasses
import json
import logging
import re
import threading
from pathlib import Path
from typing import Any
from xml.etree import ElementTree

import httpx

from .ingest import ingest

log = logging.getLogger(__name__)

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
S3_BASE = "https://sim-playback-test-data.s3.us-west-2.amazonaws.com"
S3_PREFIX = "mcap/"
_ID_RE = re.compile(r"(scene-\d+)")


def _id_from_name(name: str) -> str | None:
    m = _ID_RE.search(name)
    return m.group(1) if m else None


class RecordingStore:
    def __init__(self, data_dir: Path = DATA_DIR):
        self.data_dir = data_dir
        self.data_dir.mkdir(exist_ok=True)
        self._lock = threading.Lock()
        # id → {status, progress, error, s3_key, size_bytes}
        self._status: dict[str, dict[str, Any]] = {}
        # id → fully derived recording as a plain dict, ready to serve
        self._recordings: dict[str, dict[str, Any]] = {}
        self._s3_keys: dict[str, str] = {}
        self._discover()

    # ---------- paths ----------

    def _mcap_path(self, rid: str) -> Path:
        key = self._s3_keys.get(rid)
        name = Path(key).name if key else f"{rid}.mcap"
        return self.data_dir / name

    def _derived_path(self, rid: str) -> Path:
        return self.data_dir / f"{rid}.derived.json"

    def png_path(self, rid: str) -> Path:
        return self.data_dir / f"{rid}.map.png"

    # ---------- discovery ----------

    def _discover(self) -> None:
        """Merge S3 listing with pre-placed local files."""
        for entry in self._list_s3():
            rid = _id_from_name(entry["key"])
            if not rid:
                continue
            self._s3_keys[rid] = entry["key"]
            self._status[rid] = {"status": "available", "progress": 0.0, "error": None,
                                 "size_bytes": entry["size"]}
        for p in self.data_dir.glob("*.mcap"):
            rid = _id_from_name(p.name)
            if not rid:
                continue
            st = self._status.setdefault(rid, {"status": "available", "progress": 0.0,
                                               "error": None, "size_bytes": p.stat().st_size})
            st["status"] = "downloaded"
            st["progress"] = 1.0
        for p in self.data_dir.glob("*.derived.json"):
            rid = _id_from_name(p.name)
            if rid:
                st = self._status.setdefault(rid, {"status": "ready", "progress": 1.0,
                                                   "error": None, "size_bytes": None})
                st["status"] = "ready"

    def _list_s3(self) -> list[dict[str, Any]]:
        try:
            resp = httpx.get(S3_BASE, params={"list-type": "2", "prefix": S3_PREFIX}, timeout=10)
            resp.raise_for_status()
        except httpx.HTTPError as exc:
            log.warning("S3 listing failed (%s); falling back to local files only", exc)
            return []
        ns = "{http://s3.amazonaws.com/doc/2006-03-01/}"
        out = []
        for contents in ElementTree.fromstring(resp.content).iter(f"{ns}Contents"):
            key = contents.findtext(f"{ns}Key", "")
            size = int(contents.findtext(f"{ns}Size", "0"))
            if key.endswith(".mcap"):
                out.append({"key": key, "size": size})
        return out

    # ---------- public API ----------

    def list_recordings(self) -> list[dict[str, Any]]:
        with self._lock:
            return [
                {"id": rid, "size_bytes": st["size_bytes"], "status": st["status"],
                 "progress": round(st["progress"], 3), "error": st["error"]}
                for rid, st in sorted(self._status.items())
            ]

    def status(self, rid: str) -> dict[str, Any] | None:
        with self._lock:
            st = self._status.get(rid)
            if st is None:
                return None
            return {"id": rid, "status": st["status"], "progress": round(st["progress"], 3),
                    "error": st["error"]}

    def get_recording(self, rid: str) -> dict[str, Any] | None:
        """The derived recording dict if ready, else None (kick off the
        download/ingest pipeline in the background)."""
        with self._lock:
            if rid not in self._status:
                return None
            if rid in self._recordings:
                return self._recordings[rid]
            status = self._status[rid]["status"]
            if status in ("downloading", "ingesting"):
                return None  # already in flight

        # Cached derived output from a previous run loads synchronously (fast).
        derived = self._derived_path(rid)
        if derived.exists():
            rec = json.loads(derived.read_text())
            with self._lock:
                self._recordings[rid] = rec
                self._status[rid].update(status="ready", progress=1.0)
            return rec

        threading.Thread(target=self._pipeline, args=(rid,), daemon=True).start()
        return None

    # ---------- pipeline ----------

    def _set(self, rid: str, **kwargs: Any) -> None:
        with self._lock:
            self._status[rid].update(**kwargs)

    def _pipeline(self, rid: str) -> None:
        try:
            mcap_path = self._mcap_path(rid)
            if not mcap_path.exists():
                self._download(rid, mcap_path)
            self._set(rid, status="ingesting", progress=0.0, error=None)
            rec = ingest(rid, mcap_path, self.png_path(rid))
            rec_dict = dataclasses.asdict(rec)
            self._derived_path(rid).write_text(json.dumps(rec_dict, separators=(",", ":")))
            with self._lock:
                self._recordings[rid] = rec_dict
                self._status[rid].update(status="ready", progress=1.0)
        except Exception as exc:
            log.exception("pipeline failed for %s", rid)
            self._set(rid, status="error", error=str(exc))

    def _download(self, rid: str, dest: Path) -> None:
        key = self._s3_keys.get(rid)
        if key is None:
            raise FileNotFoundError(f"{rid}: no local file and no S3 key")
        self._set(rid, status="downloading", progress=0.0, error=None)
        part = dest.with_suffix(".part")
        with httpx.stream("GET", f"{S3_BASE}/{key}", timeout=httpx.Timeout(30, read=120)) as resp:
            resp.raise_for_status()
            total = int(resp.headers.get("content-length", 0)) or None
            done = 0
            with open(part, "wb") as f:
                for chunk in resp.iter_bytes(chunk_size=1 << 20):
                    f.write(chunk)
                    done += len(chunk)
                    if total:
                        self._set(rid, progress=done / total)
        part.rename(dest)
        self._set(rid, status="downloaded", progress=1.0)
