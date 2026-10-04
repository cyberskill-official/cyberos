# Playwright smoke evidence (T-QUAL01-04; plan §3.1a; ADR-007)

One row per run, appended by app/e2e/support/evidence-reporter.ts; archived files are never edited. Re-verify a run with
`cd sdd/records/evidence/e2e/<dir> && sha256sum -c SHA256SUMS` and compare the digest of SHA256SUMS with the row.

| Finished (UTC) | Commit | Directory | Mode | Dirty | Specs passed | Screenshots | SHA-256 of SHA256SUMS | CSP |
|---|---|---|---|---|---|---|---|---|
| 2026-10-04T15:58:22 | 013932660739f3d5008f63f647c37945c4a8bd5f | 013932660739f3d5008f63f647c37945c4a8bd5f | local | no | 7/7 | 28 | da1ff06e051577b765118549e41d1447b1732501841cc8838b55470d0f7455a8 | enforced on every document |
