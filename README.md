# 감사사례 지식베이스

## 결론

이 프로젝트는 감사사례 Markdown 원문을 로컬과 private GitHub에 보관하고, 노션에는 요약 없이 메타데이터와 키워드만 동기화하기 위한 TypeScript CLI입니다.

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
npm run sync
```

## 상세 설명

- `00_Raw/`: 원본 파일 manifest와 원천 정보
- `10_Wiki/`: 기관, 주제, 처분, 검색 가이드 문서
- `20_Meta/`: `Graph.json`, `Index.md`, `Policy.md`, 검색 인덱스
- `src/`: CLI 구현

검색 결과를 위키에 축적하려면 `--reinforce`를 붙이거나 `reinforce:query`를 실행합니다. 그러면 `10_Wiki/검색기록/`에 검색 기록이 남고, `10_Wiki/주제/`의 주제별 위키에 중복 없이 사례가 누적됩니다.

노션에는 전문 전체와 별도 요약을 넣지 않습니다. 노션은 다운로드 없는 웹 검색 카탈로그로 쓰고, 심층 검색은 로컬 CLI와 원본 Markdown으로 수행합니다.
