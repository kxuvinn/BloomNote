"""터미널에서 질문 하나 바로 해 보기.

    python -m bloomnote_rag "오래 보관하려면?" --flowers rose tulip --received 2026-12-01
    python -m bloomnote_rag "졸업식에 어울리는 꽃 추천해줘"
    python -m bloomnote_rag "빨간 장미 꽃말" --debug      # 검색된 절과 GPT에 보낸 자료까지 출력

RAG_MODE 환경변수가 없으면 mock(Azure 호출 없음)으로 동작합니다.
"""
import argparse
import json

from .chat import answer
from .config import load_env_file


def main() -> None:
    parser = argparse.ArgumentParser(description="BloomNote RAG 질문 테스트")
    parser.add_argument("message", help="질문")
    parser.add_argument("--env-file", help="명시한 환경설정 파일 로딩 (기존 환경변수 우선)")
    parser.add_argument("--flowers", nargs="*", default=[], help="꽃다발 꽃 ID (예: rose tulip)")
    parser.add_argument("--received", help="받은 날짜 YYYY-MM-DD")
    parser.add_argument("--debug", action="store_true", help="검색된 절과 프롬프트 자료 출력")
    parser.add_argument("--json", action="store_true", help="응답 JSON 그대로 출력")
    args = parser.parse_args()
    if args.env_file:
        load_env_file(args.env_file)

    result = answer(args.message, args.flowers, received_date=args.received, debug=args.debug)
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return
    print(result["answer"])
    print("\n[출처]")
    for i, s in enumerate(result["sources"], 1):
        print(f"  [{i}] {s['title']}\n      {s['url']}")
    print(f"\n[대상 꽃] {result['resolved_flower_ids'] or '없음 (전체 검색)'}")
    if args.debug:
        print(f"[검색된 절] {result['_debug']['chunks']}")
        print("\n----- GPT에 보낸 자료 -----\n" + result["_debug"]["context"])


if __name__ == "__main__":
    main()
