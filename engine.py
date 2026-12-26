"""Risk engine. x = metres across road (0..ROAD_W), y = metres before the crossing."""
ROAD_W, ZONE, MIN_SPEED, HOLD_S = 7.0, 2.0, 10/3.6, 3.0
LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]

def pair_risk(p, v):
    speed = -v["vy"]
    if speed < MIN_SPEED or v["y"] < -ZONE or abs(p["y"]) > ZONE:
        return 0, None
    ttc = max(v["y"], 0) / speed
    # lateral range the pedestrian covers until the vehicle passes (+1 s margin)
    end = p["x"] + p["vx"] * (ttc + 1)
    lo, hi = sorted((p["x"], end))
    if hi < 0 or lo > ROAD_W:
        return 0, ttc
    cross = lo <= v["x"] + 1.5 and hi >= v["x"] - 1.5
    if not cross:
        return 1, ttc
    stop = speed * 1.5 + speed**2 / 8  # 1.5 s reaction, 4 m/s2 braking
    if ttc <= 2.5 or v["y"] <= stop:
        return 3, ttc
    return (2 if ttc <= 6 else 1), ttc

class Engine:
    def __init__(self):
        self.until = float("-inf")

    def step(self, t, objects, camera_ok=True, radar_ok=True, device_ok=True):
        peds = [o for o in objects if o["kind"] == "person"] if camera_ok else []
        cars = [o for o in objects if o["kind"] != "person"] if camera_ok else []
        best, pair, ttc = 0, None, None
        for p in peds:
            for v in cars:
                r, c = pair_risk(p, v)
                if r > best:
                    best, pair, ttc = r, [p["id"], v["id"]], c
        on_road = any(abs(p["y"]) <= ZONE and 0 <= p["x"] <= ROAD_W for p in peds)
        if best >= 2 or (not radar_ok and on_road):
            self.until = t + HOLD_S
        if not camera_ok and not radar_ok:
            sign = "FAULT"
        elif t <= self.until:
            sign = "WARN"
        elif not (camera_ok and radar_ok and device_ok):
            sign = "CAUTION"
        else:
            sign = "OFF"
        return dict(sign=sign, risk=LEVELS[best], pair=pair, ttc=ttc and round(ttc, 1),
                    pedestrians=len(peds), vehicles=len(cars),
                    health=dict(camera=camera_ok, radar=radar_ok, warning_device=device_ok),
                    objects=objects if camera_ok else [])
