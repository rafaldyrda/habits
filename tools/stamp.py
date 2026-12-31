"""Stamps a fresh version on the app's file links so browsers fetch the new files after a release.
Run from the repo root before committing: python3 tools/stamp.py"""
import re, time
version = time.strftime('%Y%m%d%H%M', time.gmtime())
for path in ('index.html', 'app.js'):
    text = open(path).read()
    text, count = re.subn(r'\?v=[A-Za-z0-9]+', f'?v={version}', text)
    open(path, 'w').write(text)
    print(path, count, 'links stamped', version)
