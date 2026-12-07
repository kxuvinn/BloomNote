"""외부 통신 없이 변경된 안전장치의 회귀 검사."""
import math
import sys
from dataclasses import replace

import pytest

from bloomnote_rag import answer, azure, build_index, chat
from bloomnote_rag.config import Settings, load_env_file
from bloomnote_rag.documents import all_chunks


BASE = Settings(mode="azure", openai_endpoint="https://example.openai.azure.com",
                openai_api_key="test-openai-secret", chat_deployment="chat-test",
                search_endpoint="https://example.search.windows.net",
                search_api_key="test-query-secret", search_admin_api_key="test-admin-secret",
                embedding_dimensions=3)


def run_build(monkeypatch, *args, settings=BASE):
    monkeypatch.setattr(sys, "argv", ["build_index", *args])
    monkeypatch.setattr(Settings, "from_env", classmethod(lambda cls: settings))
    build_index.main()


@pytest.mark.parametrize("args", [(), ("--recreate",),
                                    ("--recreate", "--confirm-index", "bloomnote-keyword")])
def test_build_without_explicit_target_does_not_call_azure(monkeypatch, args):
    def blocked(*args, **kwargs):
        pytest.fail("허용되지 않은 Azure 호출")
    monkeypatch.setattr(azure, "embed", blocked)
    monkeypatch.setattr(azure, "recreate_index", blocked)
    with pytest.raises((SystemExit, ValueError)):
        run_build(monkeypatch, *args)


def test_plan_is_offline_and_omits_secrets(monkeypatch, capsys):
    run_build(monkeypatch, "--plan")
    output = capsys.readouterr().out
    assert "bloomnote-rag" in output and "73" in output
    assert "secret" not in output


def test_check_does_not_read_settings(monkeypatch):
    monkeypatch.setattr(sys, "argv", ["build_index", "--check"])
    monkeypatch.setattr(Settings, "from_env", classmethod(lambda cls: pytest.fail("설정 로딩 금지")))
    build_index.main()


def test_legacy_index_rejected_even_by_write_helpers():
    legacy = replace(BASE, search_index="bloomnote-keyword")
    with pytest.raises(ValueError):
        azure.recreate_index(legacy, confirm_index="bloomnote-keyword")
    with pytest.raises(ValueError):
        azure.upload(legacy, [])


def test_bad_vectors_stop_before_index_deletion(monkeypatch):
    monkeypatch.setattr(azure, "embed", lambda *args: [[0.0]])
    monkeypatch.setattr(azure, "recreate_index", lambda *args, **kwargs: pytest.fail("인덱스 삭제 금지"))
    with pytest.raises(ValueError):
        run_build(monkeypatch, "--recreate", "--confirm-index", "bloomnote-rag")


def test_successful_build_validates_before_recreate_and_upload(monkeypatch):
    calls = []
    def embed(texts, settings):
        calls.append("embed")
        return [[0.0] * 3 for _ in texts]
    def recreate(settings, *, confirm_index):
        assert confirm_index == "bloomnote-rag"
        calls.append("recreate")
    def upload(settings, documents):
        assert len(documents) == 73
        assert all(len(d["content_vector"]) == 3 for d in documents)
        calls.append("upload")
    monkeypatch.setattr(azure, "embed", embed)
    monkeypatch.setattr(azure, "recreate_index", recreate)
    monkeypatch.setattr(azure, "upload", upload)
    run_build(monkeypatch, "--recreate", "--confirm-index", "bloomnote-rag")
    assert calls == ["embed", "recreate", "upload"]


def test_embedding_request_and_index_dimensions_match(monkeypatch):
    def fake_post(url, headers, body, timeout, what):
        assert body["dimensions"] == 3
        assert body["model"] == BASE.embedding_deployment
        return {"data": [{"index": 1, "embedding": [4, 5, 6]},
                         {"index": 0, "embedding": [1, 2, 3]}]}
    monkeypatch.setattr(azure, "_post", fake_post)
    assert azure.embed(["a", "b"], BASE) == [[1, 2, 3], [4, 5, 6]]
    field = next(f for f in azure.index_definition(BASE)["fields"] if f["name"] == "content_vector")
    assert field["dimensions"] == 3


@pytest.mark.parametrize("data", [[], [{"index": 0, "embedding": [1, 2]}],
                                    [{"index": 1, "embedding": [1, 2, 3]}],
                                    [{"index": 0, "embedding": [1, 2, math.nan]}]])
def test_embedding_rejects_bad_count_index_dimension_and_values(monkeypatch, data):
    monkeypatch.setattr(azure, "_post", lambda *args: {"data": data})
    with pytest.raises(azure.RagUnavailable) as exc:
        azure.embed(["a"], BASE)
    assert exc.value.code == "BAD_EMBEDDING"


@pytest.mark.parametrize("results", [[], [{"key": "other", "status": True}],
                                       [{"key": "one", "status": False}]])
def test_upload_requires_matching_success_receipts(monkeypatch, results):
    monkeypatch.setattr(azure, "_post", lambda *args: {"value": results})
    with pytest.raises(azure.RagUnavailable):
        azure.upload(BASE, [{"id": "one"}])


def test_search_and_upload_use_separate_credentials(monkeypatch):
    def fake_post(url, headers, body, *args):
        if "search.post.search" in url:
            assert headers["api-key"] == BASE.search_api_key
            return {"value": []}
        assert headers["api-key"] == BASE.search_admin_api_key
        return {"value": [{"key": "one", "status": True}]}
    monkeypatch.setattr(azure, "_post", fake_post)
    azure.search(BASE, text="q", vector=None, filter_expr=None, top=1)
    azure.upload(BASE, [{"id": "one"}])
    with pytest.raises(ValueError):
        replace(BASE, search_admin_api_key="").require_azure(indexing=True)
    replace(BASE, search_admin_api_key="").require_azure()


@pytest.mark.parametrize("text", ["내용 [99]", "내용 [0]", "내용 [1, 99]", "내용 [1-99]", "내용 [1;99]"])
def test_invalid_citations_do_not_return_uncited_claims(text):
    with pytest.raises(azure.RagUnavailable) as exc:
        chat.renumber_citations(text, [{"title": "s", "url": "https://example.org"}])
    assert exc.value.code == "INVALID_CITATION"


@pytest.mark.parametrize("text", ["자료에 따른 안내예요.", "- 안내예요.\n- 이어지는 안내예요[1]."])
def test_optional_inline_citations_return_context_references(monkeypatch, text):
    chunks = [c for c in all_chunks() if c.id == "rose-3"]
    monkeypatch.setattr(chat, "retrieve", lambda *args: chunks + chunks)
    monkeypatch.setattr(azure, "chat", lambda *args, **kwargs: (text, {}))
    result = answer("장미 관리", settings=BASE)
    _, expected = chat._number_sources(chunks)
    assert result["sources"] == (expected[:1] if "[1]" in text else expected[:3])
    assert len({s["url"] for s in result["sources"]}) == len(result["sources"])
    assert bool(chat.CITATION.search(result["answer"])) == bool(chat.CITATION.search(text))


def test_env_file_is_explicit_preserves_environment_and_does_not_interpolate(tmp_path, monkeypatch, capsys):
    env_file = tmp_path / "test.env"
    env_file.write_text('RAG_MODE=azure\nAZURE_OPENAI_API_KEY="literal-${RAG_MODE}"\n', encoding="utf-8")
    monkeypatch.setenv("RAG_MODE", "mock")
    monkeypatch.setenv("AZURE_OPENAI_API_KEY", "temporary-test-value")
    monkeypatch.delenv("AZURE_OPENAI_API_KEY", raising=False)
    load_env_file(str(env_file))
    settings = Settings.from_env()
    assert settings.mode == "mock"
    assert settings.openai_api_key == "literal-${RAG_MODE}"
    assert "literal" not in repr(settings)
    assert capsys.readouterr().out == ""


@pytest.mark.parametrize("field,value", [("embedding_dimensions", 0), ("top_k", 0),
                                           ("timeout_seconds", float("nan")), ("mode", "wrong")])
def test_invalid_settings_rejected(field, value):
    with pytest.raises(ValueError):
        replace(BASE, **{field: value})


def test_endpoint_normalization_and_project_url_rejection():
    assert replace(BASE, openai_endpoint=BASE.openai_endpoint + "/openai/v1/").openai_base == BASE.openai_base
    with pytest.raises(ValueError):
        replace(BASE, openai_endpoint="https://example.services.ai.azure.com/api/projects/team").require_azure()


def test_distributed_citations_keep_item_association_when_renumbered(monkeypatch):
    chunks = [c for c in all_chunks() if c.id == "rose-3"]
    _, catalog = chat._number_sources(chunks)
    raw = "- 목질화된 장미는 세로 칼집을 내는 방법도 있어요[2].\n- 물을 갈고 화병을 씻어요[1]."
    monkeypatch.setattr(chat, "retrieve", lambda *args: chunks)
    monkeypatch.setattr(azure, "chat", lambda *args, **kwargs: (raw, {}))
    result = answer("장미 관리법", ["rose"], settings=BASE)
    items = result["answer"].splitlines()
    assert [chat.CITATION.findall(item) for item in items] == [["1"], ["2"]]
    assert result["sources"] == [catalog[1], catalog[0]]
    # 번호와 항목의 연결 보존 검사이며, 외부 원문의 주장 뒷받침 판정은 아니다.
