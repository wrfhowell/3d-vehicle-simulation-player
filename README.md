# 3D Vehicle Simulation Player

A "YouTube-like" 3D playback viewer for vehicle-simulation recordings. Pick a recording, watch the ego vehicle and surrounding actors move through the scene in 3D, play/pause/scrub with millisecond precision, orbit the camera, and follow live metric plots and tagged events in the sidebar.

![Simulation playback viewer showing scene-0553: an intersection with actor bounding boxes over the raster map, metric plots, and events](docs/screenshot.png)

Recordings are [NuScenes v1.0-mini](https://www.nuscenes.org/) scenes converted to MCAP by Foxglove (~500 MB each, ~19 s duration). Sensor data (cameras/lidar/radar — ~99% of the file size) is dropped at ingest; the viewer focuses on actor bounding boxes, map layers, ego metrics, and playback performance.

## Architecture

The key insight: once sensor data is dropped, an entire recording's playback payload is only ~1–2 MB. So the backend preprocesses each MCAP once into a compact derived structure, and the frontend loads the whole recording in a single bulk call. All scrubbing and interpolation then happen client-side with zero network latency — actor keyframes are 2 Hz and the ego pose is ~130 Hz, and the client interpolates (lerp position, shortest-arc lerp yaw) every animation frame for smooth 60 fps motion.

```
backend/                      Python + FastAPI
  app/main.py                 API endpoints + CORS
  app/ingest.py               MCAP → derived recording (actors, ego, map, metrics)
  app/metrics.py              metric series from /odom + actor tracks (numpy)
  app/events.py               heuristic event tagging (stops, turns, near-misses)
  app/cache.py                S3 download + local MCAP cache + derived JSON/PNG cache
  data/                       cached .mcap files and derived output (gitignored)

frontend/                     React + TypeScript + Vite
  src/api.ts                  typed API client
  src/playback/               rAF-driven playback clock + keyframe interpolation
  src/scene/                  react-three-fiber scene: instanced actor cubes, ego
                              vehicle, raster map plane, semantic polylines, camera rig
  src/ui/                     transport bar, metrics sidebar (uPlot), events panel,
                              recording picker, category legend
  src/state/viewer.ts         zustand store (scene reads time via refs, no re-renders)
```

### API

| Endpoint | Returns |
|---|---|
| `GET /api/recordings` | list of recordings with download/ingest status |
| `GET /api/recordings/{id}` | metadata (kicks off download + ingest; poll while not ready) |
| `GET /api/recordings/{id}/map` | semantic polylines + raster map metadata |
| `GET /api/recordings/{id}/map/raster.png` | raster map PNG texture |
| `GET /api/recordings/{id}/track` | bulk playback buffer: ego + all actor tracks (optional `?start_ms&end_ms` window) |
| `GET /api/recordings/{id}/metrics` | all metric time series |
| `GET /api/recordings/{id}/events` | heuristically tagged events |

While a recording is downloading or ingesting, data endpoints return `202` with the current status so the frontend can poll. The first request for a recording triggers a one-time S3 download and ingest; the derived output is cached to `backend/data/<id>.derived.json` (+ `.map.png`) so subsequent loads are instant.

## Features

- **Playback**: play/pause (space), millisecond-precision scrubbing, speed selector, current/total time display, FPS counter.
- **3D scene**: all actors rendered as one `InstancedMesh` (hundreds of boxes in a single draw call), colored by category with a legend; distinct ego vehicle; raster map plane + semantic lane polylines; orbit/pan/zoom camera with a "follow ego" toggle.
- **Metrics sidebar**: uPlot charts for speed, longitudinal acceleration, yaw, yaw rate, nearest-actor distance, and nearby-actor count, with a cursor line synced to playback — click a plot to seek.
- **Events**: heuristically tagged events (stops, turns, near-misses) listed in the sidebar; clicking one seeks to it.

## Running locally

### Backend

```sh
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend

```sh
cd frontend
npm install
npm run dev
```

Open the Vite dev server URL (default http://localhost:5173). The dev server proxies `/api` to the backend on port 8000. Pick a recording from the dropdown — scenes not yet cached locally are downloaded from S3 and ingested on first selection.
