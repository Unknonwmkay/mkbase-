# 감사사례 지식베이스

## 결론

이 저장소는 공유받은 감사인이 타사 감사사례를 빠르게 검색하고 원출처를 확인하기 위한 로컬 검색 도구입니다.

이 저장소는 원본 Markdown, Wiki, Meta, CLI 검색을 중심으로 검색 기반을 마련합니다. 심층 분석은 이 저장소의 CLI 검색, 원본 Markdown, ChatGPT, Claude, Codex, 로컬 LLM 등으로 수행합니다.

## 코드

### 처음 한 번만 실행

```bash
npm install
npm run check
npm run llm:check
```

### 기본 검색

```bash
npm run search -- "인장관리"
npm run search -- "정보보안"
npm run search -- "법인카드" -- --full-text
```

### 조건 검색

```bash
npm run search -- "수의계약" -- --institution 한국철도공사
npm run search -- "주의" -- --year 2024
npm run search -- "개인정보" -- --disposition 주의
```

### 검색 결과를 내 로컬 Wiki에 축적

```bash
npm run search -- "정보보안" -- --reinforce
npm run reinforce:query -- "수의계약" -- --topic 계약_감사사례
```

### 내장 Wiki 강화

```bash
npm run wiki:compile
npm run wiki:query -- "개인정보 위탁관리"
npm run wiki:lint
```

### 품질 점검

```bash
npm run quality:metadata
npm run quality:keywords
npm run check:share
npm run llm:check
npm run raw:source-links -- --dry-run
npm run raw:missing-text -- --dry-run
```

## 상세 설명

### 1. 이 도구의 역할

일반 감사인은 이 저장소로 다음 일을 할 수 있습니다.

- 감사사례 제목, 기관, 연도, 처분, 키워드 검색
- 필요한 경우 원문 본문까지 검색
- 원출처 링크 확인
- 원본 Markdown 경로 확인
- 중요한 검색 결과를 내 로컬 Wiki에 축적
- 내장 Wiki 색인을 활용한 동의어 검색과 관련 사례 랭킹 보강
- ChatGPT, Claude, Codex, 로컬 LLM으로 원문 기반 심층 분석

`[텍스트 추출 결과 없음]`만 들어 있는 Raw Markdown은 검색 결과에서 제외됩니다. 이런 파일은 원문 검색·분석 품질이 낮으므로, 운영자가 보수 스크립트로 본문을 복구하거나 `npm run raw:missing-text`로 정리한 뒤 `npm run ingest`를 다시 실행해야 검색 대상과 실제 Raw 파일 목록이 일치합니다.

운영자의 GitHub 업로드, 공유 전 점검, 증분 크롤링 운영 절차는 이 공유 README에 포함하지 않습니다.

### 2. 전체 구조

```text
감사사례 지식/
├── 00_Raw/
│   ├── MD_건별_신규크롤링/      # 원본 감사사례 Markdown 보존 사본
│   └── manifest.json            # 원본 파일 목록
│
├── 10_Wiki/
│   ├── 개념/                    # 개인정보, 수의계약, 인장관리 등 검색 개념 Wiki
│   ├── 업무영역/                # 계약, 회계, IT, 안전 등 업무영역 Wiki
│   ├── 지적패턴/                # 관리 미흡, 절차 미준수 등 반복 지적패턴 Wiki
│   ├── 통제항목/                # 승인, 검토, 대장관리, 접근통제 등 통제 Wiki
│   ├── 근거/                    # 법령, 지침, 규정, 기준 Wiki
│   ├── 처분유형/                # 정규화된 처분유형 Wiki
│   ├── 감사유형/                # 종합감사, 특정감사 등 감사유형 Wiki
│   ├── 기관반복이슈/            # 기관별 반복 이슈 Wiki
│   ├── 연도트렌드/              # 연도별 주요 이슈 Wiki
│   ├── 질문형검색/              # 감사인이 자주 묻는 형태의 검색 진입점
│   ├── 동의어사전.md
│   ├── 색인.md
│   ├── 기관.md
│   ├── 기관/                    # 기관별 자동 생성 Wiki
│   ├── 처분.md
│   ├── 처분/                    # 처분별 자동 생성 Wiki
│   ├── 주제/                    # 로컬 전용 주제별 Wiki
│   ├── 검색기록/                # 로컬 전용 검색 실행 기록
│   ├── 검색_가이드.md
│   └── 감사인_사용_가이드.md
│
├── 20_Meta/
│   ├── search-index.manifest.json
│   ├── search-index/            # 40MB 이하로 분할된 CLI 검색 인덱스
│   ├── wiki-index.json          # Wiki 기반 검색어 확장/랭킹 보강 색인
│   ├── Graph.json               # 사례-기관-연도-처분-키워드 연결 그래프
│   ├── Index.md
│   └── Policy.md
│
├── src/                         # TypeScript CLI 코드
├── test/                        # 테스트
├── package.json
└── README.md
```

### 3. 검색 결과 읽는 법

검색 결과에는 다음 정보가 표시됩니다.

- 제목
- 기관/연도
- 감사유형/처분
- 지적사항
- 키워드
- 원출처 링크
- 원본 Markdown 폴더
- 원본 Markdown 파일
- 본문 미리보기(`--full-text` 사용 시)
- 매칭 필드

`원출처 링크`는 가능한 경우 공공감사포털의 웹 상세 화면처럼 사람이 브라우저에서 볼 수 있는 주소입니다. `원본 Markdown 폴더`와 `원본 Markdown 파일`은 이 저장소 안의 상대경로입니다.

Raw Markdown에 사람용 원출처 링크를 직접 보강하려면 아래 명령을 사용합니다.

```bash
npm run raw:source-links -- --dry-run
npm run raw:source-links
```

이 명령은 기존 `- 상세 API:` 줄을 지우지 않고, 바로 아래에 `- 원출처 링크:` 줄을 추가하거나 갱신합니다.

텍스트 추출에 실패한 Raw Markdown을 보고서로 남긴 뒤 정리하려면 아래 명령을 사용합니다.

```bash
npm run raw:missing-text -- --dry-run
npm run raw:missing-text
npm run ingest
```

`--dry-run`은 삭제하지 않고 `20_Meta/MissingTextRawReport.json`과 `20_Meta/MissingTextRawReport.md`에 대상 목록만 남깁니다. 실제 삭제 후에는 `npm run ingest`로 `manifest`, 검색 인덱스, Wiki, Graph를 다시 만들어야 합니다.

### 4. 검색 방식

기본 검색은 제목, 지적사항, 키워드, 처분, 기관, 감사유형, 파일명, 원문경로를 기준으로 점수를 계산합니다.
단, 원본 Markdown의 `## 파일 전문`이 `[텍스트 추출 결과 없음]`인 파일은 기본 검색과 본문 검색 모두에서 제외됩니다.

`20_Meta/wiki-index.json`이 있으면 검색어를 Wiki 동의어와 관련 개념으로 확장하고, 연결된 감사사례에 가중치를 줍니다. 예를 들어 `인장관리`는 직인, 관인, 인감, 인장, 날인까지 함께 고려합니다.

```bash
npm run search -- "인장관리"
```

원문 본문까지 검색하고 본문 미리보기를 보려면 `--full-text`를 붙입니다.

```bash
npm run search -- "인장관리" -- --full-text
```

기관, 연도, 처분으로 좁혀볼 수 있습니다.

```bash
npm run search -- "계약" -- --institution 한국수자원공사
npm run search -- "카드" -- --year 2024
npm run search -- "안전관리" -- --disposition 주의
```

### 5. 검색 결과를 내 Wiki에 축적

일반 검색 결과는 기본적으로 내 로컬 지식으로 함께 남습니다.

```bash
npm run search -- "정보보안"
```

```bash
npm run search -- "정보보안" -- --limit 10
```

검색만 하고 지식 축적을 하지 않으려면 `--no-reinforce`를 붙입니다.

```bash
npm run search -- "정보보안" -- --no-reinforce
```

주제를 직접 지정할 수도 있습니다.

```bash
npm run search -- "수의계약" -- --topic 계약_감사사례 --limit 10
```

이때 다음 파일이 로컬에 생성됩니다.

- `10_Wiki/검색기록/YYYY-MM-DD/검색어.md`
- `10_Wiki/주제/주제명.md`
- `20_Meta/CaptureLog.json`

이 파일들은 개인 검색 흐름과 관심 주제가 드러날 수 있으므로 기본 공유 대상에서 제외됩니다.

### 6. 내장 Wiki 강화

Obsidian은 사용하지 않습니다. 이 저장소는 일반 Markdown Wiki와 TypeScript CLI만으로 검색 품질을 높입니다.

```bash
npm run wiki:compile
```

위 명령은 검색 인덱스를 바탕으로 `개념`, `업무영역`, `지적패턴`, `통제항목`, `근거`, `처분유형`, `감사유형`, `기관반복이슈`, `연도트렌드`, `질문형검색` Wiki와 `20_Meta/wiki-index.json`을 생성합니다.

```bash
npm run wiki:query -- "법인카드 사적사용"
```

`wiki:query`는 관련 Wiki 문서와 대표 감사사례, 원출처 링크, 원본 Markdown 경로를 함께 보여줍니다.

```bash
npm run wiki:lint
```

`wiki:lint`는 깨진 Wiki 연결, 중복 동의어, 연결 사례가 없는 문서, 원출처 링크 이상, 텍스트 추출 실패 건 혼입 여부를 점검합니다.

### 7. ChatGPT/Claude GitHub 연결 검색

GitHub 저장소 접근 권한이 있는 사용자는 파일을 다운로드하지 않고 ChatGPT 또는 Claude에서 저장소를 직접 연결해 검색할 수 있습니다.

별도 웹앱이나 운영자 LLM 토큰은 사용하지 않습니다. v1에서는 새 경량 인덱스나 `llm-pack`도 만들지 않고, 기존 Wiki와 Meta를 그대로 활용합니다.

LLM에는 아래 순서로 참고시키는 것이 좋습니다.

```text
README.md
10_Wiki/
20_Meta/wiki-index.json
20_Meta/search-index/
```

심층 분석이 필요할 때만 원본 Markdown을 추가로 확인합니다.

```text
00_Raw/MD_건별_신규크롤링/
```

공유·연결 대상에서 제외해야 할 경로입니다.

```text
90_Operator_Private/
10_Wiki/검색기록/
10_Wiki/주제/
20_Meta/CaptureLog.json
```

GitHub 웹 검색 예시입니다. `<owner>/<repo>`는 실제 저장소 주소로 바꿉니다.

```text
repo:<owner>/<repo> 개인정보 path:20_Meta/search-index
repo:<owner>/<repo> 법인카드 path:10_Wiki
repo:<owner>/<repo> 수의계약 path:00_Raw
repo:<owner>/<repo> 접근권한 path:20_Meta/search-index
```

사용 원칙은 아래와 같습니다.

- LLM 답변은 저장소 안의 파일에서 확인 가능한 내용만 사용합니다.
- 관련 사례가 없으면 없는 사례를 만들지 말고, 검색 범위를 넓히는 키워드를 제안하게 합니다.
- 결과에는 가능한 한 `기관`, `연도`, `처분`, `지적사항`, `원출처 링크`, `원본 Markdown 경로`를 포함하게 합니다.
- 일반 검색은 Wiki와 Meta를 우선 보고, 원문 판단이 필요한 경우에만 Raw Markdown을 확인합니다.
- 개인 검색기록과 운영자 폴더는 LLM 연결 대상에 넣지 않습니다.

권장 검색 흐름은 아래와 같습니다.

1. 이 README의 프롬프트 템플릿 중 목적에 맞는 것을 고릅니다.
2. ChatGPT 또는 Claude에 GitHub 저장소를 연결합니다.
3. 우선 `10_Wiki/`, `20_Meta/wiki-index.json`, `20_Meta/search-index/`를 기준으로 관련 사례를 찾게 합니다.
4. 특정 사례의 사실관계가 중요하면 `00_Raw/MD_건별_신규크롤링/`의 원본 Markdown까지 확인하게 합니다.
5. 답변에서 원출처 링크와 원본 Markdown 경로가 빠졌으면 다시 요구합니다.

파일별 역할은 아래와 같습니다.

- `10_Wiki/`: 동의어, 업무영역, 지적패턴, 통제항목, 근거를 사람이 읽기 좋은 형태로 정리한 Wiki입니다.
- `20_Meta/wiki-index.json`: Wiki 노드와 관련 사례를 연결한 LLM 참고용 구조화 색인입니다.
- `20_Meta/search-index/`: 감사사례 검색용 메타데이터와 키워드가 들어 있는 분할 JSON 인덱스입니다.
- `00_Raw/MD_건별_신규크롤링/`: 원문 확인과 심층 분석에 쓰는 건별 Markdown입니다.

LLM 연결 준비 상태는 아래 명령으로 점검합니다.

```bash
npm run llm:check
```

### 8. LLM 프롬프트 템플릿

ChatGPT와 Claude에서 GitHub 저장소를 연결한 뒤 아래 템플릿을 사용하면 됩니다. 모든 템플릿은 없는 사례를 만들지 않고, 저장소 파일에서 확인 가능한 근거만 사용하도록 설계했습니다.

#### 사례 검색

```text
이 GitHub 저장소의 감사사례 지식베이스에서 "{검색어}"와 관련된 감사사례를 찾아줘.

우선 아래 파일과 폴더를 참고해줘.
- README.md
- 10_Wiki/
- 20_Meta/wiki-index.json
- 20_Meta/search-index/

요구사항:
- 관련 사례 5~10건을 표로 정리
- 각 사례마다 기관, 연도, 처분, 지적사항, 핵심 키워드, 원출처 링크, 원본 Markdown 경로 포함
- 관련 Wiki 문서가 있으면 함께 표시
- 저장소에서 확인되지 않는 사례는 만들지 말 것
- 결과가 부족하면 추가 검색어를 제안
```

#### 비교 분석

```text
이 GitHub 저장소의 감사사례 지식베이스에서 "{비교 주제}" 관련 사례를 찾아 공통 지적패턴을 비교해줘.

우선 아래 파일과 폴더를 참고해줘.
- README.md
- 10_Wiki/
- 20_Meta/wiki-index.json
- 20_Meta/search-index/

분석 기준:
- 반복되는 지적패턴
- 통제항목
- 적용 근거 또는 규정
- 처분 수위 차이
- 기관별 차이

출력 형식:
- 요약 결론
- 대표 사례 표
- 공통 지적패턴
- 통제 개선 체크리스트
- 원출처 링크와 원본 Markdown 경로

주의:
- 원문에서 확인되지 않는 판단은 추정이라고 표시
- 사례가 부족하면 부족하다고 말하고 추가 검색어를 제안
```

#### 심층 분석

```text
이 GitHub 저장소에서 "{사례명 또는 검색어}" 관련 사례를 찾고, 필요한 경우 원본 Markdown까지 확인해 심층 분석해줘.

참고 순서:
1. README.md
2. 10_Wiki/
3. 20_Meta/wiki-index.json
4. 20_Meta/search-index/
5. 00_Raw/MD_건별_신규크롤링/

분석 항목:
- 사실관계
- 지적사항의 핵심
- 처분 내용
- 적용 근거
- 유사 사례
- 감사 착안점
- 내부통제 개선 포인트

반드시 포함:
- 기관
- 연도
- 처분
- 원출처 링크
- 원본 Markdown 경로

금지:
- 저장소에서 확인되지 않는 사례 생성
- 원문에 없는 법령·수치·처분 내용 단정
- 개인 검색기록 또는 운영자 폴더 참조
```

검색어 확장 예시입니다.

- `인장관리`: 직인, 관인, 인감, 인장, 날인
- `법인카드`: 업무추진비, 카드사용, 사적사용, 증빙
- `수의계약`: 1인견적, 견적서, 경쟁입찰, 계약상대자
- `개인정보`: 개인정보파일, 암호화, 파기, 위탁, 접근권한
- `정보보안`: 계정, 접근통제, 비인가, 보안성검토, 취약점

LLM 답변이 애매하면 아래 문장을 이어서 사용합니다.

```text
방금 답변에서 각 사례가 어느 파일에 근거하는지 원본 Markdown 경로를 다시 붙여줘. 근거 파일을 찾지 못한 항목은 제외해줘.
```

```text
원출처 링크가 없는 사례는 제외하고, 원출처 링크가 있는 사례만 다시 정리해줘.
```

```text
관련성이 낮은 사례는 빼고, 지적사항 본문 또는 키워드에 "{핵심어}"가 직접 나타나는 사례 위주로 다시 정렬해줘.
```

### 9. ChatGPT GitHub 연결 방법

ChatGPT에서 GitHub 저장소를 연결하면 이 감사사례 지식베이스를 다운로드하지 않고도 검색·요약·비교 분석에 활용할 수 있습니다.

다만 GitHub 앱 또는 커넥터 사용 가능 여부는 계정 플랜과 화면 구성에 따라 다를 수 있습니다. 연결 메뉴가 보이지 않으면 ChatGPT의 앱/커넥터 설정과 GitHub 권한을 먼저 확인합니다.

ChatGPT에 처음 요청할 때는 아래처럼 시작합니다.

```text
GitHub에 연결된 감사사례 지식베이스 저장소에서 검색해줘.

먼저 README.md를 읽고,
10_Wiki/, 20_Meta/wiki-index.json, 20_Meta/search-index/를 우선 참고해줘.

검색어는 "{검색어}"야.
기관, 연도, 처분, 원출처 링크, 원본 Markdown 경로를 포함해서 관련 사례를 정리해줘.
저장소에서 확인되지 않는 사례는 만들지 마.
```

연결 순서입니다.

1. GitHub 저장소 초대를 먼저 수락합니다.
2. ChatGPT에서 설정 화면을 엽니다.
3. Apps, Connectors, 또는 Apps & Connectors 메뉴에서 GitHub를 찾습니다.
4. GitHub에 로그인하고 ChatGPT가 접근할 저장소를 선택합니다.
5. 새 채팅에서 GitHub 앱/커넥터를 선택하거나, 프롬프트에서 GitHub 저장소를 명시합니다.
6. 처음에는 `README.md`를 읽게 합니다.

권장 참고 범위입니다.

```text
README.md
10_Wiki/
20_Meta/wiki-index.json
20_Meta/search-index/
```

원문 확인이 필요한 경우에만 아래 폴더를 추가로 보게 합니다.

```text
00_Raw/MD_건별_신규크롤링/
```

권한 오류가 날 때는 아래를 확인합니다.

- GitHub 저장소 초대를 수락했는지 확인합니다.
- ChatGPT의 GitHub 앱 설정에서 해당 저장소가 선택되어 있는지 확인합니다.
- 저장소가 private이면 GitHub 권한 부여 범위가 해당 저장소를 포함하는지 확인합니다.
- 새로 만든 저장소는 앱 화면에 반영되기까지 시간이 걸릴 수 있으므로 잠시 후 다시 확인합니다.

답변 품질을 높이는 방법입니다.

- 검색어를 한 단어보다 문맥 있게 씁니다. 예: `개인정보 위탁관리`, `법인카드 사적사용`, `정보보안 접근권한`
- 답변에 원본 Markdown 경로가 없으면 다시 요구합니다.
- 사례가 너무 많으면 기관, 연도, 처분으로 좁힙니다.
- 사례가 너무 적으면 이 README의 검색어 확장 예시를 사용합니다.

### 10. Claude GitHub 연결 방법

Claude에서도 GitHub 저장소를 연결해 감사사례 Wiki, Meta, Raw Markdown을 직접 참고할 수 있습니다. v1에서는 Claude Project 또는 채팅의 GitHub 파일 선택 기능을 사용하고, 별도 LLM 패키지는 만들지 않습니다.

큰 Raw 폴더를 한 번에 모두 넣기보다 `10_Wiki/`, `20_Meta/wiki-index.json`, `20_Meta/search-index/`를 먼저 선택하고, 특정 사례를 깊게 볼 때만 Raw Markdown을 추가하는 방식이 안정적입니다.

Claude에 처음 요청할 때는 아래처럼 시작합니다.

```text
GitHub에서 연결한 감사사례 지식베이스를 기준으로 답변해줘.

먼저 아래 파일과 폴더를 참고해줘.
- README.md
- 10_Wiki/
- 20_Meta/wiki-index.json
- 20_Meta/search-index/

검색어는 "{검색어}"야.
관련 사례를 5~10건 정리하고, 기관, 연도, 처분, 원출처 링크, 원본 Markdown 경로를 포함해줘.
저장소에서 확인되지 않는 사례는 만들지 마.
```

채팅에서 연결하는 순서입니다.

1. Claude 채팅 입력창 주변의 `+` 버튼을 누릅니다.
2. `Add from GitHub` 또는 GitHub 관련 메뉴를 선택합니다.
3. GitHub 인증이 필요하면 로그인하고 권한을 승인합니다.
4. 저장소를 선택합니다.
5. 우선 `README.md`, `10_Wiki/`, `20_Meta/wiki-index.json`, `20_Meta/search-index/`를 선택합니다.
6. 원문 확인이 필요할 때만 `00_Raw/MD_건별_신규크롤링/`에서 관련 기관 또는 파일을 추가합니다.

Claude Project를 쓰는 경우에는 Project Knowledge에 GitHub 저장소의 핵심 파일을 넣어두면 반복 검색에 편합니다.

권장 구성은 아래와 같습니다.

```text
README.md
10_Wiki/
20_Meta/wiki-index.json
20_Meta/search-index/
```

Raw Markdown은 전체를 넣기보다 검색 주제에 따라 필요한 파일만 추가합니다.

파일 선택 우선순위입니다.

1. `README.md`: 저장소 사용법, 프롬프트, 금지사항
2. `10_Wiki/`: 개념, 업무영역, 지적패턴, 통제항목
3. `20_Meta/wiki-index.json`: Wiki와 사례 연결
4. `20_Meta/search-index/`: 실제 사례 메타데이터와 키워드
5. `00_Raw/MD_건별_신규크롤링/`: 원문 확인

답변 품질을 높이는 방법입니다.

- Claude가 Raw 전체보다 Wiki만 보고 답한 것 같으면 원본 Markdown 경로 확인을 요구합니다.
- 사례가 과하게 넓으면 기관, 연도, 처분을 추가해 좁힙니다.
- 결과가 부족하면 동의어를 추가합니다. 예: `수의계약 1인견적 견적서`
- 근거가 불분명한 항목은 제외하고 다시 정리하게 합니다.

### 11. 공식 도움말

- ChatGPT GitHub 연결: https://help.openai.com/ko-kr/articles/11145903-connecting-github-to-chatgpt
- ChatGPT 커넥터/앱: https://help.openai.com/en/articles/11487775-connectors-in-chatgpt
- Claude GitHub Integration: https://support.anthropic.com/en/articles/10167454-using-the-github-integration
- Claude integrations 설정: https://support.anthropic.com/en/articles/10168395-setting-up-claude-integrations

### 12. 품질 점검

키워드와 메타데이터 품질은 아래 명령으로 점검합니다.

```bash
npm run quality:metadata
npm run quality:keywords
```

리포트는 `20_Meta/QualityReport.md`와 `20_Meta/QualityReport.json`에 생성됩니다.

### 13. 자주 묻는 질문

#### 일반 감사인도 공유 전 점검을 실행해야 하나요?

아니요. 공유 전 점검은 운영자/배포자용입니다. 일반 감사인은 `npm run search`를 중심으로 사용하면 됩니다.

#### GitHub는 반드시 써야 하나요?

아닙니다. 검색 자체는 로컬 폴더와 CLI만으로도 가능합니다. 공유용 검색 결과에는 개인 또는 운영자 GitHub 링크를 표시하지 않습니다.

#### ChatGPT나 Claude에서 바로 검색할 수 있나요?

네. GitHub 저장소 접근 권한이 있으면 ChatGPT 또는 Claude의 GitHub 연결 기능을 통해 `10_Wiki/`, `20_Meta/wiki-index.json`, `20_Meta/search-index/`를 참고시켜 검색할 수 있습니다. 자세한 방법은 이 README의 `ChatGPT/Claude GitHub 연결 검색`, `ChatGPT GitHub 연결 방법`, `Claude GitHub 연결 방법` 섹션을 보면 됩니다.

#### 검색할 때마다 Wiki가 자동으로 늘어나나요?

네. 일반 검색 결과는 기본적으로 내 로컬 Wiki에 축적됩니다. 검색만 하고 싶으면 `--no-reinforce`를 사용합니다.
