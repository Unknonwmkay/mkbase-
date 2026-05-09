import { NOTION_CSV_PATH, NOTION_EXPORT_PATH, notionDataSourceId } from "./config.ts";
import { pathExists } from "./fs-utils.ts";

export async function notionSync(): Promise<string> {
  const dataSourceId = notionDataSourceId();
  const hasJson = await pathExists(NOTION_EXPORT_PATH);
  const hasCsv = await pathExists(NOTION_CSV_PATH);

  if (!hasJson || !hasCsv) {
    return [
      "노션 동기화용 파일이 없습니다.",
      "먼저 npm run ingest를 실행하세요.",
    ].join("\n");
  }

  if (!dataSourceId) {
    return [
      "노션 자동 쓰기는 아직 설정되지 않았습니다.",
      "생성된 카탈로그 파일:",
      `- ${NOTION_EXPORT_PATH}`,
      `- ${NOTION_CSV_PATH}`,
      "AUDIT_KB_NOTION_DATA_SOURCE_ID를 설정하면 노션 DB 동기화 단계로 확장할 수 있습니다.",
      "현재 구현은 전문과 요약 없이 메타데이터/키워드 내보내기까지 수행합니다.",
    ].join("\n");
  }

  return [
    "노션 데이터소스 ID가 설정되어 있습니다.",
    `- data_source_id: ${dataSourceId}`,
    "현재 CLI는 안전을 위해 로컬 카탈로그 생성까지만 수행합니다.",
    "대량 쓰기는 Notion MCP 또는 Notion API 배치 전략을 확정한 뒤 활성화하세요.",
  ].join("\n");
}
