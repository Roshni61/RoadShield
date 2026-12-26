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

mqtt = None
if os.getenv("MQTT_HOST"):
    import paho.mqtt.client as m
    mqtt = m.Client(m.CallbackAPIVersion.VERSION2)
    mqtt.on_connect = lambda c, *a: c.subscribe("roadshield/device")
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
    eng, last = Engine(), None
    for t, objs, cam_ok, jpg in source:
        dev_ok = mqtt is None or time.time() - device["seen"] < 5
        reading = radar.read(t, objs)
        s = eng.step(t, objs, cam_ok, radar_ok=reading.ok, device_ok=dev_ok)
        mode = ("video" if src else "simulation") + (" (mock radar)" if reading.is_mock else " (no radar)")
        led_text = led_message(s["sign"], s["risk"])
        s.update(at=time.time(), mode=mode, led_text=led_text, radar_source=reading.source,
                 radar_is_mock=reading.is_mock, radar_targets=reading.targets)
        state.clear(); state.update(s); frame[0] = jpg
        if mqtt:
            mqtt.publish("roadshield/sign", s["sign"])
            mqtt.publish("roadshield/led", led_text)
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
        return {"sign": "FAULT", "risk": "UNKNOWN", "led_text": led_message("FAULT", "UNKNOWN"),
                "mode": "pipeline stalled"}
    return state

@app.get("/api/events")
def events():
    q = "select at, sign, risk, ttc from events order by at desc limit 15"
    daily = "select date(at,'unixepoch','localtime'), count(*) from events where sign='WARN' group by 1 order by 1 desc limit 7"
    return dict(recent=db.execute(q).fetchall(), daily=db.execute(daily).fetchall())

@app.get("/api/frame")
def get_frame():
    return Response(frame[0], media_type="image/jpeg") if frame[0] else Response(status_code=204)
