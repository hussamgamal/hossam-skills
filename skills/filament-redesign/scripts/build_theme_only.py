#!/usr/bin/env python3
"""For repos that commit public/build: build, but keep only the Filament theme change.

Run from the project root. Re-runnable: earlier theme output may be uncommitted. Aborts if
anything else under public/build is uncommitted, because it is restored from git.

    python build_theme_only.py [resources/css/filament/admin/theme.css]
"""
import json
import pathlib
import re
import shutil
import subprocess
import sys

ENTRY = sys.argv[1] if len(sys.argv) > 1 else 'resources/css/filament/admin/theme.css'
BUILD = pathlib.Path('public/build')
MANIFEST = BUILD / 'manifest.json'


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True, encoding='utf-8').stdout


OURS = re.compile(r'^public/build/(manifest\.json|assets/theme-[\w-]+\.css)$')

status = run('git', 'status', '--porcelain', '--untracked-files=all', '--', str(BUILD))
foreign = [line[3:] for line in status.splitlines() if not OURS.match(line[3:])]
if foreign:
    sys.exit('Uncommitted files under public/build that this script would lose: ' + ', '.join(foreign))

npm = shutil.which('npm')
if not npm:
    sys.exit('npm not found on PATH.')

# The theme file of the last commit is replaced by the new one.
old = json.loads(run('git', 'show', 'HEAD:public/build/manifest.json')).get(ENTRY, {}).get('file')

run(npm, 'run', 'build')

record = json.loads(MANIFEST.read_text(encoding='utf-8'))[ENTRY]
css = (BUILD / record['file']).read_bytes()

run('git', 'checkout', '--', str(BUILD))
run('git', 'clean', '-fdq', '--', str(BUILD))

(BUILD / record['file']).write_bytes(css)
manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
manifest[ENTRY] = record
MANIFEST.write_bytes((json.dumps(manifest, indent=2) + '\n').encode('utf-8'))

if old and old != record['file']:
    (BUILD / old).unlink(missing_ok=True)

print(run('git', 'status', '--short', '--', str(BUILD)))
