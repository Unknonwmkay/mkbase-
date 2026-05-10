# 감사사례 지식베이스

## 결론

이 저장소는 공유받은 감사인이 타사 감사사례를 빠르게 검색하고 원출처를 확인하기 위한 로컬 검색 도구입니다.

노션에는 전문 전체와 별도 요약을 넣지 않습니다. 노션은 다운로드 없는 웹 검색 카탈로그로 쓰고, 심층 분석은 이 저장소의 CLI 검색, 원본 Markdown, Codex, Claude, 로컬 LLM 등으로 수행합니다.

GitHub 저장소는 관리자가 선택적으로 운영하는 백업·배포 위치입니다. 공유받은 일반 감사인의 계정으로 커밋하거나 푸시하는 기능은 포함하지 않습니다.

## 코드

### 처음 한 번만 실행

```bash
npm install
npm run check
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

## 상세 설명

### 1. 이 도구의 역할

일반 감사인은 이 저장소로 다음 일을 할 수 있습니다.

- 감사사례 제목, 기관, 연도, 처분, 키워드 검색
- 필요한 경우 원문 본문까지 검색
- 원출처 링크 확인
- 원본 Markdown 경로 확인
- 중요한 검색 결과를 내 로컬 Wiki에 축적
- Codex, Claude, 로컬 LLM으로 원문 기반 심층 분석

`[텍스트 추출 결과 없음]`만 들어 있는 Raw Markdown은 검색 결과에서 제외됩니다. 이런 파일은 원문 검색·분석 품질이 낮으므로, 운영자가 보수 스크립트로 본문을 복구한 뒤 `npm run ingest`를 다시 실행해야 검색 대상에 포함됩니다.

운영자의 GitHub 업로드, 공유 전 점검, 증분 크롤링 운영 절차는 이 공유 README에 포함하지 않습니다.

### 2. 전체 구조

```text
감사사례 지식/
├── 00_Raw/
│   ├── MD_건별_신규크롤링/      # 원본 감사사례 Markdown 보존 사본
│   └── manifest.json            # 원본 파일 목록
│
├── 10_Wiki/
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
│   ├── Graph.json               # 사례-기관-연도-처분-키워드 연결 그래프
│   ├── notion-catalog.csv       # 노션 업로드용 카탈로그
│   ├── notion-catalog.json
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
- GitHub 백업 링크(설정된 경우)
- 매칭 필드

`원출처 링크`는 가능한 경우 공공감사포털의 웹 상세 화면처럼 사람이 브라우저에서 볼 수 있는 주소입니다. `원본 Markdown 폴더`와 `원본 Markdown 파일`은 이 저장소 안의 상대경로입니다.

### 4. 검색 방식

기본 검색은 제목, 지적사항, 키워드, 처분, 기관, 감사유형, 파일명, 원문경로를 기준으로 점수를 계산합니다.
단, 원본 Markdown의 `## 파일 전문`이 `[텍스트 추출 결과 없음]`인 파일은 기본 검색과 본문 검색 모두에서 제외됩니다.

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

### 6. 노션 카탈로그 활용

노션에는 전문 전체와 별도 요약을 넣지 않습니다. 노션은 제목, 기관, 연도, 처분, 키워드, 원출처 링크 중심으로 빠르게 찾아보는 웹 카탈로그 역할을 합니다.

노션에서 찾은 뒤 더 깊게 분석해야 하면 이 저장소에서 CLI 검색을 실행하거나 원본 Markdown을 Codex, Claude, 로컬 LLM에 넣어 분석합니다.

### 7. 자주 묻는 질문

#### 일반 감사인도 공유 전 점검을 실행해야 하나요?

아니요. 공유 전 점검은 운영자/배포자용입니다. 일반 감사인은 `npm run search`를 중심으로 사용하면 됩니다.

#### 노션에 전문 전체를 넣어야 하나요?

넣지 않습니다. 노션은 가벼운 웹 검색 카탈로그로 쓰고, 전문 확인과 심층 분석은 로컬 Markdown 또는 GitHub 백업 링크를 사용합니다.

#### GitHub는 반드시 써야 하나요?

아닙니다. GitHub는 관리자가 선택적으로 운영하는 백업·배포 위치입니다. 검색 자체는 로컬 폴더와 CLI만으로도 가능합니다.

#### 검색할 때마다 Wiki가 자동으로 늘어나나요?

네. 일반 검색 결과는 기본적으로 내 로컬 Wiki에 축적됩니다. 검색만 하고 싶으면 `--no-reinforce`를 사용합니다.
