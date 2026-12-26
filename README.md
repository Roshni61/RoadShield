# RoadShield: AI pedestrian-vehicle collision warning (prototype)

## Run
    pip install -r requirements.txt
    uvicorn server:app                      # simulation, open http://127.0.0.1:8000
    VIDEO=clip.mp4 uvicorn server:app       # YOLO + ByteTrack on your footage (Windows: set VIDEO=clip.mp4)
    MQTT_HOST=localhost uvicorn server:app  # drive the ESP32 (needs an MQTT broker)
    pytest                                  # engine tests (pip install pytest)

For real video, first edit calib.json: 4 image points and their road positions in metres
(x across the road, y distance before the crossing).

## How it decides
Every pedestrian-vehicle pair is scored LOW / MEDIUM / HIGH / CRITICAL from time to collision,
path overlap and stopping distance. HIGH or above warns, held for 3 s. Sensor faults never read as safe.

## Status
- Tested: risk engine and server, on simulated inputs.
- Written, untested: YOLO/ByteTrack pipeline, ESP32 firmware, MQTT link.
- Not built: radar input (video mode therefore runs as degraded), LED text display,
  React dashboard (plain HTML used), accuracy and latency evaluation.
- Camera health thresholds are uncalibrated. Never tested on a road.

## Team
Roshni, Easwari Engineering College, Chennai.
