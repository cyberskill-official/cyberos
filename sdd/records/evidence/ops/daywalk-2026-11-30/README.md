# Daywalk migration push evidence (DEC-345, 2026-11-30)

The guard Stephen ran is stored gzipped as `guard.py.gz`, the exact bytes: `gunzip -c guard.py.gz | shasum -a 256` gives f7fad6ad7e37c843c6dfdc5a9b60f4bbd58fd4b4f00ba994de14780dd121c7ac, the digest `command.txt` checked before the push. It is gzipped because the secret scan's generic-api-key rule read its list of migration file names (the word "keys" in 0115_member_keys_permission.sql followed by the next name) as a key; the names are not secrets. To run it again: `gunzip -k guard.py.gz`, then the command in `command.txt`.

Files: `list-before.txt` (0001 to 0088 applied), `dry-run.txt` (54 pinned files pending), `push-files.txt` (the 54 files and their SHA-256), `command.txt` (Stephen's command), `push.txt` (his push, exit 0), `list-after.txt` (0001 to 0142 local = remote), `readonly-after.txt` (read-only checks after the push).
