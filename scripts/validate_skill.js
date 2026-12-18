#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const SKILL_SPEC = {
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
};

function buildTemplate() {
  const tpl = {};
  for (const item of SKILL_SPEC.inputsRequired) {
    tpl[item.field] = "";
  }
  return tpl;
}

function validateInput(payload) {
  const present = [];
  const missing = [];
  for (const item of SKILL_SPEC.inputsRequired) {
    const val = payload[item.field];
    if (val === undefined || val === null || String(val).trim() === "") missing.push(item.field);
    else present.push(item.field);
  }
  const total = SKILL_SPEC.inputsRequired.length;
  const score = total > 0 ? Math.round((present.length / total) * 1000) / 10 : 100;
  return { slug: SKILL_SPEC.slug, ready: missing.length === 0, readinessPercent: score, presentFields: present, missingFields: missing };
}

function main() {
  const args = process.argv.slice(2);
  const tplIdx = args.indexOf("--template");
  if (tplIdx !== -1 && args[tplIdx + 1]) {
    const target = path.resolve(args[tplIdx + 1]);
    fs.writeFileSync(target, JSON.stringify(buildTemplate(), null, 2) + "\n", "utf8");
    console.log("Created template:", target);
    return;
  }
  const valIdx = args.indexOf("--validate");
  if (valIdx !== -1 && args[valIdx + 1]) {
    const result = validateInput(JSON.parse(fs.readFileSync(path.resolve(args[valIdx + 1]), "utf8")));
    console.log(JSON.stringify(result, null, 2));
    if (!result.ready) process.exitCode = 2;
    return;
  }
  if (args.includes("--checklist")) {
    SKILL_SPEC.checklist.forEach((item, i) => console.log(`${i + 1}. [ ] ${item}`));
    return;
  }
  console.log(JSON.stringify({
    id: SKILL_SPEC.id,
    slug: SKILL_SPEC.slug,
    title: SKILL_SPEC.title,
    category: SKILL_SPEC.category,
    requiredFields: SKILL_SPEC.inputsRequired.map((x) => x.field),
  }, null, 2));
}

if (require.main === module) {
  main();
}

module.exports = { SKILL_SPEC, buildTemplate, validateInput };
