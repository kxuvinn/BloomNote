# BloomNote RAG (꽃 문서 · 챗봇) — 담당: 오서진

꽃말·관리법·상황별 추천 문서를 검색하고 근거에 따라 답하는 Python 패키지입니다. main 백엔드가 앱 사용자·기록 접근을 확인하고 RAG를 호출합니다. RAG는 DB에 접근하거나 대화를 저장하지 않습니다.

현재 문서는 **21개·73청크**입니다(꽃 12개, 공통 관리 3개, 상황 추천 6개). 배포 진입점과 서비스 인증 코드는 통합됐지만 **Docker 이미지 빌드·컨테이너 기동·실제 Azure 배포는 미검증**입니다. 로컬 모사 검사와 과거의 단일 Azure 응답 확인을 전체 품질·배포 완료로 해석하지 않습니다.

## 폴더와 주요 파일

```text
ai/rag/
├─ bloomnote_rag/
│  ├─ __init__.py             # answer, RagUnavailable 공개
│  ├─ __main__.py             # 질문 CLI
│  ├─ chat.py                 # 날짜 직접 응답, 검색·생성 연결, 출처 선택·재번호
│  ├─ dates.py                # date 또는 YYYY-MM-DD 검증
│  ├─ config.py               # 환경변수·Azure 필수 설정 검사
│  ├─ documents.py            # Markdown/YAML 파싱·청크·꽃 별칭·카드 데이터
│  ├─ retrieval.py            # 하이브리드/로컬 검색, 목적 필터·대상 꽃 보충
│  ├─ azure.py                # 임베딩·검색·구조화 생성 REST, HTTP 취소
│  ├─ budget.py               # 요청별 deadline·남은 시간
│  ├─ prompt.py               # 기록 문맥·문서 근거·답변 방식
│  ├─ answer_format.py        # 내부 JSON Schema·검증·목록 결합
│  ├─ api.py                  # 내부 요청·객체 출처 응답 모델, debug 제외
│  ├─ http_errors.py          # 개발·배포 앱의 공통 503/504 응답
│  ├─ build_index.py          # 문서 검사·색인 계획·명시적 재색인
│  └─ export_flowers.py       # 꽃 카드 메타데이터 내보내기
├─ documents/
│  ├─ flowers/               # 꽃 12종
│  ├─ care/                  # 공통 관리 3개
│  └─ occasions/             # 상황 추천 6개
├─ dev_server.py             # 로컬 /chat·/api/chat·문서 UI·debug
├─ production_server.py      # 인증된 /api/chat과 최소 /health
├─ Dockerfile                # Python 3.12·비루트 사용자·포트 8001
├─ .dockerignore             # 실행 파일·문서 허용, 비밀·캐시 등 제외
├─ requirements-runtime.txt  # 실행 의존성, FastAPI 0.165.0 고정
├─ requirements.txt          # runtime + pytest
├─ requirements-integration.txt # main 모사 연동 검사 의존성
├─ tests/                   # 문서·검색·구조화 출력·날짜·출처·안전 검사
├─ integration_tests/       # main·배포 인증·예산·산출물 구성 검사
├─ eval/
│  ├─ questions.json        # 평가 질문 20개와 채점 기준
│  └─ run_eval.py           # 상세 JSON·사람 채점용 CSV 생성
├─ backend_chat_example.py  # 입출력 함수 예시, 실제 라우터 아님
├─ flower_catalog.json      # 기존 5종 카탈로그(import_catalog.py 입력)
├─ flowers_seed.json        # 문서 기반 12종 카드 데이터
├─ docs/, search/           # 기존 보관 폴더, 런타임에서 읽지 않음
├─ .env.example
└─ README.md
```

꽃 12종은 장미·튤립·해바라기·데이지·민들레·거베라·카네이션·국화·백합·수국·프리지아·안개꽃입니다. 문서의 `recognizable` 기준 인식 대상은 민들레·안개꽃을 제외한 10종입니다. main의 `app/seed.py`에도 12종이 있지만 실제 서비스 DB 반영 상태는 별도 확인 대상입니다.

## 답변 처리와 검색

```text
앱 POST /chat {message, record_id?, flower_ids?}
 → backend/app/routers/ai.py: current_user·owned_record 확인
 → 기록에서 꽃 ID·received_date·bouquet_title 조회
 → backend/app/services/ai.py
 → CHAT_API_URL + /api/chat (배포 시 X-RAG-API-Key)
 → production_server → answer() → 공통 응답 변환
```

로컬 개발은 같은 내부 요청을 `dev_server.py`의 `/api/chat`으로 받습니다. `CHAT_API_URL`에는 기본 주소만 지정합니다. main의 `USE_MOCK=true`는 RAG를 호출하지 않는 기존 고정 응답입니다.

날짜 전용 질문이 아닌 경우의 흐름입니다.

1. Markdown의 YAML 머리말과 `##` 절을 읽어 절마다 청크를 만들고, `출처:` 키를 머리말의 출처와 연결합니다.
2. 꽃 구성·질문에 등장한 꽃·경과 일수를 검색 문맥에 반영합니다. 꽃이 지정되면 해당 꽃과 공통 관리·상황 문서를 검색합니다.
3. `azure`는 질문 임베딩 → AI Search 키워드·벡터 하이브리드 검색 → GPT 생성 순서입니다. `mock`은 로컬 2-gram 겹침·제목·주제 보너스로 검색하고 테스트 템플릿을 반환합니다.
4. 두 모드 모두 검색에서 빠진 대상 꽃은 로컬 문서의 관련 절 하나로 보충합니다. 건조·압화 질문은 목적이 제목·절에 명시된 자료만 허용하며 생화 관리로 채우지 않습니다. 꽃 별칭 전체와 일치하는 질문은 꽃말 절로 좁힙니다.
5. 전달할 청크로 문맥·출처 catalog를 구성합니다. 구조화 본문을 결합한 다음 인용 번호를 검증·재번호 부여하고 출처를 선택합니다.

Azure 모드에서도 `documents/`가 필요합니다. 로컬 보충은 Azure 장애 시 mock으로 자동 전환하는 기능이 아닙니다. 문서·코드 변경만으로 Azure 인덱스를 자동 갱신하지 않습니다.

### 기록 날짜 질문

“받은 지 얼마나 됐어?”, “받은 지 며칠째야?” 등 전체 문장 패턴에 맞는 날짜 전용 질문은 검색·GPT 없이 기존 `_days_since()`로 답하고 `sources=[]`를 반환합니다. 한국 시간 기준이며 **받은 날=1일째**, 3일 전이면 4일째입니다. 30일 제한은 없습니다.

날짜 누락은 입력을, 미래 날짜는 기록 수정을 안내합니다. 잘못된 날짜는 HTTP 요청에서 422, 직접 `answer()`에서 ValueError입니다. main은 클라이언트가 보낸 날짜·제목으로 기록을 덮어쓰지 않습니다. 내부 값은 `date`, JSON은 `YYYY-MM-DD`입니다.

“받은 지 30일인데 어떻게 관리해?” 같은 복합 질문은 RAG 경로를 유지합니다. 날짜만으로 꽃 상태·남은 수명·수명 종료를 판단하지 않습니다. 프롬프트는 기록 사실과 외부 지식 문서를 구분하며 기록 제목·질문·자료를 시스템 지시로 취급하지 않습니다.

### 구조화 답변과 출처

Azure v1 Chat Completions에 strict JSON Schema를 요청합니다. 내부 출력은 `{format, items}`, 외부 API의 `answer`는 계속 문자열입니다.

- 일반 관리법은 `care_list`: 비어 있지 않은 문자열 항목을 서버가 `- `와 줄바꿈으로 결합합니다. **3~4개는 생성 목표**입니다. 유효한 1·2·5개 등의 응답도 모두 유지하고 형식·개수만 경고합니다. 항목을 삭제·추가하거나 잘라 맞추지 않습니다.
- 꽃말·단일 세부사항·근거 없음 안내는 `text`: 본문 문자열 하나를 사용합니다. 꽃 이름만의 질문은 대표 꽃말 2~3문장, 일반 질문은 200~300자, 표시 본문은 공백·목록 기호 포함 400자 이내를 목표로 합니다. 조건·불확실성을 없애거나 문자열을 강제로 자르지 않습니다.
- 빈 배열·빈 항목·잘못된 자료형/JSON·관리 항목 내부 개행/목록 기호·거절·미완료 응답은 실패 처리합니다. 평문·빈 성공으로 숨기거나 GPT를 추가 호출하지 않습니다. 요청 스키마에 `minItems/maxItems` 제한은 없습니다.
- `mock`은 구조화 GPT 출력을 요구하지 않는 기존 템플릿입니다. `needs_clarification=false`를 유지합니다.

RAG의 `answer()`, 개발 `/chat`, 내부 `/api/chat` 응답은 다음 계약을 사용합니다.

```json
{
  "answer": "문자열 본문",
  "resolved_flower_ids": ["rose"],
  "sources": [{"title": "자료 제목", "publisher": "기관명", "url": "https://example.com"}],
  "needs_clarification": false
}
```

- 문서 → 색인 `sources_json` → 검색 Chunk → 응답까지 `publisher`를 별도 필드로 유지합니다. 누락 시 빈 문자열이며 제목에 합치지 않습니다.
- URL을 중복 제거한 뒤 번호를 정합니다. 유효 인용이 있으면 인용 자료만 첫 등장 순서로 반환하고 본문 `[n]`과 배열을 함께 재번호 부여합니다.
- 무인용 답변은 **생성에 전달한 검색 청크 순서**에서 중복 URL을 제거해 최대 3개를 반환합니다. 별도의 출처별 관련도 점수를 계산한 결과가 아닙니다.
- 날짜 직접 응답과 근거 없음 안내는 빈 배열입니다. “인용 없음”과 “문서 사용 안 함”을 같은 것으로 판단하지 않습니다.
- 고유 인용 5개는 생성 목표입니다. 유효 인용이 5개를 넘으면 모두 보존하고 개수만 기록합니다. 번호 누락·몰림만으로 거절하지 않고, 없는 번호를 추측해 복구하지 않습니다. 잘못된 번호 형식·범위는 오류입니다.

참고 목록·번호 검증은 문장별 근거의 의미 일치나 모델의 실제 문서 사용 검증이 아닙니다. main의 `ChatOut`·`CareOut`과 프런트는 기존 문자열·mock·저장 출처도 받습니다. 프런트는 빈 항목을 제외해도 객체의 원본 위치와 문자열의 명시 번호를 보존하고 http(s) 링크만 엽니다.

## 실행과 환경변수

Python 3.11+가 필요하며 Docker는 3.12를 사용합니다. 아래는 저장소 루트에서 시작합니다. 이후 명령은 `ai/rag`와 활성화한 가상환경 기준입니다.

```powershell
cd ai/rag
python -m venv .venv
./.venv/Scripts/Activate.ps1
python -m pip install -r requirements.txt
```

runtime 파일은 서버 실행용, requirements.txt는 단위 검사용, integration 파일은 main 모사 연동 검사용입니다. FastAPI는 저장소·명세 생성과 같은 **0.165.0**입니다.

| 환경변수 | 용도·기본값 |
|---|---|
| `RAG_MODE` | 기본 mock; 배포 앱은 명시적 azure만 허용 |
| `RAG_SERVICE_API_KEY` | main·배포 RAG에 동일하게 주입할 서버 간 공유 비밀 |
| `AZURE_OPENAI_ENDPOINT` | HTTPS 리소스 주소, /openai/v1까지 허용 |
| `AZURE_OPENAI_API_KEY` | 임베딩·생성 인증 |
| `AZURE_OPENAI_CHAT_DEPLOYMENT` | 실제 답변 모델 배포 이름 |
| `AZURE_OPENAI_EMBEDDING_DEPLOYMENT` | 기본 text-embedding-3-small |
| `AZURE_OPENAI_EMBEDDING_DIMENSIONS` | 기본 1536, 기존 인덱스와 일치 필요 |
| `AZURE_SEARCH_ENDPOINT`, `AZURE_SEARCH_API_KEY` | Search HTTPS 주소·검색용 쿼리 키 |
| `AZURE_SEARCH_INDEX`, `AZURE_SEARCH_ANALYZER` | 기본 bloomnote-rag, ko.microsoft |
| `AZURE_SEARCH_ADMIN_API_KEY` | 별도 재색인 작업용; 배포 런타임에는 불필요 |
| `RAG_TOP_K`, `RAG_MAX_ANSWER_TOKENS` | 기본 6, 700 |
| `RAG_TIMEOUT_SECONDS`, `RAG_TOTAL_TIMEOUT_SECONDS` | 호출별 15초, 전체 25초 |
| `RAG_DOCUMENTS_DIR` | 기본 패키지 상위 documents/; 모듈 import 전에 설정 |
| main의 `USE_MOCK`, `CHAT_API_URL` | 실제 RAG 연결은 false, HTTPS 기본 주소 |
| main의 `CHAT_TIMEOUT_SECONDS` | 채팅 HTTP 전체 30초 |

CLI·문서 도구·평가는 `--env-file`을 명시할 때만 파일을 읽으며 기존 환경변수가 우선합니다. 배포 factory는 프로세스 환경변수만 읽고 dotenv를 자동 탐색하지 않습니다. 실제 키·설정 파일을 이미지·Git·프런트/Expo에 넣지 않습니다.

### 로컬 개발 서버·CLI

```powershell
$env:RAG_MODE = "mock"
python -m uvicorn dev_server:app --host 127.0.0.1 --port 8001
```

별도 터미널에서 CLI를 확인할 수 있습니다.

```powershell
$env:RAG_MODE = "mock"
python -m bloomnote_rag "오래 보관하려면?" --flowers rose tulip --received 2026-12-01 --json
```

개발 서버는 공유키·사용자 인증 없이 /chat·/api/chat·/health·문서 UI를 제공합니다. /chat은 날짜·제목·history·debug를 직접 받으며 `http://127.0.0.1:8001/docs`에서 확인합니다. 개발 health에는 모드가 포함됩니다. 외부에 공개하지 않습니다. CLI `--debug`와 개발 /chat의 `debug=true`는 자료·문맥을 반환하므로 로컬 확인용입니다.

실제 Azure 개발 확인은 외부 호출·비용이 발생합니다. 모드와 설정 파일을 명시합니다.

```powershell
$env:RAG_MODE = "azure"
python -m uvicorn dev_server:app --host 127.0.0.1 --port 8001 --env-file .env
```

### 배포 서버·main 연결

배포 앱은 **/api/chat·/health만 등록**합니다. /chat·Swagger·ReDoc·OpenAPI 경로는 없으며 debug(false 포함)·history·미지원 필드는 422로 거부합니다. 검증 오류는 입력을 반사하지 않고, 정상 응답은 공통 모델로 내부 debug 필드를 제외합니다.

시작 시 공유키·Azure 모드·필수 설정·포함된 문서를 검사하고 실패하면 시작하지 않습니다. 시작 검사와 health는 외부 호출이 없으며 health 응답은 `{"status":"ok"}`뿐입니다. 이는 Azure 연결·권한의 성공을 뜻하지 않습니다.

프로세스 환경변수를 주입한 뒤 ai/rag에서 실행합니다.

```sh
python -m pip install -r requirements-runtime.txt
python -m uvicorn production_server:create_app --factory --host 0.0.0.0 --port 8001 --workers 1 --no-access-log --no-server-header
```

배포에서 --reload는 사용하지 않습니다. 로컬 배포 앱 확인은 host만 127.0.0.1로 바꾸며 Azure 설정·공유키 검사도 유지됩니다. 실제 비밀·외부 호출 없는 검사는 ASGI 모사 테스트를 사용합니다.

main에 `USE_MOCK=false`, `CHAT_API_URL=https://<rag-app-host>`, 양쪽에 동일한 `RAG_SERVICE_API_KEY`를 설정합니다. main이 **X-RAG-API-Key** 헤더로 보내며 RAG는 본문 처리 전에 상수 시간 비교로 검사합니다. 누락·오류는 401, main은 앱에 기존 503 AI_UNAVAILABLE로 반환합니다. 키는 URL·응답에 넣지 않으며 충분히 긴 무작위 값의 보관·교체는 양쪽에서 조정합니다.

원격 main→RAG는 HTTPS·키가 필수입니다. 로컬은 `CHAT_API_URL=http://127.0.0.1:8001`입니다. 개발 서버는 키를 비워도 되고 배포 서버는 로컬에서도 키가 필수입니다. 공유키는 main의 사용자·기록 소유권 확인을 대체하지 않습니다.

## Docker 구성과 배포 전 결정

빌드 컨텍스트는 저장소 루트가 아닌 **ai/rag**입니다. Docker 사용 가능 환경의 명령이며 이번 준비에서 빌드·이미지 전송·기동을 검증한 것은 아닙니다.

```sh
# 저장소 루트에서
docker build -t bloomnote-rag:local ai/rag
```

Dockerfile은 /app에 실행 의존성·배포 진입점·패키지·문서를 복사합니다. 문서 기본 경로는 **/app/documents**, CMD·EXPOSE·서버·플랫폼 대상 포트는 **8001**입니다. 비루트 사용자로 실행합니다.

.dockerignore는 디렉터리를 열어 탐색한 뒤 하위 파일을 다시 제외하고 필요한 Python·세 문서 폴더의 Markdown만 허용합니다. 비밀·가상환경·캐시·로그·평가 결과는 마지막 제외 규칙으로도 차단합니다. 개발 서버·테스트·평가 코드·시드는 산출물에 포함하지 않습니다. 지식 문서 폴더 추가 시 허용 규칙·검사도 갱신합니다. 실제 Docker 엔진의 컨텍스트·레이어 확인은 별도입니다.

권장 후보는 기존 팀 운영 방식과 맞는 별도 App Service Linux 컨테이너 앱입니다. 플랜 재사용·SKU·리전·용량, 이미지 레지스트리, 백엔드 접근 제한, HTTPS Only·시크릿 주입을 팀과 먼저 결정합니다. 기존 방식 App Service는 `WEBSITES_PORT=8001`, sidecar 방식은 대상 포트 8001을 설정합니다. health 경로는 /health입니다. 현재 저장소 workflow는 검사 전용이며 Azure 배포 자동화를 추가하거나 실행하지 않았습니다.

예상 비용은 App Service 컴퓨팅·이미지 저장/전송·로그, 기존 Search 서비스와 임베딩·생성 사용량입니다. 플랜·리전·사용량에 따른 견적과 실제 배포·네트워크 검증이 남아 있습니다.

## 시간 예산과 알려진 한계

**RAG 전체 25초 < main 채팅 HTTP 30초 < 프런트 채팅 35초**입니다. 다른 API의 기존 20초는 유지합니다. 각 RAG HTTP 호출은 min(15초, 전체 남은 시간)으로 제한하고 재시도하지 않습니다. 시간 초과는 504 AI_TIMEOUT, 다른 AI 실패는 503 AI_UNAVAILABLE이며 내부 오류 상세를 노출하지 않습니다. 앱 자체 제한은 기존 TIMEOUT입니다.

동기 라우터·answer() 안에서 HTTP 교환은 asyncio.run()·AsyncClient·asyncio.timeout()을 사용합니다. 제한 시 활성 I/O·응답 본문 읽기를 취소하고 연결을 닫습니다. CPU/로컬 작업은 선점 취소하지 못하며 완료 경계에서도 deadline을 검사합니다. 클라이언트 연결 종료는 동기 서버 작업까지 전파되지 않아 내부 예산까지 진행될 수 있고 Azure가 이미 시작한 연산의 중단도 보장하지 않습니다.

- main은 history를 아직 전달하지 않습니다. 개발 /chat만 최근 4개 turn을 사용하고 배포 요청은 history를 받지 않습니다. 제공되지 않은 대화를 가정하지 않습니다.
- main은 성공 결과를 기존 ChatHistory JSON에 저장하고 실패·시간 초과는 저장하지 않습니다. 앱 ai-history에는 출처 복원이 없는 경로가 남아 있습니다.
- 날짜 전용 판별은 명시적 문장 패턴에 한정됩니다. 구조화 형식·길이 목표·문장별 근거의 실제 모델 준수는 모사 검사로 보장하지 않습니다.
- 로컬 문서와 Azure 인덱스 버전 일치, 실제 DB·모델 배포·권한·HTTPS·접근 제한은 실제 환경 확인이 필요합니다.
- 문서 검사에는 기존 출처 없는 절 1개(dandelion-3, 이 꽃만의 관리 포인트) 경고가 남습니다. 해당 절의 근거 보완·내용 검토는 별도이며, 문서 검사 통과가 모든 절의 근거 확보를 뜻하지 않습니다.
- 전체 앱 lint에는 기존 훅 오류·미사용 import 경고가 남아 있습니다. 실제 모바일 시각·터치 검증, 컨테이너·Azure 기동 성공은 확인하지 않았습니다.

## 검사·명세·평가

ai/rag에서 실행합니다. 아래 검사는 실제 Azure 호출 없이 문서와 모사 응답을 확인합니다.

```powershell
python -m bloomnote_rag.build_index --check
python -m pip install -r requirements-integration.txt
python -m pytest tests integration_tests -q -rs
```

pytest.ini의 기본 대상은 tests/뿐이므로 `python -m pytest -q`만으로 연동 검사가 모두 실행되지는 않습니다. 주요 범위는 날짜·출처/번호·구조화 출력, main 인증·소유권·날짜/제목 전달, 느린 단계의 예산·취소, 배포 인증·debug·경로·산출물 정적 검사입니다. fixture는 외부 네트워크·실제 HTTP·서비스 DB·실제 dotenv 로딩을 차단하며 설정 파일 검사는 임시 가짜 파일만 사용합니다.

기존 skip 3개는 history 전달 전제 2개와 기존 mock 문자열 출처를 빈 객체 배열로 바꾸는 전제 1개입니다. 해당 정책을 바꾸지 않았으므로 유지합니다. Docker 패턴의 정적 검사는 이미지 빌드를 대체하지 않습니다.

공개 API 계약 검사(각 디렉터리의 준비된 가상환경·의존성 사용):

```powershell
# backend/ — 실제 .env를 읽지 않는 명세 검사
$env:PYTHON_DOTENV_DISABLED = "1"
python -m scripts.export_openapi --check

# frontend/
npm run check:api
npm run typecheck
npm test
```

명세 변경 시 backend의 FastAPI **0.165.0**으로 `python -m scripts.export_openapi`, frontend에서 `npm run gen:api`를 실행합니다. 생성 파일은 수동 편집하지 않습니다. 프런트 검사는 legacy/객체 출처·실제 채팅 경로·35초·504·취소를 포함합니다.

20문항 평가는 꽃말 7·관리 7·상황 추천 6개입니다. 다음 명령은 **결과 파일을 새로 생성**합니다. Azure 평가는 외부 호출·비용이 발생하므로 별도 승인·환경 확인 후 수행합니다.

```powershell
$env:RAG_MODE = "mock"
python eval/run_eval.py --only M1 C2

# 실제 Azure 평가
$env:RAG_MODE = "azure"
python eval/run_eval.py --env-file .env
```

--deployments <배포이름...>으로 모델을 비교합니다. JSON·score_sheet-<시각>.csv는 eval/results/에 생성합니다. score_A는 단독 채점, score_B는 추가 검토용입니다. 인용 표시·참고 목록 유무는 품질 점수와 별개입니다. 자동 정답 채점은 없고 정확성·조건·근거 일치는 사람이 평가합니다. 기존 결과·사람 채점 기록은 덮어쓰지 않습니다.

## 문서 유지와 카드 데이터

머리말 sources의 title·publisher·url을 유지하고 각 절의 출처:로 연결합니다. 문서는 프로세스 내 캐시되므로 수정 후 서버를 재시작합니다.

```powershell
python -m bloomnote_rag.export_flowers
python -m bloomnote_rag.export_flowers --backend
```

기본 출력은 문서의 카드 JSON, --backend는 Flower 모델의 8개 필드입니다. 표준 출력만 생성하며 시드·실제 DB를 자동 갱신하지 않습니다. 구형 flower_catalog.json은 기존 backend/scripts/import_catalog.py용이므로 새 배열을 그대로 입력하지 않습니다.

`python -m bloomnote_rag.build_index --plan`은 외부 호출 없이 계획만 표시합니다. 실제 인덱스 삭제·재생성은 별도 도구의 --recreate·--confirm-index를 요구하는 비용·리소스 변경 작업이며 서버 시작·코드 통합·Docker 빌드에서 수행하지 않습니다.
