"""Run: uvicorn server:app   (cameras.json configures 4 crossings; VIDEO overrides cam1)."""
import os, json, time, sqlite3, threading
from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from engine import Engine
from led import led_message
from radar import make_radar

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CAMERAS_FILE = os.path.join(BASE_DIR, "cameras.json")


def load_cameras():
    if os.path.isfile(CAMERAS_FILE):
        with open(CAMERAS_FILE, encoding="utf-8") as f:
            cams = json.load(f)
    else:
        cams = [
            dict(
                id="cam1",
                name="Anna Salai Crossing",
                video=None,
                scenario="standard",
                calib=None,
                location=dict(lat=13.0827, lng=80.2707, label="Demo location"),
            )
        ]
    env_video = os.getenv("VIDEO")
    if env_video and cams:
        cams[0]["video"] = env_video
    return cams


CAMERAS = load_cameras()
CAMERA_MAP = {c["id"]: c for c in CAMERAS}
DEFAULT_CAM_ID = CAMERAS[0]["id"]

app = FastAPI()

_cors_raw = os.getenv(
    "CORS_ORIGINS",
    "https://roadshield-nu.vercel.app,https://roadshield-rosh19.vercel.app,http://localhost:5173,http://127.0.0.1:8000",
)
_cors_origins = [o.strip() for o in _cors_raw.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)

# Per-camera isolated runtime containers
states = {c["id"]: {} for c in CAMERAS}
frames_buf = {c["id"]: [None] for c in CAMERAS}
device_seen = {c["id"]: 0.0 for c in CAMERAS}
# Backwards-compatible aliases pointing directly to camera 1 (preserves existing tests)
state = states[DEFAULT_CAM_ID]
frame = frames_buf[DEFAULT_CAM_ID]

db_lock = threading.Lock()
db = sqlite3.connect(os.path.join(BASE_DIR, "events.db"), check_same_thread=False)
with db_lock:
    db.execute("create table if not exists events(at real, sign text, risk text, ttc real, cam_id text default 'cam1')")
    db.execute("create table if not exists analytics(at real, pedestrians int, vehicles int, sign text, risk text, cam_id text default 'cam1')")
    # Safe migration for existing databases created before multi-camera support
    ev_cols = {r[1] for r in db.execute("pragma table_info(events)").fetchall()}
    if "cam_id" not in ev_cols:
        db.execute("alter table events add column cam_id text default 'cam1'")
    an_cols = {r[1] for r in db.execute("pragma table_info(analytics)").fetchall()}
    if "cam_id" not in an_cols:
        db.execute("alter table analytics add column cam_id text default 'cam1'")
    db.commit()

mqtt_state = {"broker_connected": False}
mqtt = None


def handle_mqtt_message(topic: str, _payload=None, now: float | None = None):
    """Update heartbeat timestamp strictly for the camera named in the topic."""
    parts = topic.split("/")
    if len(parts) == 3 and parts[0] == "roadshield" and parts[2] == "device":
        cam_id = parts[1]
        if cam_id in device_seen:
            device_seen[cam_id] = time.time() if now is None else now
            return cam_id
    return None


if os.getenv("MQTT_HOST"):
    import paho.mqtt.client as m

    mqtt = m.Client(m.CallbackAPIVersion.VERSION2)

    def _on_connect(c, *a):
        mqtt_state["broker_connected"] = True
        c.subscribe("roadshield/+/device")

    def _on_disconnect(*a):
        mqtt_state["broker_connected"] = False

    def _on_message(_c, _u, msg):
        handle_mqtt_message(msg.topic, msg.payload)

    mqtt.on_connect = _on_connect
    mqtt.on_disconnect = _on_disconnect
    mqtt.on_message = _on_message
    mqtt.connect_async(os.environ["MQTT_HOST"])
    mqtt.loop_start()


def simulate(scenario: str = "standard"):
    start = time.time()
    while True:
        time.sleep(0.1)
        elapsed = time.time() - start
        if scenario == "market":
            t = elapsed % 24
            objs = [
                dict(id=1, kind="person", x=-3.5 + 0.7 * t, y=0, vx=0.7, vy=0),
                dict(id=2, kind="person", x=8.0 - 0.6 * t, y=1, vx=-0.6, vy=0),
                dict(id=3, kind="person", x=-1.8, y=0.5, vx=0, vy=0),
                dict(id=10, kind="car", x=1.8, y=75 - 7.5 * t, vx=0, vy=-7.5),
                dict(id=11, kind="bus", x=5.2, y=120 - 6.5 * t, vx=0, vy=-6.5),
                dict(id=12, kind="motorcycle", x=3.2, y=155 - 12 * t, vx=0, vy=-12),
            ]
            cam_ok = True
        elif scenario == "fast_approach":
            t = (elapsed + 5.0) % 16
            objs = [
                dict(id=1, kind="person", x=-1.5 + 0.9 * t, y=0, vx=0.9, vy=0),
                dict(id=2, kind="person", x=6.0 - 0.7 * t, y=0.8, vx=-0.7, vy=0),
                dict(id=10, kind="car", x=2.2, y=95 - 13.5 * t, vx=0, vy=-13.5),
                dict(id=11, kind="motorcycle", x=4.8, y=130 - 15 * t, vx=0, vy=-15),
            ]
            cam_ok = True
        elif scenario == "calm":
            t = elapsed % 25
            objs = [
                dict(id=1, kind="person", x=-2.2, y=0, vx=0, vy=0),
                dict(id=2, kind="person", x=8.8, y=0.5, vx=0, vy=0),
                dict(id=10, kind="car", x=2.0, y=110 - 6 * t, vx=0, vy=-6),
            ]
            cam_ok = not (19 < t < 22)
        else:
            t = elapsed % 20
            objs = [
                dict(id=1, kind="person", x=-3 + 0.8 * t, y=0, vx=0.8, vy=0),
                dict(id=2, kind="person", x=-5 + 0.8 * t, y=1, vx=0.8, vy=0),
                dict(id=10, kind="car", x=2, y=90 - 9 * t, vx=0, vy=-9),
                dict(id=11, kind="motorcycle", x=5, y=150 - 14 * t, vx=0, vy=-14),
            ]
            cam_ok = not (15 < t < 18)
        yield time.time(), objs, cam_ok, None


def resolve_cam(camera: str | None) -> str:
    cam_id = camera or DEFAULT_CAM_ID
    if cam_id not in CAMERA_MAP:
        raise HTTPException(status_code=404, detail=f"Unknown camera '{cam_id}'")
    return cam_id


def stalled_payload(cam_id: str, reason: str = "pipeline stalled"):
    cfg = CAMERA_MAP[cam_id]
    return {
        "camera_id": cam_id,
        "camera_name": cfg["name"],
        "location": cfg.get("location"),
        "sign": "FAULT",
        "risk": "UNKNOWN",
        "led_text": led_message("FAULT", "UNKNOWN"),
        "mode": reason,
        "system_status": "FAULT",
        "components": {
            "camera": "Fault",
            "radar": "Not connected",
            "led_display": "Simulated",
            "mqtt": "Not connected",
        },
    }


def run_camera(cfg: dict):
    cam_id = cfg["id"]
    src = cfg.get("video")
    radar = make_radar(os.getenv("RADAR_MODE"), bool(src))
    eng, last, last_sample = Engine(), None, 0.0
    try:
        if src:
            from perception import frames
            video_src = int(src) if str(src).isdigit() else src
            source = frames(video_src, calib=cfg.get("calib"))
        else:
            source = simulate(cfg.get("scenario", "standard"))

        for t, objs, cam_ok, jpg in source:
            now = time.time()
            device_connected = mqtt is not None and (now - device_seen[cam_id] < 5)
            dev_ok = mqtt is None or device_connected
            reading = radar.read(t, objs)
            s = eng.step(t, objs, cam_ok, radar_ok=reading.ok, device_ok=dev_ok)
            mode = ("video" if src else "simulation") + (" (mock radar)" if reading.is_mock else " (no radar)")
            led_text = led_message(s["sign"], s["risk"])
            if not cam_ok:
                cam_status = "Fault"
            elif src:
                cam_status = "Connected"
            else:
                cam_status = "Simulated"
            if reading.is_mock:
                radar_status = "Simulated" if reading.ok else "Fault"
            else:
                radar_status = "Not connected"
            if mqtt is None:
                mqtt_status = "Not connected"
            elif mqtt_state["broker_connected"] and device_connected:
                mqtt_status = "Connected"
            elif mqtt_state["broker_connected"]:
                mqtt_status = "Broker connected (no device)"
            else:
                mqtt_status = "Not connected"
            crossing_peds = (
                sum(1 for o in s["objects"] if o["kind"] == "person" and abs(o["y"]) <= 2.0 and 0.0 <= o["x"] <= 7.0)
                if cam_ok else 0
            )
            components = dict(
                camera=cam_status,
                radar=radar_status,
                led_display="Simulated",
                mqtt=mqtt_status,
            )
            all_real_connected = all(v == "Connected" for v in components.values())
            system_status = (
                "FAULT" if s["sign"] == "FAULT"
                else "WARN" if s["sign"] == "WARN"
                else "DEGRADED" if s["sign"] == "CAUTION"
                else "All Systems Operational" if all_real_connected
                else "Simulation / Partial"
            )
            s.update(
                camera_id=cam_id,
                camera_name=cfg["name"],
                location=cfg.get("location"),
                is_video=bool(src),
                at=now,
                mode=mode,
                led_text=led_text,
                crossing_pedestrians=crossing_peds,
                radar_source=reading.source,
                radar_is_mock=reading.is_mock,
                radar_targets=reading.targets,
                system_status=system_status,
                components=components,
            )
            states[cam_id].clear()
            states[cam_id].update(s)
            frames_buf[cam_id][0] = jpg
            if mqtt:
                mqtt.publish(f"roadshield/{cam_id}/sign", s["sign"])
                mqtt.publish(f"roadshield/{cam_id}/led", led_text)
            if now - last_sample >= 1.0:
                with db_lock:
                    db.execute(
                        "insert into analytics(at, pedestrians, vehicles, sign, risk, cam_id) values(?,?,?,?,?,?)",
                        (now, s["pedestrians"], s["vehicles"], s["sign"], s["risk"], cam_id),
                    )
                    db.execute("delete from analytics where at < ?", (now - 1800,))
                    db.commit()
                last_sample = now
            if s["sign"] != last:
                with db_lock:
                    db.execute(
                        "insert into events(at, sign, risk, ttc, cam_id) values(?,?,?,?,?)",
                        (s["at"], s["sign"], s["risk"], s["ttc"], cam_id),
                    )
                    db.commit()
                last = s["sign"]
    except Exception:
        # Isolate failures: only this camera enters FAULT; other cameras keep running.
        err_state = stalled_payload(cam_id, reason="camera error")
        err_state["at"] = time.time()
        states[cam_id].clear()
        states[cam_id].update(err_state)
        with db_lock:
            db.execute(
                "insert into events(at, sign, risk, ttc, cam_id) values(?,?,?,?,?)",
                (err_state["at"], "FAULT", "UNKNOWN", None, cam_id),
            )
            db.commit()


for _cfg in CAMERAS:
    threading.Thread(target=run_camera, args=(_cfg,), daemon=True, name=f"cam-{_cfg['id']}").start()

DASHBOARD_DIST = os.path.join(BASE_DIR, "dashboard", "dist")
DASHBOARD_ASSETS = os.path.join(DASHBOARD_DIST, "assets")
if os.path.isdir(DASHBOARD_ASSETS):
    app.mount("/assets", StaticFiles(directory=DASHBOARD_ASSETS), name="assets")


@app.get("/")
def home():
    react_index = os.path.join(DASHBOARD_DIST, "index.html")
    return FileResponse(react_index if os.path.isfile(react_index) else os.path.join(BASE_DIR, "dashboard.html"))


def _state_for(cam_id: str):
    st = states[cam_id]
    if time.time() - st.get("at", 0) > 2:
        return stalled_payload(cam_id)
    return st


@app.get("/api/cameras")
def list_cameras():
    out = []
    for cfg in CAMERAS:
        cid = cfg["id"]
        st = _state_for(cid)
        out.append(
            dict(
                id=cid,
                name=cfg["name"],
                location=cfg.get("location"),
                is_video=bool(cfg.get("video")),
                sign=st.get("sign", "FAULT"),
                risk=st.get("risk", "UNKNOWN"),
                ttc=st.get("ttc"),
                pedestrians=st.get("pedestrians"),
                vehicles=st.get("vehicles"),
                crossing_pedestrians=st.get("crossing_pedestrians"),
                pair=st.get("pair"),
                objects=st.get("objects", []),
                health=st.get("health", {}),
                components=st.get("components", {}),
                system_status=st.get("system_status", "FAULT"),
                led_text=st.get("led_text", ""),
                mode=st.get("mode", "pipeline stalled"),
                at=st.get("at"),
            )
        )
    return dict(cameras=out)


@app.get("/api/state")
def get_state(camera: str | None = None):
    return _state_for(resolve_cam(camera))


@app.get("/api/events")
def events(camera: str | None = None):
    cam_id = resolve_cam(camera)
    with db_lock:
        recent = db.execute(
            "select at, sign, risk, ttc from events where cam_id = ? order by at desc limit 50",
            (cam_id,),
        ).fetchall()
        daily = db.execute(
            "select date(at,'unixepoch','localtime'), count(*) from events where cam_id = ? and sign='WARN' group by 1 order by 1 desc limit 7",
            (cam_id,),
        ).fetchall()
    return dict(camera_id=cam_id, recent=recent, daily=daily)


@app.get("/api/analytics")
def analytics(camera: str | None = None):
    cam_id = resolve_cam(camera)
    cutoff = time.time() - 1800
    with db_lock:
        rows = db.execute(
            "select at, pedestrians, vehicles, sign, risk from analytics where cam_id = ? and at >= ? order by at asc",
            (cam_id, cutoff),
        ).fetchall()
        warn_count = db.execute(
            "select count(*) from events where cam_id = ? and sign='WARN' and at >= ?", (cam_id, cutoff)
        ).fetchone()[0]
        fault_count = db.execute(
            "select count(*) from events where cam_id = ? and sign='FAULT' and at >= ?", (cam_id, cutoff)
        ).fetchone()[0]
        caution_count = db.execute(
            "select count(*) from events where cam_id = ? and sign='CAUTION' and at >= ?", (cam_id, cutoff)
        ).fetchone()[0]
    if len(rows) > 120:
        step = max(1, len(rows) // 120)
        rows = rows[::step][-120:]
    points = [
        dict(at=r[0], pedestrians=r[1], vehicles=r[2], sign=r[3], risk=r[4])
        for r in rows
    ]
    return dict(
        camera_id=cam_id,
        window_s=1800,
        window_minutes=30,
        points=points,
        warnings_last_30m=warn_count,
        cautions_last_30m=caution_count,
        faults_last_30m=fault_count,
    )


@app.get("/api/frame")
def get_frame(camera: str | None = None):
    cam_id = resolve_cam(camera)
    jpg = frames_buf[cam_id][0]
    return Response(jpg, media_type="image/jpeg") if jpg else Response(status_code=204)
