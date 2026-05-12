import { rm } from "node:fs/promises";
import { join } from "node:path";
import { WIKI_DIR, WIKI_EXPAND_REPORT_JSON_PATH, WIKI_EXPAND_REPORT_MD_PATH, WIKI_INDEX_PATH } from "./config.ts";
import { pathExists, readJson, writeJson, writeText } from "./fs-utils.ts";
import { readSearchIndex } from "./search-index.ts";
import { filterMeaningfulSearchTerms, isMeaningfulSearchTerm } from "./search-term-filter.ts";
import type {
  AuditRecord,
  SearchIndex,
  SearchResult,
  WikiEdge,
  WikiEdgeType,
  WikiIndex,
  WikiLintIssue,
  WikiLintResult,
  WikiNode,
  WikiNodeType,
  WikiQueryResult,
  WikiSearchHit,
} from "./types.ts";

interface SeedDefinition {
  readonly type: WikiNodeType;
  readonly title: string;
  readonly aliases: readonly string[];
  readonly searchTerms: readonly string[];
}

interface GeneratedSeedDefinition {
  readonly definition: SeedDefinition;
  readonly evidenceCount: number;
}

interface MutableWikiNode {
  readonly id: string;
  readonly type: WikiNodeType;
  readonly title: string;
  readonly aliases: Set<string>;
  readonly searchTerms: Set<string>;
  readonly relatedCaseIds: string[];
  readonly relatedCaseSet: Set<string>;
  readonly wikiPath: string;
  evidenceCount: number;
  seeded: boolean;
}

export interface WikiSearchContext {
  readonly expandedTokens: readonly string[];
  readonly nodeHits: readonly WikiSearchHit[];
  readonly caseBoosts: ReadonlyMap<string, number>;
  readonly caseWikiHits: ReadonlyMap<string, readonly WikiSearchHit[]>;
}

export interface WikiExpandOptions {
  readonly minKeywordCount: number;
  readonly maxGeneratedDefinitions: number;
}

export interface WikiExpandResult {
  readonly generatedAt: string;
  readonly baselineNodeCount: number;
  readonly expandedNodeCount: number;
  readonly baselineSemanticMissing: number;
  readonly expandedSemanticMissing: number;
  readonly generatedDefinitionCount: number;
  readonly generatedDefinitions: readonly GeneratedSeedDefinition[];
  readonly wikiIndex: WikiIndex;
}

const RELATED_CASE_LIMIT = 50_000;
const REPRESENTATIVE_CASE_LIMIT = 10;
const DEFAULT_WIKI_EXPAND_MIN_KEYWORD_COUNT = 25;
const DEFAULT_WIKI_EXPAND_MAX_GENERATED_DEFINITIONS = 300;

const SEMANTIC_COVERAGE_TYPES = new Set<WikiNodeType>([
  "concept",
  "domain",
  "pattern",
  "control",
  "basis",
  "institution_issue",
  "trend",
  "query_entry",
]);

const LINT_KEYWORD_STOP_WORDS = new Set([
  "hwp",
  "hwpx",
  "pdf",
  "관리",
  "관련",
  "업무",
  "공개문",
  "공직기강",
  "기타",
  "시정",
  "소홀",
  "필요",
  "관한",
  "운영실태",
  "전반",
  "처분요구서",
  "운영",
  "확립",
  "개선",
  "시행",
  "통한",
  "산하부서",
  "위한",
  "결과보고서",
  "조사",
  "준수",
  "특별점검",
  "관리실태",
]);

const EXPAND_KEYWORD_STOP_WORDS = new Set([
  ...LINT_KEYWORD_STOP_WORDS,
  "감사",
  "감사결과",
  "감사원결과",
  "공개문",
  "공개용",
  "공시용",
  "결과보고서",
  "조치요구서",
  "처분요구서",
  "운영실태",
  "관리실태",
  "이행실태",
  "업무처리",
  "산하부서",
  "익명",
  "익명본",
  "명세",
  "본사",
  "대한",
  "따른",
  "관리에",
  "지적사항",
  "통보-일반",
  "주의요구-기타",
  "현지조치",
  "현지조치사항",
  "현지",
  "현지주의",
  "현지시정",
  "모범사례",
  "개선요구",
  "권고",
  "경고",
  "회수",
  "주의",
  "종합감사",
  "특정감사",
  "복무감사",
  "성과감사",
  "재무감사",
]);

const ORGANIZATION_FRAGMENT_PATTERN = /(본부|지사|지점|센터|인재개발원|유역|본사|처|실|부서)$/u;
const PATTERN_TERM_PATTERN = /(미흡|부적정|미준수|위반|불철저|누락|지연|부당|과다|미시행|미이행|미수립|소홀)$/u;
const CONTROL_TERM_PATTERN = /(승인|검토|점검|확인|대장|교육|보고|정산|검수|회수|권한|백업|파기|집행|심사|평가|모니터링|재고|기록|문서|유지관리)$/u;
const DOMAIN_TERM_PATTERN = /(공직기강|내부통제|복무관리|공사|용역|안전|지출|인건비|자회사|일상감사|감찰|청렴|민원|교육|연구|보조금)/u;
const BASIS_TERM_PATTERN = /(법|법률|시행령|시행규칙|규정|지침|기준|가이드라인|매뉴얼)$/u;

const WIKI_DIRS = {
  concept: "개념",
  domain: "업무영역",
  pattern: "지적패턴",
  control: "통제항목",
  basis: "근거",
  disposition: "처분유형",
  audit_type: "감사유형",
  institution_issue: "기관반복이슈",
  trend: "연도트렌드",
  query_entry: "질문형검색",
} as const satisfies Record<WikiNodeType, string>;

const SEED_DEFINITIONS: readonly SeedDefinition[] = [
  { type: "domain", title: "계약", aliases: ["계약업무"], searchTerms: ["계약", "수의계약", "입찰", "용역", "하도급", "발주", "준공"] },
  { type: "domain", title: "예산 회계", aliases: ["회계", "예산"], searchTerms: ["법인카드", "업무추진비", "여비", "정산", "회계처리", "지출"] },
  { type: "domain", title: "인사 복무", aliases: ["인사", "복무"], searchTerms: ["채용", "승진", "근태", "징계", "겸직", "휴직"] },
  { type: "domain", title: "IT 정보화", aliases: ["IT", "전산", "정보화"], searchTerms: ["정보시스템", "정보보안", "개인정보", "전산", "데이터", "AI"] },
  { type: "domain", title: "안전 시설", aliases: ["안전", "시설"], searchTerms: ["안전관리", "시설", "공사", "재난", "위험", "점검"] },
  { type: "domain", title: "자산 물품", aliases: ["자산", "물품"], searchTerms: ["재물조사", "비품", "차량", "인장관리", "장비", "처분"] },
  { type: "concept", title: "인장관리", aliases: ["직인", "관인", "인감", "인장", "날인"], searchTerms: ["인장관리", "직인", "관인", "인감", "인장", "날인", "대장"] },
  { type: "concept", title: "법인카드", aliases: ["업무추진비", "카드사용", "사적사용", "증빙"], searchTerms: ["법인카드", "업무추진비", "카드", "사적사용", "증빙", "정산"] },
  { type: "concept", title: "수의계약", aliases: ["1인견적", "견적서", "경쟁입찰", "계약상대자"], searchTerms: ["수의계약", "1인견적", "견적", "경쟁입찰", "계약상대자", "계약방법"] },
  { type: "concept", title: "개인정보 보호", aliases: ["개인정보", "개인정보파일", "개인정보보호"], searchTerms: ["개인정보", "개인정보보호", "개인정보파일", "암호화", "파기", "위탁", "접근권한"] },
  { type: "concept", title: "정보보안", aliases: ["보안", "사이버보안", "정보보호"], searchTerms: ["정보보안", "정보보호", "계정", "접근통제", "비인가", "보안성검토", "취약점"] },
  { type: "concept", title: "접근권한", aliases: ["계정권한", "권한관리", "접근통제"], searchTerms: ["접근권한", "계정", "권한", "접근통제", "비밀번호", "사용자"] },
  { type: "concept", title: "AI 시스템", aliases: ["인공지능", "생성형 AI", "AI"], searchTerms: ["AI", "인공지능", "생성형", "디지털트윈", "AI시스템", "알고리즘"] },
  { type: "concept", title: "정보시스템", aliases: ["시스템", "전산시스템"], searchTerms: ["정보시스템", "전산", "시스템", "유지보수", "장애", "성과측정"] },
  { type: "concept", title: "데이터 품질", aliases: ["데이터", "공공데이터", "데이터품질"], searchTerms: ["데이터", "공공데이터", "품질", "표준", "정합성", "데이터품질"] },
  { type: "concept", title: "위탁관리", aliases: ["위탁", "수탁자", "용역업체"], searchTerms: ["위탁", "수탁", "용역업체", "관리감독", "재위탁"] },
  { type: "concept", title: "백업 재해복구", aliases: ["백업", "재해복구", "업무연속성"], searchTerms: ["백업", "재해복구", "업무연속성", "소산", "복구", "장애"] },
  { type: "concept", title: "재물조사", aliases: ["물품조사", "자산조사"], searchTerms: ["재물조사", "물품", "자산", "비품", "재고", "관리대장"] },
  { type: "concept", title: "안전관리", aliases: ["안전점검", "현장관리"], searchTerms: ["안전관리", "안전점검", "위험성", "현장", "산업안전", "재난"] },
  { type: "pattern", title: "관리 미흡", aliases: ["관리소홀", "관리 불철저"], searchTerms: ["관리 미흡", "관리소홀", "관리 불철저", "미흡", "불철저"] },
  { type: "pattern", title: "절차 미준수", aliases: ["절차위반", "미준수"], searchTerms: ["절차 미준수", "미준수", "위반", "준수하지", "절차"] },
  { type: "pattern", title: "승인 누락", aliases: ["승인 미흡", "결재 누락"], searchTerms: ["승인", "결재", "누락", "미승인", "사전승인"] },
  { type: "pattern", title: "증빙 미흡", aliases: ["증빙누락", "증빙 불충분"], searchTerms: ["증빙", "증빙자료", "누락", "정산", "영수증"] },
  { type: "pattern", title: "권한 관리 미흡", aliases: ["계정관리 미흡", "접근권한 미흡"], searchTerms: ["권한", "계정", "접근권한", "접근통제", "권한관리"] },
  { type: "pattern", title: "기준 미수립", aliases: ["기준 부재", "규정 미비"], searchTerms: ["기준 미수립", "기준 부재", "규정 미비", "지침 미비", "마련 필요"] },
  { type: "pattern", title: "정기점검 미흡", aliases: ["점검 미흡", "점검 누락"], searchTerms: ["정기점검", "점검", "모니터링", "확인 미흡"] },
  { type: "pattern", title: "계약 부적정", aliases: ["계약업무 부적정"], searchTerms: ["계약", "부적정", "수의계약", "입찰", "하도급", "계약금액"] },
  { type: "control", title: "승인", aliases: ["결재", "사전승인"], searchTerms: ["승인", "결재", "승인권자", "사전승인"] },
  { type: "control", title: "검토", aliases: ["검토절차", "사전검토"], searchTerms: ["검토", "사전검토", "검토의견", "확인"] },
  { type: "control", title: "대장관리", aliases: ["관리대장", "대장"], searchTerms: ["대장", "관리대장", "등록대장", "기록부"] },
  { type: "control", title: "정기점검", aliases: ["점검", "모니터링"], searchTerms: ["정기점검", "점검", "모니터링", "점검표"] },
  { type: "control", title: "접근통제", aliases: ["접근권한"], searchTerms: ["접근통제", "접근권한", "권한관리", "권한", "계정", "비밀번호"] },
  { type: "control", title: "암호화", aliases: ["암호화조치"], searchTerms: ["암호화", "암호", "마스킹", "비식별"] },
  { type: "control", title: "백업", aliases: ["소산"], searchTerms: ["백업", "소산", "재해복구", "복구계획"] },
  { type: "control", title: "파기", aliases: ["삭제", "폐기"], searchTerms: ["파기", "삭제", "폐기", "보존기간"] },
  { type: "control", title: "위탁", aliases: ["수탁자관리", "위탁관리"], searchTerms: ["위탁", "수탁", "관리감독", "재위탁"] },
  { type: "control", title: "하도급", aliases: ["재하도급"], searchTerms: ["하도급", "재하도급", "하수급", "승인"] },
  { type: "basis", title: "개인정보 보호법", aliases: ["개인정보보호법"], searchTerms: ["개인정보 보호법", "개인정보보호법", "개인정보의 안전성 확보조치 기준"] },
  { type: "basis", title: "국가계약법", aliases: ["국가를 당사자로 하는 계약에 관한 법률"], searchTerms: ["국가계약법", "국가를 당사자로 하는 계약", "계약예규"] },
  { type: "basis", title: "전자정부법", aliases: ["전자정부"], searchTerms: ["전자정부법", "전자정부 성과관리", "정보시스템 구축"] },
  { type: "basis", title: "소프트웨어 진흥법", aliases: ["SW진흥법"], searchTerms: ["소프트웨어 진흥법", "SW사업", "소프트웨어사업"] },
  { type: "query_entry", title: "법인카드 사적사용", aliases: ["법인카드 부적정", "업무추진비 사적사용"], searchTerms: ["법인카드", "사적사용", "업무추진비", "증빙"] },
  { type: "query_entry", title: "개인정보 파기 미흡", aliases: ["개인정보 삭제 미흡"], searchTerms: ["개인정보", "파기", "삭제", "보존기간"] },
  { type: "query_entry", title: "정보보안 접근권한", aliases: ["계정권한 관리"], searchTerms: ["정보보안", "접근권한", "계정", "권한관리"] },
  { type: "query_entry", title: "수의계약 절차", aliases: ["1인견적 계약"], searchTerms: ["수의계약", "견적", "계약상대자", "입찰"] },
  { type: "query_entry", title: "인장관리 부적정", aliases: ["직인 관리"], searchTerms: ["인장관리", "직인", "관인", "날인"] },
  { type: "query_entry", title: "AI 시스템 보안가이드", aliases: ["AI 보안"], searchTerms: ["AI", "인공지능", "보안가이드", "정보보안"] },
];

const MANUAL_EXPANSION_DEFINITIONS: readonly SeedDefinition[] = [
  { type: "domain", title: "공직기강", aliases: ["감찰"], searchTerms: ["공직기강", "감찰", "명절", "연말연시", "취약시기", "청렴", "복무관리"] },
  { type: "domain", title: "내부통제", aliases: ["통제", "리스크관리"], searchTerms: ["내부통제", "자체점검", "모니터링", "리스크", "통제기능"] },
  { type: "domain", title: "공사 관리", aliases: ["공사감독", "시공관리"], searchTerms: ["공사", "시공", "감독", "준공", "설계변경", "현장대리인"] },
  { type: "domain", title: "용역 관리", aliases: ["용역계약", "과업관리"], searchTerms: ["용역", "과업지시", "검수", "준공검사", "용역업체"] },
  { type: "domain", title: "지출 정산", aliases: ["지출관리", "정산관리"], searchTerms: ["지출", "정산", "인건비", "수당", "여비", "지급", "회수"] },
  { type: "domain", title: "교육 훈련", aliases: ["교육관리", "훈련관리"], searchTerms: ["교육", "훈련", "교육비", "교육생", "인재개발"] },
  { type: "domain", title: "민원 고객", aliases: ["민원처리", "고객관리"], searchTerms: ["민원", "고객", "민원처리", "상담", "서비스"] },
  { type: "domain", title: "연구개발", aliases: ["R&D", "연구과제"], searchTerms: ["연구", "연구개발", "과제", "성과", "연구비"] },
  { type: "concept", title: "일상감사", aliases: ["사전심사", "사전감사"], searchTerms: ["일상감사", "사전검토", "사전심사", "검토의견"] },
  { type: "concept", title: "복무관리", aliases: ["근태관리", "복무점검"], searchTerms: ["복무", "근태", "휴가", "출장", "겸직", "근무상황"] },
  { type: "concept", title: "내부통제", aliases: ["통제활동", "통제기능"], searchTerms: ["내부통제", "통제", "자체점검", "리스크"] },
  { type: "pattern", title: "부당 집행", aliases: ["부당지출", "부적정 집행"], searchTerms: ["부당", "집행", "부당집행", "부적정", "지출"] },
  { type: "pattern", title: "회수 미흡", aliases: ["미회수", "회수 지연"], searchTerms: ["회수", "미회수", "회수 미흡", "회수 지연"] },
  { type: "pattern", title: "보고 미흡", aliases: ["보고 누락", "보고 지연"], searchTerms: ["보고", "보고누락", "보고 지연", "보고 미흡"] },
  { type: "pattern", title: "교육 미흡", aliases: ["교육 누락", "교육관리 미흡"], searchTerms: ["교육", "교육 미흡", "교육 누락", "훈련 미흡"] },
  { type: "control", title: "회수", aliases: ["환수"], searchTerms: ["회수", "환수", "미회수", "회수조치"] },
  { type: "control", title: "교육", aliases: ["훈련"], searchTerms: ["교육", "훈련", "교육이수", "교육관리"] },
  { type: "control", title: "보고", aliases: ["보고관리"], searchTerms: ["보고", "보고서", "보고기한", "보고절차"] },
  { type: "control", title: "검수", aliases: ["검수확인", "준공검사"], searchTerms: ["검수", "검수확인", "준공검사", "검사"] },
  { type: "control", title: "정산", aliases: ["정산확인"], searchTerms: ["정산", "정산확인", "정산서", "증빙"] },
  { type: "control", title: "집행", aliases: ["예산집행"], searchTerms: ["집행", "예산집행", "지출", "집행관리"] },
  { type: "control", title: "재고관리", aliases: ["재고", "재고실사"], searchTerms: ["재고", "재고관리", "재고실사", "수불"] },
  { type: "control", title: "성과평가", aliases: ["성과관리"], searchTerms: ["성과", "성과평가", "성과관리", "지표"] },
  { type: "basis", title: "임직원 행동강령", aliases: ["행동강령"], searchTerms: ["임직원 행동강령", "행동강령", "청탁금지", "이해충돌"] },
  { type: "basis", title: "회계규정", aliases: ["회계처리규정"], searchTerms: ["회계규정", "회계처리", "지출", "정산"] },
  { type: "basis", title: "여비규정", aliases: ["출장여비규정"], searchTerms: ["여비규정", "출장비", "여비", "정산"] },
  { type: "basis", title: "공공기관 운영법", aliases: ["공공기관의 운영에 관한 법률"], searchTerms: ["공공기관 운영법", "공공기관의 운영에 관한 법률", "공공기관"] },
];

export async function compileWikiFromIndex(index: SearchIndex): Promise<WikiIndex> {
  const wikiIndex = buildExpandedWikiIndex(index).wikiIndex;
  await writeWikiOutputs(wikiIndex, index);
  await writeJson(WIKI_INDEX_PATH, wikiIndex);
  return wikiIndex;
}

export async function expandWikiFromIndex(index: SearchIndex): Promise<WikiExpandResult> {
  const result = buildExpandedWikiIndex(index);
  await writeWikiOutputs(result.wikiIndex, index);
  await writeJson(WIKI_INDEX_PATH, result.wikiIndex);
  await writeJson(WIKI_EXPAND_REPORT_JSON_PATH, serializableWikiExpandResult(result));
  await writeText(WIKI_EXPAND_REPORT_MD_PATH, wikiExpandReportMarkdown(result));
  return result;
}

export function buildExpandedWikiIndex(
  index: SearchIndex,
  options: WikiExpandOptions = {
    minKeywordCount: DEFAULT_WIKI_EXPAND_MIN_KEYWORD_COUNT,
    maxGeneratedDefinitions: DEFAULT_WIKI_EXPAND_MAX_GENERATED_DEFINITIONS,
  },
): WikiExpandResult {
  const baseline = buildWikiIndex(index);
  const generatedDefinitions = buildExpansionDefinitions(index, baseline, options);
  const wikiIndex = buildWikiIndex(index, generatedDefinitions.map((item) => item.definition));
  return {
    generatedAt: new Date().toISOString(),
    baselineNodeCount: baseline.nodes.length,
    expandedNodeCount: wikiIndex.nodes.length,
    baselineSemanticMissing: semanticMissingCount(index, baseline),
    expandedSemanticMissing: semanticMissingCount(index, wikiIndex),
    generatedDefinitionCount: generatedDefinitions.length,
    generatedDefinitions,
    wikiIndex,
  };
}

export function buildWikiIndex(index: SearchIndex, extraDefinitions: readonly SeedDefinition[] = []): WikiIndex {
  const nodes = new Map<string, MutableWikiNode>();
  const edges = new Map<string, WikiEdge>();
  const searchableRecords = index.records.filter((record) => record.hasFileText !== false);
  const definitions = [...SEED_DEFINITIONS, ...extraDefinitions];

  for (const definition of definitions) {
    ensureNode(nodes, definition, true);
  }

  for (const record of searchableRecords) {
    const matchedIds = new Set<string>();
    const target = recordTarget(record);

    for (const definition of definitions) {
      if (definitionMatches(definition, target)) {
        const node = ensureNode(nodes, definition, true);
        addCase(node, record.id);
        matchedIds.add(node.id);
      }
    }

    for (const disposition of splitCompositeValue(record.disposition)) {
      const node = ensureNode(nodes, {
        type: "disposition",
        title: disposition,
        aliases: [],
        searchTerms: [disposition],
      }, false);
      addCase(node, record.id);
      matchedIds.add(node.id);
    }

    if (record.auditType) {
      const node = ensureNode(nodes, {
        type: "audit_type",
        title: record.auditType,
        aliases: [],
        searchTerms: [record.auditType],
      }, false);
      addCase(node, record.id);
      matchedIds.add(node.id);
    }

    for (const basisTitle of extractBasisTitles(target)) {
      const node = ensureNode(nodes, {
        type: "basis",
        title: basisTitle,
        aliases: [],
        searchTerms: [basisTitle],
      }, false);
      addCase(node, record.id);
      matchedIds.add(node.id);
    }

    for (const conceptId of [...matchedIds].filter((id) => nodes.get(id)?.type === "concept")) {
      const concept = nodes.get(conceptId);
      if (!concept) {
        continue;
      }
      if (record.institution) {
        const institutionIssue = ensureNode(nodes, {
          type: "institution_issue",
          title: `${record.institution} ${concept.title}`,
          aliases: [],
          searchTerms: [record.institution, concept.title],
        }, false);
        addCase(institutionIssue, record.id);
        matchedIds.add(institutionIssue.id);
        addEdge(edges, institutionIssue.id, concept.id, "appears_in");
      }
      if (record.year) {
        const trend = ensureNode(nodes, {
          type: "trend",
          title: `${record.year} ${concept.title}`,
          aliases: [],
          searchTerms: [record.year, concept.title],
        }, false);
        addCase(trend, record.id);
        matchedIds.add(trend.id);
        addEdge(edges, trend.id, concept.id, "appears_in");
      }
    }

    addRecordEdges(nodes, edges, matchedIds);
  }

  const filteredNodes = [...nodes.values()].filter(shouldKeepNode);
  const keptIds = new Set(filteredNodes.map((node) => node.id));
  const filteredEdges = [...edges.values()].filter((edge) => keptIds.has(edge.from) && keptIds.has(edge.to));
  const relatedIds = relatedIdsByNode(filteredEdges);

  return {
    generatedAt: index.generatedAt,
    nodes: filteredNodes
      .sort((a, b) => a.type.localeCompare(b.type) || b.evidenceCount - a.evidenceCount || a.title.localeCompare(b.title, "ko"))
      .map((node): WikiNode => ({
        id: node.id,
        type: node.type,
        title: node.title,
        aliases: filterMeaningfulSearchTerms([...node.aliases]).sort((a, b) => a.localeCompare(b, "ko")),
        searchTerms: filterMeaningfulSearchTerms([...node.searchTerms]).sort((a, b) => a.localeCompare(b, "ko")),
        relatedCaseIds: node.relatedCaseIds,
        relatedNodeIds: relatedIds.get(node.id) || [],
        wikiPath: node.wikiPath,
        evidenceCount: node.evidenceCount,
      })),
    edges: filteredEdges.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.type.localeCompare(b.type)),
  };
}

export async function readWikiIndex(): Promise<WikiIndex | null> {
  if (!(await pathExists(WIKI_INDEX_PATH))) {
    return null;
  }
  return readJson<WikiIndex>(WIKI_INDEX_PATH);
}

export async function wikiSearchContext(query: string, baseTokens: readonly string[]): Promise<WikiSearchContext> {
  const wikiIndex = await readWikiIndex();
  if (!wikiIndex) {
    return {
      expandedTokens: baseTokens,
      nodeHits: [],
      caseBoosts: new Map(),
      caseWikiHits: new Map(),
    };
  }

  const nodeHits = rankWikiNodes(wikiIndex, [query, ...baseTokens], 12);
  const expandedTokens = uniqueStrings([
    ...baseTokens,
    ...nodeHits.slice(0, 5).flatMap((hit) => {
      const node = wikiIndex.nodes.find((candidate) => candidate.id === hit.id);
      return node ? [node.title, ...node.aliases, ...node.searchTerms.slice(0, 8)] : [];
    }),
  ]).slice(0, 80);

  const caseBoosts = new Map<string, number>();
  const caseWikiHits = new Map<string, WikiSearchHit[]>();
  for (const hit of nodeHits) {
    const node = wikiIndex.nodes.find((candidate) => candidate.id === hit.id);
    if (!node) {
      continue;
    }
    const boost = Math.min(12, Math.max(4, hit.score));
    for (const caseId of node.relatedCaseIds) {
      caseBoosts.set(caseId, (caseBoosts.get(caseId) || 0) + boost);
      const hits = caseWikiHits.get(caseId) || [];
      if (hits.length < 5) {
        hits.push(hit);
      }
      caseWikiHits.set(caseId, hits);
    }
  }

  return {
    expandedTokens,
    nodeHits,
    caseBoosts,
    caseWikiHits,
  };
}

export function rankWikiNodes(index: WikiIndex, queryTerms: readonly string[], limit: number): readonly WikiSearchHit[] {
  const terms = uniqueStrings(queryTerms.flatMap(splitSearchText)).map(normalizeText).filter((term) => term.length > 0);
  if (terms.length === 0) {
    return [];
  }

  return index.nodes
    .map((node): WikiSearchHit => ({
      id: node.id,
      title: node.title,
      type: node.type,
      wikiPath: node.wikiPath,
      score: wikiNodeScore(node, terms),
    }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "ko"))
    .slice(0, limit);
}

export async function wikiQuery(query: string, limit: number): Promise<WikiQueryResult> {
  const wikiIndex = await readWikiIndex();
  if (!wikiIndex) {
    return {
      query,
      nodes: [],
      cases: [],
    };
  }

  const searchIndex = await readSearchIndex();
  const nodeHits = rankWikiNodes(wikiIndex, [query], 12);
  const recordsById = new Map(searchIndex.records.map((record) => [record.id, record]));
  const caseScores = new Map<string, { score: number; hits: WikiSearchHit[] }>();

  for (const hit of nodeHits) {
    const node = wikiIndex.nodes.find((candidate) => candidate.id === hit.id);
    if (!node) {
      continue;
    }
    for (const caseId of node.relatedCaseIds) {
      const current = caseScores.get(caseId) || { score: 0, hits: [] };
      current.score += Math.max(1, hit.score);
      if (current.hits.length < 5) {
        current.hits.push(hit);
      }
      caseScores.set(caseId, current);
    }
  }

  const cases = [...caseScores.entries()]
    .map(([caseId, value]): SearchResult | null => {
      const record = recordsById.get(caseId);
      if (!record || record.hasFileText === false) {
        return null;
      }
      return {
        record,
        score: value.score,
        matchedFields: ["Wiki"],
        snippets: [],
        relatedWiki: value.hits,
      };
    })
    .filter((result): result is SearchResult => result !== null)
    .sort((a, b) => b.score - a.score || a.record.title.localeCompare(b.record.title, "ko"))
    .slice(0, limit);

  return {
    query,
    nodes: nodeHits,
    cases,
  };
}

export function formatWikiQueryResult(result: WikiQueryResult): string {
  if (result.nodes.length === 0 && result.cases.length === 0) {
    return `# ${result.query}\n\n## 결론\n\n관련 Wiki 지식을 찾지 못했습니다.\n`;
  }

  return [
    `# ${result.query}`,
    "",
    "## 결론",
    "",
    `관련 Wiki ${result.nodes.length}개와 대표 감사사례 ${result.cases.length}건을 찾았습니다.`,
    "",
    "## 관련 Wiki",
    "",
    ...result.nodes.map((node) => `- ${wikiTypeLabel(node.type)} | ${node.title} | ${node.wikiPath} | 점수 ${node.score}`),
    "",
    "## 대표 감사사례",
    "",
    ...result.cases.map((item, index) => wikiQueryCaseLine(item, index + 1)),
    "",
  ].join("\n");
}

export function formatWikiExpandResult(result: WikiExpandResult): string {
  return [
    "Wiki 확장 완료",
    `- 확장 전 노드: ${result.baselineNodeCount}개`,
    `- 확장 후 노드: ${result.expandedNodeCount}개`,
    `- 확장 전 의미 연결 누락: ${result.baselineSemanticMissing}건`,
    `- 확장 후 의미 연결 누락: ${result.expandedSemanticMissing}건`,
    `- 생성/보강 정의: ${result.generatedDefinitionCount}개`,
    `- 리포트: ${WIKI_EXPAND_REPORT_MD_PATH}, ${WIKI_EXPAND_REPORT_JSON_PATH}`,
  ].join("\n");
}

export async function lintWiki(): Promise<WikiLintResult> {
  const checkedAt = new Date().toISOString();
  const issues: WikiLintIssue[] = [];
  const wikiIndex = await readWikiIndex();
  if (!wikiIndex) {
    return {
      checkedAt,
      issueCount: 1,
      issues: [{
        level: "error",
        message: "20_Meta/wiki-index.json 파일이 없습니다. npm run wiki:compile을 먼저 실행하세요.",
        filePath: WIKI_INDEX_PATH,
      }],
    };
  }

  for (const node of wikiIndex.nodes) {
    if (!(await pathExists(node.wikiPath))) {
      issues.push({ level: "error", message: "Wiki 문서 파일이 없습니다.", filePath: node.wikiPath });
    }
    if (node.evidenceCount === 0 && node.type !== "query_entry") {
      issues.push({ level: "warning", message: "연결 사례가 없는 Wiki 노드입니다.", filePath: node.wikiPath });
    }
  }

  const nodeIds = new Set(wikiIndex.nodes.map((node) => node.id));
  for (const edge of wikiIndex.edges) {
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) {
      issues.push({ level: "error", message: `깨진 Wiki 연결입니다: ${edge.from} -> ${edge.to}`, filePath: WIKI_INDEX_PATH });
    }
  }

  issues.push(...duplicateAliasIssues(wikiIndex));
  issues.push(...await highFrequencyKeywordIssues(wikiIndex));
  issues.push(...await sourceLinkIssues(wikiIndex));
  issues.push(...await missingTextCaseIssues(wikiIndex));

  return {
    checkedAt,
    issueCount: issues.length,
    issues,
  };
}

export function formatWikiLintResult(result: WikiLintResult): string {
  if (result.issues.length === 0) {
    return [`Wiki 점검 통과`, `- 점검 시각: ${result.checkedAt}`, `- 발견 이슈: 0개`].join("\n");
  }

  const lines = [`Wiki 점검 결과`, `- 점검 시각: ${result.checkedAt}`, `- 발견 이슈: ${result.issueCount}개`];
  for (const issue of result.issues.slice(0, 50)) {
    lines.push(`- ${issue.level.toUpperCase()} | ${issue.filePath} | ${issue.message}`);
  }
  if (result.issues.length > 50) {
    lines.push(`- 추가 이슈 ${result.issues.length - 50}개는 생략했습니다.`);
  }
  return lines.join("\n");
}

async function writeWikiOutputs(wikiIndex: WikiIndex, searchIndex: SearchIndex): Promise<void> {
  await cleanCompiledWikiDirectories();
  const recordsById = new Map(searchIndex.records.map((record) => [record.id, record]));

  for (const node of wikiIndex.nodes) {
    await writeText(node.wikiPath, buildWikiDocument(node, wikiIndex, recordsById));
  }

  await writeText(join(WIKI_DIR, "동의어사전.md"), buildSynonymDocument(wikiIndex));
  await writeText(join(WIKI_DIR, "색인.md"), buildWikiCatalog(wikiIndex));
}

async function cleanCompiledWikiDirectories(): Promise<void> {
  for (const dir of Object.values(WIKI_DIRS)) {
    await rm(join(WIKI_DIR, dir), { recursive: true, force: true });
  }
}

function buildWikiDocument(node: WikiNode, wikiIndex: WikiIndex, recordsById: ReadonlyMap<string, AuditRecord>): string {
  const relatedNodes = node.relatedNodeIds
    .map((id) => wikiIndex.nodes.find((candidate) => candidate.id === id))
    .filter((candidate): candidate is WikiNode => candidate !== undefined)
    .slice(0, 12);
  const cases = node.relatedCaseIds
    .map((id) => recordsById.get(id))
    .filter((record): record is AuditRecord => record !== undefined)
    .slice(0, REPRESENTATIVE_CASE_LIMIT);
  const patternLinks = relatedNodes.filter((item) => item.type === "pattern").map(wikiLink);
  const basisLinks = relatedNodes.filter((item) => item.type === "basis").map(wikiLink);

  return [
    "---",
    `type: ${node.type}`,
    `aliases: ${yamlArray(node.aliases)}`,
    `search_terms: ${yamlArray(node.searchTerms)}`,
    `related_cases: ${yamlArray(node.relatedCaseIds.slice(0, 20))}`,
    `related_nodes: ${yamlArray(node.relatedNodeIds.slice(0, 20))}`,
    `updated_at: ${wikiIndex.generatedAt.slice(0, 10)}`,
    "---",
    "",
    `# ${node.title}`,
    "",
    "## 결론",
    "",
    `${node.title} 관련 감사사례 ${node.evidenceCount}건을 연결한 검색 강화용 Wiki 문서입니다.`,
    "",
    "## 대표 검색어",
    "",
    listOrFallback(uniqueStrings([node.title, ...node.aliases, ...node.searchTerms]).slice(0, 20)),
    "",
    "## 관련 지적패턴",
    "",
    listOrFallback(patternLinks),
    "",
    "## 대표 감사사례",
    "",
    cases.length > 0 ? cases.map(caseLine).join("\n") : "- 연결된 대표 사례가 없습니다.",
    "",
    "## 관련 근거",
    "",
    listOrFallback(basisLinks),
    "",
    "## 같이 볼 문서",
    "",
    listOrFallback(relatedNodes.map(wikiLink).slice(0, 12)),
    "",
    "## 원문 근거",
    "",
    cases.length > 0 ? cases.map(evidenceLine).join("\n") : "- 원문 근거가 없습니다.",
    "",
  ].join("\n");
}

function buildSynonymDocument(wikiIndex: WikiIndex): string {
  const lines = [
    "# 동의어사전",
    "",
    "## 결론",
    "",
    "검색어 확장에 사용하는 Wiki 동의어 목록입니다.",
    "",
    "## 상세 설명",
    "",
  ];

  for (const node of wikiIndex.nodes.filter((item) => item.aliases.length > 0).sort((a, b) => a.title.localeCompare(b.title, "ko"))) {
    lines.push(`- ${node.title}: ${uniqueStrings([...node.aliases, ...node.searchTerms]).join(", ")}`);
  }
  lines.push("");
  return lines.join("\n");
}

function buildWikiCatalog(wikiIndex: WikiIndex): string {
  const lines = [
    "# Wiki 색인",
    "",
    "## 결론",
    "",
    `총 ${wikiIndex.nodes.length}개 Wiki 노드와 ${wikiIndex.edges.length}개 연결이 있습니다.`,
    "",
    "## 상세 설명",
    "",
  ];

  for (const type of Object.keys(WIKI_DIRS) as WikiNodeType[]) {
    const nodes = wikiIndex.nodes.filter((node) => node.type === type);
    if (nodes.length === 0) {
      continue;
    }
    lines.push(`### ${wikiTypeLabel(type)}`, "");
    for (const node of nodes.slice(0, 100)) {
      lines.push(`- ${wikiLink(node)}: ${node.evidenceCount}건`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

function buildExpansionDefinitions(
  index: SearchIndex,
  baseline: WikiIndex,
  options: WikiExpandOptions,
): readonly GeneratedSeedDefinition[] {
  if (!Number.isFinite(options.minKeywordCount) || options.minKeywordCount <= 0) {
    throw new Error("Wiki 확장 최소 키워드 빈도는 양수여야 합니다.");
  }
  if (!Number.isFinite(options.maxGeneratedDefinitions) || options.maxGeneratedDefinitions <= 0) {
    throw new Error("Wiki 확장 최대 생성 개수는 양수여야 합니다.");
  }

  const existingTerms = wikiTerms(baseline);
  const metadataTerms = metadataTermSet(index.records);
  const semanticCovered = semanticCoveredCaseIds(baseline);
  const missingRecords = index.records.filter((record) => record.hasFileText !== false && !semanticCovered.has(record.id));
  const keywordCounts = keywordCountsFromRecords(missingRecords);
  const manualDefinitions = MANUAL_EXPANSION_DEFINITIONS
    .map((definition) => ({
      definition,
      evidenceCount: countMatchingRecords(index.records, definition),
    }))
    .filter((item) => item.evidenceCount > 0);

  const generatedFromKeywords = [...keywordCounts.entries()]
    .filter(([keyword, count]) => count >= options.minKeywordCount && isExpandableKeyword(keyword, existingTerms, metadataTerms))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"))
    .slice(0, options.maxGeneratedDefinitions)
    .map(([keyword, count]) => ({
      definition: seedDefinitionFromKeyword(keyword),
      evidenceCount: count,
    }));

  return mergeGeneratedDefinitions([...manualDefinitions, ...generatedFromKeywords])
    .slice(0, options.maxGeneratedDefinitions + manualDefinitions.length);
}

function mergeGeneratedDefinitions(items: readonly GeneratedSeedDefinition[]): readonly GeneratedSeedDefinition[] {
  const byId = new Map<string, GeneratedSeedDefinition>();
  for (const item of items) {
    const id = nodeId(item.definition.type, item.definition.title);
    const current = byId.get(id);
    if (!current) {
      byId.set(id, item);
      continue;
    }
    byId.set(id, {
      definition: {
        type: item.definition.type,
        title: item.definition.title,
        aliases: uniqueStrings([...current.definition.aliases, ...item.definition.aliases]),
        searchTerms: uniqueStrings([...current.definition.searchTerms, ...item.definition.searchTerms]),
      },
      evidenceCount: Math.max(current.evidenceCount, item.evidenceCount),
    });
  }
  return [...byId.values()].sort((a, b) => b.evidenceCount - a.evidenceCount || a.definition.title.localeCompare(b.definition.title, "ko"));
}

function keywordCountsFromRecords(records: readonly AuditRecord[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const record of records) {
    for (const keyword of record.keywords) {
      const term = keyword.trim();
      if (!term) {
        continue;
      }
      counts.set(term, (counts.get(term) || 0) + 1);
    }
  }
  return counts;
}

function isExpandableKeyword(keyword: string, existingTerms: ReadonlySet<string>, metadataTerms: ReadonlySet<string>): boolean {
  const normalized = normalizeText(keyword);
  if (normalized.length < 2) {
    return false;
  }
  if (!isMeaningfulSearchTerm(keyword) || existingTerms.has(normalized) || metadataTerms.has(normalized) || EXPAND_KEYWORD_STOP_WORDS.has(normalized)) {
    return false;
  }
  if (/^20\d{2}$/u.test(normalized) || /^\d/u.test(normalized)) {
    return false;
  }
  if (ORGANIZATION_FRAGMENT_PATTERN.test(keyword)) {
    return false;
  }
  return true;
}

function seedDefinitionFromKeyword(keyword: string): SeedDefinition {
  const type = inferExpansionType(keyword);
  return {
    type,
    title: keyword,
    aliases: expansionAliases(keyword, type),
    searchTerms: uniqueStrings([keyword, ...expansionSearchTerms(keyword, type)]),
  };
}

function inferExpansionType(keyword: string): WikiNodeType {
  if (BASIS_TERM_PATTERN.test(keyword)) {
    return "basis";
  }
  if (PATTERN_TERM_PATTERN.test(keyword)) {
    return "pattern";
  }
  if (CONTROL_TERM_PATTERN.test(keyword)) {
    return "control";
  }
  if (DOMAIN_TERM_PATTERN.test(keyword)) {
    return "domain";
  }
  return "concept";
}

function expansionAliases(keyword: string, type: WikiNodeType): readonly string[] {
  if (type === "pattern") {
    return [`${keyword} 사례`, `${keyword} 지적`];
  }
  if (type === "control") {
    return [`${keyword} 관리`, `${keyword} 확인`];
  }
  return [];
}

function expansionSearchTerms(keyword: string, type: WikiNodeType): readonly string[] {
  if (type === "pattern") {
    return [keyword, "미흡", "부적정", "지적"];
  }
  if (type === "control") {
    return [keyword, "관리", "확인", "점검"];
  }
  if (type === "domain") {
    return [keyword, "업무", "관리", "실태"];
  }
  return [keyword];
}

function metadataTermSet(records: readonly AuditRecord[]): ReadonlySet<string> {
  const terms = new Set<string>();
  for (const record of records) {
    for (const term of [
      record.institution,
      record.year,
      record.auditType,
      record.auditField,
      record.source,
      ...splitCompositeValue(record.disposition),
    ]) {
      const normalized = normalizeText(term);
      if (normalized) {
        terms.add(normalized);
      }
    }
  }
  return terms;
}

function wikiTerms(wikiIndex: WikiIndex): ReadonlySet<string> {
  return new Set(wikiIndex.nodes.flatMap((node) => filterMeaningfulSearchTerms([node.title, ...node.aliases, ...node.searchTerms])).map(normalizeText));
}

function semanticCoveredCaseIds(wikiIndex: WikiIndex): ReadonlySet<string> {
  return new Set(wikiIndex.nodes
    .filter((node) => SEMANTIC_COVERAGE_TYPES.has(node.type))
    .flatMap((node) => node.relatedCaseIds));
}

function semanticMissingCount(index: SearchIndex, wikiIndex: WikiIndex): number {
  const covered = semanticCoveredCaseIds(wikiIndex);
  return index.records.filter((record) => record.hasFileText !== false && !covered.has(record.id)).length;
}

function countMatchingRecords(records: readonly AuditRecord[], definition: SeedDefinition): number {
  return records.filter((record) => record.hasFileText !== false && definitionMatches(definition, recordTarget(record))).length;
}

function serializableWikiExpandResult(result: WikiExpandResult): object {
  return {
    generatedAt: result.generatedAt,
    baselineNodeCount: result.baselineNodeCount,
    expandedNodeCount: result.expandedNodeCount,
    baselineSemanticMissing: result.baselineSemanticMissing,
    expandedSemanticMissing: result.expandedSemanticMissing,
    generatedDefinitionCount: result.generatedDefinitionCount,
    generatedDefinitions: result.generatedDefinitions.map((item) => ({
      type: item.definition.type,
      title: item.definition.title,
      aliases: item.definition.aliases,
      searchTerms: item.definition.searchTerms,
      evidenceCount: item.evidenceCount,
    })),
  };
}

function wikiExpandReportMarkdown(result: WikiExpandResult): string {
  const byType = new Map<WikiNodeType, number>();
  for (const item of result.generatedDefinitions) {
    byType.set(item.definition.type, (byType.get(item.definition.type) || 0) + 1);
  }
  const typeLines = [...byType.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([type, count]) => `- ${wikiTypeLabel(type)}: ${count}개`)
    .join("\n");
  const definitionLines = result.generatedDefinitions
    .slice(0, 100)
    .map((item) => `- ${wikiTypeLabel(item.definition.type)} | ${item.definition.title} | ${item.evidenceCount}건 | ${item.definition.searchTerms.join(", ")}`)
    .join("\n");

  return `# Wiki 확장 리포트

## 결론

- 생성시각: ${result.generatedAt}
- 확장 전 노드: ${result.baselineNodeCount}개
- 확장 후 노드: ${result.expandedNodeCount}개
- 확장 전 의미 연결 누락: ${result.baselineSemanticMissing}건
- 확장 후 의미 연결 누락: ${result.expandedSemanticMissing}건
- 생성/보강 정의: ${result.generatedDefinitionCount}개

## 코드

\`\`\`bash
npm run wiki:expand
npm run quality:keywords
\`\`\`

## 상세 설명

### 유형별 생성 정의

${typeLines || "- 없음"}

### 주요 생성 정의

${definitionLines || "- 없음"}
`;
}

function ensureNode(nodes: Map<string, MutableWikiNode>, definition: SeedDefinition, seeded: boolean): MutableWikiNode {
  const id = nodeId(definition.type, definition.title);
  const existing = nodes.get(id);
  if (existing) {
    for (const alias of definition.aliases) {
      existing.aliases.add(alias);
    }
    for (const term of definition.searchTerms) {
      existing.searchTerms.add(term);
    }
    existing.seeded = existing.seeded || seeded;
    return existing;
  }

  const node: MutableWikiNode = {
    id,
    type: definition.type,
    title: definition.title,
    aliases: new Set(definition.aliases.filter((item) => item.length > 0)),
    searchTerms: new Set(definition.searchTerms.filter((item) => item.length > 0)),
    relatedCaseIds: [],
    relatedCaseSet: new Set(),
    wikiPath: join(WIKI_DIR, WIKI_DIRS[definition.type], `${safeFileName(definition.title)}.md`),
    evidenceCount: 0,
    seeded,
  };
  nodes.set(id, node);
  return node;
}

function addCase(node: MutableWikiNode, caseId: string): void {
  node.evidenceCount += 1;
  if (node.relatedCaseSet.has(caseId) || node.relatedCaseIds.length >= RELATED_CASE_LIMIT) {
    return;
  }
  node.relatedCaseSet.add(caseId);
  node.relatedCaseIds.push(caseId);
}

function addRecordEdges(nodes: ReadonlyMap<string, MutableWikiNode>, edges: Map<string, WikiEdge>, matchedIds: ReadonlySet<string>): void {
  const matched = [...matchedIds].map((id) => nodes.get(id)).filter((node): node is MutableWikiNode => node !== undefined);
  const concepts = matched.filter((node) => node.type === "concept");
  const domains = matched.filter((node) => node.type === "domain");
  const patterns = matched.filter((node) => node.type === "pattern");
  const controls = matched.filter((node) => node.type === "control");
  const bases = matched.filter((node) => node.type === "basis");
  const queries = matched.filter((node) => node.type === "query_entry");

  for (const concept of concepts) {
    for (const domain of domains) {
      addEdge(edges, concept.id, domain.id, "related_to");
    }
    for (const pattern of patterns) {
      addEdge(edges, concept.id, pattern.id, "has_pattern");
    }
    for (const control of controls) {
      addEdge(edges, concept.id, control.id, "has_control");
    }
    for (const basis of bases) {
      addEdge(edges, concept.id, basis.id, "uses_basis");
    }
    for (const query of queries) {
      addEdge(edges, query.id, concept.id, "same_intent");
    }
  }
}

function addEdge(edges: Map<string, WikiEdge>, from: string, to: string, type: WikiEdgeType): void {
  if (from === to) {
    return;
  }
  const key = `${from}|${type}|${to}`;
  if (!edges.has(key)) {
    edges.set(key, { from, to, type });
  }
}

function shouldKeepNode(node: MutableWikiNode): boolean {
  if (node.seeded) {
    return node.evidenceCount > 0 || node.type === "query_entry";
  }
  if (node.type === "disposition" || node.type === "audit_type") {
    return node.evidenceCount > 0;
  }
  if (node.type === "basis") {
    return node.evidenceCount >= 10;
  }
  return node.evidenceCount >= 3;
}

function relatedIdsByNode(edges: readonly WikiEdge[]): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const edge of edges) {
    result.set(edge.from, uniqueStrings([...(result.get(edge.from) || []), edge.to]));
    result.set(edge.to, uniqueStrings([...(result.get(edge.to) || []), edge.from]));
  }
  return result;
}

function definitionMatches(definition: SeedDefinition, target: string): boolean {
  const directTerms = [definition.title, ...definition.aliases]
    .map(normalizeText)
    .filter((term) => term.length > 0);
  if (directTerms.some((term) => target.includes(term))) {
    return true;
  }

  const matchedSearchTerms = definition.searchTerms
    .map(normalizeText)
    .filter((term) => term.length > 0 && target.includes(term));
  if (definition.type === "pattern" || definition.type === "control" || definition.type === "basis") {
    return matchedSearchTerms.length > 0;
  }
  return matchedSearchTerms.length >= 2;
}

function extractBasisTitles(target: string): readonly string[] {
  const basisPattern = /([가-힣A-Za-z0-9·ㆍ\-\s]{2,50}(?:법|법률|시행령|시행규칙|규정|지침|기준|절차서|가이드라인|매뉴얼))/g;
  const matches = target.match(basisPattern) || [];
  return uniqueStrings(matches.map(cleanBasisTitle).filter(isUsefulBasisTitle)).slice(0, 8);
}

function cleanBasisTitle(value: string): string {
  const normalized = value
    .replace(/\s+/g, " ")
    .replace(/\b(?:hwp|hwpx|pdf)\b/giu, " ")
    .replace(/^(관련|및|등|따른|대한|위한)\s+/u, "")
    .trim();
  const tokens = normalized
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
    .filter((token) => !/^\d{4}년$/u.test(token))
    .filter((token) => !["공개문", "공개용", "공시용", "종합감사", "특정감사", "복무감사"].includes(token));
  const suffixIndex = tokens.findLastIndex((token) => /(법|법률|시행령|시행규칙|규정|지침|기준|절차서|가이드라인|매뉴얼)$/u.test(token));
  if (suffixIndex < 0) {
    return "";
  }
  return tokens.slice(Math.max(0, suffixIndex - 2), suffixIndex + 1).join(" ").slice(0, 60);
}

function isUsefulBasisTitle(value: string): boolean {
  if (value.length < 3) {
    return false;
  }
  if (/\s법$/u.test(value)) {
    return false;
  }
  if (/^(및|등|위한|관련)\s/u.test(value)) {
    return false;
  }
  if (/\d{4}/u.test(value)) {
    return false;
  }
  if (/(통보|주의|현지시정|개선요구|권고|경고|징계|회수|감액|성과감사|종합감사|특정감사|복무감사)/u.test(value)) {
    return false;
  }
  if (/(한국|한전|강원랜드|에스알|감사원)/u.test(value)) {
    return false;
  }
  return true;
}

function splitCompositeValue(value: string): readonly string[] {
  return uniqueStrings(value
    .split(/[ㆍ·,/]|\s+및\s+|\s+또는\s+/u)
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item !== "-"));
}

function recordTarget(record: AuditRecord): string {
  return normalizeText([
    record.title,
    record.institution,
    record.year,
    record.auditType,
    record.auditField,
    record.disposition,
    record.issueTitle,
    record.fileName,
    record.keywords.join(" "),
  ].join(" "));
}

function wikiNodeScore(node: WikiNode, normalizedTerms: readonly string[]): number {
  const title = normalizeText(node.title);
  const aliases = node.aliases.map(normalizeText);
  const searchTerms = node.searchTerms.map(normalizeText);
  let score = 0;

  for (const term of normalizedTerms) {
    if (title.includes(term) || term.includes(title)) {
      score += 10;
    }
    if (aliases.some((alias) => alias.includes(term) || term.includes(alias))) {
      score += 8;
    }
    if (searchTerms.some((searchTerm) => searchTerm.includes(term) || term.includes(searchTerm))) {
      score += 5;
    }
  }

  return score + wikiTypeSearchPriority(node.type) + Math.min(5, Math.floor(node.evidenceCount / 100));
}

function duplicateAliasIssues(wikiIndex: WikiIndex): readonly WikiLintIssue[] {
  const byAlias = new Map<string, string[]>();
  for (const node of wikiIndex.nodes) {
    for (const alias of node.aliases) {
      const key = normalizeText(alias);
      byAlias.set(key, [...(byAlias.get(key) || []), node.wikiPath]);
    }
  }

  return [...byAlias.entries()]
    .filter(([, paths]) => paths.length > 1)
    .slice(0, 20)
    .map(([alias, paths]) => ({
      level: "warning" as const,
      message: `동일 동의어가 여러 문서에 연결됩니다: ${alias} (${paths.length}개)`,
      filePath: paths[0] || WIKI_INDEX_PATH,
    }));
}

async function highFrequencyKeywordIssues(wikiIndex: WikiIndex): Promise<readonly WikiLintIssue[]> {
  const searchIndex = await readSearchIndex();
  const wikiTerms = new Set(wikiIndex.nodes.flatMap((node) => [node.title, ...node.aliases, ...node.searchTerms]).map(normalizeText));
  const counts = new Map<string, number>();
  for (const record of searchIndex.records.filter((item) => item.hasFileText !== false)) {
    for (const keyword of record.keywords) {
      const key = normalizeText(keyword);
      if (key.length < 2 || !isMeaningfulSearchTerm(keyword)) {
        continue;
      }
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }

  return [...counts.entries()]
    .filter(([keyword, count]) => count >= 2000 && !wikiTerms.has(keyword) && !LINT_KEYWORD_STOP_WORDS.has(keyword) && !/^\d{4}년$/u.test(keyword))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([keyword, count]) => ({
      level: "warning" as const,
      message: `고빈도 키워드가 Wiki 노드에 없습니다: ${keyword} (${count}건)`,
      filePath: WIKI_INDEX_PATH,
    }));
}

async function sourceLinkIssues(wikiIndex: WikiIndex): Promise<readonly WikiLintIssue[]> {
  const searchIndex = await readSearchIndex();
  const linkedCaseIds = new Set(wikiIndex.nodes.flatMap((node) => node.relatedCaseIds));
  return searchIndex.records
    .filter((record) => linkedCaseIds.has(record.id))
    .filter((record) => record.sourceUrl.includes("/api/"))
    .slice(0, 10)
    .map((record) => ({
      level: "warning" as const,
      message: `사람용 원출처 링크가 아닐 수 있습니다: ${record.sourceUrl}`,
      filePath: record.markdownPath,
    }));
}

async function missingTextCaseIssues(wikiIndex: WikiIndex): Promise<readonly WikiLintIssue[]> {
  const searchIndex = await readSearchIndex();
  const missingCaseIds = new Set(searchIndex.records.filter((record) => record.hasFileText === false).map((record) => record.id));
  return wikiIndex.nodes
    .filter((node) => node.relatedCaseIds.some((caseId) => missingCaseIds.has(caseId)))
    .slice(0, 10)
    .map((node) => ({
      level: "error" as const,
      message: "텍스트 추출 실패 건이 Wiki 색인에 연결되어 있습니다.",
      filePath: node.wikiPath,
    }));
}

function wikiQueryCaseLine(item: SearchResult, sequence: number): string {
  const record = item.record;
  return [
    `${sequence}. ${record.issueTitle || record.title}`,
    `   - 기관/연도: ${record.institution || "-"} / ${record.year || "-"}`,
    `   - 처분: ${record.disposition || "-"}`,
    `   - 관련 Wiki: ${item.relatedWiki.map((hit) => hit.wikiPath).join(", ") || "-"}`,
    `   - 원출처 링크: ${record.sourceUrl || "-"}`,
    `   - 원본 Markdown 경로: ${record.markdownPath}`,
  ].join("\n");
}

function caseLine(record: AuditRecord): string {
  return `- ${record.year || "-"} | ${record.institution || "-"} | ${record.disposition || "-"} | ${record.issueTitle || record.title} | ${record.sourceUrl || "-"} | \`${record.markdownPath}\``;
}

function evidenceLine(record: AuditRecord): string {
  return `- ${record.institution || "-"} ${record.year || "-"}: ${record.issueTitle || record.title} (\`${record.markdownPath}\`)`;
}

function wikiLink(node: WikiNode): string {
  return `[${node.title}](${node.wikiPath})`;
}

function wikiTypeLabel(type: WikiNodeType): string {
  return WIKI_DIRS[type];
}

function wikiTypeSearchPriority(type: WikiNodeType): number {
  switch (type) {
    case "query_entry":
      return 8;
    case "concept":
      return 7;
    case "control":
    case "pattern":
    case "basis":
      return 5;
    case "domain":
      return 3;
    case "disposition":
    case "audit_type":
      return 1;
    case "institution_issue":
      return -4;
    case "trend":
      return -5;
  }
}

function listOrFallback(items: readonly string[]): string {
  return items.length > 0 ? items.map((item) => `- ${item}`).join("\n") : "- 해당 항목이 없습니다.";
}

function yamlArray(values: readonly string[]): string {
  return `[${values.map((value) => `"${value.replace(/"/g, '\\"')}"`).join(", ")}]`;
}

function nodeId(type: WikiNodeType, title: string): string {
  return `${type}:${safeFileName(title)}`;
}

function safeFileName(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[/:*?"<>|\\]/g, "_")
    .replace(/\s+/g, "_")
    .slice(0, 120) || "미상";
}

function splitSearchText(value: string): readonly string[] {
  return value
    .replace(/[()[\]{}"'`~!@#$%^&*=+|\\:;,.<>/?·ㆍ]/g, " ")
    .split(/\s+|_/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function normalizeText(value: string): string {
  return value.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
}

function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const normalized = value.normalize("NFC").trim();
    const key = normalizeText(normalized);
    if (!normalized || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(normalized);
  }
  return result;
}
