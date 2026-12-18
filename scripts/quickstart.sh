#!/usr/bin/env bash
set -euo pipefail

SKILL_ID="241"
SKILL_SLUG="aut-file-renaming-dedup-organizer"
REPO_URL="https://github.com/vbc-official/aut-file-renaming-dedup-organizer.git"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

show_help() {
  cat <<EOF
Usage: bash scripts/quickstart.sh [--info | --inputs | --checklist | --template FILE | --validate FILE | --install DIR]
Skill: [${SKILL_ID}] ${SKILL_SLUG}
EOF
}

show_info() {
  printf 'Skill ID: %s\n' "${SKILL_ID}"
  printf 'Slug:     %s\n' "${SKILL_SLUG}"
  printf 'Repo:     %s\n' "${REPO_URL}"
}

show_inputs() {
  printf 'Required inputs for %s:\n' "${SKILL_SLUG}"
  printf '  - %s: %s\n' "Target Directories & Exclusions" "Root directories to scan and glob patterns to exclude (`.git/`, `node_modules/`, `.DS_Store`, symlinks)."
  printf '  - %s: %s\n' "Naming & Folder Convention" "Target filename template (e.g., `YYYY-MM-DD_slug.ext`) and folder hierarchy (`YYYY/MM/` or by extension)."
  printf '  - %s: %s\n' "Duplicate Retention Policy" "Which copy to keep (shortest path, oldest mtime, or preferred root) and whether to quarantine or delete extras."
  printf '  - %s: %s\n' "Execution Mode" "`--dry-run` (default), `--apply`, and path for the undo/audit manifest."
}

show_checklist() {
  printf 'Verification checklist for %s:\n' "${SKILL_SLUG}"
  printf '%s\n' "1. [ ] CLI utility defaulting to `--dry-run` with explicit `--apply` flag."
  printf '%s\n' "2. [ ] Size-bucketed SHA-256 deduplication with quarantine staging folder."
  printf '%s\n' "3. [ ] Collision detection + case-only rename handling."
  printf '%s\n' "4. [ ] Reversible JSONL/CSV undo manifest generated on every apply run."
}

MODE="${1:---info}"
case "${MODE}" in
  --help|-h) show_help ;;
  --info) show_info ;;
  --inputs) show_inputs ;;
  --checklist) show_checklist ;;
  --template)
    OUT_FILE="${2:-input-template.json}"
    if command -v python >/dev/null 2>&1; then python "${SCRIPT_DIR}/run_skill.py" --template "${OUT_FILE}"; else node "${SCRIPT_DIR}/validate_skill.js" --template "${OUT_FILE}"; fi
    ;;
  --validate)
    IN_FILE="${2:?Missing input JSON file path}"
    if command -v python >/dev/null 2>&1; then python "${SCRIPT_DIR}/run_skill.py" --validate "${IN_FILE}"; else node "${SCRIPT_DIR}/validate_skill.js" --validate "${IN_FILE}"; fi
    ;;
  --install)
    TARGET_DIR="${2:-.agents/skills/${SKILL_SLUG}}"
    git clone "${REPO_URL}" "${TARGET_DIR}"
    ;;
  *)
    show_help
    exit 1
    ;;
esac
