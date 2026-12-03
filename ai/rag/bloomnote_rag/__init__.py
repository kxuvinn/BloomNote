"""BloomNote RAG 챗봇.

    from bloomnote_rag import answer, RagUnavailable
    result = answer("오래 보관하려면?", ["rose", "tulip"], received_date="2026-12-01")
"""
from .azure import RagUnavailable
from .chat import answer

__all__ = ["answer", "RagUnavailable"]
