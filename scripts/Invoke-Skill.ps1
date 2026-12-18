<#
.SYNOPSIS
PowerShell runner for standalone skill repository aut-file-renaming-dedup-organizer.
#>
[CmdletBinding()]
param(
    [ValidateSet('Info', 'Checklist', 'Template', 'Validate', 'InstallLocal')]
    [string]$Mode = 'Info',
    [string]$Path = '',
    [string]$TargetDir = '.agents/skills/aut-file-renaming-dedup-organizer'
)

$ErrorActionPreference = 'Stop'
$SkillId = '241'
$SkillSlug = 'aut-file-renaming-dedup-organizer'
$RepoUrl = 'https://github.com/vbc-official/aut-file-renaming-dedup-organizer.git'

$RequiredInputs = @(
    @{ Field = 'Target Directories & Exclusions'; Detail = 'Root directories to scan and glob patterns to exclude (`.git/`, `node_modules/`, `.DS_Store`, symlinks).' },
    @{ Field = 'Naming & Folder Convention'; Detail = 'Target filename template (e.g., `YYYY-MM-DD_slug.ext`) and folder hierarchy (`YYYY/MM/` or by extension).' },
    @{ Field = 'Duplicate Retention Policy'; Detail = 'Which copy to keep (shortest path, oldest mtime, or preferred root) and whether to quarantine or delete extras.' },
    @{ Field = 'Execution Mode'; Detail = '`--dry-run` (default), `--apply`, and path for the undo/audit manifest.' }
)
$Checklist = @(
    'CLI utility defaulting to `--dry-run` with explicit `--apply` flag.',
    'Size-bucketed SHA-256 deduplication with quarantine staging folder.',
    'Collision detection + case-only rename handling.',
    'Reversible JSONL/CSV undo manifest generated on every apply run.'
)

switch ($Mode) {
    'Info' {
        [PSCustomObject]@{
            Id = $SkillId
            Slug = $SkillSlug
            Title = 'Safe Bulk File Renaming, Hash Deduplication, and Folder Archival'
            Category = 'Workflow Automation & Scripting'
            RequiredInputs = $RequiredInputs.Count
            ChecklistItems = $Checklist.Count
            CloneCommand = "git clone $RepoUrl $TargetDir"
        } | Format-List
    }
    'Checklist' {
        for ($i = 0; $i -lt $Checklist.Count; $i++) {
            Write-Output ("{0}. [ ] {1}" -f ($i + 1), $Checklist[$i])
        }
    }
    'Template' {
        $outPath = if ($Path) { $Path } else { "$SkillSlug-input.json" }
        $tpl = [ordered]@{}
        foreach ($item in $RequiredInputs) { $tpl[$item.Field] = '' }
        $tpl | ConvertTo-Json -Depth 4 | Set-Content -Path $outPath -Encoding UTF8
        Write-Output "Created template at $outPath"
    }
    'Validate' {
        if (-not $Path -or -not (Test-Path $Path)) { throw "Provide an existing JSON file via -Path." }
        $payload = Get-Content -Path $Path -Raw -Encoding UTF8 | ConvertFrom-Json
        $missing = @()
        $present = @()
        foreach ($item in $RequiredInputs) {
            $f = $item.Field
            $val = $payload.$f
            if ($null -eq $val -or [string]::IsNullOrWhiteSpace([string]$val)) { $missing += $f } else { $present += $f }
        }
        [PSCustomObject]@{ Skill = $SkillSlug; Ready = ($missing.Count -eq 0); Present = $present; Missing = $missing } | ConvertTo-Json -Depth 4
        if ($missing.Count -gt 0) { exit 2 }
    }
    'InstallLocal' {
        git clone $RepoUrl $TargetDir
    }
}
