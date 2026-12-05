#!/usr/bin/env python3
"""CI gate for one room. Stdlib only.

Fails when the shared shell pin is stale, the legal-bar lint fires, or
room_static_check reports a finding that is not in .room_static_baseline.json.
Findings listed in the baseline are printed as warnings. Content is not edited.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

LINE_RE = re.compile(r'^(ERROR|STALE|NOTE) ([A-Za-z0-9_.-]+): (.*)$')
# These always fail, even if a baseline lists them.
GUARD_CODES = {'stale', 'legal'}


def parse_lines(text: str) -> list[tuple[str, str, str]]:
    out = []
    for line in text.splitlines():
        if line.startswith('---'):
            break
        m = LINE_RE.match(line)
        if m:
            out.append((m.group(1), m.group(2), m.group(3)))
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--room', required=True)
    ap.add_argument('--factory', required=True)
    ap.add_argument('--baseline', default=None)
    ap.add_argument('--expect-indexable', default='true')
    args = ap.parse_args()
    room = Path(args.room).resolve()
    factory = Path(args.factory).resolve()
    baseline_path = Path(args.baseline) if args.baseline else room / '.room_static_baseline.json'
    checker = factory / 'tools' / 'room_static_check.py'
    if not checker.is_file():
        print('ERROR ci: room_static_check.py is missing in the factory checkout')
        return 1
    if not baseline_path.is_file():
        print('ERROR ci: baseline is missing: %s' % baseline_path)
        return 1
    try:
        baseline = json.loads(baseline_path.read_text(encoding='utf-8'))
    except Exception as e:
        print('ERROR ci: baseline is not valid JSON: %s' % e)
        return 1
    rows = baseline.get('findings') if isinstance(baseline, dict) else None
    if not isinstance(rows, list):
        print('ERROR ci: baseline findings must be a list')
        return 1
    allowed: Counter[tuple[str, str]] = Counter()
    for row in rows:
        if not isinstance(row, dict):
            print('ERROR ci: baseline finding is not an object')
            return 1
        code = row.get('code')
        msg = row.get('msg')
        if not isinstance(code, str) or not isinstance(msg, str) or code in GUARD_CODES:
            print('ERROR ci: baseline finding must be a non-guard code and a message')
            return 1
        allowed[(code, msg)] += 1

    proc = subprocess.run(
        [sys.executable, str(checker),
         '--room', str(room),
         '--factory', str(factory),
         '--expect-indexable', args.expect_indexable,
         '--fail-on-stale', 'true'],
        capture_output=True, text=True, check=False,
    )
    if '---' not in (proc.stdout or ''):
        sys.stdout.write(proc.stdout or '')
        sys.stderr.write(proc.stderr or '')
        print('ERROR ci: room_static_check did not finish')
        return 1
    findings = parse_lines(proc.stdout)
    new: list[tuple[str, str, str]] = []
    warnings = 0
    seen: Counter[tuple[str, str]] = Counter()
    for level, code, msg in findings:
        if level == 'NOTE':
            print('NOTE %s: %s' % (code, msg))
            continue
        if level == 'STALE' or code in GUARD_CODES:
            new.append((level, code, msg))
            continue
        if level != 'ERROR':
            new.append((level, code, msg))
            continue
        key = (code, msg)
        seen[key] += 1
        if seen[key] <= allowed[key]:
            warnings += 1
            print('WARN %s: %s' % (code, msg))
        else:
            new.append(('ERROR', code, msg))
    for level, code, msg in new:
        print('%s %s: %s' % (level, code, msg))
    print('---')
    print('%d baselined warning(s), %d new finding(s)' % (warnings, len(new)))
    return 1 if new else 0


if __name__ == '__main__':
    sys.exit(main())
