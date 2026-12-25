#!/usr/bin/env python3
"""Print the pins of guard.py for one commit: python3 -B make_pins.py <commit> [--check]. It reads git only.

With --check it compares them with guard.py of this folder and exits 1 when one differs.
"""
from hashlib import sha256
from pathlib import Path
import importlib.util
import subprocess
import sys

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('guard', HERE / 'guard.py')
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)


def git(*args):
    return subprocess.check_output(['git', '-C', str(guard.ROOT), *args])


def pins(commit):
    head = git('rev-parse', '--verify', commit + '^{commit}').decode().strip()
    folder = head + ':app/supabase/migrations/'
    names = sorted(n for n in git('ls-tree', '--name-only', folder).decode().split() if n.endswith('.sql'))
    names = [n for n in names if int(n[:4]) > guard.BEFORE]
    blob = lambda path: sha256(git('cat-file', 'blob', head + ':' + path)).hexdigest()
    return {'EXPECTED_HEAD': head, 'EXPECTED_TREE': git('rev-parse', head + ':app').decode().strip(),
            'AFTER': int(names[-1][:4]), 'SNAPSHOT_AFTER_SHA': blob('app/supabase/schema.snapshot.sql'),
            'CONFIG_SHA': blob('app/supabase/config.toml'), 'CA_SHA': blob('app/supabase/prod-ca-2021.crt'),
            'FILES': {n: blob('app/supabase/migrations/' + n) for n in names}}


if __name__ == '__main__':
    want = pins(sys.argv[1])
    bad = [k for k, v in want.items() if getattr(guard, k) != v]
    for k, v in want.items():
        if k != 'FILES':
            print(f'{k} = {v!r}' + ('   <-- guard.py differs' if k in bad else ''))
    print('PINNED = """')
    for n, h in want['FILES'].items():
        print(f'{h} {n}' + ('' if guard.FILES.get(n) == h else '   <-- guard.py differs'))
    print('"""')
    if '--check' in sys.argv[2:]:
        print('guard.py differs in: ' + ', '.join(bad) if bad else 'guard.py holds these pins')
        sys.exit(1 if bad else 0)
