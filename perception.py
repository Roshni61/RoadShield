"""YOLO + ByteTrack on a video file, camera index or RTSP URL. No radar input yet."""
import json, time, cv2, numpy as np
from ultralytics import YOLO

KINDS = {0: "person", 1: "bicycle", 2: "car", 3: "motorcycle", 5: "bus", 7: "truck"}

def frames(source, calib=None):
    cal = calib if calib is not None else json.load(open("calib.json"))
    H, _ = cv2.findHomography(np.float32(cal["pixels"]), np.float32(cal["metres"]))
    model, cap, hist, prev = YOLO("yolov8n.pt"), cv2.VideoCapture(source), {}, None
    fps, n = cap.get(cv2.CAP_PROP_FPS) or 25, 0
    is_file = not str(source).startswith(("rtsp", "http")) and not isinstance(source, int)
    while True:
        ok, img = cap.read()
        if not ok:
            yield time.time(), [], False, None
            time.sleep(0.5)
            cap.release(); cap = cv2.VideoCapture(source)
            continue
        n += 1
        now = n / fps if is_file else time.time()
        g = cv2.cvtColor(cv2.resize(img, (320, 180)), cv2.COLOR_BGR2GRAY)
        healthy = (g.mean() >= 40 and cv2.Laplacian(g, cv2.CV_64F).var() >= 50
                   and (prev is None or not np.array_equal(g, prev)))
        prev = g
        res = model.track(img, persist=True, tracker="bytetrack.yaml", classes=list(KINDS), verbose=False)[0]
        found = []
        if res.boxes.id is not None:
            for box, i, c in zip(res.boxes.xyxy.tolist(), res.boxes.id.int().tolist(), res.boxes.cls.int().tolist()):
                found.append((box, i, KINDS[c]))
        riders = [b for b, _, k in found if k in ("motorcycle", "bicycle")]
        objs = []
        for (x1, y1, x2, y2), i, kind in found:
            fx, fy = (x1 + x2) / 2, y2
            if kind == "person" and any(a <= fx <= c and b <= fy <= d for a, b, c, d in riders):
                continue  # a rider is not a pedestrian
            x, y = cv2.perspectiveTransform(np.float32([[[fx, fy]]]), H)[0][0].tolist()
            h = [s for s in hist.get(i, []) if now - s[0] <= 1.0] + [(now, x, y)]
            hist[i] = h
            dt = now - h[0][0]
            vx, vy = ((x - h[0][1]) / dt, (y - h[0][2]) / dt) if dt > 0.2 else (0, 0)
            objs.append(dict(id=i, kind=kind, x=round(x, 1), y=round(y, 1), vx=round(vx, 1), vy=round(vy, 1)))
        yield now, objs, healthy, cv2.imencode(".jpg", res.plot())[1].tobytes()
