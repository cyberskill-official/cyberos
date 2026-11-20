# Playwright smoke evidence (T-QUAL01-04; plan §3.1a; ADR-007)

One row per run, appended by app/e2e/support/evidence-reporter.ts; archived files are never edited. Re-verify a run with
`cd sdd/records/evidence/e2e/<dir> && sha256sum -c SHA256SUMS` and compare the digest of SHA256SUMS with the row.

| Finished (UTC) | Commit | Directory | Mode | Dirty | Specs passed | Screenshots | SHA-256 of SHA256SUMS | CSP |
|---|---|---|---|---|---|---|---|---|
| 2026-10-04T15:58:22 | 013932660739f3d5008f63f647c37945c4a8bd5f | 013932660739f3d5008f63f647c37945c4a8bd5f | local | no | 7/7 | 28 | da1ff06e051577b765118549e41d1447b1732501841cc8838b55470d0f7455a8 | enforced on every document |
| 2026-10-20T07:38:09 | 86945356ff392cd21a480191df8da46f75c5edf5 | 86945356ff392cd21a480191df8da46f75c5edf5 | local | no | 7/7 | 28 | 3acde17a1f48d58cb9cb3704326658b2532a803001b5f30b70ab1cd082c0100a | enforced on every document |
| 2026-10-20T07:40:38 | 6bb44cdbd76bfd9c1fdc7a19b37edfa79e518b9c | 6bb44cdbd76bfd9c1fdc7a19b37edfa79e518b9c | local | no | 7/7 | 28 | 8986996a45c7ad63366cdae7532b771337350ac8944847e2d91198f612fe397b | enforced on every document |
| 2026-10-20T11:00:49 | 325ae256b1124320072ac30f911f1d7fcffb45e7 | 325ae256b1124320072ac30f911f1d7fcffb45e7 | local | no | 7/7 | 29 | 5fdabca923dca5715d3b8895c893bad319dc2837f95ffadb401da63504def87b | enforced on every document |
| 2026-10-22T14:49:04 | a94fe7fda405aba8c322c66fac44746a01436b39 | a94fe7fda405aba8c322c66fac44746a01436b39 | local | no | 14/14 | 29 | 850834608675c1a3bcae31fa8a43354ab861c92b567d800c8f3321293c63121e | enforced on every document |
| 2026-10-22T15:17:29 | b968095db018bff14ec0ce710a557a91b5d7280e | b968095db018bff14ec0ce710a557a91b5d7280e | local | no | 16/16 | 31 | f6ec1d7b6cc3ed766172f1bb7a0548999f7fa11f4ac8070322df1bef026225b6 | enforced on every document |
| 2026-10-22T15:47:33 | a75384365d2e14f7704d5d57c13fb350add2c440 | a75384365d2e14f7704d5d57c13fb350add2c440 | local | no | 16/16 | 31 | bc36a603adb3943b65a31d2fad001f424f298a135c1433c35aa227dcc269da6f | enforced on every document |
| 2026-10-22T16:07:21 | d6389d3c2749ebf1428814e7139c0ebceaf804b8 | d6389d3c2749ebf1428814e7139c0ebceaf804b8 | local | no | 16/16 | 31 | 940bd268dff024808bacd00ca879fffef6d60431421e32cb512c6eb4fa7a9d1c | enforced on every document |
| 2026-10-22T16:23:06 | 89f6848625cfe1fd9c6352d2f5f1437d1e4eeb36 | 89f6848625cfe1fd9c6352d2f5f1437d1e4eeb36 | local | no | 16/16 | 31 | 987085aa0e282f36123e968c4217cc05ecb1d62162df18bc4eec8e71433e8016 | enforced on every document |
| 2026-11-02T06:50:18 | 3a378eed33cba129c045042458820b954b64a42e | 3a378eed33cba129c045042458820b954b64a42e | staging | no | 16/16 | 31 | 2fee4694465c1a549a97e15fee12514e8e74bf18d7dcc15355eeae344fdd4191 | enforced on every document |
| 2026-11-09T19:50:49 | a46f4c093ecdc53034b7e51178b9bf9872c449a4 | a46f4c093ecdc53034b7e51178b9bf9872c449a4 | local | no | 26/26 | 44 | 3017410d29910e241381efb168a282579e8030382451894da0ff554176867c31 | enforced on every document |
| 2026-11-10T16:24:39 | 7b533417276ea568073e245bffcc922e54f383ea | 7b533417276ea568073e245bffcc922e54f383ea | local | no | 26/26 | 44 | 02a97dd43646d67d13c850de972bd19f44166f526f04f97d762f61a3f73dce8a | enforced on every document |
| 2026-11-19T12:33:33 | 4ef77b8acd526f8ee3d258dc7d0fdb1677f57cf9 | 4ef77b8acd526f8ee3d258dc7d0fdb1677f57cf9 | local | no | 26/26 | 44 | 0b5032847e1b26103a569a6226d893b16245291b6f781a11d4aa63d39c0d4bfd | enforced on every document |
| 2026-11-19T15:09:19 | 133e3772821f14712eea2cbd9bb91b495b6a1149 | 133e3772821f14712eea2cbd9bb91b495b6a1149 | local | no | 34/34 | 47 | 7b8a6b15168093502e7af752d7b774425e4bbe41983d3772c46b04c476354731 | enforced on every document |
| 2026-11-19T16:47:35 | ccafe528a679695873ce7a99588e59127c308cc6 | ccafe528a679695873ce7a99588e59127c308cc6 | local | no | 35/35 | 54 | c5c6462a2a46a193cd6cef66e7104e3840ba409f3511a0f9c3a9d43467196da4 | enforced on every document |
| 2026-11-19T21:13:04 | b6dec4673a318c118209194124871a04837c3db1 | b6dec4673a318c118209194124871a04837c3db1 | local | no | 36/36 | 57 | c1d19029bcb94a07f638b9323e4c4e6ffd09eeff84441bd1da398dd1ac3a5ec3 | enforced on every document |
| 2026-11-19T21:47:54 | fd35c38633e6f13f3d9c15c4b3e1c14750224743 | fd35c38633e6f13f3d9c15c4b3e1c14750224743 | local | no | 36/36 | 57 | 36781b183f25483b47fa6ceba1f86f19419a5f567e5a2dbefbc23ee2bc4a415f | enforced on every document |
| 2026-11-19T23:03:31 | 2047fee2ae14b86865442282bae5a76f737ea5e7 | 2047fee2ae14b86865442282bae5a76f737ea5e7 | local | no | 37/37 | 78 | b2e906487b18dcd18dd844a0f8b93dbae07f240dab74045f8d39034f5c4b3c3b | enforced on every document |
| 2026-11-19T23:46:27 | 5ddcf3aa4986c8f2b80f4b5ff43f069388aa8e91 | 5ddcf3aa4986c8f2b80f4b5ff43f069388aa8e91 | local | no | 37/37 | 78 | 73d2c2e5fa718c61f72b5c7c3423d8f454088fb845c723f4e8bd71aa8168aba0 | enforced on every document |
| 2026-11-20T13:12:28 | da064ffb524563e3d232fd492a9fc498809c062f | da064ffb524563e3d232fd492a9fc498809c062f | local | no | 37/37 | 92 | cff89257b62247234cfecc0bf8f62b78ea81fb1e24e48f157ea7abbc79e48be4 | enforced on every document |
