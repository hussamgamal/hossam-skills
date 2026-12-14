#!/usr/bin/env python3
"""Validate every skill in skills/ and keep the catalog in sync.

Checks:
- each skills/<name>/SKILL.md has YAML frontmatter with `name` and `description`
- `name` equals the folder name, is kebab-case and at most 64 characters
- `description` is at most 1024 characters
- every skill is listed in .claude-plugin/marketplace.json and in README.md, and vice versa
- every relative path in marketplace.json exists
- no private data in any published file: emails, IPs, local paths, keys/tokens,
  secrets, phone numbers, and any word listed in the local, git-ignored .private-terms

Exit code 1 on any error. Standard library only.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILLS = ROOT / "skills"
MARKETPLACE = ROOT / ".claude-plugin" / "marketplace.json"
README = ROOT / "README.md"
NAME_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def frontmatter(text: str) -> dict[str, str]:
    match = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n", text, re.S)
    if not match:
        return {}
    fields: dict[str, str] = {}
    for line in match.group(1).splitlines():
        if line.startswith("#") or ":" not in line or line[:1].isspace():
            continue
        key, value = line.split(":", 1)
        fields[key.strip()] = value.strip().strip('"').strip("'")
    return fields


PRIVACY_PATTERNS: dict[str, re.Pattern[str]] = {
    "email address": re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"),
    "IP address": re.compile(r"\b(?!127\.0\.0\.1\b|0\.0\.0\.0\b)(?:\d{1,3}\.){3}\d{1,3}\b"),
    "absolute local path": re.compile(r"(?<![\w`<])[A-Za-z]:[\\/][\w.-]|/(?:home|Users)/[\w.-]+/"),
    "API key or token": re.compile(
        r"\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}"
        r"|xox[abprs]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,})"
    ),
    "private key": re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    "hard-coded secret": re.compile(r"(?i)\b(?:password|passwd|secret|api[_-]?key|token)\s*[:=]\s*['\"]?(?![($\[])(?=[^\s'\"<>{}]*\d)[^\s'\"<>{}]{6,}"),
    "phone number": re.compile(r"(?<!\d)(?:\+?966|\+?20)?0?(?:5\d{8}|1[0125]\d{8})(?!\d)"),
}
ALLOWED_EMAILS = {"noreply@github.com"}
ALLOWED_EMAIL_DOMAINS = (".example.com", ".example.test", "@example.com", "@example.test", "@example.org")
SCAN_SKIP = {".git", "scripts", "node_modules"}
SKIP_FILES = {".private-terms", "pnpm-lock.yaml", "package-lock.json", "yarn.lock"}
TEXT_SUFFIXES = {".md", ".json", ".yml", ".yaml", ".txt", ".sh", ".ps1", ".py", ".js", ".mjs", ".ts", ".php", ".html", ".css", ""}


def private_terms() -> list[str]:
    """Personal words (client, project, company, server names) kept only on the owner's machine."""
    path = ROOT / ".private-terms"
    if not path.is_file():
        return []
    lines = path.read_text(encoding="utf-8").splitlines()
    return [t.strip() for t in lines if t.strip() and not t.startswith("#")]


def privacy_errors() -> list[str]:
    errors: list[str] = []
    # Latin/number terms match as whole words (so "dell" does not hit "modelLabel"); others as substrings.
    terms = [
        re.compile(rf"(?<![\w]){re.escape(t)}(?![\w])", re.I) if re.fullmatch(r"[\w.@-]+", t, re.A) else re.compile(re.escape(t), re.I)
        for t in private_terms()
    ]
    for path in sorted(ROOT.rglob("*")):
        rel = path.relative_to(ROOT)
        if not path.is_file() or rel.parts[0] in SCAN_SKIP or "node_modules" in rel.parts or rel.name in SKIP_FILES:
            continue
        if path.suffix.lower() not in TEXT_SUFFIXES:
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for number, line in enumerate(text.splitlines(), 1):
            for label, pattern in PRIVACY_PATTERNS.items():
                for match in pattern.finditer(line):
                    if label == "email address" and (match.group(0).lower() in ALLOWED_EMAILS or match.group(0).lower().endswith(ALLOWED_EMAIL_DOMAINS)):
                        continue
                    errors.append(f"privacy: {rel}:{number}: possible {label}: {match.group(0)[:40]}")
            for term in terms:
                if term.search(line):
                    errors.append(f"privacy: {rel}:{number}: private term from .private-terms")
    return errors


def main() -> int:
    errors: list[str] = []
    skill_dirs = sorted(p for p in SKILLS.iterdir() if p.is_dir())

    for directory in skill_dirs:
        skill_file = directory / "SKILL.md"
        if not skill_file.is_file():
            errors.append(f"{directory.name}: missing SKILL.md")
            continue
        meta = frontmatter(skill_file.read_text(encoding="utf-8"))
        name, description = meta.get("name", ""), meta.get("description", "")
        if not name:
            errors.append(f"{directory.name}: frontmatter has no name")
        elif name != directory.name:
            errors.append(f"{directory.name}: name '{name}' must equal the folder name")
        elif not NAME_RE.match(name) or len(name) > 64:
            errors.append(f"{directory.name}: name must be kebab-case, max 64 chars")
        if not description:
            errors.append(f"{directory.name}: frontmatter has no description")
        elif len(description) > 1024:
            errors.append(f"{directory.name}: description is over 1024 chars")

    names = {p.name for p in skill_dirs}

    manifest = json.loads(MARKETPLACE.read_text(encoding="utf-8"))
    listed: set[str] = set()
    for plugin in manifest.get("plugins", []):
        for rel in plugin.get("skills", []):
            path = (ROOT / rel).resolve()
            if not (path / "SKILL.md").is_file():
                errors.append(f"marketplace: plugin '{plugin.get('name')}' points to missing {rel}")
            listed.add(path.name)
    for missing in sorted(names - listed):
        errors.append(f"marketplace: skill '{missing}' is not listed in any plugin")

    readme = README.read_text(encoding="utf-8")
    for name in sorted(names):
        if f"skills/{name}" not in readme:
            errors.append(f"README: skill '{name}' is missing from the catalog")

    errors.extend(privacy_errors())

    for error in errors:
        print(f"ERROR {error}")
    print(f"{len(skill_dirs)} skills checked, {len(errors)} errors")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
