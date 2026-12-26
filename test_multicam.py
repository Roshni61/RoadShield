import time
import pytest
from fastapi import HTTPException
from engine import Engine
import server


def test_cameras_json_has_four_distinct_crossings():
    cams = server.CAMERAS
    assert len(cams) == 4
    ids = [c["id"] for c in cams]
    assert len(set(ids)) == 4
    locs = {(c["location"]["lat"], c["location"]["lng"]) for c in cams}
    assert len(locs) == 4
    for c in cams:
        assert c["name"]
        assert "pixels" in c["calib"] and "metres" in c["calib"]
        assert len(c["calib"]["pixels"]) == 4 and len(c["calib"]["metres"]) == 4


def test_worked_example_only_cam3_warns():
    engines = {c["id"]: Engine() for c in server.CAMERAS}
    ped = dict(id=1, kind="person", x=2.0, y=0.0, vx=1.0, vy=0.0)
    car = dict(id=10, kind="car", x=3.0, y=30.0, vx=0.0, vy=-12.5)
    res = {
        "cam1": engines["cam1"].step(0, []),
        "cam2": engines["cam2"].step(0, []),
        "cam3": engines["cam3"].step(0, [ped, car]),
        "cam4": engines["cam4"].step(0, []),
    }
    assert res["cam3"]["sign"] == "WARN"
    assert res["cam3"]["risk"] == "CRITICAL"
    assert res["cam3"]["ttc"] == 2.4
    for other in ("cam1", "cam2", "cam4"):
        assert res[other]["sign"] == "OFF"
        assert res[other]["risk"] == "LOW"
    # Hold stays isolated to cam3
    assert engines["cam3"].step(2.0, [])["sign"] == "WARN"
    assert engines["cam1"].step(2.0, [])["sign"] == "OFF"


def test_fault_in_one_camera_does_not_affect_others():
    orig = {cid: dict(server.states[cid]) for cid in server.CAMERA_MAP}
    try:
        now = time.time()
        for cid in ("cam1", "cam3", "cam4"):
            server.states[cid].clear()
            server.states[cid].update(
                camera_id=cid,
                camera_name=server.CAMERA_MAP[cid]["name"],
                sign="OFF",
                risk="LOW",
                at=now,
                mode="simulation (mock radar)",
            )
        # cam2 stalls / crashes
        server.states["cam2"].clear()

        summary = {c["id"]: c for c in server.list_cameras()["cameras"]}
        assert summary["cam2"]["sign"] == "FAULT"
        assert summary["cam2"]["mode"] == "pipeline stalled"
        for healthy in ("cam1", "cam3", "cam4"):
            assert summary[healthy]["sign"] == "OFF"
            assert summary[healthy]["risk"] == "LOW"
    finally:
        for cid in server.CAMERA_MAP:
            server.states[cid].clear()
            server.states[cid].update(orig[cid])


def test_events_and_analytics_are_isolated_per_camera():
    marker_ts = time.time() + 86400.0
    with server.db_lock:
        server.db.execute(
            "insert into events(at, sign, risk, ttc, cam_id) values(?,?,?,?,?)",
            (marker_ts, "WARN", "CRITICAL", 2.4, "cam3"),
        )
        server.db.commit()
    try:
        cam3_events = server.events(camera="cam3")["recent"]
        cam1_events = server.events(camera="cam1")["recent"]
        assert any(r[0] == marker_ts and r[1] == "WARN" for r in cam3_events)
        assert not any(r[0] == marker_ts for r in cam1_events)
    finally:
        with server.db_lock:
            server.db.execute("delete from events where at = ? and cam_id = ?", (marker_ts, "cam3"))
            server.db.commit()


def test_unknown_camera_returns_404():
    with pytest.raises(HTTPException) as exc:
        server.get_state(camera="does-not-exist")
    assert exc.value.status_code == 404


def test_mqtt_heartbeat_is_scoped_per_camera():
    orig = dict(server.device_seen)
    try:
        for cid in server.device_seen:
            server.device_seen[cid] = 0.0
        updated = server.handle_mqtt_message("roadshield/cam3/device", b"ok", now=1000.0)
        assert updated == "cam3"
        assert server.device_seen["cam3"] == 1000.0
        assert server.device_seen["cam1"] == 0.0
        assert server.device_seen["cam2"] == 0.0
        assert server.device_seen["cam4"] == 0.0
        assert server.handle_mqtt_message("roadshield/unknown/device", b"ok", now=2000.0) is None
    finally:
        server.device_seen.update(orig)
