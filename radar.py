"""Radar input interface with a MOCK implementation only.

No real mmWave / Doppler radar hardware driver is implemented or supported yet.
Replace or subclass RadarInput when real radar hardware is connected.
"""
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class RadarReading:
    ok: bool
    targets: list[dict]
    source: str
    is_mock: bool = True


class RadarInput(Protocol):
    def read(self, t: float, objects: list[dict]) -> RadarReading:
        """Return radar health and detected targets for timestamp t."""
        ...


class NoRadar:
    """Explicit disconnected/missing radar input (reports radar_ok=False)."""

    def read(self, t: float, objects: list[dict]) -> RadarReading:
        return RadarReading(
            ok=False,
            targets=[],
            source="none (no real radar)",
            is_mock=False,
        )


class MockRadar:
    """MOCK radar input for software testing only — NOT real radar hardware."""

    def __init__(self, healthy: bool = True):
        self.healthy = healthy

    def read(self, t: float, objects: list[dict]) -> RadarReading:
        if not self.healthy:
            return RadarReading(
                ok=False,
                targets=[],
                source="mock radar FAULT (no real radar)",
                is_mock=True,
            )
        targets = [
            dict(
                id=f"mock-r-{o['id']}",
                range_m=round(o["y"], 1),
                speed_mps=round(-o["vy"], 1),
                source="mock",
            )
            for o in objects
            if o["kind"] != "person"
        ]
        return RadarReading(
            ok=True,
            targets=targets,
            source="mock (simulated — no real radar)",
            is_mock=True,
        )


def make_radar(mode: str | None, is_video: bool) -> RadarInput:
    """Create a radar input from RADAR_MODE ('mock' or 'none')."""
    selected = (mode or ("none" if is_video else "mock")).strip().lower()
    if selected == "mock":
        return MockRadar(healthy=True)
    if selected == "fault":
        return MockRadar(healthy=False)
    return NoRadar()
