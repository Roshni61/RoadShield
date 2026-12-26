# RoadShield

**AI-powered pedestrian and vehicle collision warning system (4-camera prototype).**

RoadShield monitors pedestrian crossings across four independent camera feeds, evaluates collision risk in real time using time-to-collision (TTC), path overlap, and braking distance, and issues automatic fail-safe warnings via a web dashboard and MQTT-connected warning devices.

---

## Live Deployment

| Component | Host | Link |
| --- | --- | --- |
| **Web Dashboard** | Vercel (React + Vite + Tailwind CSS) | https://roadshield-nu.vercel.app |
| **Backend API** | Render (FastAPI + Python 3.11) | https://roadshield-p6d8.onrender.com/api/cameras |
| **Source Code** | GitHub (`main`) | https://github.com/Roshni61/RoadShield |

> **Note:** Render's free tier spins down after ~15 minutes of inactivity. The first request after idle takes ~30–50 seconds to wake up; during that window the dashboard intentionally displays `BACKEND OFFLINE` / `FAULT` rather than stale or fabricated data.

---

## Key Features

- **4-Camera Monitoring (`cameras.json`):** Runs four crossings independently (`cam1` Anna Salai Crossing, `cam2` T. Nagar Market Rd, `cam3` Guindy Signal, `cam4` Marina Beach Rd), each with its own `Engine`, calibration, health checks, simulated scenario (or video/RTSP source), and SQLite history. A failure in one camera never stops the others.
- **Deterministic Collision Risk Engine (`engine.py`):** Scores every pedestrian–vehicle pair as `LOW`, `MEDIUM`, `HIGH`, or `CRITICAL` (never a fabricated collision percentage) from TTC, projected path overlap, and stopping distance (1.5 s reaction time, 4 m/s² braking).
- **Fail-Safe Warning Control:** Automatic warnings with no manual approval, a 3-second minimum hold, and strict sensor-fault escalation (`CAUTION` or `FAULT`).
- **Interactive Dashboard (`dashboard/`):**
  - Dark navy and purple single-screen layout designed for `1920×1080` and laptop screens.
  - Large selected Live View with **4 clickable camera thumbnails** below (any camera in `WARN` displays a red border even when unselected); click the large view or use arrow keys (`←`/`→`/`↑`/`↓`) to switch cameras.
  - Top-down simulation canvas with asphalt texture, footpaths, zebra crossing, smooth-moving vehicle/pedestrian icons, and `P#`/`V#` tracking IDs (switches to `/api/frame` in video mode).
  - **Leaflet + OpenStreetMap Road Map** displaying all 4 crossing markers (demo Chennai coordinates in `dashboard/src/config/mapConfig.js`), pulsing risk zones, zoom buttons, and automatic fallback to a schematic crossing view if tiles fail.
  - **Traffic Trends (last 30 minutes)** via Recharts with real gaps during camera faults (never plotted as zero) and distinct line styles so equal counts stay readable.
  - Five live views: `Dashboard`, `Live Analytics`, `Event Logs`, `System Health`, and `Settings`.
- **MQTT & ESP32 Ready (`firmware/warning.ino`):** Per-camera MQTT topics (`roadshield/<cam_id>/sign`, `roadshield/<cam_id>/led`, `roadshield/<cam_id>/device`) with a 3-second silence timeout fallback to `CAUTION`.
- **Honest Hardware Interfaces:** Modular radar protocol (`radar.py`) with a clearly labelled `MockRadar` (no real radar claimed) and display-agnostic LED message mapping (`led.py`).

---

## Architecture

```mermaid
flowchart LR
  subgraph Inputs["Camera & Sensor Inputs (x4)"]
    CAM["Video (YOLOv8 + ByteTrack)\nor Distinct Simulation"]
    RAD["RadarInput\n(MockRadar / NoRadar)"]
  end

  subgraph Backend["FastAPI Backend (server.py)"]
    ENG["Per-Camera Risk Engine\n(engine.py)"]
    LED["LED Text Mapper\n(led.py)"]
    DB[("SQLite\nevents.db")]
  end

  subgraph Outputs["Outputs"]
    UI["React Dashboard\n(Vercel)"]
    MQ["MQTT Broker\n(Mosquitto)"]
    ESP["ESP32 Lamp + Buzzer\n(cam1 firmware)"]
  end

  CAM --> ENG
  RAD --> ENG
  ENG --> LED
  ENG --> DB
  ENG --> UI
  LED --> UI
  ENG --> MQ
  LED --> MQ
  MQ --> ESP
```

---

## Safety Rules

| Condition | Behaviour |
| --- | --- |
| Missing or stale data (`>2 s` stalled pipeline, camera fault, missing radar, or MQTT heartbeat `>5 s` old) | Never displays `OFF` (safe) or `All Systems Operational`. Shows `CAUTION` or `FAULT`. |
| Both camera and radar unavailable (or backend offline) | Displays `FAULT`. |
| Pedestrian–vehicle risk `HIGH` or `CRITICAL` (or pedestrian in crossing zone with radar down) | Triggers `WARN` automatically with **no manual approval**. |
| Active warning clears | Holds `WARN` for at least **3.0 seconds**. |
| ESP32 loses MQTT messages for `>3 s` | Falls back locally to `CAUTION`. |
| One camera crashes or stalls | Isolated to that camera only; the other 3 cameras keep running. |

### Worked Example

Given a pedestrian at `x=2, y=0` walking at `vx=1 m/s` and a car at `x=3, y=30` approaching at `vy=-12.5 m/s` (`45 km/h`):

```text
Output: sign="WARN", risk="CRITICAL", ttc=2.4
LED text: "HIGH COLLISION RISK"
Dashboard: Warning ACTIVE, CRITICAL, TTC 2.4 s, "Slow Down!" banner under Risk Assessment
```

---

## API Reference

All camera-scoped endpoints accept an optional `?camera=<id>` query parameter (`cam1`–`cam4`, default `cam1`). Unknown IDs return `HTTP 404`.

| Endpoint | Description |
| --- | --- |
| `GET /api/cameras` | Summary of all 4 cameras (status, sign, risk, counts, locations, objects). |
| `GET /api/state?camera=<id>` | Live risk state, TTC, pair IDs, `led_text`, sensor health, honest component labels, and `system_status`. |
| `GET /api/events?camera=<id>` | Latest 50 sign transitions and daily `WARN` counts from SQLite. |
| `GET /api/analytics?camera=<id>` | Rolling 30-minute pedestrian/vehicle series and sign counts from SQLite. |
| `GET /api/frame?camera=<id>` | Latest annotated JPEG frame in video mode (`204 No Content` in simulation). |

---

## Project Structure

```text
RoadShield-PoC/
├── engine.py                  # Deterministic collision risk engine & 3 s hold logic
├── perception.py              # YOLOv8 + ByteTrack video pipeline, rider filter, homography
├── radar.py                   # RadarInput protocol, NoRadar, and clearly labelled MockRadar
├── led.py                     # Display-agnostic LED banner message mapping
├── server.py                  # Multi-camera FastAPI backend, SQLite store, MQTT, CORS
├── cameras.json               # 4-crossing config (id, name, video, calibration, lat/lng)
├── calib.json                 # Default single-camera ground-plane calibration template
├── mosquitto.conf.example     # Example LAN broker config for ESP32 testing
├── firmware/
│   └── warning.ino            # ESP32 lamp + buzzer MQTT firmware (cam1 topics)
├── dashboard/                 # React + Vite + Tailwind CSS + Recharts + Leaflet frontend
│   └── src/config/mapConfig.js
├── test_engine.py             # Risk engine unit tests (7 tests)
├── test_safety.py             # Heavy traffic, stale frame, fault, LED, radar tests (7 tests)
├── test_multicam.py           # Multi-camera isolation & MQTT scoping tests (6 tests)
├── requirements.txt           # Full local dependencies (includes ultralytics & OpenCV)
├── requirements-cloud.txt     # Lightweight cloud dependencies for Render (simulation mode)
└── render.yaml                # Render Blueprint configuration
```

---

## Local Setup & Run

### 1. Backend & Tests (Windows PowerShell)

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt pytest
.\.venv\Scripts\python.exe -m pytest -v
```

### 2. Frontend Build

```powershell
cd dashboard
npm install
npm run build
cd ..
```

### 3. Run Modes

```powershell
# Default 4-camera simulation (open http://127.0.0.1:8000)
.\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000

# With local Mosquitto MQTT broker
$env:MQTT_HOST="127.0.0.1"
.\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000

# Override cam1 with a real video file (configure calib points in cameras.json first)
$env:VIDEO="clip.mp4"
.\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000

# Optional radar override: mock | none | fault
$env:RADAR_MODE="fault"
.\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000
```

### Cloud Deployment Configuration

- **Vercel (Frontend):** Root directory `dashboard`, build command `npm run build`, output directory `dist`, environment variable `VITE_API_BASE` set to the backend URL (`https://roadshield-p6d8.onrender.com`).
- **Render (Backend):** Configured via `render.yaml` using `requirements-cloud.txt` (`uvicorn server:app --host 0.0.0.0 --port $PORT`, health check `/api/cameras`, `CORS_ORIGINS` allowing the Vercel domain).

---

## Verification & Measured Performance

All measurements below were collected on the local Windows development machine in software mode:

- **Automated tests (`python -m pytest -v`):** **`20 passed in 0.92s`**
  - `test_engine.py`: 7 passed
  - `test_safety.py`: 7 passed
  - `test_multicam.py`: 6 passed
- **Engine latency (`1 pedestrian + 1 vehicle`, `n = 1000`):** median `0.0176 ms`, p95 `0.0233 ms`, max `0.3577 ms`.
- **Engine latency (`20 pedestrians + 40 vehicles` = 800 pairs, `n = 1000`):** median `2.6133 ms`, p95 `3.6099 ms`, max `7.5445 ms`.
- **Localhost MQTT publish → subscribe (Mosquitto 2.1.4, `n = 50`):** median `1.208 ms`, p95 `1.479 ms`, max `1.663 ms`.
- **3-second message-loss fallback check:** `+0.5 s` → `WARN`, `+2.9 s` → `WARN`, after `3.1 s` silence → `CAUTION`.
- **Cloud integration:** `GET https://roadshield-p6d8.onrender.com/api/cameras` verified `HTTP 200` with `Access-Control-Allow-Origin: https://roadshield-nu.vercel.app` and live Vercel production bundle verified pointing to Render.

---

## Implementation Status

| Area | Status | Notes |
| --- | --- | --- |
| Risk engine, fault logic, 3 s hold | Verified (software) | Tested across 20 pytest cases. |
| 4-camera backend, SQLite, REST APIs | Verified (software) | Isolated workers, migrations, `404` checks, per-camera MQTT routing. |
| React + Tailwind + Recharts + Leaflet UI | Built & deployed | Live on Vercel and connected to Render API. |
| Mosquitto MQTT link & timeout rule | Verified (software) | Tested locally against Mosquitto `2.1.4`. |
| Radar interface (`radar.py`) | Mock only | `MockRadar` / `NoRadar` only — no real radar hardware driver. |
| LED text display (`led.py`) | Software only | Message mapping exposed via API, UI, and MQTT; no physical display selected. |
| YOLOv8 + ByteTrack video pipeline (`perception.py`) | Not tested | No road video clip or real calibration points provided yet; camera health thresholds are uncalibrated. |
| ESP32 flashing (`firmware/warning.ino`) | Not tested | Updated to `roadshield/cam1/*` topics; physical hardware not flashed yet. |
| Accuracy (false / missed warnings) | Not tested | Requires user-labelled road video clips. |
| Visual browser screenshot check | Not tested | Chrome remote debugging was unavailable during automated verification. |

*This prototype has not been tested on a live road and is not certified for real-world traffic safety deployment.*

---

## Team

- **Roshni K** — Easwari Engineering College, Chennai
- **Elakkiya V** — Easwari Engineering College, Chennai
