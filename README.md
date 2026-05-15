# 감사사례 지식베이스

## 결론

이 저장소는 타사 감사사례를 빠르게 찾고, 필요한 경우 원문 Markdown과 원출처까지 확인할 수 있도록 만든 검색용 지식베이스입니다.

## 빠른 사용 흐름

일반 감사인은 먼저 ChatGPT 검색 또는 로컬 검색 중 하나를 선택하면 됩니다. ChatGPT 검색은 GitHub 저장소를 다운로드하지 않고 사용하는 방식이고, 로컬 검색은 GitHub 저장소를 내려받은 뒤 맨 뒤의 `CLI 명령 모음`을 참고하는 방식입니다.

운영자가 Raw 정리, 인덱스 재생성, 공유 전 점검, GitHub 업로드를 수행할 때는 맨 뒤의 `운영자용 설명`을 참고합니다.

## 상세 설명

### 1. 이 도구의 역할

일반 감사인은 이 저장소를 두 가지 방식으로 활용할 수 있습니다.

- ChatGPT 검색: GitHub 저장소를 다운로드하지 않고 ChatGPT의 GitHub 연결 기능으로 Wiki, Meta, Raw Markdown을 확인해 감사사례를 검색·요약·비교·분석합니다.
- 로컬 검색: GitHub 저장소를 내려받은 뒤 CLI로 더 재현성 있게 검색하고, 검색 결과를 개인 로컬 Wiki에 축적합니다.

ChatGPT 검색에서는 감사사례 제목, 기관, 연도, 처분, 키워드 기반 검색과 원문 Markdown 확인, 사례 요약, 비교, 감사 착안점 도출을 할 수 있습니다. 로컬 검색에서는 CLI 기반 전문 검색, 조건 검색, Wiki 검색어를 활용한 동의어 검색, 관련 사례 랭킹 보강을 할 수 있습니다.

운영자의 GitHub 업로드, 공유 전 점검, 증분 크롤링 운영 절차는 맨 뒤의 `운영자용 설명`에 모아두었습니다.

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

### 3. 검색 방식

검색은 감사사례의 제목, 기관, 연도, 처분, 지적사항, 키워드, 원문 내용을 함께 참고합니다.

같은 뜻으로 쓰이는 표현도 함께 찾을 수 있도록 Wiki 검색어를 활용합니다. 예를 들어 `인장관리`를 검색하면 직인, 관인, 인감, 날인처럼 관련된 표현도 함께 고려합니다.

필요하면 기관, 연도, 처분으로 결과를 좁혀볼 수 있고, 원문 본문까지 포함해 더 깊게 검색할 수도 있습니다. 구체적인 명령 예시는 맨 뒤의 `CLI 명령 모음`을 참고합니다.

### 4. 검색 결과를 내 Wiki에 축적(로컬 검색)

로컬 검색에서는 일반 검색 결과가 기본적으로 내 로컬 지식으로 함께 남습니다.

검색만 하고 지식 축적을 하지 않으려면 지식 축적 제외 옵션을 사용합니다. 주제를 직접 지정해 검색 결과를 특정 Wiki로 모을 수도 있습니다. 구체적인 명령 예시는 `CLI 명령 모음`을 참고합니다.

이때 다음 파일이 로컬에 생성됩니다.

- `10_Wiki/검색기록/YYYY-MM-DD/검색어.md`
- `10_Wiki/주제/주제명.md`
- `20_Meta/CaptureLog.json`

이 파일들은 개인 검색 흐름과 관심 주제가 드러날 수 있으므로 기본 공유 대상에서 제외됩니다.

### 5. 내장 Wiki 강화(로컬 검색)

로컬 검색에서는 내장 Wiki가 감사사례를 개념, 업무영역, 지적패턴, 통제항목, 근거 등으로 묶어 검색 품질을 높입니다.

Wiki 컴파일은 검색 인덱스를 바탕으로 `개념`, `업무영역`, `지적패턴`, `통제항목`, `근거`, `처분유형`, `감사유형`, `기관반복이슈`, `연도트렌드`, `질문형검색` Wiki와 `20_Meta/wiki-index.json`을 생성합니다.

Wiki 질의 명령은 관련 Wiki 문서와 대표 감사사례, 원출처 링크, 원본 Markdown 경로를 함께 보여줍니다.

Wiki 점검 명령은 깨진 Wiki 연결, 중복 동의어, 연결 사례가 없는 문서, 원출처 링크 이상, 텍스트 추출 실패 건 혼입 여부를 점검합니다.

### 6. ChatGPT GitHub 연결 검색

GitHub 저장소 접근 권한이 있는 사용자는 파일을 다운로드하지 않고 ChatGPT에서 저장소를 직접 연결해 검색할 수 있습니다.

ChatGPT 검색은 저장소를 다운로드하지 않고 감사사례를 찾는 방식입니다. ChatGPT에 GitHub 저장소를 연결한 뒤, 검색어와 원하는 출력 형식을 함께 요청하면 됩니다.

- ChatGPT 답변은 저장소 안의 파일에서 확인 가능한 내용만 사용합니다.
- 관련 사례가 없으면 없는 사례를 만들지 말고, 검색 범위를 넓히는 키워드를 제안하게 합니다.
- 결과에는 가능한 한 `기관`, `연도`, `처분`, `지적사항`, `원출처 링크`, `원본 Markdown 경로`, 클릭 가능한 `깃허브 MD 링크`를 포함하게 합니다.
- 특정 사례의 사실관계가 중요하면 원본 Markdown까지 확인하게 합니다.

ChatGPT 연결 준비 상태는 CLI 명령으로 점검할 수 있습니다. 명령 예시는 맨 뒤의 `CLI 명령 모음`에 있습니다.

### 7. ChatGPT 프롬프트 템플릿

ChatGPT에서 GitHub 저장소를 연결한 뒤 아래 템플릿을 사용하면 됩니다. 모든 템플릿은 없는 사례를 만들지 않고, 저장소 파일에서 확인 가능한 근거만 사용하도록 설계했습니다.

#### 사례 검색

```text
깃허브 연결도구를 활용해 yourmymu/audit-case-knowledge-base에서 "{검색어}"와 관련된 감사사례를 찾아줘.

우선 아래 파일과 폴더를 참고해줘.
- README.md
- 10_Wiki/
- 20_Meta/wiki-index.json
- 20_Meta/search-index/

요구사항:
- 관련 사례 5~10건을 표로 정리
- 각 사례마다 기관, 연도, 처분, 지적사항, 핵심 키워드, 클릭 가능한 깃허브 MD 링크 포함
- 깃허브 MD 링크는 Markdown 링크 문법으로 감싸지 말고, `깃허브 MD 링크: https://github.com/yourmymu/audit-case-knowledge-base/blob/main/...`처럼 URL citation 방식으로 실제 URL을 그대로 노출해 직접 클릭 가능하게 출력
- 관련 Wiki 문서가 있으면 함께 표시
- 저장소에서 확인되지 않는 사례는 만들지 말 것
- 결과가 부족하면 추가 검색어를 제안
```

#### 비교 분석

```text
깃허브 연결도구를 활용해 yourmymu/audit-case-knowledge-base에서 "{비교 주제}" 관련 사례를 찾아 공통 지적패턴을 비교해줘.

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
- 클릭 가능한 깃허브 MD 링크

주의:
- 원문에서 확인되지 않는 판단은 추정이라고 표시
- 사례가 부족하면 부족하다고 말하고 추가 검색어를 제안
```

#### 심층 분석

```text
깃허브 연결도구를 활용해 yourmymu/audit-case-knowledge-base에서 "{사례명 또는 검색어}" 관련 사례를 찾고, 필요한 경우 원본 Markdown까지 확인해 심층 분석해줘.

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
- 클릭 가능한 깃허브 MD 링크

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

ChatGPT 답변이 애매하면 아래 문장을 이어서 사용합니다.

```text
방금 답변에서 각 사례가 어느 파일에 근거하는지 원본 Markdown 경로와 클릭 가능한 깃허브 MD 링크를 다시 붙여줘. 근거 파일을 찾지 못한 항목은 제외해줘.
```

```text
원출처 링크가 없는 사례는 제외하고, 원출처 링크가 있는 사례만 다시 정리해줘.
```

```text
관련성이 낮은 사례는 빼고, 지적사항 본문 또는 키워드에 "{핵심어}"가 직접 나타나는 사례 위주로 다시 정렬해줘.
```

### 8. ChatGPT GitHub 연결 방법

ChatGPT에서 GitHub 저장소를 연결하면 이 감사사례 지식베이스를 다운로드하지 않고도 검색·요약·비교 분석에 활용할 수 있습니다.

다만 GitHub 앱 또는 커넥터 사용 가능 여부는 계정 플랜과 화면 구성에 따라 다를 수 있습니다. 연결 메뉴가 보이지 않으면 ChatGPT의 앱/커넥터 설정과 GitHub 권한을 먼저 확인합니다.

연결 순서입니다.

1. GitHub 저장소 초대를 먼저 수락합니다.
2. ChatGPT에서 설정 화면을 엽니다.
3. Apps, Connectors, 또는 Apps & Connectors 메뉴에서 GitHub를 찾습니다.
4. GitHub에 로그인하고 ChatGPT가 접근할 저장소를 선택합니다.
5. 새 채팅에서 GitHub 앱/커넥터를 선택하거나, 프롬프트에서 GitHub 저장소를 명시합니다.
6. 처음에는 `README.md`를 읽게 합니다.

권한 오류가 날 때는 아래를 확인합니다.

- GitHub 저장소 초대를 수락했는지 확인합니다.
- ChatGPT의 GitHub 앱 설정에서 해당 저장소가 선택되어 있는지 확인합니다.
- 저장소가 private이면 GitHub 권한 부여 범위가 해당 저장소를 포함하는지 확인합니다.
- 새로 만든 저장소는 앱 화면에 반영되기까지 시간이 걸릴 수 있으므로 잠시 후 다시 확인합니다.

답변 품질을 높이는 방법입니다.

- 검색어를 한 단어보다 문맥 있게 씁니다. 예: `개인정보 위탁관리`, `법인카드 사적사용`, `정보보안 접근권한`
- 답변에 원본 Markdown 경로나 클릭 가능한 깃허브 MD 링크가 없으면 다시 요구합니다.
- 사례가 너무 많으면 기관, 연도, 처분으로 좁힙니다.
- 사례가 너무 적으면 이 README의 검색어 확장 예시를 사용합니다.

### 9. 공식 도움말

- ChatGPT GitHub 연결: https://help.openai.com/ko-kr/articles/11145903-connecting-github-to-chatgpt
- ChatGPT 커넥터/앱: https://help.openai.com/en/articles/11487775-connectors-in-chatgpt

### 10. CLI 명령 모음

처음 한 번만 실행합니다.

```bash
npm install
npm run check
npm run llm:check
```

기본 검색입니다.

```bash
npm run search -- "인장관리"
npm run search -- "정보보안"
npm run search -- "법인카드" -- --full-text
```

기관, 연도, 처분으로 좁혀 검색할 수 있습니다.

```bash
npm run search -- "수의계약" -- --institution 한국철도공사
npm run search -- "주의" -- --year 2024
npm run search -- "개인정보" -- --disposition 주의
```

검색 결과를 로컬 Wiki에 축적합니다.

```bash
npm run search -- "정보보안" -- --reinforce
npm run search -- "정보보안" -- --limit 10
npm run reinforce:query -- "수의계약" -- --topic 계약_감사사례
```

검색만 하고 지식 축적을 하지 않으려면 아래처럼 실행합니다.

```bash
npm run search -- "정보보안" -- --no-reinforce
```

내장 Wiki를 생성하거나 조회하고 점검합니다.

```bash
npm run wiki:compile
npm run wiki:query -- "개인정보 위탁관리"
npm run wiki:query -- "법인카드 사적사용"
npm run wiki:lint
```

키워드와 메타데이터 품질을 점검합니다.

```bash
npm run quality:metadata
npm run quality:keywords
```

ChatGPT 연결 검색에 필요한 공유 경로를 점검합니다.

```bash
npm run llm:check
```

### 11. 운영자용 설명

운영자는 Raw Markdown, Wiki, Meta, Graph, 검색 인덱스를 갱신한 뒤 공유 전 점검을 통과한 변경분만 GitHub에 업로드합니다.

Raw Markdown에 사람용 원출처 링크를 보강합니다. 기존 `- 상세 API:` 줄은 지우지 않고, 바로 아래에 `- 원출처 링크:` 줄을 추가하거나 갱신합니다.

```bash
npm run raw:source-links -- --dry-run
npm run raw:source-links
```

텍스트 추출에 실패한 Raw Markdown을 보고서로 남긴 뒤 정리합니다. `--dry-run`은 삭제하지 않고 `20_Meta/MissingTextRawReport.json`과 `20_Meta/MissingTextRawReport.md`에 대상 목록만 남깁니다.

```bash
npm run raw:missing-text -- --dry-run
npm run raw:missing-text
```

Raw 정리 후에는 검색 인덱스, Wiki, Graph, Meta를 다시 생성합니다.

```bash
npm run ingest
npm run wiki:lint
```

공유 전 점검을 실행합니다. 이 명령은 운영자/배포자용이며, 일반 감사인은 실행하지 않아도 됩니다.

```bash
npm run check:share
npm run llm:check
```

GitHub 업로드는 운영자 로컬에만 있는 비공개 스크립트를 사용합니다. 이 스크립트는 운영자 전용 파일이 커밋 대상에 섞이면 중단하도록 되어 있습니다.

```bash
bash 90_Operator_Private/operator-push-github.sh "[P-Reinforce] 변경 요약"
```

운영자 전용 폴더, 개인 검색기록, 개인 주제 Wiki, CaptureLog는 공유 대상에서 제외합니다.

```text
90_Operator_Private/
10_Wiki/검색기록/
10_Wiki/주제/
20_Meta/CaptureLog.json
```

### 12. 업데이트 이력

GitHub 업로드 단위로 날짜와 주요 변경 내용을 최신순으로 기록합니다.

새 기록은 항상 이 섹션의 맨 위에 추가하고, 날짜는 `YYYY-MM-DD` 형식으로 작성합니다. 각 날짜의 주요 변경 내용은 1~5개 항목으로 간단히 정리합니다.

#### 2026-05-13

- 감사원, 공사 및 타사 감사사례 업로드(~26년 1분기)
