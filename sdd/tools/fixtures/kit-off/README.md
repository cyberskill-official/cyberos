# Fixture project for test_kit_off.py

The fixture project of AC-MOD-07 (T-KITOFF01-03). `test_kit_off.py` builds it in a temporary directory: it lays out the pinned kit release described by `project.json` (the kit's own tools, as a release ships them) under `.sdd/kit/`, scaffolds the project with that release's `sdd_init.py init` and the values of `project.json`, and pushes it to a fake code host. Nothing here is a real project, login, key or token: the signer is the public key of RFC 8032 test 1 and the digest is a repeated character.

- `project.json`: the project values, the pin, the logins of the pull-request authors (one exempt from approval, one not, one approver) and the off line the turning-off pull request adds to `[kit]`.
- `broken-row.md`: the decision row a pull request appends while the kit is off. It is not in the standing register, so `status.py --check` fails on it once the kit is on again.
