const FILE_EXTENSION_TERMS = new Set([
  "hwp",
  "hwpx",
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "txt",
  "zip",
  "md",
  "markdown",
  "피디에프",
]);

const GENERIC_SINGLE_TERMS = new Set([
  "감사",
  "감사결과",
  "감사원결과",
  "결과",
  "개선",
  "공개",
  "공개문",
  "공개용",
  "공시",
  "공시용",
  "관련",
  "감사원",
  "관리",
  "관한",
  "기타",
  "대한",
  "따른",
  "마스킹",
  "미흡",
  "보고서",
  "부적정",
  "부서운영실태",
  "본사",
  "사항",
  "산하부서",
  "소홀",
  "시행",
  "시정",
  "실태",
  "업무",
  "운영",
  "운영실태",
  "위한",
  "전반",
  "점검",
  "조사",
  "종합",
  "종합감사",
  "준수",
  "지적",
  "처리",
  "처분",
  "처분요구서",
  "첨부",
  "특정",
  "특정감사",
  "통한",
  "필요",
  "확인",
  "확립",
  "최종",
  "복무감사",
  "성과감사",
  "재무감사",
  "감찰감사",
  "익명",
  "익명본",
]);

const DISPOSITION_ONLY_TERMS = new Set([
  "개선요구",
  "권고",
  "경고",
  "모범사례",
  "시정요구",
  "주의",
  "주의요구",
  "주의요구-기타",
  "통보",
  "통보-일반",
  "현지시정",
  "현지주의",
  "현지조치",
  "현지조치사항",
]);

const GENERIC_PHRASES = new Set([
  "결과보고서",
  "관리실태",
  "보고관리",
  "보고서관리",
  "보고서확인",
  "업무관리",
  "이행실태",
  "조치요구서",
  "특별점검",
]);

const GENERIC_SUFFIXES = [
  "관리",
  "확인",
  "사례",
  "지적",
] as const;

const GENERATED_SUFFIX_BASE_TERMS = new Set([
  "관리",
  "교육",
  "미시행",
  "미수립",
  "미이행",
  "보고",
  "부적정",
  "업무",
  "유지관리",
  "점검",
  "지연",
  "집행",
  "평가",
  "확인",
]);

export function filterMeaningfulSearchTerms(terms: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const term of terms) {
    const normalized = normalizeSearchTerm(term);
    if (!isMeaningfulSearchTerm(normalized)) {
      continue;
    }
    const key = normalized.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(normalized);
  }
  return result;
}

export function isMeaningfulSearchTerm(term: string): boolean {
  const normalized = normalizeSearchTerm(term);
  if (normalized.length < 2) {
    return false;
  }
  const compact = normalized.replace(/\s+/gu, "").toLowerCase();
  if (FILE_EXTENSION_TERMS.has(compact) || GENERIC_SINGLE_TERMS.has(compact) || DISPOSITION_ONLY_TERMS.has(compact)) {
    return false;
  }
  if (GENERIC_PHRASES.has(compact)) {
    return false;
  }
  if (/^20\d{2}(년)?$/u.test(normalized) || /^\d+$/u.test(normalized)) {
    return false;
  }
  if (/^\d+(차|건|개|명|원|만원|억원)$/u.test(normalized)) {
    return false;
  }
  return !hasGeneratedGenericSuffix(normalized);
}

export function normalizeSearchTerm(term: string): string {
  return term.normalize("NFC").replace(/\s+/gu, " ").trim();
}

function hasGeneratedGenericSuffix(term: string): boolean {
  const normalized = normalizeSearchTerm(term);
  for (const suffix of GENERIC_SUFFIXES) {
    const spacedSuffix = ` ${suffix}`;
    if (!normalized.endsWith(spacedSuffix)) {
      continue;
    }
    const base = normalized.slice(0, -spacedSuffix.length).replace(/\s+/gu, "");
    if (suffix === "사례" || suffix === "지적") {
      return true;
    }
    if (GENERATED_SUFFIX_BASE_TERMS.has(base)) {
      return true;
    }
    if (GENERIC_SINGLE_TERMS.has(base) || FILE_EXTENSION_TERMS.has(base)) {
      return true;
    }
  }
  return false;
}
