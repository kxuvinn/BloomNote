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
├─ backend_chat_example.py   # 백엔드 연결 예시, 자리 표시자 포함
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

아래 명령은 저장소 루트에서 시작하며, 이후에는 `ai/rag/`에서 실행합니다. Python 3.10 이상을 사용합니다.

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
| `RAG_TIMEOUT_SECONDS` | 호출 제한 시간, 기본 `15`초 |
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

외부 호출 없는 서버 확인은 `RAG_MODE=mock`으로 실행합니다. 메인 백엔드와는 별개이며, `backend_chat_example.py`도 DB 의존성·기록 조회·대화 저장 함수가 자리 표시자인 연결 예시입니다.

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

메인 백엔드의 `app/seed.py`는 자체 11종 데이터를 사용하고 없는 꽃만 추가합니다. 새 시드 12종을 읽어 DB에 반영하는 도구는 확인되지 않았습니다. 기존 `scripts/import_catalog.py`는 구형 카탈로그 형식용이라 새 시드 배열을 그대로 처리할 수 없습니다. DB 모델·응답의 `care`, `recognizable` 처리도 별도 조율이 필요합니다.

## 테스트와 20문항 평가

로컬 회귀 테스트 명령입니다. Azure 경로 테스트도 호출을 가짜 함수로 대체하고 `conftest.py`가 네트워크 연결을 차단합니다. 통과하더라도 실제 Azure 검증이나 답변 품질 평가를 대신하지 않습니다.

```powershell
python -m pytest -q
```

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

결과는 `eval/results/<모델>-<시각>.json`, `eval/results/score_sheet-<시각>.csv`에 생성됩니다. 답변·출처·청크·오류·시간·토큰 사용량을 기록하며, CSV의 `score_A`, `score_B`는 팀원 2명이 각각 1/0.5/0으로 채웁니다. 질문 파일의 목표는 20개 중 16개 이상입니다. 자동 정답 채점은 없으며 문장과 근거의 일치·누락·없는 정보 생성 여부를 평가해야 합니다. 결과 폴더는 Git 제외 대상입니다.

