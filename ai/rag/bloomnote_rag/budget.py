"""Request-local wall clock budget, shared by sequential external calls."""
from contextvars import ContextVar
from functools import wraps
from time import monotonic

from .config import Settings

_deadline: ContextVar[float | None] = ContextVar("rag_deadline", default=None)


def remaining(limit: float) -> float:
    from .azure import RagUnavailable

    deadline = _deadline.get()
    seconds = min(limit, deadline - monotonic()) if deadline is not None else limit
    if seconds <= 0:
        raise RagUnavailable("TIMEOUT", "RAG 전체 응답 시간이 초과되었습니다.")
    return seconds


def within_budget(func):
    @wraps(func)
    def bounded(*args, **kwargs):
        settings = kwargs.get("settings") or Settings.from_env()
        kwargs["settings"] = settings
        token = _deadline.set(monotonic() + settings.total_timeout_seconds)
        try:
            result = func(*args, **kwargs)
            remaining(settings.total_timeout_seconds)
            return result
        finally:
            _deadline.reset(token)
    return bounded
