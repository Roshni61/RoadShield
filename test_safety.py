import time
from engine import Engine
from led import led_message
from radar import MockRadar, NoRadar, make_radar
import server


def ped(i, x=2.0, y=0.0, vx=1.0, vy=0.0):
    return dict(id=i, kind="person", x=x, y=y, vx=vx, vy=vy)


def veh(i, x=3.0, y=30.0, speed=12.5, kind="car"):
    return dict(id=i, kind=kind, x=x, y=y, vx=0.0, vy=-speed)


def test_heavy_traffic_selects_critical_pair():
    peds = [ped(i, x=-5.0, vx=0.0) for i in range(1, 20)] + [ped(20, x=2.0, vx=1.0)]
    vehicles = [veh(100 + i, x=3.0, y=150.0 + i, speed=10.0) for i in range(39)] + [
        veh(199, x=3.0, y=30.0, speed=12.5, kind="bus")
    ]
    r = Engine().step(0, peds + vehicles)
    assert r["pedestrians"] == 20
    assert r["vehicles"] == 40
    assert r["sign"] == "WARN"
    assert r["risk"] == "CRITICAL"
    assert r["pair"] == [20, 199]
    assert r["ttc"] == 2.4


def test_heavy_traffic_safe_when_all_outside():
    peds = [ped(i, x=-3.0, vx=0.0) for i in range(1, 21)]
    vehicles = [veh(100 + i, x=2.0 + (i % 4), y=120.0 + i, speed=12.0) for i in range(40)]
    r = Engine().step(0, peds + vehicles)
    assert r["pedestrians"] == 20
    assert r["vehicles"] == 40
    assert r["sign"] == "OFF"
    assert r["risk"] == "LOW"


def test_stale_frames_report_fault_never_off():
    orig = dict(server.state)
    try:
        server.state.clear()
        empty = server.get_state()
        assert empty["sign"] == "FAULT"
        assert empty["led_text"] == "SYSTEM FAULT - SLOW DOWN"
        assert empty["mode"] == "pipeline stalled"

        server.state.update(sign="OFF", risk="LOW", at=time.time() - 5.0, mode="simulation")
        stale = server.get_state()
        assert stale["sign"] == "FAULT"
        assert stale["risk"] == "UNKNOWN"
        assert stale["mode"] == "pipeline stalled"
    finally:
        server.state.clear()
        server.state.update(orig)


def test_warning_device_and_network_failure_never_off():
    eng = Engine()
    r_idle = eng.step(0, [], camera_ok=True, radar_ok=True, device_ok=False)
    assert r_idle["sign"] == "CAUTION"
    assert r_idle["health"]["warning_device"] is False

    r_risk = eng.step(1, [ped(1), veh(10)], camera_ok=True, radar_ok=True, device_ok=False)
    assert r_risk["sign"] == "WARN"
    assert r_risk["risk"] == "CRITICAL"

    r_all_down = eng.step(2, [ped(1), veh(10)], camera_ok=False, radar_ok=False, device_ok=False)
    assert r_all_down["sign"] == "FAULT"


def test_hold_boundary_at_least_3_seconds():
    eng = Engine()
    assert eng.step(10.0, [ped(1), veh(10)])["sign"] == "WARN"
    assert eng.step(12.9, [])["sign"] == "WARN"
    assert eng.step(13.0, [])["sign"] == "WARN"
    assert eng.step(13.1, [])["sign"] == "OFF"


def test_led_messages():
    assert led_message("FAULT", "UNKNOWN") == "SYSTEM FAULT - SLOW DOWN"
    assert led_message("WARN", "CRITICAL") == "HIGH COLLISION RISK"
    assert led_message("WARN", "HIGH") == "PEDESTRIAN CROSSING"
    assert led_message("WARN", "LOW") == "PEDESTRIAN CROSSING"
    assert led_message("CAUTION", "LOW") == "SLOW DOWN"
    assert led_message("OFF", "LOW") == ""


def test_radar_interface_clearly_labels_mock():
    mock = make_radar("mock", is_video=False)
    assert isinstance(mock, MockRadar)
    r = mock.read(0, [ped(1), veh(10)])
    assert r.ok is True
    assert r.is_mock is True
    assert "mock" in r.source.lower()
    assert len(r.targets) == 1
    assert r.targets[0]["source"] == "mock"

    none_video = make_radar(None, is_video=True)
    assert isinstance(none_video, NoRadar)
    rv = none_video.read(0, [veh(10)])
    assert rv.ok is False
    assert rv.is_mock is False

    fault = make_radar("fault", is_video=False)
    rf = fault.read(0, [veh(10)])
    assert rf.ok is False
    assert rf.is_mock is True
