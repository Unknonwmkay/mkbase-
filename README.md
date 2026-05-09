# 감사사례 지식베이스

## 결론

이 프로젝트는 감사사례 Markdown 원문을 로컬과 private GitHub에 보관하고, 노션에는 요약 없이 메타데이터와 키워드만 동기화하기 위한 TypeScript CLI입니다.

## 코드

주요 명령은 다음과 같습니다.

```bash
npm run ingest
npm run search -- "인장관리"
npm run search -- "법인카드" -- --full-text
npm run reinforce
npm run notion:sync
npm run sync
```

## 상세 설명

- `00_Raw/`: 원본 파일 manifest와 원천 정보
- `10_Wiki/`: 기관, 주제, 처분, 검색 가이드 문서
- `20_Meta/`: `Graph.json`, `Index.md`, `Policy.md`, 검색 인덱스
- `src/`: CLI 구현

노션에는 전문 전체와 별도 요약을 넣지 않습니다. 노션은 다운로드 없는 웹 검색 카탈로그로 쓰고, 심층 검색은 로컬 CLI와 원본 Markdown으로 수행합니다.
