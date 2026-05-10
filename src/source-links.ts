const PAP_AUDIT_RESULT_API_PATTERN = /^https?:\/\/(?:www\.)?pap\.go\.kr\/api\/fdadPlanRslt\/([^/?#]+)/i;
const BAI_BRANCH_RESULT_API_PATTERN = /^https?:\/\/(?:www\.)?bai\.go\.kr\/api\/bak\/dar\/AWUBAKDAR001E\/([^/?#]+)/i;

export function toHumanSourceUrl(sourceUrl: string): string {
  const trimmed = sourceUrl.trim();
  const papAuditResult = trimmed.match(PAP_AUDIT_RESULT_API_PATTERN);
  if (papAuditResult?.[1]) {
    return `https://www.pap.go.kr/selfAudit/resultPublicDetail/?fdadPlanUuid=${encodeURIComponent(papAuditResult[1])}`;
  }

  const baiBranchResult = trimmed.match(BAI_BRANCH_RESULT_API_PATTERN);
  if (baiBranchResult?.[1]) {
    return `https://www.bai.go.kr/bai/result/branch/detail/?srno=${encodeURIComponent(baiBranchResult[1])}`;
  }

  return trimmed;
}
