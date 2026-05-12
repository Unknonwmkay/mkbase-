export const TEXT_MISSING_MARKER = "[텍스트 추출 결과 없음]";
export const DEFAULT_BODY_SEARCH_LIMIT = 20_000;

export type BodySearchStatus = "본문있음" | "본문축약" | "텍스트없음";

export interface BodySearchText {
  readonly text: string;
  readonly originalLength: number;
  readonly status: BodySearchStatus;
}

export function extractFileText(markdown: string): string {
  const bodyStart = markdown.indexOf("## 파일 전문");
  const content = bodyStart >= 0 ? markdown.slice(bodyStart) : markdown.replace(/^---\n[\s\S]*?\n---\n?/, "");
  return content
    .replace(/^## 파일 전문\s*/m, "")
    .replace(/```(?:text)?/g, "")
    .trim();
}

export function buildBodySearchText(markdown: string, limit = DEFAULT_BODY_SEARCH_LIMIT): BodySearchText {
  if (!Number.isFinite(limit) || limit <= 0) {
    throw new Error("본문 검색 텍스트 제한 길이는 양수여야 합니다.");
  }

  const cleaned = cleanBodySearchText(extractFileText(markdown));
  if (!cleaned || cleaned === TEXT_MISSING_MARKER) {
    return {
      text: "",
      originalLength: 0,
      status: "텍스트없음",
    };
  }

  if (cleaned.length > limit) {
    return {
      text: cleaned.slice(0, limit),
      originalLength: cleaned.length,
      status: "본문축약",
    };
  }

  return {
    text: cleaned,
    originalLength: cleaned.length,
    status: "본문있음",
  };
}

function cleanBodySearchText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/```(?:\w+)?/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => line.length > 0)
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim();
}
