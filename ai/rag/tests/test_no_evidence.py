"""실제 API 없이 근거 없음 안내·출처 검증·실패 사용량 기록을 검사합니다."""
import csv
import json
import sys

import pytest

from bloomnote_rag import answer, azure, chat
from bloomnote_rag.config import Settings
from bloomnote_rag.documents import all_chunks
from eval import run_eval


@pytest.fixture
def azure_settings(monkeypatch):
    monkeypatch.setattr(Settings, "require_azure", lambda *args, **kwargs: None)
    return Settings(mode="azure")


@pytest.mark.parametrize("message", ["벚꽃 꽃말 알려줘", "벚꽃의 꽃말은 뭐야?", "라벤더 꽃말 알려주세요"])
@pytest.mark.parametrize("mode", ["mock", "azure"])
@pytest.mark.parametrize("flower_ids", [[], ["rose"]])
def test_unsupported_single_flower_does_not_search_other_flowers(monkeypatch, azure_settings, message, mode, flower_ids):
    def blocked(*args, **kwargs):
        pytest.fail("미지원 단일 꽃말 질문에 검색·GPT 호출이 발생했습니다")

    monkeypatch.setattr(chat, "retrieve", blocked)
    monkeypatch.setattr(azure, "chat", blocked)
    result = answer(message, flower_ids, settings=Settings(mode=mode), debug=True)
    assert "확인된 자료가 없습니다" in result["answer"]
    assert "사랑" not in result["answer"]
    assert result["sources"] == []
    assert result["_debug"]["usage"] == {}


@pytest.mark.parametrize("question", [
    "꽃다발을 오래 보관하려면 어떻게 해야 해?", "꽃다발 꽃말 알려줘",
    "꽃말 알려줘", "장미 꽃말 알려줘", "벚꽃과 장미 꽃말 알려줘",
])
def test_general_supported_and_mixed_questions_still_retrieve(monkeypatch, azure_settings, question):
    calls = []

    def retrieve(*args):
        calls.append(args)
        return [next(c for c in all_chunks() if c.sources)]

    monkeypatch.setattr(chat, "retrieve", retrieve)
    monkeypatch.setattr(azure, "chat", lambda *args, **kwargs: ("자료에 따른 설명이에요 [1].", {}))
    result = answer(question, settings=azure_settings)
    assert len(calls) == 1
    assert result["sources"]


@pytest.mark.parametrize("notice", [
    "확인된 자료가 없습니다.", "확인된 자료가 없어요.", "확인된 자료가 없습니다", chat.NO_EVIDENCE,
])
def test_pure_refusal_can_have_empty_sources(monkeypatch, azure_settings, notice):
    monkeypatch.setattr(chat, "retrieve", lambda *args: all_chunks()[:1])
    monkeypatch.setattr(azure, "chat", lambda *args, **kwargs: (notice, {"prompt_tokens": 10, "completion_tokens": 5}))
    result = answer("해당 관리법의 근거가 있나요?", settings=azure_settings, debug=True)
    assert result["sources"] == []
    assert result["_debug"]["usage"]["completion_tokens"] == 5


@pytest.mark.parametrize("raw,code", [
    ("잘못된 번호 [99]", "INVALID_CITATION"),
    ("잘못된 번호 [1-99]", "INVALID_CITATION"),
    ("확인된 자료가 없습니다. [99]", "INVALID_CITATION"),
    ("   ", "EMPTY"),
])
def test_validation_errors_preserve_usage_and_raw_answer(monkeypatch, azure_settings, raw, code):
    chunks = [next(c for c in all_chunks() if c.sources)]
    usage = {"prompt_tokens": 10, "completion_tokens": 5}
    monkeypatch.setattr(chat, "retrieve", lambda *args: chunks)
    monkeypatch.setattr(azure, "chat", lambda *args, **kwargs: (raw, usage))
    with pytest.raises(azure.RagUnavailable) as caught:
        answer("꽃 관리법을 알려줘", settings=azure_settings)
    assert caught.value.code == code
    assert caught.value.usage == usage
    assert caught.value.raw_answer == raw
    assert caught.value.chunk_ids == [chunks[0].id]


def test_empty_gpt_response_preserves_reported_usage(monkeypatch, azure_settings):
    monkeypatch.setattr(azure, "_post", lambda *args: {
        "choices": [{"finish_reason": "stop", "message": {"content": ""}}],
        "usage": {"prompt_tokens": 10, "completion_tokens": 2},
    })
    with pytest.raises(azure.RagUnavailable) as caught:
        azure.chat([], azure_settings)
    assert caught.value.code == "EMPTY"
    assert caught.value.usage["completion_tokens"] == 2


@pytest.mark.parametrize("usage,expected", [
    ({}, None), ({"prompt_tokens": 10}, None), ({"completion_tokens": 5}, None),
    ({"prompt_tokens": None, "completion_tokens": 5}, None), ({"total_tokens": 15}, 15),
    ({"prompt_tokens": 10, "completion_tokens": 5}, 15), ({"total_tokens": 0}, 0),
])
def test_token_total_distinguishes_unknown_usage_from_zero(usage, expected):
    assert run_eval.token_total(usage) == expected


def test_eval_records_failed_usage_without_overwriting_results(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(run_eval, "HERE", tmp_path)
    monkeypatch.setattr(sys, "argv", ["run_eval.py"])
    monkeypatch.setattr(Settings, "from_env", classmethod(lambda cls: Settings()))
    question = {"id": "X", "category": "검증", "message": "질문", "flower_ids": [], "expected": ["근거"]}
    (tmp_path / "questions.json").write_text(json.dumps({"questions": [question]}), encoding="utf-8")

    def fail(*args, **kwargs):
        raise azure.RagUnavailable("INVALID_CITATION", "검증 실패",
                                   usage={"prompt_tokens": 10, "completion_tokens": 5},
                                   raw_answer="잘못된 번호 [99]")

    monkeypatch.setattr(run_eval, "answer", fail)
    run_eval.main()
    first_files = {p: p.read_bytes() for p in (tmp_path / "results").iterdir()}
    run_eval.main()
    assert all(p.read_bytes() == content for p, content in first_files.items())
    assert len(list((tmp_path / "results").iterdir())) == 4
    row = json.loads(next((tmp_path / "results").glob("mock-*.json")).read_text(encoding="utf-8"))[0]
    assert row["answer"] is None
    assert row["raw_answer"] == "잘못된 번호 [99]"
    assert row["error_code"] == "INVALID_CITATION"
    assert row["has_inline_citation"] is True and row["has_reference_sources"] is False
    assert row["prompt_tokens"] == 10 and row["completion_tokens"] == 5
    with next((tmp_path / "results").glob("score_sheet-*.csv")).open(encoding="utf-8-sig", newline="") as f:
        assert next(csv.DictReader(f))["tokens"] == "15"
    assert "합계 토큰 15" in capsys.readouterr().out


def test_manifest_records_comparison_inputs_without_credentials():
    from datetime import date
    settings = Settings(mode="azure", openai_api_key="fake-openai-key",
                        search_api_key="fake-query-key", search_admin_api_key="fake-admin-key",
                        openai_endpoint="https://private-endpoint.example.org")
    manifest = run_eval.evaluation_manifest(settings, "chosen-deployment", date(2026, 12, 6))
    serialized = json.dumps(manifest)
    assert manifest["chat_deployment"] == "chosen-deployment"
    assert manifest["today_kst"] == "2026-12-06"
    for key in ("code_sha256", "documents_sha256", "questions_sha256", "prompt_sha256"):
        assert len(manifest[key]) == 64
    for secret in ("fake-openai-key", "fake-query-key", "fake-admin-key", "private-endpoint"):
        assert secret not in serialized


def test_eval_unknown_usage_is_not_reported_as_zero(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(run_eval, "HERE", tmp_path)
    monkeypatch.setattr(sys, "argv", ["run_eval.py"])
    monkeypatch.setattr(Settings, "from_env", classmethod(lambda cls: Settings()))
    question = {"id": "X", "category": "검증", "message": "질문", "flower_ids": [], "expected": ["근거"]}
    (tmp_path / "questions.json").write_text(json.dumps({"questions": [question]}), encoding="utf-8")
    monkeypatch.setattr(run_eval, "answer", lambda *args, **kwargs: {
        "answer": "확인된 자료가 없습니다.", "sources": [],
        "_debug": {"usage": {"prompt_tokens": 10}, "chat_attempted": False,
                   "retrieval": {"azure": [], "local": [], "local_supplement": []}},
    })
    run_eval.main()
    row = json.loads(next((tmp_path / "results").glob("mock-*.json")).read_text(encoding="utf-8"))[0]
    assert row["prompt_tokens"] == 10 and row["total_tokens"] is None
    assert row["chat_attempted"] is False and row["run_info"]["entrypoint"] == "answer (in-process)"
    with next((tmp_path / "results").glob("score_sheet-*.csv")).open(encoding="utf-8-sig", newline="") as f:
        scored = next(csv.DictReader(f))
    assert scored["tokens"] == "" and scored["score_A"] == "" and scored["score_B"] == ""
    assert "합계 토큰 미확인" in capsys.readouterr().out


def test_eval_separates_numberless_references_from_accuracy_and_scoring(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(run_eval, "HERE", tmp_path)
    monkeypatch.setattr(sys, "argv", ["run_eval.py"])
    monkeypatch.setattr(Settings, "from_env", classmethod(lambda cls: Settings()))
    question = {"id": "X", "category": "검증", "message": "질문", "flower_ids": [], "expected": ["근거"]}
    (tmp_path / "questions.json").write_text(json.dumps({"questions": [question]}), encoding="utf-8")
    monkeypatch.setattr(run_eval, "answer", lambda *args, **kwargs: {
        "answer": "번호 없는 답변이에요.",
        "sources": [{"title": "참고 자료", "url": "https://example.org"}],
        "_debug": {"usage": {}, "chunks": ["rose-3"], "chat_attempted": True},
    })
    run_eval.main()
    row = json.loads(next((tmp_path / "results").glob("mock-*.json")).read_text(encoding="utf-8"))[0]
    assert row["has_inline_citation"] is False and row["has_reference_sources"] is True
    assert row["total_tokens"] is None and row["chunks"] == ["rose-3"]
    assert row["run_info"]["citation_policy"] == "optional-inline-context-references-v1"
    with next((tmp_path / "results").glob("score_sheet-*.csv")).open(encoding="utf-8-sig", newline="") as f:
        scored = next(csv.DictReader(f))
    assert "has_citation" not in scored
    assert scored["has_inline_citation"] == "False" and scored["has_reference_sources"] == "True"
    assert scored["score_A"] == scored["score_B"] == scored["memo"] == ""
    assert "참고 자료 있음 1/1" in capsys.readouterr().out
