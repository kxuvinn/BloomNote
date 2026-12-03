"""문서 → 청크 → 임베딩 → Azure AI Search 색인.

    python -m bloomnote_rag.build_index --check      # 문서 형식만 검사 (Azure 호출 없음)
    python -m bloomnote_rag.build_index --plan       # 대상·작업만 확인 (Azure 호출 없음)
    python -m bloomnote_rag.build_index --recreate --confirm-index bloomnote-rag

재생성은 해당 인덱스를 삭제합니다. 실제 비용은 모델 가격과 사용량으로 별도 확인합니다.
"""
from __future__ import annotations

import argparse
import json
from collections import Counter

from . import azure
from .config import Settings, load_env_file
from .documents import all_chunks, load_documents


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="문서 형식만 검사")
    parser.add_argument("--env-file", help="명시한 환경설정 파일 로딩 (기존 환경변수 우선)")
    actions = parser.add_mutually_exclusive_group()
    actions.add_argument("--plan", action="store_true", help="외부 호출 없이 대상과 작업 확인")
    actions.add_argument("--recreate", action="store_true", help="대상 인덱스 삭제·재생성 및 업로드")
    parser.add_argument("--confirm-index", help="삭제·재생성할 인덱스 이름")
    args = parser.parse_args()
    if args.check and (args.plan or args.recreate):
        parser.error("--check는 --plan, --recreate와 함께 사용할 수 없습니다.")

    docs = load_documents()
    chunks = all_chunks()
    print(f"문서 {len(docs)}개 · 청크 {len(chunks)}개 "
          f"({dict(Counter(d.type for d in docs))})")
    missing = [c.id for c in chunks if not c.sources]
    if missing:
        print(f"⚠ 출처 없는 절 {len(missing)}개: {missing}")
    if args.check:
        return

    if not args.plan and not args.recreate:
        parser.error("기본 실행은 외부 호출을 하지 않습니다. --check 또는 --plan을 사용하세요.")
    if args.env_file:
        load_env_file(args.env_file)
    settings = Settings.from_env()
    azure.require_index_target(settings, settings.search_index if args.plan else args.confirm_index)
    if args.plan:
        print(f"대상: {settings.search_endpoint or '(미설정)'} / {settings.search_index}")
        print(f"임베딩 배포: {settings.embedding_deployment}, 차원: {settings.embedding_dimensions}")
        print(f"예정 작업: {len(chunks)}청크 임베딩 → 벡터 검증 → 인덱스 삭제·재생성 → 업로드")
        print("계획 확인만 완료했습니다. Azure 호출 없음.")
        return
    if settings.mode != "azure":
        parser.error("실제 재생성에는 RAG_MODE=azure가 필요합니다.")
    settings.require_azure(indexing=True)
    print(f"대상: {settings.search_endpoint} / {settings.search_index}")
    vectors = azure.embed([c.search_text for c in chunks], settings)
    azure.validate_vectors(vectors, len(chunks), settings.embedding_dimensions)
    print(f"벡터 검증 완료. 인덱스 '{settings.search_index}' 삭제·재생성 중...")
    azure.recreate_index(settings, confirm_index=args.confirm_index)
    azure.upload(settings, [{
        "id": c.id, "doc_id": c.doc_id, "doc_type": c.doc_type, "flower_id": c.flower_id,
        "doc_title": c.doc_title, "section": c.section, "content": c.text,
        "sources_json": json.dumps([{"title": s.title, "url": s.url, "publisher": s.publisher}
                                    for s in c.sources], ensure_ascii=False),
        "content_vector": v,
    } for c, v in zip(chunks, vectors)])
    print(f"완료: {len(chunks)}개 업로드")


if __name__ == "__main__":
    main()
