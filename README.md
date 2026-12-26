# RoadShield: AI pedestrian-vehicle collision warning (prototype)

## Live Demo
- **Frontend (Vercel):** https://roadshield-nu.vercel.app
- **Backend API (Render):** https://roadshield-p6d8.onrender.com/api/cameras

*(Render's free tier spins down after ~15 min idle; the first load may take ~30–50 s to wake up.)*

## Setup
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt pytest
.\.venv\Scripts\python.exe -m pytest -q
```

To rebuild the React dashboard (optional; pre-built static output is in `dashboard/dist` when built locally):
```powershell
cd dashboard
npm install
npm run build
```

## Run
```powershell
# Simulation (default uses MockRadar — NOT real radar hardware)
.\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000

# With local Mosquitto MQTT broker (requires Mosquitto running on 127.0.0.1:1883)
$env:MQTT_HOST="127.0.0.1"; .\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000

# Video mode (requires your road clip and calibrated calib.json; defaults to NoRadar)
$env:VIDEO="clip.mp4"; .\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000

# Optional radar mode override: "mock" (simulated), "none" (disconnected), "fault" (simulated fault)
$env:RADAR_MODE="fault"; .\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000
```

For real video, edit `calib.json` with 4 image pixel coordinates and their corresponding ground-plane road positions in metres (`x` across the road, `y` distance before the crossing).

For ESP32 over LAN, see `mosquitto.conf.example` and update Wi-Fi/broker values in `firmware/warning.ino`.

## Files
- `engine.py`: collision risk engine (`LOW` / `MEDIUM` / `HIGH` / `CRITICAL`), 3 s minimum warning hold, fail-safe rules.
- `perception.py`: YOLO (`yolov8n.pt`) + ByteTrack video pipeline with rider filtering and homography projection.
- `radar.py`: `RadarInput` protocol, `NoRadar`, and clearly labelled `MockRadar` (no real radar hardware supported).
- `led.py`: display-agnostic LED message mapping (`SLOW DOWN`, `PEDESTRIAN CROSSING`, `HIGH COLLISION RISK`, `SYSTEM FAULT - SLOW DOWN`).
- `server.py`: FastAPI server, SQLite event log (`events.db`), MQTT publisher/heartbeat monitor, serves React `dashboard/dist` (falls back to `dashboard.html` if not built).
- `dashboard/`: React + Vite monitoring dashboard (sign banner, LED software preview, sensor health, mock radar label, tracked users, recent sign changes, daily warning counts).
- `firmware/warning.ino`: ESP32 lamp/buzzer MQTT firmware with 3 s silence -> `CAUTION` fallback.
- `test_engine.py`, `test_safety.py`: unit and safety tests.
- `mosquitto.conf.example`: example LAN listener config for Mosquitto.

## Safety rules verified in software
- Missing or stale sensor data (`>2 s` stalled pipeline, missing camera, missing radar, or missing MQTT device heartbeat `>5 s`) never displays `OFF` (safe).
- Warnings are automatic with no manual approval.
- Both camera and radar down displays `FAULT`.
- Warnings hold for at least 3 s.

## Measured performance (this machine, software only)
- Test suite (`pytest -v`): `14 passed in 2.14s` (`test_engine.py` + `test_safety.py`).
- Engine latency (`1 ped + 1 veh`, `n=1000`): median `0.0176 ms`, p95 `0.0233 ms`, max `0.3577 ms`.
- Engine latency (`20 ped + 40 veh` = 800 pairs, `n=1000`): median `2.6133 ms`, p95 `3.6099 ms`, max `7.5445 ms`.
- Localhost MQTT pub -> sub latency (Mosquitto 2.1.4, `127.0.0.1:1883`, `n=50`): median `1.208 ms`, p95 `1.479 ms`, max `1.663 ms`.
- 3-second message-loss timeout rule (matching `firmware/warning.ino`): `+0.5 s` -> `WARN`, `+2.9 s` -> `WARN`, after `3.1 s` silence -> `CAUTION`.

## Status
- **Verified (software):** Risk engine, `radar.py` mock interface, `led.py` message mapping, FastAPI `/api/state` and `/api/events`, SQLite logging, React dashboard build and HTTP serving of `dashboard/dist` + `/assets/*`, Mosquitto 2.1.4 localhost MQTT link (heartbeat loss -> `warning_device: False`, silence timeout rule), 14 pytest tests.
- **Not tested:**
  - Real road video pipeline (`perception.py`, `calib.json`, tracking IDs, rider filtering, speed estimates) — no video clip or calibration points provided.
  - Visual browser rendering of the React dashboard — Chrome remote debugging (`DevToolsActivePort`) was unavailable during verification.
  - Physical ESP32 flashing and hardware lamp/buzzer operation (`firmware/warning.ino`).
  - Physical LED text display hardware — display model not yet selected.
  - Real mmWave/Doppler radar hardware — only `MockRadar` and `NoRadar` exist.
  - False and missed warning rates — no labeled video clips provided.
  - Camera health thresholds are uncalibrated. Never tested on a road.

## Team
Roshni K, Elakkiya V, Easwari Engineering College, Chennai.
