#!/usr/bin/env python3
"""Deterministic dash lint (design review P0, Dec 29 2026).

Fails (exit 1) if any public copy file in this room contains U+2013 EN DASH or U+2014 EM DASH.

Public copy = served text files: .html .json .js .txt .svg .xml .webmanifest
Skipped (not public copy):
  .git, node_modules, .github, tools, test, tests, scripts
  _redirects, *.rules, firebase*.json, FACTORY.lock, package*.json, *.config.*
  README / docs markdown (markdown is not scanned at all)
  HTML comments and SVG/XML comments
  JS comments in shared shell files (factory*.js, dash-normalize.js), which carry dated engineering notes
Usage: python3 tools/dash_lint.py [root]
"""
import os
import re
import sys

EXTS = ('.html', '.json', '.js', '.txt', '.svg', '.xml', '.webmanifest')
SKIP_DIRS = {'.git', 'node_modules', '.github', 'tools', 'test', 'tests', 'scripts'}
SKIP_FILES = {'_redirects', 'FACTORY.lock', 'package.json', 'package-lock.json', 'storage.rules', 'firestore.rules'}
DASHES = {'\u2013': 'U+2013 EN DASH', '\u2014': 'U+2014 EM DASH'}


def skip_file(name):
    if name in SKIP_FILES or name.endswith('.rules'):
        return True
    if name.startswith('firebase') and name.endswith('.json'):
        return True
    if '.config.' in name:
        return True
    return False


def blank_comments(text, kind):
    """Replace comment bodies with spaces, keeping newlines so line numbers stay correct."""
    def blank(m):
        return re.sub(r'[^\n]', ' ', m.group(0))
    if kind in ('html', 'svg', 'xml'):
        return re.sub(r'<!--.*?-->', blank, text, flags=re.S)
    if kind == 'js':
        # Block comments, and line comments that start a line or follow whitespace/semicolon.
        text = re.sub(r'/\*.*?\*/', blank, text, flags=re.S)
        text = re.sub(r'(^|(?<=[\s;{}]))//[^\n]*', blank, text, flags=re.M)
    return text


def main():
    root = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..'))
    hits = []
    for dp, dn, fn in os.walk(root):
        dn[:] = sorted(d for d in dn if d not in SKIP_DIRS)
        for f in sorted(fn):
            if not f.endswith(EXTS) or skip_file(f):
                continue
            p = os.path.join(dp, f)
            try:
                text = open(p, encoding='utf-8').read()
            except (UnicodeDecodeError, OSError):
                continue
            ext = f.rsplit('.', 1)[-1].lower()
            if ext in ('html', 'svg', 'xml'):
                text = blank_comments(text, ext)
            elif ext == 'js' and (f.startswith('factory') or f == 'dash-normalize.js'):
                text = blank_comments(text, 'js')
            for ln, line in enumerate(text.split('\n'), 1):
                for ch, label in DASHES.items():
                    col = line.find(ch)
                    if col != -1:
                        snippet = line[max(0, col - 40):col + 40].strip()
                        hits.append(f'{os.path.relpath(p, root)}:{ln}:{col + 1}: {label}: {snippet}')
    if hits:
        print('dash lint: FAIL, %d line(s) of public copy contain U+2013 or U+2014' % len(hits))
        for h in hits:
            print('  ' + h)
        return 1
    print('dash lint: OK, no U+2013 or U+2014 in public copy')
    return 0


if __name__ == '__main__':
    sys.exit(main())
