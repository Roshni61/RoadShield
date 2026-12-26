"""Display-agnostic LED sign message mapping.

No physical LED hardware driver is configured yet (display model not selected).
Messages are exposed via /api/state (led_text), the dashboard preview, and MQTT
topic 'roadshield/led'.
"""


def led_message(sign: str, risk: str) -> str:
    """Map RoadShield sign and risk level to display text."""
    if sign == "FAULT":
        return "SYSTEM FAULT - SLOW DOWN"
    if sign == "WARN":
        if risk == "CRITICAL":
            return "HIGH COLLISION RISK"
        return "PEDESTRIAN CROSSING"
    if sign == "CAUTION":
        return "SLOW DOWN"
    return ""
