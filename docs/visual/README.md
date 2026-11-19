# Visual documentation: what exists in CyberOS SDD today

Open `cyberos-sdd.html` in a browser. It is one self-contained file: 19 views you click through, starting at the
system overview. A stacked card opens the view under it; Esc goes back up.

| View | Shows |
|---|---|
| Overview | People, the installation, the workstation, build and release |
| Inside the web application | The layers under `app/src` and the database boundary |
| The 12 screens and how they link | Every page and its links |
| Journey: idea to accepted delivery | 20 steps over 9 screens |
| Journey: workstation and AI proposal | Pairing, attestation, request, proposal |
| How a change reaches each environment | Pull request, checks, preview, staging, pilot, main |
| From a tag to a running installation | Release build, signing, installer |
| The data, by area | Four entity-relationship views (37 of about 70 tables) |
| Records that change state | Six state machines |

## Source and tool

- `build_model.py` writes the model `cyberos-sdd.json`; edit the script, not the JSON.
- Drawn with [umlimator](https://github.com/zintaen/umlimator) **0.43.0** (tag `v0.43.0`, commit `c04bd48b`), the
  version Stephen named (DEC-281). It is a documentation tool only: never an application dependency and never part of
  a release archive.

```bash
git clone --depth 1 --branch v0.43.0 https://github.com/zintaen/umlimator.git .sdd/umlimator
```

```bash
python3 docs/visual/build_model.py docs/visual/cyberos-sdd.json
```

```bash
python3 .sdd/umlimator/umlimator.py render docs/visual/cyberos-sdd.json --out docs/visual/cyberos-sdd.html
```

Still pictures of every view (SVG and PNG, not committed):

```bash
python3 .sdd/umlimator/umlimator.py stills docs/visual/cyberos-sdd.html --out .sdd/visual-stills/
```

## What it is drawn from

The application at commit `a3d9c64a` (2026-11-19): `app/src/app/**/page.tsx`, `app/src/app/api/v1`,
`app/supabase/schema.snapshot.sql`, `app/vercel.json`, `app/installer`, `app/connector`, `.github/workflows`,
`sdd/plan/ops/environment.md`. The state machines follow section 6 of
`sdd/records/audit-2026-11-10-state-machines.md`, which lists all of about 140; this set shows the six a user meets
on a screen. It describes what exists, not the 1.0.0 additions of baseline v0.4 (keys, application shells).

The layout check reports 14 line crossings and no error; no view breaks a rule.
