import fs from "node:fs";
import path from "node:path";

export interface SkillInputSpec {
  field: string;
  detail: string;
}

export interface WorkflowStepSpec {
  stepTitle: string;
  actions: string[];
}

export interface SkillSpecification {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  language: string;
  inputsRequired: SkillInputSpec[];
  workflowSteps: WorkflowStepSpec[];
  rules: string[];
  pitfalls: string[];
  checklist: string[];
}

export interface ValidationSummary {
  slug: string;
  ready: boolean;
  readinessPercent: number;
  presentFields: string[];
  missingFields: string[];
}

export const SKILL_SPEC: SkillSpecification = {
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

export function createInputTemplate(): Record<string, string> {
  const template: Record<string, string> = {};
  for (const item of SKILL_SPEC.inputsRequired) {
    template[item.field] = "";
  }
  return template;
}

export function validateSkillInput(payload: Record<string, unknown>): ValidationSummary {
  const presentFields: string[] = [];
  const missingFields: string[] = [];
  for (const item of SKILL_SPEC.inputsRequired) {
    const raw = payload[item.field];
    const hasValue = raw !== undefined && raw !== null && String(raw).trim().length > 0;
    if (hasValue) presentFields.push(item.field);
    else missingFields.push(item.field);
  }
  const total = SKILL_SPEC.inputsRequired.length;
  const readinessPercent = total > 0 ? Math.round((presentFields.length / total) * 1000) / 10 : 100;
  return { slug: SKILL_SPEC.slug, ready: missingFields.length === 0, readinessPercent, presentFields, missingFields };
}

function runCli(): void {
  const args = process.argv.slice(2);
  if (args.includes("--checklist")) {
    console.log(SKILL_SPEC.checklist.map((item, idx) => `${idx + 1}. [ ] ${item}`).join("\n"));
    return;
  }
  const tplIdx = args.indexOf("--template");
  if (tplIdx !== -1 && args[tplIdx + 1]) {
    const outPath = path.resolve(args[tplIdx + 1]);
    fs.writeFileSync(outPath, JSON.stringify(createInputTemplate(), null, 2) + "\n", "utf8");
    console.log("Wrote template:", outPath);
    return;
  }
  const valIdx = args.indexOf("--validate");
  if (valIdx !== -1 && args[valIdx + 1]) {
    const parsed = JSON.parse(fs.readFileSync(path.resolve(args[valIdx + 1]), "utf8")) as Record<string, unknown>;
    const result = validateSkillInput(parsed);
    console.log(JSON.stringify(result, null, 2));
    if (!result.ready) process.exitCode = 2;
    return;
  }
  console.log(JSON.stringify({
    id: SKILL_SPEC.id,
    slug: SKILL_SPEC.slug,
    title: SKILL_SPEC.title,
    category: SKILL_SPEC.category,
    inputs: SKILL_SPEC.inputsRequired.map((x) => x.field),
  }, null, 2));
}

if (process.argv[1] && process.argv[1].endsWith("skill_runner.ts")) {
  runCli();
}
