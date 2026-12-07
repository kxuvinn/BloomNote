# BloomNote RAG (꽃 문서 · 챗봇) — 담당: 오서진

꽃말·관리법·상황별 추천 문서를 검색하고, 그 근거로 답변하는 Python 패키지입니다. 같은 Markdown에 꽃 카드용 데이터도 관리합니다. 기존 자료 보관 구조에 실행 코드·지식 문서·개발 서버·평가 및 테스트 코드가 추가되었습니다.

## 현재 상태

- 지식 문서 **21개**: 꽃 12개, 공통 관리 3개, 상황 추천 6개. 현재 소제목 기준 **73청크**입니다.
- 꽃 12종: 장미, 튤립, 해바라기, 데이지, 민들레, 거베라, 카네이션, 국화, 백합, 수국, 프리지아, 안개꽃. 문서의 `recognizable` 기준 이미지 인식 대상은 민들레·안개꽃을 제외한 10종입니다.
- **사용자 검증 결과**: Azure AI Search의 `bloomnote-rag`에 73청크 임베딩·업로드 성공. 개발 서버의 `/chat`에서 장미·튤립 질문 1건으로 실제 Azure 검색·GPT 답변·출처 반환을 확인했습니다.
- 이는 **단일 사례의 동작 확인**입니다. 전체 답변 정확도, 20문항 평가 완료, 메인 백엔드·앱 연동 완료를 의미하지 않습니다.

## 현재 구조

```text
ai/rag/
├─ bloomnote_rag/             # RAG 실행 패키지
│  ├─ __init__.py             # answer, RagUnavailable 공개
│  ├─ __main__.py             # 터미널 질문 실행
│  ├─ api.py                  # main 요청·객체 출처 응답 검증, debug 제외
│  ├─ config.py               # 환경설정·Azure 필수 설정 검사
│  ├─ documents.py            # Markdown 파싱·청크·꽃 이름 판별
│  ├─ build_index.py          # 문서 검사·색인 계획·임베딩 및 업로드
│  ├─ azure.py                # Azure OpenAI / AI Search REST 호출
│  ├─ retrieval.py            # 로컬·Azure 검색과 대상 꽃 근거 보충
│  ├─ prompt.py               # GPT 메시지·근거 규칙 구성
│  ├─ chat.py                 # answer()와 인용 번호 처리
│  └─ export_flowers.py       # 꽃 카드 메타데이터 → 시드 JSON
├─ documents/                # 새 코드의 기본 지식 문서 경로
│  ├─ flowers/               # 꽃 12종: 꽃말·특징·관리·선물 활용
│  ├─ care/                  # 기본 관리·시기별 관리·드라이플라워/압화 3개
│  └─ occasions/             # 생일·졸업·기념일·감사·위로·축하 6개
├─ docs/.gitkeep             # 기존 원문 폴더, 현재 Markdown 없음
├─ search/.gitkeep           # 기존 검색용 문서 폴더, 현재 Markdown 없음
├─ eval/
│  ├─ .gitkeep
│  ├─ questions.json         # 평가 질문 20개와 채점 기준
│  └─ run_eval.py            # 결과 JSON·수동 채점표 CSV 생성
├─ tests/
│  ├─ conftest.py            # 테스트 중 네트워크 연결 차단
│  ├─ test_rag.py            # 문서·카드·검색·답변·출처 테스트
│  └─ test_safety.py         # 색인·벡터·업로드·인용·설정 검증
├─ dev_server.py             # DB 없는 RAG 단독 FastAPI 서버
├─ backend_chat_example.py   # main 호환 입출력 예시, 실제 백엔드 라우터 아님
├─ flower_catalog.json       # 기존 5종의 출처·검토·섹션·버전 카탈로그
├─ flowers_seed.json         # 새 꽃 카드 데이터 12종
├─ requirements.txt
├─ .env.example              # 환경설정 예시 파일
├─ .gitignore
└─ README.md
```

### 기존 자료와 새 코드의 관계

새 RAG는 기본적으로 `documents/`를 읽습니다. `docs/`, `search/`, 두 JSON은 답변 생성 시 직접 읽지 않습니다. Azure 색인도 별도 검색용 Markdown을 만드는 대신 Python이 문서를 파싱하고 벡터와 함께 직접 업로드합니다.

| 파일 | 용도와 사용 관계 |
|---|---|
| `flower_catalog.json` | 기존 5종의 출처 ID, 학명 범위, 검토 제약, 섹션 연결, 파일 해시·버전, 과거 색인 계획. `../../backend/scripts/import_catalog.py`가 입력으로 소비해 기존 DB 꽃의 `features`, `source`를 갱신하므로 보존 중입니다. |
| `flowers_seed.json` | 새 문서의 카드 데이터: 꽃말·색별 꽃말·특징·관리·출처 요약·인식 대상 여부. `export_flowers.py`로 출력할 수 있으며, 생성과 실제 DB 반영은 별도입니다. |

기존 `docs/`, `search/`를 직접 읽는 실행 코드는 저장소 검색에서 찾지 못했지만, 카탈로그에는 기존 파일 경로가 남아 있습니다. 저장소 밖의 작업까지 확인한 것은 아니므로 삭제 대상으로 단정하지 않습니다. 카탈로그의 `not_validated_on_azure`와 Blob Markdown 파싱 계획은 기존 방식의 기록이며, 새 `bloomnote-rag`의 사용자 검증 결과와 구분합니다.

## 문서가 답변이 되는 흐름

1. **읽기·청크**: `documents.load_documents()` → `parse_document()`가 Markdown과 YAML 머리말을 읽습니다. `##` 소제목 하나가 청크 하나가 됩니다. `출처: R1, R2` 줄은 본문에서 분리해 머리말의 `sources`와 연결합니다.
2. **임베딩·색인**: `build_index.main()` → `azure.embed()`가 제목·절 제목·본문을 벡터화합니다. 개수·차원·값 검증 후 `recreate_index()` → `upload()`로 본문·벡터·출처를 저장합니다. 질문 처리와 별도 작업입니다.
3. **검색**: `chat.answer()`가 요청의 꽃 구성과 질문에서 찾은 꽃, 받은 날짜의 경과 일수를 검색에 반영합니다. `retrieval.retrieve()`가 관련 절을 찾습니다. 대상 꽃이 있으면 해당 꽃과 공통 관리·상황 문서로 범위를 좁힙니다.
4. **GPT 답변**: `chat._context_block()`과 `prompt.build_messages()`가 근거·꽃다발 정보·질문·최근 대화 최대 4개를 구성합니다. Azure 모드에서는 `azure.chat()`으로 GPT를 호출합니다.
5. **출처 처리**: `chat.renumber_citations()`가 번호 형식·범위를 검사하고 실제 인용한 출처만 등장 순서대로 재번호를 붙여 반환합니다.

| 모드 | 검색 | 답변 | 외부 호출 |
|---|---|---|---|
| `mock` (기본값) | 로컬 Markdown에서 글자 2개 단위 겹침과 주제 보너스로 검색 | 검색 결과 일부를 이용한 테스트 템플릿 | 없음 |
| `azure` | 질문 임베딩 + Azure AI Search 키워드·벡터 하이브리드 검색 | Azure OpenAI GPT | 있음 |

두 모드 모두 대상 꽃이 결과에 빠지면 로컬 문서에서 그 꽃의 가장 관련 있는 절 하나를 보충합니다. 따라서 Azure 모드에서도 `documents/`가 필요합니다. Azure 장애 시 Mock으로 자동 전환하는 기능은 없습니다.

응답은 `answer`, `resolved_flower_ids`, `sources`, `needs_clarification`입니다. `sources`는 `[{"title": "...", "url": "..."}]`이며 답변의 `[1]`, `[2]` 순서에 대응합니다. Azure 답변에 유효한 출처가 없으면 정해진 근거 없음 응답을 제외하고 오류로 처리합니다. 번호 검사는 문장과 근거의 의미 일치까지 보장하지 않으므로 별도 평가가 필요합니다.

## 실행과 환경설정

아래 명령은 저장소 루트에서 시작하며, 이후에는 `ai/rag/`에서 실행합니다. Python 3.11 이상을 사용합니다.

```powershell
cd ai/rag
python -m pip install -r requirements.txt
```

설정은 `bloomnote_rag/config.py`의 `Settings.from_env()`를 기준으로 합니다. 실제 키는 로컬 `.env` 또는 배포 환경설정에만 넣고 커밋하지 않습니다.

| 환경변수 | 용도·기본값 |
|---|---|
| `RAG_MODE` | `mock` 또는 `azure`, 기본 `mock` |
| `AZURE_OPENAI_ENDPOINT` | OpenAI HTTPS 리소스 주소 (`/openai/v1`까지도 허용) |
| `AZURE_OPENAI_API_KEY` | 임베딩·GPT 호출 인증 |
| `AZURE_OPENAI_CHAT_DEPLOYMENT` | 실제 답변 모델 배포 이름 |
| `AZURE_OPENAI_EMBEDDING_DEPLOYMENT` | 임베딩 배포 이름, 기본 `text-embedding-3-small` |
| `AZURE_OPENAI_EMBEDDING_DIMENSIONS` | 기본 `1536`, 임베딩과 색인의 차원이 일치해야 함 |
| `AZURE_SEARCH_ENDPOINT` | Search HTTPS 리소스 주소 |
| `AZURE_SEARCH_API_KEY` | 검색용 인증 |
| `AZURE_SEARCH_ADMIN_API_KEY` | 인덱스 재생성·업로드용 인증 |
| `AZURE_SEARCH_INDEX` | 기본 `bloomnote-rag`, 쓰기 도구는 이 이름만 허용 |
| `AZURE_SEARCH_ANALYZER` | 기본 `ko.microsoft` |
| `RAG_TOP_K` | 검색 개수, 기본 `6` |
| `RAG_MAX_ANSWER_TOKENS` | 답변 최대 토큰, 기본 `700` |
| `RAG_TIMEOUT_SECONDS` | 호출별 전체 HTTP 제한, 기본 `15`초 (재시도 없음) |
| `RAG_TOTAL_TIMEOUT_SECONDS` | `answer()` 전체 시간 예산, 기본 `25`초. 매 호출은 호출별 제한과 전체 남은 시간 중 작은 값을 사용 |
| `RAG_DOCUMENTS_DIR` | 문서 경로, 기본 패키지 상위의 `documents/` |

Azure 답변에는 OpenAI 설정·답변 배포·Search 검색용 인증이 필요합니다. 색인에는 OpenAI 임베딩 설정·Search 관리자 인증이 필요합니다.

CLI·색인·평가 스크립트는 `.env`를 자동으로 읽지 않습니다. `--env-file .env`를 명시해야 하며, 이미 설정된 프로세스 환경변수가 파일보다 우선합니다. `RAG_DOCUMENTS_DIR`는 모듈을 가져올 때 결정되므로 실행 전에 프로세스 환경변수로 설정합니다.

### 터미널 질문

Mock 모드로 로컬 흐름을 확인하는 예시입니다.

```powershell
$env:RAG_MODE = "mock"
python -m bloomnote_rag "오래 보관하려면?" --flowers rose tulip --received 2026-12-01 --json
```

Azure 설정을 담은 로컬 `.env`를 사용하는 예시입니다. 위의 프로세스 모드가 파일보다 우선하므로 모드도 바꿉니다.

```powershell
$env:RAG_MODE = "azure"
python -m bloomnote_rag "장미와 튤립을 오래 보관하려면?" --flowers rose tulip --env-file .env --json
```

`--debug`를 추가하면 검색된 청크와 모델에 전달할 근거를 확인할 수 있습니다. Mock의 디버그 자료는 실제 GPT 호출 결과가 아닙니다.

### 개발 서버

`dev_server.py`는 DB·사용자 인증·대화 저장이 없는 단독 개발 서버입니다. 꽃 구성·받은 날짜·제목·대화 이력을 요청에 직접 넣습니다. Uvicorn의 `--env-file`로 설정 파일을 명시합니다.

```powershell
$env:RAG_MODE = "azure"
python -m uvicorn dev_server:app --host 127.0.0.1 --port 8001 --env-file .env
```

`http://127.0.0.1:8001/docs`에서 `POST /chat`을 선택해 요청할 수 있습니다. `/health`는 서버 상태와 모드를 반환하며 Azure 연결을 검증하지 않습니다.

```json
{
  "message": "장미와 튤립을 오래 보관하려면 어떻게 해?",
  "flower_ids": ["rose", "tulip"],
  "received_date": "2026-12-01",
  "bouquet_title": "선물받은 꽃다발",
  "history": [],
  "debug": false
}
```

외부 호출 없는 서버 확인은 `RAG_MODE=mock`으로 실행합니다. 메인 백엔드와는 별개입니다. `backend_chat_example.py`는 현재 main 내부 호출과 동일한 최소 입력·문자열 출처 변환을 보여 주는 함수 예시이며, DB 조회·저장이나 별도 백엔드 라우터를 구현하지 않습니다.

## 기존 main API와의 호환

main의 인증·기록 소유권·날짜·제목 전달과 시간 제한을 유지합니다. 출처는 RAG의 두 HTTP 경로에서 객체 배열로 맞추며, 백엔드와 앱은 기존 문자열·mock·저장 JSON도 계속 받습니다.

현재 호출 경로는 다음과 같습니다.

```text
앱 POST /chat {message, record_id?, flower_ids?}
  → 기존 backend/app/routers/ai.py (기록 소유권·꽃 ID 처리)
  → 기존 backend/app/services/ai.py
  → CHAT_API_URL + /api/chat {message, flower_ids, received_date?, bouquet_title?}
  → ai/rag/dev_server.py 호환 엔드포인트
  → answer() → to_backend_response()
```

| 항목 | main의 기존 규격과 RAG의 대응 |
|---|---|
| 호출 경로 | 백엔드가 사용하는 `/api/chat`을 RAG 서버에 추가했습니다. main의 경로를 바꾸지 않습니다. |
| 내부 요청 | message·flower_ids와 선택 received_date·bouquet_title을 받습니다. message 공백 제거·1~1000자 제한, flower_ids 기본 빈 배열로 main과 맞췄습니다. |
| 내부 응답 | answer, resolved_flower_ids, sources, needs_clarification을 반환합니다. 기존 ChatOut의 필드와 동일합니다. |
| 앱 출처 | `/chat`, `/api/chat`, `answer()` 모두 `{title, publisher, url}` 객체 배열입니다. 제목과 기관명을 따로 유지합니다. main의 `ChatOut`·`CareOut`은 기존 문자열도 허용합니다. |
| RAG 직접 검증 | 직접 `/chat`은 날짜·제목·history를 받습니다. main에서 history는 전달하지 않습니다. |
| 오류·디버그 | 시간 초과는 504, 다른 RAG 실패는 503입니다. `/api/chat`에는 `_debug`를 포함하지 않습니다. 응답 검증 자체는 DB나 외부 통신을 사용하지 않습니다. |
| 꽃 DB 형식 | `export_flowers --backend`는 현재 Flower 모델의 8개 필드만 출력합니다. 기본 출력·기존 시드·카탈로그는 보존합니다. DB 반영은 하지 않습니다. |

RAG 서버 기본 주소를 `CHAT_API_URL`로 지정하면 기존 백엔드 코드가 `/api/chat`을 붙입니다. 주소에 `/chat`이나 `/api/chat`을 중복해서 붙이지 않습니다. 백엔드의 `USE_MOCK=true`는 기존 백엔드 템플릿으로 RAG를 호출하지 않습니다. `USE_MOCK=false`여도 RAG 서버의 `RAG_MODE=mock`이면 Azure/GPT 없이 RAG 로컬 검색·템플릿을 사용할 수 있습니다. 실제 설정·서버 실행·배포는 이번 작업에서 변경하지 않았습니다.

`backend_chat_example.py`는 위와 같은 입출력을 함수로 보여 주는 예시입니다. 가짜 DB 함수와 중복 `/chat` 라우터를 제거했으며, 메인 백엔드를 대체하거나 DB 연결 완료를 뜻하지 않습니다.

### 현재 API에서 해결할 수 없는 제한·담당자 전달 사항

- main은 `current_user`와 `owned_record()`로 인증·소유권을 확인한 기록에서 꽃 ID·받은 날짜·제목을 읽어 서비스 → HTTP `/api/chat` → `BackendChatRequest` → `answer()`로 전달합니다. 클라이언트가 지정한 날짜·제목은 사용하지 않습니다. DB/함수 내부는 `date`, HTTP JSON은 `YYYY-MM-DD`이며, 잘못된 날짜는 RAG HTTP에서 422, 직접 `answer()`에서 ValueError입니다. 없는 선택 필드는 None으로 동작합니다.
- history는 main에서 아직 전달하지 않습니다. 기존 ChatHistory 저장 방식은 유지하며, 대화 저장·세션 구분 정책 확정 후 연동합니다. 직접 RAG `/chat`의 기존 history 지원은 유지합니다.
- 앱은 기관명 요약을 펼쳐 제목과 http(s) 링크를 표시합니다. 빈 항목·mock은 원본 위치를 아는 파서에서 제외하므로 객체의 원래 위치와 문자열의 명시 번호를 보존합니다. 폰의 ai-history는 질문·답변만 저장하므로 기존 대화 재열기 시 출처 복원은 지원하지 않습니다.
- 기존 백엔드는 성공 결과를 ChatHistory JSON에 저장합니다. 통합 검사는 임시 SQLite와 가짜 Session을 사용하며, 실제 서비스 DB에 연결하지 않습니다. 실패·시간 초과 결과는 저장하지 않습니다. RAG는 자체 DB 저장을 하지 않습니다.
- `dev_server.py`는 인증 없는 로컬 개발 서버입니다. 배포에는 아래 `production_server:create_app`만 사용합니다. 실제 Azure 배포 검증은 별도입니다.
- main 시드에는 안개꽃을 포함한 12종이 있습니다. 실제 서비스 DB 반영 여부는 이 검사에서 확인하거나 변경하지 않습니다.

### 출처 선택과 짧은 답변

문서 → 색인 `sources_json` → 검색 Chunk → 응답까지 publisher를 별도 필드로 유지합니다. publisher가 없는 자료는 빈 문자열로 반환합니다. 코드 변경만으로 재색인하지 않습니다.

동일 URL을 합쳐 번호를 부여하고, 유효 인용이 있으면 첫 인용 순서로 본문과 배열을 함께 재번호 부여해 인용 자료만 반환합니다. 인용이 없으면 실제 생성 문맥에 전달한 검색 청크 순서에서 중복 URL을 제거한 최대 3개를 반환합니다. 이는 별도의 출처별 관련도 점수나 문장별 근거 검증을 뜻하지 않습니다. 자료 없음 안내는 빈 배열입니다.

고유 인용 5개는 생성 목표입니다. 유효 인용이 이를 넘으면 모두 보존하며 서버 로그에 개수를 남깁니다. 직접 debug 응답의 `citation_target_exceeded`에도 기록합니다. 인용 번호 누락·한곳에 몰린 인용만으로 실패시키지 않으며, 잘못된 번호를 추측해 복구하거나 배열만 자르지 않습니다. 재생성 GPT 호출도 추가하지 않습니다.

문서 별칭과 전체 일치하는 꽃 이름만의 질문은 꽃말 자료로 범위를 좁히고 대표 정보 2~3문장을 요청합니다. 목적이 명확한 짧은 질문은 기존 경로를 유지합니다. 실제 제공된 기록·직접 RAG history를 우선하고 존재하지 않는 history를 가정하지 않습니다. `needs_clarification=false`를 유지하며 추가 확인 UI나 저장 구조를 만들지 않습니다.

Azure v1 Chat Completions에는 `response_format=json_schema`와 strict 스키마를 보냅니다. 내부 응답은 `format`(`care_list` 또는 `text`)과 `items` 배열입니다. 관리 목록은 서버에서 비어 있지 않고 내부 개행·목록 기호가 없는 문자열 항목인지 검사한 뒤 `- `와 줄바꿈으로 결합합니다. 3~4개는 생성 목표이며, 유효한 항목의 개수만 벗어나면 형식·개수만 경고로 기록하고 모든 항목을 반환합니다. 일반 문장·근거 없음 안내는 text의 본문 1개를 그대로 사용합니다. 자유 문장을 추측해 나누지 않습니다. 결합 후 기존 인용 번호 검증·재번호·출처 선택을 적용하므로 외부 `answer: string` 계약은 유지됩니다.

프로젝트 예시 모델 gpt-4.1-mini(2025-04-14)와 v1의 지원은 [Azure 공식 문서](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/structured-outputs?view=foundry-classic) 기준입니다. Azure에서 지원하지 않는 minItems/maxItems는 전송하지 않습니다. 서버는 빈 배열·빈 항목·잘못된 자료형을 거부하되 목록 개수만으로 실패시키지 않습니다. 실제 배포 모델의 지원 여부와 의미 분류는 실제 호출로 확인해야 합니다. 거절·길이 제한 종료·잘못된 JSON/항목 구조·API의 스키마 거부는 503 AI_UNAVAILABLE로 처리하며, 빈 성공·평문 대체·추가 GPT 재시도를 하지 않습니다. mock 모드는 기존 로컬 템플릿을 유지합니다. 표시 본문 400자는 생성 목표이며 조건을 삭제하거나 문자열을 잘라 강제하지 않습니다. 출력 토큰 제한과 전체 시간 예산도 유지합니다.

## 배포용 진입점 (리뷰 4)

이 작업은 아직 열린 PR #17의 `ai/fix-rag` 커밋에 의존합니다. 배포 자동화는 추가하지 않았으며 기존 main 백엔드 배포와 분리합니다.

`production_server.py`는 `/api/chat`과 `/health`만 등록합니다. `/chat`, Swagger·ReDoc·OpenAPI 공개 경로가 없으며 `debug`·history 등 미지원 필드를 422로 거부합니다. 오류 응답은 입력·내부 오류 상세를 되돌리지 않습니다. 성공 응답은 공통 API 변환기로 내부 debug 필드를 제외합니다. 챗봇·날짜·인용 처리는 기존 `answer()`를 사용합니다.

두 서버에 동일한 `RAG_SERVICE_API_KEY`를 비밀 설정으로 주입합니다. 메인 백엔드만 `X-RAG-API-Key` 헤더를 보내며 프런트·Expo 설정에는 넣지 않습니다. 누락·잘못된 키는 본문 처리 전에 401로 거부합니다. 충분히 긴 무작위 토큰을 사용하고 키 교체는 양쪽을 함께 조정합니다. 공유키는 앱 사용자 인증을 대체하지 않습니다. 기존 `current_user`·기록 소유권 확인을 유지합니다.

배포 앱은 시작 시 `RAG_MODE=azure`, 공유키, Azure 필수 설정, 포함된 지식 문서를 확인하며 실패하면 시작하지 않습니다. 확인 단계와 `/health`는 외부 서비스를 호출하지 않으므로 health 성공이 Azure 연결·권한의 정상 동작을 보장하지 않습니다. 설정은 프로세스 환경변수에서만 읽고 `.env`를 자동 탐색하지 않습니다.

필수 환경변수:

- 공통 서버 간 비밀: `RAG_SERVICE_API_KEY`
- RAG: `RAG_MODE=azure`, `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_CHAT_DEPLOYMENT`, `AZURE_OPENAI_EMBEDDING_DEPLOYMENT`, `AZURE_SEARCH_ENDPOINT`, `AZURE_SEARCH_API_KEY`
- 기존 인덱스에 맞는 값: `AZURE_SEARCH_INDEX`, `AZURE_OPENAI_EMBEDDING_DIMENSIONS` (기존 기본값도 확인)
- main: `USE_MOCK=false`, `CHAT_API_URL=https://<rag-app-host>` (끝에 `/api/chat`을 붙이지 않음)
- 시간 예산 기본값 유지: RAG `RAG_TIMEOUT_SECONDS=15`, `RAG_TOTAL_TIMEOUT_SECONDS=25`, main `CHAT_TIMEOUT_SECONDS=30`, 프런트 채팅 35초

Search 런타임에는 쿼리 키를 사용하며 관리자 키는 주입할 필요가 없습니다. 기존 인덱스를 사용하고 시작 시 재색인하지 않습니다. 기록의 날짜·제목은 기존 main → `/api/chat` 경로로 전달합니다.

Python 3.12에서 `ai/rag`를 작업 디렉터리로 하여 실행 의존성을 설치하고 다음 명령으로 시작합니다. 배포에서 `--reload`를 사용하지 않습니다.

```sh
python -m pip install -r requirements-runtime.txt
python -m uvicorn production_server:create_app --factory --host 0.0.0.0 --port 8001 --workers 1 --no-access-log --no-server-header
```

로컬 인증 검증은 같은 factory를 `--host 127.0.0.1`로 실행합니다. Azure 모드·키 검사는 로컬에서도 적용됩니다. 비밀·실제 외부 호출 없이 검사하려면 아래 `integration_tests/test_production_server.py`의 가짜 Azure 설정·ASGI 검사를 사용합니다. 기존 개발 서버는 `dev_server:app`을 loopback에서 실행하며 mock와 키 없는 호출을 계속 지원합니다. main은 HTTP 주소를 loopback에만 허용하고 원격 연결은 HTTPS·공유키를 요구합니다. 기존 개발 서버로 연결할 때에는 공유키를 비워도 됩니다.

Docker 산출물은 저장소 루트에서 `docker build -t bloomnote-rag:local ai/rag`로 만듭니다. `.dockerignore`의 허용 목록과 Dockerfile의 명시적 COPY로 배포 진입점·패키지 Python 파일·지식 Markdown·실행 의존성만 포함합니다. 실제 `.env`, 키 파일, 가상환경, 평가 결과, 테스트·캐시, 개발 서버는 제외합니다. 이미지의 프로세스는 비루트 사용자로 8001 포트에서 실행합니다. 이미지에 비밀을 넣거나 빌드 인자로 전달하지 않습니다.

권장 후보는 팀의 기존 운영 방식과 맞는 **별도 Azure App Service Linux 앱의 컨테이너 배포**입니다. Docker CMD를 사용하고 컨테이너 대상 포트를 8001로 맞춥니다(기존 방식은 `WEBSITES_PORT=8001`, sidecar 방식은 대상 포트 설정). HTTPS Only·health 경로 `/health`·시작 시크릿 주입·백엔드의 접근 경로를 실제 배포에서 설정해야 합니다. 플랜 재사용 가능 여부·SKU·용량, 레지스트리, 외부/내부 접근 제한, 리전은 팀 승인 후 결정합니다. 기존 백엔드 배포 workflow를 대신 사용하거나 실행하지 않습니다. Container Apps도 대안이지만 scale-to-zero의 시작 지연은 30초 백엔드 제한과 함께 검토해야 합니다.

예상 비용은 App Service 플랜 컴퓨팅(또는 기존 플랜 용량), 이미지 레지스트리·저장/전송, 로그 보관, 기존 Search 서비스, 임베딩·답변 모델 사용량입니다. 정확한 금액은 리전·SKU·사용량에 따라 확인해야 합니다. 컨테이너 빌드·Azure 기동·HTTPS·네트워크 제한·실제 모델 호환성은 로컬 ASGI 검사로 보장하지 않습니다.

## 문서 검사와 Azure 색인

```powershell
python -m bloomnote_rag.build_index --check
python -m bloomnote_rag.build_index --plan --env-file .env
```

`--check`는 문서 형식만 검사하고, `--plan`은 대상과 예정 작업만 표시합니다. 둘 다 Azure 호출이 없습니다. 기본 실행도 실제 쓰기를 수행하지 않습니다.

다음 명령은 **외부 호출과 비용이 발생하며 기존 `bloomnote-rag` 인덱스를 삭제·재생성**합니다. 문서 수정 후 Azure 검색에 반영할 때 수행하는 별도 작업입니다.

```powershell
$env:RAG_MODE = "azure"
python -m bloomnote_rag.build_index --recreate --confirm-index bloomnote-rag --env-file .env
```

임베딩과 벡터 검증이 성공한 뒤 인덱스를 재생성합니다. 로컬 문서와 Azure 색인이 서로 다른 버전이 되지 않도록 함께 관리합니다. `load_documents()`는 프로세스 안에서 캐시하므로 문서를 바꾼 뒤 개발 서버도 재시작합니다.

## 문서 메타데이터와 꽃 카드 시드

꽃 Markdown의 YAML 머리말에는 `id`, `type`, `name`, `name_en`, `aliases`, `recognizable`, `card`, `sources`가 있습니다. `card`에는 꽃말·색별 꽃말·특징과 `care.water`, `care.stem`, `care.environment`가 있고, 본문 절의 `출처:`가 머리말의 출처 키를 참조합니다. 예시는 [장미 문서](documents/flowers/rose.md)를 참고합니다.

```powershell
python -m bloomnote_rag.export_flowers
```

이 명령은 머리말을 읽어 JSON을 표준 출력으로 내보냅니다. 결과를 UTF-8 JSON으로 저장해 `flowers_seed.json`을 갱신할 수 있습니다. 본문을 자동 요약하지 않으며, 기존 시드 파일을 자동 갱신하거나 DB에 저장하지 않습니다.

`flower_records()`는 `card.feature`를 `features`로, 관리 3항목을 `care`와 합친 문자열 `care_info`로 변환합니다. `source`는 앞쪽 최대 3개 출처의 기관명·제목 요약으로, 챗봇의 URL 포함 출처 배열과 다릅니다. 카드 문구와 본문은 각각 작성한 내용이므로 의미의 일치도 검토해야 합니다.

메인 백엔드의 `app/seed.py`는 자체 11종 데이터를 사용하고 없는 꽃만 추가합니다. RAG의 12종과 비교하면 DB 시드에 없는 ID는 `babys-breath`(안개꽃)입니다. 공통 11종의 ID는 일치하지만 카드 문구와 관리 정보가 동일하다는 뜻은 아닙니다.

```powershell
python -m bloomnote_rag.export_flowers --backend
```

`--backend`는 현재 `Flower` 모델과 `FlowerOut`의 8개 필드만 출력합니다: `flower_id`, `name`, `name_en`, `meaning`, `meaning_by_color`, `features`, `care_info`, `source`. `care`, `recognizable`은 DB에 해당 컬럼이 없으므로 제외합니다. 모델 생성자·응답 모델·문자열 길이 제한과의 호환성을 통합 테스트로 검사했습니다. 기존 기본 출력, `flowers_seed.json`, `flower_catalog.json`은 유지합니다.

이 내보내기는 DB 반영 도구가 아닙니다. 기존 `scripts/import_catalog.py`도 구형 카탈로그 형식용이므로 새 배열을 그대로 입력하면 안 됩니다. 기존 행을 덮어쓰지 않는 반영 정책과 꽃 정보 검토·승인은 별도 작업입니다.

## 테스트와 20문항 평가

로컬 회귀 테스트 명령입니다. Azure 경로 테스트도 호출을 가짜 함수로 대체하고 `conftest.py`가 네트워크 연결을 차단합니다. 통과하더라도 실제 Azure 검증이나 답변 품질 평가를 대신하지 않습니다.

```powershell
python -m pytest -q
```

추가 인터페이스·호환성 검사는 별도 최소 의존성으로 실행합니다. `pytest.ini`의 기본 대상은 기존 `tests/`입니다.

```powershell
python -m pip install -r requirements-integration.txt
python -m pytest integration_tests -q
```

`test_rag_interface.py`와 `test_backend_chat.py`는 main 라우터·서비스 → RAG `/api/chat` → `answer()`를 ASGI·가짜 Azure 응답으로 검사합니다. 문자열 출처, 날짜·제목, 선택 필드 호환성, 인증·소유권, 실패 시 저장 방지와 504/503 구분을 확인합니다. `test_chat_budget.py`는 느린 임베딩·검색·GPT와 응답 본문을 모사해 전체 예산·호출별 제한·HTTP 취소와 연결 닫힘을 검사합니다.

객체 출처·응답 strict 검증 2건을 추가 활성화했습니다. 남은 skip 3건은 history 전달을 요구하는 기록·일반 대화 2건과 mock을 빈 출처로 바꾸는 1건입니다. history는 미연동이고 기존 mock 문자열을 유지하므로 해당 전제는 아직 충족되지 않습니다.

### 채팅 시간 예산과 취소

Python 3.11+를 사용합니다. 기본 제한은 RAG 전체 **25초** < 백엔드 채팅 HTTP 전체 **30초** < 프런트 채팅 **35초**입니다. 다른 백엔드 AI/프런트 API의 기본 20초는 유지합니다. 환경 설정을 바꿀 때도 이 순서와 응답 전달 여유를 유지해야 합니다.

기존 동기 라우터·`answer()`는 유지하고 각 HTTP 호출을 `asyncio.run()` 안의 AsyncClient와 `asyncio.timeout()`으로 실행합니다. 별도 작업 스레드를 시간 초과로 방치하지 않으며, 단조 시계의 요청별 deadline에서 이미 쓴 시간을 빼 다음 호출을 제한합니다. 재시도는 없고 예산이 소진되면 다음 호출을 시작하지 않습니다. 시간 초과는 `504 {error_code: "AI_TIMEOUT", message: ...}`, 그 외 AI 실패는 기존 `503 AI_UNAVAILABLE`입니다. 앱의 자체 AbortController 만료는 기존 `TIMEOUT` 오류입니다.

시간 초과 시 활성 HTTP 작업·응답 본문 읽기를 취소하고 연결을 닫습니다. 사용자가 중간에 화면을 닫거나 연결을 끊는 이벤트는 현재 동기 서버 경로에서 RAG까지 전파하지 않으므로, 해당 작업은 내부 예산까지 진행될 수 있습니다. 원격 Azure가 이미 시작한 연산의 중단까지 보장하지는 않습니다. 배포용 서버·접근 제어는 별도 작업입니다.

기존 소유권·꽃 모델 호환성·Chat OpenAPI 검사는 테스트 전용 메모리 SQLite 또는 모델 생성자만 사용합니다. 실제 DB와 `.env`는 사용하지 않습니다. dotenv 자동 로딩·실제 HTTP 전송·외부 네트워크는 차단합니다. RAG의 Azure 모드에서 빠진 꽃을 로컬 문서로 보충하는 동작도 검사합니다.

`test_source_policy.py`는 인용·무인용 선택, URL 중복, 5개 초과, metadata 전달, 꽃 별칭과 질문 목적을 검사합니다. 프런트 `npm test`는 파서뿐 아니라 실제 API → ChatView 메시지 → ChatSources 표시 행까지 외부 I/O를 모사해 번호를 검사합니다.

기존 선택 평가 JSON·CSV는 보존했으며 새 평가 실행은 하지 않았습니다. 테스트 통과는 답변 정확도나 실제 Azure 연결 검증을 대신하지 않습니다.

### OpenAPI 생성 버전

main·CI는 FastAPI 0.165.0을 고정합니다. 이전 0.165.2 환경에서 업로드 3개 필드에 `format: binary`가 추가돼 명세 일치 검사가 실패했던 문제를 방지하기 위한 설정입니다.

- `Body_add_image_records__record_id__images_post.properties.image`
- `Body_create_bouquet_bouquets_post.properties.photo`
- `Body_predict_upload_vision_predict_upload_post.properties.image`

출처 객체 모델과 기존 문자열 호환을 `ChatOut`·`CareOut`에 명시하고, 고정 버전으로 `python -m scripts.export_openapi`, 앱에서 `npm run gen:api`를 실행합니다. 생성 파일을 직접 편집하지 않습니다. 요청 `ChatIn`과 기존 504 응답, 업로드 동작은 유지합니다.

프런트 타입 검사와 `npm test`로 출처 파싱·실제 채팅 전달 경로·채팅 35초·기본 20초·504 전달·fetch 취소를 검사합니다. 전체 lint는 기존 `src/hooks/use-api.ts`의 `react-hooks/use-memo`, `react-hooks/set-state-in-effect` 오류 2개와 다른 파일의 미사용 import 경고 3개가 남습니다. 실제 모바일 화면에서의 시각·터치 검증은 수행하지 않았습니다.

평가 문항은 꽃말 7개·관리 7개·상황 추천 6개입니다. 먼저 Mock으로 평가 파일 생성 흐름을 확인할 수 있습니다.

```powershell
$env:RAG_MODE = "mock"
python eval/run_eval.py
```

실제 Azure 모델의 20문항 답변을 수집하는 명령입니다. 외부 호출과 비용이 발생합니다.

```powershell
$env:RAG_MODE = "azure"
python eval/run_eval.py --env-file .env
```

`--only M1 C2`로 일부 문항을 선택할 수 있습니다. 모델 비교는 `--deployments` 뒤에 해당 Azure 리소스에 실제 배포된 답변 모델의 배포 이름들을 나열합니다. 답변 모델을 바꾸며 검색·임베딩 설정은 공유합니다.

결과는 `eval/results/<모델>-<시각>.json`, `eval/results/score_sheet-<시각>.csv`에 생성됩니다. 답변·출처·청크·오류·시간·토큰 사용량을 기록하며, 단독 평가는 CSV의 `score_A`에 1/0.5/0으로 기록하고, `score_B`는 선택적인 추가 검토자용으로 비워 둘 수 있습니다. AI 제안을 채택한 점수는 memo에 명시합니다. 질문 파일의 목표는 20개 중 16개 이상입니다. 자동 정답 채점은 없으며 문장과 근거의 일치·누락·없는 정보 생성 여부를 평가해야 합니다. 결과 폴더는 Git 제외 대상입니다.

받은 지 얼마나 됐는지·며칠째인지 묻는 날짜 전용 질문은 `answer()`에서 기존 날짜 계산만 수행합니다. main의 인증·소유권 확인 후 받은 기록 날짜를 사용하며, 한국 시간과 받은 날=1일째 기준을 유지하고 30일 제한은 없습니다. 날짜가 없거나 미래이면 입력·수정을 안내하고 잘못된 날짜는 기존 검증 오류를 유지합니다. 이 경로는 검색·GPT 없이 `sources=[]`를 반환합니다. 날짜와 관리법을 함께 묻는 질문은 기존 RAG 흐름을 유지하며, 인용이 없으면 전달된 자료에서 최대 3개를 반환합니다. 이는 모델이 각 문서를 실제로 사용했는지 검증한 결과가 아닙니다. 날짜 전용 판별은 전체 문장 패턴에 일치하는 질문으로 한정하며, 문서·질문·기록 제목은 시스템 지시로 취급하지 않습니다.
