"""The internal date and JSON YYYY-MM-DD contract."""
import re
from datetime import date


def received_date_value(value: object) -> date | None:
    if value is None or type(value) is date:
        return value
    if isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        try:
            return date.fromisoformat(value)
        except ValueError:
            pass
    raise ValueError("received_date must be a valid YYYY-MM-DD date")
