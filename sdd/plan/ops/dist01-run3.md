---
id: OPS-DIST01-RUN3
kind: operational-plan
status: authorized, not started
date: 2026-11-14
authority: DEC-272 (this run), DEC-271 (Gate 2 of SDD-DIST-01 on candidate.3); DEC-183, DEC-184, DEC-186 to DEC-188 apply as amended by DEC-272
---

# SDD-DIST-01 run 3: outside install of candidate.3 with the packet capture

Closes two gaps of SDD-DIST-01's Gate 2 (PRG-2057, `dist01-gate2-gaps`): AC-DIST-01 was rehearsed only on 1.0.1 (PRG-1413), and AC-DIST-07 has no capture. The procedure is `dist01-09-handover.md` parts A to C; this annex states only what differs. Every step of Stephen's is read back before the next (DEC-122).

## What differs from runs 1 and 2

- **Release:** `sdd-v1.0.0-candidate.3`, the artifact of run 43370663658 (PRG-2036), signed with the release key; signer fingerprint `SHA256:g98AYDWw4HItwqLcwa2Q9p7mh6SGznH7eQ6uF6CxOac` (app/installer/signer.pub, DEC-245). The archive's SHA-256 is read from the downloaded file and recorded before it goes to Jay; both values go to Jay by voice, never with the files.
- **Vercel:** a new team on a fresh 14-day Pro trial (the old team was deleted, PRG-1431), its budget pausing projects at $1 of on-demand use, Jay a Member (free in the trial), the team deleted before its trial ends. If Vercel offers no trial, stop: any charge needs its own entry.
- **Supabase:** a new, empty free project in the organization `sdd-test-installation` (create it if the organization is gone); Data API on, database password of at least 12 characters.
- **Google:** a new Google Cloud project for this run only, under CyberSkill's organization, no billing linked, consent screen Internal; Jay creates the OAuth client. The single sign-on check of part A step 1 is repeated.
- **Jay** installs from the archive's `guide/operator.md` alone, Stephen observes and keeps the question log (DEC-186, DEC-188). It is Jay's third pass; Demo weighs that.

## Jay's sheet

Jay receives part B of `dist01-09-handover.md` with these changes only: the archive `sdd-1.0.0.tar.gz` (SHA-256 `2737b01044c9c8171185a5596ee5f2f7cb60dbe1fff58a8592879bfdcab88dd2`, PRG-2070) and `sdd-1.0.0.tar.gz.sig`, both values by voice; the Supabase project `sdd-dist01-run3` (ref `ougqjivkspuvlluqhhin`) in `sdd-test-installation`; the Vercel team `sdd-dist01-run3`, with no project in it yet: Jay creates whatever the guide says to create there; the Google Cloud project `sdd-dist01-run3`; the database password through a password-manager share. Everything else in part B stands.

## The packet capture (AC-DIST-07; tasks §22 T-DIST01-07)

After Jay's install, on the machine whose browser runs the journeys:

1. A new browser profile with no extensions and no other tab; nothing else open that talks to the network.
2. Start the capture (macOS): `sudo tcpdump -i any -w dist01-run3-capture.pcap 'port 53 or port 443 or port 80'`.
3. Run the J-01 to J-05 smoke on the installation, then leave the application open, untouched, for one hour.
4. Stop the capture. The agent summarizes it: every DNS name asked and every TLS server name seen, each marked as the installation's own origin (its vercel.app domain, its supabase.co project, Google sign-in) or other; the summary and the capture are stored with their SHA-256 under `sdd/records/evidence/dist/dist01-run3-<date>/`.

Known limit: a client-side capture sees what the browser calls; calls the installation's server functions make from Vercel are not visible to it. The summary says so.

## After the run

Part C of the hand-over applies: question log, Jay's note and the install report recorded with their SHA-256; Demo assesses AC-DIST-01, AC-DIST-02 and AC-DIST-07; Jay's access and tokens removed right after the run; the Supabase project, the Google Cloud project and the Vercel team deleted once Demo no longer needs them, the team before its trial ends.
