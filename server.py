"""Run: uvicorn server:app   (VIDEO=clip.mp4 for real detection, else simulation)."""
import os, json, time, sqlite3, threading
from fastapi import FastAPI, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from engine import Engine
from led import led_message
from radar import make_radar

app = FastAPI()
state, frame, device = {}, [None], {"seen": 0}
db = sqlite3.connect("events.db", check_same_thread=False)
db.execute("create table if not exists events(at real, sign text, risk text, ttc real)")
db.execute(
    "create table if not exists analytics(at real, pedestrians int, vehicles int, sign text, risk text)"
)

mqtt_state = {"broker_connected": False}
mqtt = None
if os.getenv("MQTT_HOST"):
    import paho.mqtt.client as m
    mqtt = m.Client(m.CallbackAPIVersion.VERSION2)

    def _on_connect(c, *a):
        mqtt_state["broker_connected"] = True
        c.subscribe("roadshield/device")

    def _on_disconnect(*a):
        mqtt_state["broker_connected"] = False

    mqtt.on_connect = _on_connect
    mqtt.on_disconnect = _on_disconnect
    mqtt.on_message = lambda *a: device.update(seen=time.time())
    mqtt.connect_async(os.environ["MQTT_HOST"]); mqtt.loop_start()

def simulate():
    start = time.time()
    while True:
        time.sleep(0.1)
        t = (time.time() - start) % 20
        objs = [dict(id=1, kind="person", x=-3 + .8*t, y=0, vx=.8, vy=0),
                dict(id=2, kind="person", x=-5 + .8*t, y=1, vx=.8, vy=0),
                dict(id=10, kind="car", x=2, y=90 - 9*t, vx=0, vy=-9),
                dict(id=11, kind="motorcycle", x=5, y=150 - 14*t, vx=0, vy=-14)]
        yield time.time(), objs, not 15 < t < 18, None

def loop():
    src = os.getenv("VIDEO")
    radar = make_radar(os.getenv("RADAR_MODE"), bool(src))
    if src:
        from perception import frames
        source = frames(int(src) if src.isdigit() else src)
    else:
        source = simulate()
    eng, last, last_sample = Engine(), None, 0.0
    for t, objs, cam_ok, jpg in source:
        now = time.time()
        device_connected = mqtt is not None and (now - device["seen"] < 5)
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
        state.clear(); state.update(s); frame[0] = jpg
        if mqtt:
            mqtt.publish("roadshield/sign", s["sign"])
            mqtt.publish("roadshield/led", led_text)
        if now - last_sample >= 1.0:
            db.execute(
                "insert into analytics values(?,?,?,?,?)",
                (now, s["pedestrians"], s["vehicles"], s["sign"], s["risk"]),
            )
            db.execute("delete from analytics where at < ?", (now - 1800,))
            db.commit()
            last_sample = now
        if s["sign"] != last:
            db.execute("insert into events values(?,?,?,?)", (s["at"], s["sign"], s["risk"], s["ttc"])); db.commit()
            last = s["sign"]

threading.Thread(target=loop, daemon=True).start()

DASHBOARD_DIST = os.path.join(os.path.dirname(__file__), "dashboard", "dist")
DASHBOARD_ASSETS = os.path.join(DASHBOARD_DIST, "assets")
if os.path.isdir(DASHBOARD_ASSETS):
    app.mount("/assets", StaticFiles(directory=DASHBOARD_ASSETS), name="assets")

@app.get("/")
def home():
    react_index = os.path.join(DASHBOARD_DIST, "index.html")
    return FileResponse(react_index if os.path.isfile(react_index) else "dashboard.html")

@app.get("/api/state")
def get_state():
    if time.time() - state.get("at", 0) > 2:
        return {
            "sign": "FAULT",
            "risk": "UNKNOWN",
            "led_text": led_message("FAULT", "UNKNOWN"),
            "mode": "pipeline stalled",
            "system_status": "FAULT",
            "components": {
                "camera": "Fault",
                "radar": "Not connected",
                "led_display": "Simulated",
                "mqtt": "Not connected",
            },
        }
    return state

@app.get("/api/events")
def events():
    q = "select at, sign, risk, ttc from events order by at desc limit 50"
    daily = "select date(at,'unixepoch','localtime'), count(*) from events where sign='WARN' group by 1 order by 1 desc limit 7"
    return dict(recent=db.execute(q).fetchall(), daily=db.execute(daily).fetchall())

@app.get("/api/analytics")
def analytics():
    cutoff = time.time() - 1800
    rows = db.execute(
        "select at, pedestrians, vehicles, sign, risk from analytics where at >= ? order by at asc",
        (cutoff,),
    ).fetchall()
    # Downsample slightly if large, keeping the most recent 120 points for crisp charting
    if len(rows) > 120:
        step = max(1, len(rows) // 120)
        rows = rows[::step][-120:]
    points = [
        dict(at=r[0], pedestrians=r[1], vehicles=r[2], sign=r[3], risk=r[4])
        for r in rows
    ]
    warn_count = db.execute(
        "select count(*) from events where sign='WARN' and at >= ?", (cutoff,)
    ).fetchone()[0]
    fault_count = db.execute(
        "select count(*) from events where sign='FAULT' and at >= ?", (cutoff,)
    ).fetchone()[0]
    caution_count = db.execute(
        "select count(*) from events where sign='CAUTION' and at >= ?", (cutoff,)
    ).fetchone()[0]
    return dict(
        window_s=1800,
        window_minutes=30,
        points=points,
        warnings_last_30m=warn_count,
        cautions_last_30m=caution_count,
        faults_last_30m=fault_count,
    )

@app.get("/api/frame")
def get_frame():
    return Response(frame[0], media_type="image/jpeg") if frame[0] else Response(status_code=204)
