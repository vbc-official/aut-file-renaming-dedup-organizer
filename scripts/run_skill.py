#!/usr/bin/env python3
"""Python runner and input validator for aut-file-renaming-dedup-organizer."""

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Dict, List

SKILL_SPEC: Dict[str, Any] = json.loads(r"""{
  "id": "241",
  "slug": "aut-file-renaming-dedup-organizer",
  "title": "Safe Bulk File Renaming, Hash Deduplication, and Folder Archival",
  "description": "Performs collision-free bulk file renaming, SHA-256 content deduplication, and date/type folder archival with mandatory dry-run previews and undo manifests.",
  "category": "Workflow Automation & Scripting",
  "language": "en",
  "nd30Compliant": false,
  "inputsRequired": [
    {
      "field": "Target Directories & Exclusions",
      "detail": "Root directories to scan and glob patterns to exclude (`.git/`, `node_modules/`, `.DS_Store`, symlinks)."
    },
    {
      "field": "Naming & Folder Convention",
      "detail": "Target filename template (e.g., `YYYY-MM-DD_slug.ext`) and folder hierarchy (`YYYY/MM/` or by extension)."
    },
    {
      "field": "Duplicate Retention Policy",
      "detail": "Which copy to keep (shortest path, oldest mtime, or preferred root) and whether to quarantine or delete extras."
    },
    {
      "field": "Execution Mode",
      "detail": "`--dry-run` (default), `--apply`, and path for the undo/audit manifest."
    }
  ],
  "workflowSteps": [
    {
      "stepTitle": "Scan and Filter Candidate Files",
      "actions": [
        "Walk directories ignoring symlinks, hidden VCS folders, and zero-byte or system files unless explicitly included.",
        "Extract metadata needed for naming (file mtime, EXIF `DateTimeOriginal`, or filename date prefix)."
      ]
    },
    {
      "stepTitle": "Compute Size-Bucketed SHA-256 Hashes",
      "actions": [
        "Group files by exact byte size (`os.stat().st_size`); skip hashing unique-size files for O(1) fast path.",
        "Stream-hash candidate duplicates in 64 KB chunks with `hashlib.sha256` to identify true byte-identical duplicates."
      ]
    },
    {
      "stepTitle": "Plan Collision-Free Destinations",
      "actions": [
        "Sanitize target filenames (ASCII/slugify, collapse repeated underscores/hyphens, lowercase extension).",
        "Check both existing disk files and planned batch targets; append `_1`, `_2` suffix on name collisions so no file is ever overwritten."
      ]
    },
    {
      "stepTitle": "Preview Dry-Run and Write Undo Manifest",
      "actions": [
        "Print summary counts (`to_rename`, `to_move`, `duplicates_quarantined`, `collisions_resolved`) and sample mappings in `--dry-run`.",
        "Record every executed move in `rename-manifest-<timestamp>.jsonl` before/during execution."
      ]
    },
    {
      "stepTitle": "Execute Moves and Verify",
      "actions": [
        "Use `os.replace` / `shutil.move` only when `--apply` is passed, handling cross-device moves cleanly.",
        "Verify zero unexpected errors and provide a `--rollback <manifest>` command or script."
      ]
    }
  ],
  "rules": [
    "Two-stage dedup speed rule: only compute SHA-256 for files that share an identical `st_size` with at least one other file.",
    "Collision invariant: `len(set(planned_destinations)) == len(planned_destinations)` and no planned destination already exists (unless it is the same file).",
    "Case-insensitive FS guard: on Windows/macOS, renaming `File.txt` -> `file.txt` requires a two-step temp rename (`File.txt` -> `File.txt.tmp` -> `file.txt`).",
    "Symlink safety: never follow symlinks outside the target root during recursive deduplication."
  ],
  "pitfalls": [
    "Using `os.rename(a, b)` when `b` already exists, silently overwriting `b` on POSIX systems.",
    "Deduplicating by filename or MD5/first-4KB only, which causes false-positive deletions of different files with identical headers.",
    "Deleting duplicates immediately without a quarantine step or backup."
  ],
  "checklist": [
    "CLI utility defaulting to `--dry-run` with explicit `--apply` flag.",
    "Size-bucketed SHA-256 deduplication with quarantine staging folder.",
    "Collision detection + case-only rename handling.",
    "Reversible JSONL/CSV undo manifest generated on every apply run."
  ]
}""")


def build_template() -> Dict[str, str]:
    """Create starter JSON keyed by every required field."""
    return {item["field"]: "" for item in SKILL_SPEC["inputsRequired"]}


def validate_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validate input JSON against required fields."""
    missing: List[str] = []
    present: List[str] = []
    for item in SKILL_SPEC["inputsRequired"]:
        field = item["field"]
        val = payload.get(field)
        if val is None or (isinstance(val, str) and not val.strip()):
            missing.append(field)
        else:
            present.append(field)
    total = len(SKILL_SPEC["inputsRequired"])
    score = round((len(present) / total) * 100, 1) if total else 100.0
    return {
        "skill": SKILL_SPEC["slug"],
        "ready": len(missing) == 0,
        "readinessPercent": score,
        "presentFields": present,
        "missingFields": missing,
    }


def render_runbook(payload: Dict[str, Any]) -> str:
    """Render structured Markdown runbook from supplied inputs."""
    lines = [
        f"# Runbook: [{SKILL_SPEC['id']}] {SKILL_SPEC['title']}",
        f"- Category: {SKILL_SPEC['category']}",
        "",
        "## Provided Inputs",
    ]
    for item in SKILL_SPEC["inputsRequired"]:
        field = item["field"]
        lines.append(f"- **{field}**: {payload.get(field, '<missing>')}")
    lines.append("")
    lines.append("## Workflow Steps")
    for idx, step in enumerate(SKILL_SPEC["workflowSteps"], start=1):
        lines.append(f"{idx}. **{step['stepTitle']}**")
        for act in step["actions"]:
            lines.append(f"   - {act}")
    lines.append("")
    lines.append("## Checklist")
    for chk in SKILL_SPEC["checklist"]:
        lines.append(f"- [ ] {chk}")
    return "\n".join(lines)


def export_markdown_report(payload: Dict[str, Any], out_path: Path) -> None:
    """Write a complete Markdown audit and checklist report to disk."""
    validation = validate_payload(payload)
    sections = [
        render_runbook(payload),
        "",
        "## Readiness Assessment",
        f"- Ready: {validation['ready']}",
        f"- Readiness Score: {validation['readinessPercent']}%",
        f"- Missing Fields: {', '.join(validation['missingFields']) or 'None'}",
        "",
        "## Key Rules & Guardrails",
    ]
    for rule in SKILL_SPEC["rules"]:
        sections.append(f"- {rule}")
    sections.append("")
    sections.append("## Common Pitfalls")
    for pitfall in SKILL_SPEC["pitfalls"]:
        sections.append(f"- {pitfall}")
    out_path.write_text("\n".join(sections) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=f"Runner for {SKILL_SPEC['slug']}")
    parser.add_argument("--info", action="store_true")
    parser.add_argument("--checklist", action="store_true")
    parser.add_argument("--template", metavar="FILE")
    parser.add_argument("--validate", metavar="FILE")
    parser.add_argument("--runbook", metavar="FILE")
    args = parser.parse_args()

    if args.template:
        out_path = Path(args.template)
        out_path.write_text(json.dumps(build_template(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Wrote starter input template to {out_path}")
        return 0
    if args.validate:
        data = json.loads(Path(args.validate).read_text(encoding="utf-8"))
        report = validate_payload(data)
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0 if report["ready"] else 2
    if args.runbook:
        data = json.loads(Path(args.runbook).read_text(encoding="utf-8"))
        print(render_runbook(data))
        return 0
    if args.checklist:
        for idx, chk in enumerate(SKILL_SPEC["checklist"], start=1):
            print(f"{idx}. [ ] {chk}")
        return 0

    print(json.dumps({
        "id": SKILL_SPEC["id"],
        "slug": SKILL_SPEC["slug"],
        "title": SKILL_SPEC["title"],
        "category": SKILL_SPEC["category"],
        "requiredInputCount": len(SKILL_SPEC["inputsRequired"]),
        "workflowStepCount": len(SKILL_SPEC["workflowSteps"]),
    }, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
