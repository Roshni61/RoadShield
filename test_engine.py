from engine import Engine
P = lambda i=1, x=2, vx=1: dict(id=i, kind="person", x=x, y=0, vx=vx, vy=0)
V = lambda i=10, y=30, s=12.5, x=3, k="car": dict(id=i, kind=k, x=x, y=y, vx=0, vy=-s)
run = lambda o, **k: Engine().step(0, o, **k)

def test_ttc_example():
    r = run([P(), V()]); assert (r["ttc"], r["sign"]) == (2.4, "WARN")
def test_many():
    r = run([P(1), P(2, 1), V(10, 80), V(11, 20, k="motorcycle")])
    assert r["pedestrians"] == 2 and r["pair"][1] == 11
def test_waiting_outside():
    assert run([P(x=-2, vx=0), V()])["sign"] == "OFF"
def test_sudden_entry():
    assert run([P(x=-1, vx=2), V()])["sign"] == "WARN"
def test_far_vehicle():
    assert run([P(), V(y=200)])["sign"] == "OFF"
def test_faults():
    assert run([], camera_ok=False)["sign"] == "CAUTION"
    assert run([], radar_ok=False)["sign"] == "CAUTION"
    assert run([], device_ok=False)["sign"] == "CAUTION"
    assert run([], camera_ok=False, radar_ok=False)["sign"] == "FAULT"
    assert run([P()], radar_ok=False)["sign"] == "WARN"
def test_hold_then_clear():
    e = Engine(); e.step(0, [P(), V()])
    assert e.step(2, [])["sign"] == "WARN" and e.step(4, [])["sign"] == "OFF"
