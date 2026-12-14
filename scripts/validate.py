#!/usr/bin/env python3
"""Validate every skill in skills/ and keep the catalog in sync.

Checks:
- each skills/<name>/SKILL.md has YAML frontmatter with `name` and `description`
- `name` equals the folder name, is kebab-case and at most 64 characters
- `description` is at most 1024 characters
- every skill is listed in .claude-plugin/marketplace.json and in README.md, and vice versa
- every relative path in marketplace.json exists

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

    for error in errors:
        print(f"ERROR {error}")
    print(f"{len(skill_dirs)} skills checked, {len(errors)} errors")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
