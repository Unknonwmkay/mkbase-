from __future__ import annotations

import argparse
import sys
import warnings
from pathlib import Path
from typing import Optional

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(line_buffering=True)


SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent

LOCAL_DEPS = ROOT_DIR / ".deps" / "python"
HELPER_DIR = ROOT_DIR / "audit_helpers"

for path in (ROOT_DIR, LOCAL_DEPS, HELPER_DIR):
    if path.exists() and str(path) not in sys.path:
        sys.path.insert(0, str(path))

warnings.filterwarnings("ignore", message="urllib3 v2 only supports OpenSSL")

import audit_case_md_pipeline as pipeline


DEFAULT_START_DATE = "20260101"
DEFAULT_END_DATE = "20260331"
DEFAULT_INSTITUTIONS = "한국지역난방공사"
DEFAULT_CRAWL_ROOT = ROOT_DIR / "crawl_runs_file_md"
DEFAULT_OUTPUT_DIR = SCRIPT_DIR
BAI_TARGET_NAMES = {"감사원", "감사원홈페이지", "bai", "boardofaudit"}


def resolve_path(value: str, base_dir: Path) -> Path:
    path = Path(value).expanduser()
    if not path.is_absolute():
        path = base_dir / path
    return path


def selected_institutions(value: str) -> list[str]:
    return pipeline.parse_institutions(value)


def is_bai_target(value: str) -> bool:
    normalized = value.strip().replace(" ", "").lower()
    return normalized in BAI_TARGET_NAMES


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "공공감사포털/감사원 자료를 새로 크롤링하고, 업로드 첨부파일 1개당 "
            "MD 파일 1개를 생성합니다. HWP/HWPX/PDF 본문 추출을 포함합니다. "
            "본문 추출 실패로 '[텍스트 추출 결과 없음]'만 남은 MD는 지식베이스 검색에서 제외됩니다."
        )
    )
    parser.add_argument(
        "--start",
        default=DEFAULT_START_DATE,
        help="조회 시작일(YYYYMMDD). 기본값: 20260101",
    )
    parser.add_argument(
        "--end",
        default=DEFAULT_END_DATE,
        help="조회 종료일(YYYYMMDD). 기본값: 20260331",
    )
    parser.add_argument(
        "--institutions",
        default=DEFAULT_INSTITUTIONS,
        help=(
            "대상 기관명. 여러 기관은 쉼표로 구분하고, 전체 공공감사포털 대상은 all. "
            "감사원 홈페이지 자료만 수집하려면 감사원을 입력합니다. "
            "기본값: 한국지역난방공사"
        ),
    )
    parser.add_argument(
        "--crawl-root",
        default=str(DEFAULT_CRAWL_ROOT),
        help=f"크롤링 실행/CSV 저장 폴더(첨부 원본은 기본 삭제). 기본값: {DEFAULT_CRAWL_ROOT}",
    )
    parser.add_argument(
        "--output-dir",
        default=str(DEFAULT_OUTPUT_DIR),
        help=f"건별 MD 출력 폴더. 기본값: {DEFAULT_OUTPUT_DIR}",
    )
    parser.add_argument("--page-size", type=int, default=100, help="목록 API 페이지 크기")
    parser.add_argument("--api-sleep", type=float, default=0.05, help="목록/상세 API 호출 간 대기 초")
    parser.add_argument("--download-sleep", type=float, default=0.02, help="첨부파일 다운로드 간 대기 초")
    parser.add_argument("--skip-download", action="store_true", help="첨부파일 다운로드를 건너뜁니다")
    parser.add_argument("--skip-text", action="store_true", help="첨부파일 본문 추출을 건너뜁니다")
    parser.add_argument(
        "--keep-files",
        action="store_true",
        help="원본 첨부파일을 삭제하지 않고 보관합니다. 기본값은 MD 생성 후 원본 첨부 삭제입니다.",
    )
    parser.add_argument(
        "--include-bai",
        action="store_true",
        help="감사원 홈페이지 자료도 함께 수집합니다. 기본값은 공공감사포털만 수집합니다.",
    )
    return parser.parse_args()


def crawl_pap_runs(args: argparse.Namespace, start: str, end: str, crawl_root: Path) -> list[tuple[str, list[dict], Path]]:
    runs: list[tuple[str, list[dict], Path]] = []
    for institution in selected_institutions(args.institutions):
        if is_bai_target(institution):
            continue
        try:
            records, run_dir = pipeline.crawl_pap_institution(
                institution,
                start,
                end,
                crawl_root,
                page_size=args.page_size,
                api_sleep=args.api_sleep,
                download_sleep=args.download_sleep,
                skip_download=args.skip_download,
            )
            pipeline.save_records_csv(
                records,
                run_dir / f"{pipeline.safe_name(institution)}_{start}_{end}_records.csv",
            )
            runs.append(("공공감사포털", records, run_dir))
        except Exception as exc:
            print(f"[PAP] {institution} failed: {exc}")
    return runs


def crawl_bai_run(args: argparse.Namespace, start: str, end: str, crawl_root: Path) -> Optional[tuple[str, list[dict], Path]]:
    try:
        records, run_dir = pipeline.crawl_bai(
            start,
            end,
            crawl_root,
            page_size=args.page_size,
            api_sleep=args.api_sleep,
            download_sleep=args.download_sleep,
            skip_download=args.skip_download,
        )
        pipeline.save_records_csv(records, run_dir / f"감사원_{start}_{end}_records.csv")
        return "감사원홈페이지", records, run_dir
    except Exception as exc:
        print(f"[BAI] failed: {exc}")
        return None


def main() -> None:
    args = parse_args()
    start = pipeline.pap.validate_yyyymmdd(args.start)
    end = pipeline.pap.validate_yyyymmdd(args.end)
    crawl_root = resolve_path(args.crawl_root, Path.cwd())
    output_dir = resolve_path(args.output_dir, Path.cwd())
    targets = selected_institutions(args.institutions)

    all_runs = crawl_pap_runs(args, start, end, crawl_root)
    should_crawl_bai = args.include_bai or any(is_bai_target(target) for target in targets)
    if should_crawl_bai:
        bai_run = crawl_bai_run(args, start, end, crawl_root)
        if bai_run:
            all_runs.append(bai_run)

    if not all_runs:
        raise SystemExit("생성할 자료가 없습니다. 기관명, 기간, 네트워크 상태를 확인하세요.")

    pipeline.generate_file_markdown(
        all_runs,
        output_dir,
        skip_text=args.skip_text,
        cleanup_files=not args.keep_files,
    )


if __name__ == "__main__":
    main()
