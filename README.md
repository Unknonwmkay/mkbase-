# 감사사례 지식베이스

## 결론

이 프로젝트는 감사사례 Markdown 원문을 로컬 지식베이스로 정리하고, 노션에는 요약 없이 메타데이터와 키워드만 동기화하기 위한 TypeScript CLI입니다.

## 코드

주요 명령은 다음과 같습니다.

```bash
npm run ingest
npm run search -- "인장관리"
npm run search -- "법인카드" -- --full-text
npm run search -- "정보보안" -- --reinforce
npm run reinforce:query -- "수의계약" -- --topic 계약_감사사례
npm run reinforce
npm run notion:sync
```

## 상세 설명

- `00_Raw/`: 원본 파일 manifest와 원천 정보
- `10_Wiki/`: 기관, 처분, 검색 가이드 문서와 로컬 전용 주제/검색기록
- `20_Meta/`: `Graph.json`, `Index.md`, `Policy.md`, 검색 인덱스
- `src/`: CLI 구현

검색 결과를 위키에 축적하려면 `--reinforce`를 붙이거나 `reinforce:query`를 실행합니다. 그러면 `10_Wiki/검색기록/`에 검색 기록이 남고, `10_Wiki/주제/`의 주제별 위키에 중복 없이 사례가 누적됩니다. 이 두 폴더와 `20_Meta/CaptureLog.json`은 개인 관심사와 판단 흐름이 담기므로 GitHub 업로드 대상에서 제외합니다.

GitHub 자동 업로드 기능은 공유 사용자의 환경과 계정을 침범하지 않도록 제공하지 않습니다. 저장소 백업이 필요한 관리자는 일반 `git` 명령으로 직접 관리합니다.

노션에는 전문 전체와 별도 요약을 넣지 않습니다. 노션은 다운로드 없는 웹 검색 카탈로그로 쓰고, 심층 검색은 로컬 CLI와 원본 Markdown으로 수행합니다.
