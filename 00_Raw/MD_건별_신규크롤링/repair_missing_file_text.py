from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
import tempfile
import time
import unicodedata
from contextlib import redirect_stderr
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(line_buffering=True)


SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent

LOCAL_DEPS = ROOT_DIR / ".deps" / "python"
HELPER_DIR = ROOT_DIR / "audit_helpers"

for path in (ROOT_DIR, LOCAL_DEPS, HELPER_DIR):
    if path.exists() and str(path) not in sys.path:
        sys.path.insert(0, str(path))

import audit_case_md_pipeline as pipeline
import audit_text_extractor as text_extractor
import pap_audit_crawler as pap


TEXT_MISSING = pipeline.TEXT_MISSING
DEFAULT_OUTPUT_DIR = SCRIPT_DIR
DEFAULT_MOEUM_DIR = ROOT_DIR / "MD_모음"


def clean(value: Any) -> str:
    if value is None:
        return ""
    return str(value).replace("\r\n", "\n").replace("\r", "\n").strip()


def normalized_name(value: str) -> str:
    return unicodedata.normalize("NFC", clean(value))


def parse_frontmatter(markdown: str) -> dict[str, Any]:
    if not markdown.startswith("---\n"):
        return {}

    end = markdown.find("\n---", 4)
    if end < 0:
        return {}

    fields: dict[str, Any] = {}
    for line in markdown[4:end].splitlines():
        if ":" not in line:
            continue
        key, raw_value = line.split(":", 1)
        key = key.strip()
        value = raw_value.strip()
        try:
            fields[key] = json.loads(value)
        except json.JSONDecodeError:
            fields[key] = value.strip('"')
    return fields


def selected_institution_dirs(output_dir: Path, institutions: str) -> list[Path]:
    dirs = [path for path in output_dir.iterdir() if path.is_dir() and path.name != "감사원"]
    if institutions.strip().lower() == "all":
        return sorted(dirs, key=lambda path: path.name)

    wanted = {normalized_name(item) for item in institutions.split(",") if item.strip()}
    return sorted((path for path in dirs if normalized_name(path.name) in wanted), key=lambda path: path.name)


def markdown_files(inst_dir: Path) -> list[Path]:
    return sorted(path for path in inst_dir.glob("*.md") if path.name != "INDEX.md")


def is_incomplete_attachment(fields: dict[str, Any]) -> bool:
    local_file = clean(fields.get("local_file"))
    file_id = clean(fields.get("file_id"))
    file_sn = clean(fields.get("file_sn"))
    file_name = clean(fields.get("file_name"))
    return not (local_file or (file_id and file_sn and file_name))


def content_suffix(content_type: str) -> str:
    lowered = content_type.lower()
    if "pdf" in lowered:
        return ".pdf"
    if "hwp" in lowered:
        return ".hwp"
    return ""


def download_attachment(session: Any, fields: dict[str, Any], temp_dir: Path, *, timeout_seconds: int) -> Path:
    file_id = clean(fields.get("file_id"))
    file_sn = clean(fields.get("file_sn"))
    file_name = clean(fields.get("file_name"))
    suffix = Path(file_name).suffix.lower()
    payload_sn: int | str
    try:
        payload_sn = int(file_sn)
    except ValueError:
        payload_sn = file_sn

    response = session.post(
        urljoin(pap.BASE_URL, pap.DOWNLOAD_API_PATH),
        json={"fileId": file_id, "fileSn": payload_sn},
        timeout=timeout_seconds,
    )
    response.raise_for_status()

    if not suffix:
        suffix = content_suffix(response.headers.get("content-type", ""))

    out_path = temp_dir / f"{pipeline.safe_name(file_id, 'file', 120)}_{pipeline.safe_name(file_sn, '1', 20)}{suffix}"
    out_path.write_bytes(response.content)
    return out_path


def replace_missing_block(markdown: str, extracted_text: str) -> tuple[str, bool]:
    text = extracted_text.replace("```", "`` `").strip()
    pattern = re.compile(r"(## 파일 전문\s*\n\s*```text\n)(.*?)(\n```\s*)", re.DOTALL)

    def replacement(match: re.Match[str]) -> str:
        return f"{match.group(1)}{text}{match.group(3)}"

    updated, count = pattern.subn(replacement, markdown, count=1)
    if count:
        return updated, True

    if TEXT_MISSING in markdown:
        return markdown.replace(TEXT_MISSING, text, 1), True

    return markdown, False


def upsert_frontmatter_fields(markdown: str, fields: dict[str, Any]) -> str:
    if not markdown.startswith("---\n"):
        return markdown

    end = markdown.find("\n---", 4)
    if end < 0:
        return markdown

    existing_lines = markdown[4:end].splitlines()
    used: set[str] = set()
    updated_lines: list[str] = []
    for line in existing_lines:
        if ":" not in line:
            updated_lines.append(line)
            continue
        key, _value = line.split(":", 1)
        key = key.strip()
        if key in fields:
            updated_lines.append(f"{key}: {json.dumps(fields[key], ensure_ascii=False)}")
            used.add(key)
        else:
            updated_lines.append(line)

    for key, value in fields.items():
        if key not in used:
            updated_lines.append(f"{key}: {json.dumps(value, ensure_ascii=False)}")

    return "---\n" + "\n".join(updated_lines) + markdown[end:]


def combined_md_path(moeum_dir: Path, institution: str) -> Path | None:
    candidates = sorted(moeum_dir.glob(f"{institution}_통합_감사사례지식.md"))
    if candidates:
        return candidates[0]

    for path in sorted(moeum_dir.glob("*_통합_감사사례지식.md")):
        if path.name.startswith(institution):
            return path
    return None


def repair_institution(
    inst_dir: Path,
    *,
    session: Any,
    delete_incomplete: bool,
    temp_root: Path,
    timeout_seconds: int,
    download_timeout_seconds: int,
    sleep_seconds: float,
    progress_interval: int,
) -> Counter[str]:
    counts: Counter[str] = Counter()
    with tempfile.TemporaryDirectory(prefix=f"{inst_dir.name}_", dir=temp_root) as temp_name:
        temp_dir = Path(temp_name)
        for md_path in markdown_files(inst_dir):
            markdown = md_path.read_text(encoding="utf-8", errors="ignore")
            if TEXT_MISSING not in markdown:
                continue

            counts["missing_before"] += 1
            if progress_interval and counts["missing_before"] % progress_interval == 0:
                print(
                    f"[progress] {inst_dir.name} missing={counts['missing_before']} "
                    f"repaired={counts.get('repaired', 0)} empty={counts.get('still_empty', 0)} "
                    f"error={counts.get('download_or_extract_error', 0)}"
                )
            fields = parse_frontmatter(markdown)
            if is_incomplete_attachment(fields):
                counts["incomplete_attachment"] += 1
                if delete_incomplete:
                    md_path.unlink()
                    counts["deleted_incomplete"] += 1
                continue

            file_id = clean(fields.get("file_id"))
            file_sn = clean(fields.get("file_sn"))
            if not (file_id and file_sn):
                counts["no_download_key"] += 1
                continue

            downloaded_path: Path | None = None
            try:
                downloaded_path = download_attachment(
                    session,
                    fields,
                    temp_dir,
                    timeout_seconds=download_timeout_seconds,
                )
                with (Path(tempfile.gettempdir()) / "audit_extract_stderr.log").open("a", encoding="utf-8") as stderr_log:
                    with redirect_stderr(stderr_log):
                        result = text_extractor.extract_text_result(
                            downloaded_path,
                            timeout_seconds=timeout_seconds,
                        )
                extracted = result.text
                if not extracted:
                    counts["still_empty"] += 1
                    continue

                updated, replaced = replace_missing_block(markdown, extracted)
                if not replaced:
                    counts["replace_failed"] += 1
                    continue
                updated = upsert_frontmatter_fields(
                    updated,
                    {
                        "text_extraction_status": result.status,
                        "text_extraction_method": result.method,
                        "text_length": len(extracted),
                    },
                )

                md_path.write_text(updated, encoding="utf-8")
                counts["repaired"] += 1
                counts[result.method or "unknown_method"] += 1
            except Exception as exc:
                counts["download_or_extract_error"] += 1
                print(f"[error] {inst_dir.name} {md_path.name}: {exc}")
            finally:
                if downloaded_path and downloaded_path.exists():
                    downloaded_path.unlink()
                if sleep_seconds:
                    time.sleep(sleep_seconds)

    return counts


def summarize_output(output_dir: Path, moeum_dir: Path, inst_dirs: list[Path]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for inst_dir in inst_dirs:
        files = markdown_files(inst_dir)
        missing_after = 0
        for md_path in files:
            if TEXT_MISSING in md_path.read_text(encoding="utf-8", errors="ignore"):
                missing_after += 1

        combined = combined_md_path(moeum_dir, inst_dir.name)
        combined_missing = ""
        if combined and combined.exists():
            combined_missing = str(combined.read_text(encoding="utf-8", errors="ignore").count(TEXT_MISSING))

        rows.append(
            {
                "institution": inst_dir.name,
                "file_md_count": len(files),
                "file_md_missing": missing_after,
                "combined_md": str(combined.relative_to(ROOT_DIR)) if combined else "",
                "combined_md_missing": combined_missing,
            }
        )
    return rows


def write_report(report_path: Path, rows: list[dict[str, Any]], repair_stats: dict[str, Counter[str]]) -> None:
    lines = [
        "# 건별 MD 텍스트 추출 보수 결과",
        "",
        f"- 생성시각: {dt.datetime.now().isoformat(timespec='seconds')}",
        "",
        "| 기관 | 건별 MD | 잔여 추출 실패 | 통합 MD | 통합 MD 추출 실패 | 보수 | 불완전 첨부 제외 | 오류/빈 결과 |",
        "| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |",
    ]
    for row in rows:
        stats = repair_stats.get(row["institution"], Counter())
        error_count = stats.get("still_empty", 0) + stats.get("download_or_extract_error", 0) + stats.get("replace_failed", 0)
        lines.append(
            "| {institution} | {file_md_count} | {file_md_missing} | {combined_md} | {combined_md_missing} | {repaired} | {deleted_incomplete} | {error_count} |".format(
                institution=row["institution"],
                file_md_count=row["file_md_count"],
                file_md_missing=row["file_md_missing"],
                combined_md=row["combined_md"] or "-",
                combined_md_missing=row["combined_md_missing"] or "-",
                repaired=stats.get("repaired", 0),
                deleted_incomplete=stats.get("deleted_incomplete", 0),
                error_count=error_count,
            )
        )
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "건별 MD의 텍스트 추출 실패 건만 재다운로드하여 보수합니다. "
            "'[텍스트 추출 결과 없음]' 상태의 MD는 지식베이스 검색에서 제외되므로, "
            "보수 후 npm run ingest를 다시 실행해야 검색 대상에 포함됩니다."
        )
    )
    parser.add_argument("--output-dir", default=str(DEFAULT_OUTPUT_DIR), help="건별 MD 출력 폴더")
    parser.add_argument("--moeum-dir", default=str(DEFAULT_MOEUM_DIR), help="통합 MD 폴더")
    parser.add_argument("--institutions", default="all", help="대상 기관명. 여러 기관은 쉼표로 구분, 기본값 all")
    parser.add_argument("--delete-incomplete", action="store_true", help="file_sn/file_name 없는 비첨부 MD를 삭제합니다")
    parser.add_argument("--timeout", type=int, default=45, help="파일 1개당 본문 추출 제한 초")
    parser.add_argument("--download-timeout", type=int, default=60, help="파일 1개당 다운로드 제한 초")
    parser.add_argument("--sleep", type=float, default=0.02, help="다운로드 간 대기 초")
    parser.add_argument("--progress-interval", type=int, default=25, help="기관별 진행 표시 간격")
    parser.add_argument("--report", default="", help="결과 보고서 경로")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    output_dir = Path(args.output_dir).expanduser()
    if not output_dir.is_absolute():
        output_dir = ROOT_DIR / output_dir
    moeum_dir = Path(args.moeum_dir).expanduser()
    if not moeum_dir.is_absolute():
        moeum_dir = ROOT_DIR / moeum_dir

    inst_dirs = selected_institution_dirs(output_dir, args.institutions)
    if not inst_dirs:
        raise SystemExit("대상 기관 폴더를 찾지 못했습니다.")

    session = pipeline.create_pap_session()
    repair_stats: dict[str, Counter[str]] = {}
    total = Counter()
    for inst_dir in inst_dirs:
        stats = repair_institution(
            inst_dir,
            session=session,
            delete_incomplete=args.delete_incomplete,
            temp_root=Path(tempfile.gettempdir()),
            timeout_seconds=args.timeout,
            download_timeout_seconds=args.download_timeout,
            sleep_seconds=args.sleep,
            progress_interval=args.progress_interval,
        )
        repair_stats[inst_dir.name] = stats
        total.update(stats)
        if stats.get("missing_before", 0):
            print(f"[repair] {inst_dir.name} {dict(stats)}")

    total_indexed, indexed_institutions = pipeline.rebuild_indexes_from_output_dir(output_dir)
    print(f"[index] files={total_indexed} institutions={indexed_institutions}")
    print(f"[repair-total] {dict(total)}")

    rows = summarize_output(output_dir, moeum_dir, inst_dirs)
    if args.report:
        report_path = Path(args.report).expanduser()
        if not report_path.is_absolute():
            report_path = ROOT_DIR / report_path
        write_report(report_path, rows, repair_stats)
        print(f"[report] {report_path}")

    remaining = [row for row in rows if row["file_md_missing"]]
    if remaining:
        print("[remaining]")
        for row in remaining:
            print(f"{row['institution']}: {row['file_md_missing']}")
    else:
        print("[remaining] 0")


if __name__ == "__main__":
    main()
