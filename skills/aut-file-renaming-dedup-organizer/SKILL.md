---
name: aut-file-renaming-dedup-organizer
description: >-
  Use when: Normalizing thousands of messy filenames (spaces, special characters, inconsistent dates) into clean kebab-case or `YYYY-MM-DD_name`. Performs collision-free bulk file renaming, SHA-256 content deduplication, and date/type folder archival with mandatory dry-run previews and undo manifests. Produces: CLI utility defaulting to `--dry-run` with explicit `--apply` flag. | Kích hoạt khi cần: Đổi tên file hàng loạt an toàn, lọc trùng theo Hash và lưu trữ thư mục - Thực hiện đổi tên file hàng loạt không xung đột, lọc file trùng lặp bằng mã băm SHA-256 và sắp xếp lưu trữ theo ngày/loại kèm xem trước dry-run và file hoàn tác..
---

# Safe Bulk File Renaming, Hash Deduplication, and Folder Archival (Đổi tên file hàng loạt an toàn, lọc trùng theo Hash và lưu trữ thư mục)

> **Language Rule / Quy tắc ngôn ngữ:** Respond in the user's language (English or Vietnamese) or bilingually when requested.
> **Category / Danh mục:** Workflow Automation & Scripting | **Repository:** `vbc-official/aut-file-renaming-dedup-organizer`
> **VI Summary:** Thực hiện đổi tên file hàng loạt không xung đột, lọc file trùng lặp bằng mã băm SHA-256 và sắp xếp lưu trữ theo ngày/loại kèm xem trước dry-run và file hoàn tác.

## 1. When to Use / Khi nào kích hoạt
- Normalizing thousands of messy filenames (spaces, special characters, inconsistent dates) into clean kebab-case or `YYYY-MM-DD_name`.
- Finding and safely removing or archiving exact duplicate files across cluttered download or backup folders.
- Organizing flat directories of documents, photos, or exports into `YYYY/YYYY-MM/` archival trees.
- Ensuring bulk file moves never overwrite distinct files that happen to share a normalized name.

## 2. Core Principles & Standards / Nguyên tắc & Tiêu chuẩn
- Always preview the full `old_path -> new_path` plan in `--dry-run` mode and check for destination collisions before moving a single byte.
- Deduplicate strictly by cryptographic content hash (SHA-256), optionally pre-grouped by exact file size (`st_size`) for speed.
- Write an undo manifest (JSONL or CSV mapping `new_path -> old_path`) for every batch rename/move so changes are reversible.
- Quarantine duplicates into a `_duplicates/` staging folder (or hardlink) rather than deleting immediately.

## 3. Required Inputs / Dữ liệu đầu vào
| Input Field | Requirement & Format |
| :--- | :--- |
| **Target Directories & Exclusions** | Root directories to scan and glob patterns to exclude (`.git/`, `node_modules/`, `.DS_Store`, symlinks). |
| **Naming & Folder Convention** | Target filename template (e.g., `YYYY-MM-DD_slug.ext`) and folder hierarchy (`YYYY/MM/` or by extension). |
| **Duplicate Retention Policy** | Which copy to keep (shortest path, oldest mtime, or preferred root) and whether to quarantine or delete extras. |
| **Execution Mode** | `--dry-run` (default), `--apply`, and path for the undo/audit manifest. |

## 4. Step-by-Step Workflow / Quy trình thực hiện
### Step 1: Scan and Filter Candidate Files
  - Walk directories ignoring symlinks, hidden VCS folders, and zero-byte or system files unless explicitly included.
  - Extract metadata needed for naming (file mtime, EXIF `DateTimeOriginal`, or filename date prefix).

### Step 2: Compute Size-Bucketed SHA-256 Hashes
  - Group files by exact byte size (`os.stat().st_size`); skip hashing unique-size files for O(1) fast path.
  - Stream-hash candidate duplicates in 64 KB chunks with `hashlib.sha256` to identify true byte-identical duplicates.

### Step 3: Plan Collision-Free Destinations
  - Sanitize target filenames (ASCII/slugify, collapse repeated underscores/hyphens, lowercase extension).
  - Check both existing disk files and planned batch targets; append `_1`, `_2` suffix on name collisions so no file is ever overwritten.

### Step 4: Preview Dry-Run and Write Undo Manifest
  - Print summary counts (`to_rename`, `to_move`, `duplicates_quarantined`, `collisions_resolved`) and sample mappings in `--dry-run`.
  - Record every executed move in `rename-manifest-<timestamp>.jsonl` before/during execution.

### Step 5: Execute Moves and Verify
  - Use `os.replace` / `shutil.move` only when `--apply` is passed, handling cross-device moves cleanly.
  - Verify zero unexpected errors and provide a `--rollback <manifest>` command or script.

## 5. Rules, Formulas & Guardrails / Quy tắc kiểm soát
- Two-stage dedup speed rule: only compute SHA-256 for files that share an identical `st_size` with at least one other file.
- Collision invariant: `len(set(planned_destinations)) == len(planned_destinations)` and no planned destination already exists (unless it is the same file).
- Case-insensitive FS guard: on Windows/macOS, renaming `File.txt` -> `file.txt` requires a two-step temp rename (`File.txt` -> `File.txt.tmp` -> `file.txt`).
- Symlink safety: never follow symlinks outside the target root during recursive deduplication.

## 6. Common Pitfalls & Verification Checklist / Lỗi thường gặp & Checklist nghiệm thu
### Common Pitfalls to Avoid
- [!] Using `os.rename(a, b)` when `b` already exists, silently overwriting `b` on POSIX systems.
- [!] Deduplicating by filename or MD5/first-4KB only, which causes false-positive deletions of different files with identical headers.
- [!] Deleting duplicates immediately without a quarantine step or backup.

### Verification Checklist
- [ ] CLI utility defaulting to `--dry-run` with explicit `--apply` flag.
- [ ] Size-bucketed SHA-256 deduplication with quarantine staging folder.
- [ ] Collision detection + case-only rename handling.
- [ ] Reversible JSONL/CSV undo manifest generated on every apply run.
