# Run 3 packet capture summary (AC-DIST-07 attempt 1)

Capture: dist01-run3-capture.pcap, 4,120,083,220 bytes, SHA-256 cb76bf63fdf45683e1991c94559c39841c140073271dc818d682c5e9d0abebac, kept on Stephen's Mac (~/sdd-dist01-run3/), not committed (size).
Command: sudo tcpdump -i any -w dist01-run3-capture.pcap 'port 53 or port 443 or port 80', started 2026-11-14 about 15:51 +07, stopped 21:35 +07; tcpdump reported 5,750,110 packets captured, 47,662,505 received by filter, 203,958 dropped by kernel.
Summarized by capture-summarize.py (Apple pcapng process metadata; DNS queries, TLS SNI, HTTP Host, QUIC destinations per process).

## Result

- The installation's names are absent: `sdd-dist01-run3` and `ougqjivkspuvlluqhhin` occur 0 times in the raw file (grep -a), and no DNS query, TLS server name or HTTP Host names either. The J-01 to J-05 smoke is not in this capture.
- The capture holds the whole Mac's traffic: 94 processes, among them the everyday Chrome profile (mail, chat, other sites), IDE language servers, a VPN daemon and a headless Chrome talking to another Supabase project. It cannot show what the installation calls.
- Known limit (procedure): a client capture never sees the installation's server-side calls from Vercel.

## TLS server names seen from Chrome processes (top 30, for the record only)

| Count | Process | Name | First | Last |
|---|---|---|---|---|
| 5991 | chrome-headless- | lvnzcwjxreamelewdwql.supabase.co | 15:53 | 21:27 |
| 1615 | Google Chrome He | http:clients2.google.com | 15:51 | 21:18 |
| 1131 | Google Chrome He | www.gstatic.com | 15:53 | 21:29 |
| 1097 | Google Chrome He | clients2.google.com | 15:51 | 21:18 |
| 1095 | Google Chrome He | accounts.google.com | 15:51 | 21:29 |
| 980 | Google Chrome He | clientservices.googleapis.com | 15:51 | 21:07 |
| 860 | Google Chrome He | update.googleapis.com | 15:51 | 21:18 |
| 771 | Google Chrome He | www.google.com | 15:51 | 21:00 |
| 362 | chrome-headless- | itunes.apple.com | 15:56 | 17:41 |
| 261 | chrome-headless- | cyberskill-official.github.io | 15:56 | 17:42 |
| 131 | Google Chrome He | http:edgedl.me.gvt1.com | 15:51 | 21:29 |
| 65 | Google Chrome He | clients2.googleusercontent.com | 16:12 | 21:18 |
| 44 | Google Chrome He | mail.google.com | 15:53 | 21:34 |
| 42 | Google Chrome He | http:redirector.gvt1.com | 16:13 | 21:18 |
| 36 | Google Chrome He | beacons.gcp.gvt2.com | 15:54 | 21:34 |
| 34 | Google Chrome He | alive.github.com | 16:06 | 21:30 |
| 26 | Google Chrome He | events.launchdarkly.com | 16:29 | 21:29 |
| 24 | Google Chrome He | ab.chatgpt.com | 16:27 | 21:27 |
| 21 | chrome-headless- | vietlott.cyberskill.world | 16:32 | 21:27 |
| 19 | Google Chrome He | ubteam.atlassian.net | 16:27 | 21:19 |
| 16 | Google Chrome He | www.googleapis.com | 16:24 | 21:18 |
| 15 | Google Chrome He | edge-chat.facebook.com | 16:07 | 21:34 |
| 13 | Google Chrome He | client | 16:26 | 20:41 |
| 12 | Google Chrome He | www.go | 16:13 | 20:42 |
| 12 | Google Chrome He | mail-ads.google.com | 16:20 | 21:06 |
| 10 | Google Chrome He | tt-sticker-wpa.chat.zalo.me | 16:22 | 21:23 |
| 9 | Google Chrome He | github.com | 16:43 | 21:30 |
| 8 | Google Chrome He | label-wpa.chat.zalo.me | 15:57 | 21:23 |
| 8 | Google Chrome He | chatgpt.com | 16:19 | 21:14 |
| 8 | Google Chrome He | optimizationguide-pa.googleapis.com | 16:24 | 18:57 |

# Attempt 2 (AC-DIST-07, tight redo, PRG-2083)

Capture: dist01-run3-capture-2.pcap, 2,411,747,220 bytes, SHA-256 2300612f8848ac8b6d22f84db30bd2a008dacd9252271738ad8246516bcf8034, kept on Stephen's Mac (~/sdd-dist01-run3/), not committed (size).
Same command, file born 2026-11-14 23:57:47 +07, last written 2026-11-15 01:14:40 +07; tcpdump reported 2,756,652 packets captured, 5,181,157 received by filter, 66,283 dropped by kernel.
Smoke: J-01 23:59 to 00:05, J-02 to J-05 to 00:11 (with recovery started by mistake 00:05 and ended, PRG-2084), idle to 01:12.
Parser change: capture-summarize.py now joins a TLS ClientHello split over TCP segments (Chrome's post-quantum key share pushes the server name into the second segment) and names processes as name:pid.

## Result

- The installation is in the capture: Chrome's DNS and TLS to `sdd-dist01-run3.vercel.app` (23:59:20 to 00:05:12) and TLS to `ougqjivkspuvlluqhhin.supabase.co` (23:59:41), Google sign-in names around 23:59:24 to 00:01:52.
- It is not separable after 00:01:51: from then the everyday Chrome profile's traffic (mail, chat, GitHub, ChatGPT, Zalo, Facebook, Figma and more) runs in the same Chrome network process (one pid, 38395) as the clean profile; Chrome names from before 23:58:36 (cloudconsole, gemini, another supabase.co project) show it was open from the start. Process metadata cannot tell profiles apart.
- Other processes as in attempt 1 (65 processes, among them a headless Chrome, IDE language servers, the VPN daemon), separable by process.
- Known limit (procedure): a client capture never sees the installation's server-side calls from Vercel.

# Attempt 3 (AC-DIST-07, separate Chrome, PRG-2086)

Capture: dist01-run3-capture-3.pcap, 4,745,537,508 bytes, SHA-256 531cf15150551508ca1f4b6900f237907f982d3c2861fe2183e84593c4a4ea40, kept on Stephen's Mac (~/sdd-dist01-run3/), not committed (size).
Same command, file born 2026-11-15 01:23:49 +07, last written 02:53:31 +07; tcpdump reported 4,965,313 packets captured, 64,751,350 received by filter, 426,115 dropped by kernel.
Browser: a separate Chrome 157 instance, `--user-data-dir=~/sdd-dist01-run3/chrome-capture --no-first-run --no-default-browser-check`, no extensions; its network service was pid 22701 (ps, `--utility-sub-type=network.mojom.NetworkService`) and stayed up to the end. The everyday Chrome and other apps ran meanwhile in other pids.
Smoke: Jay signed in with Google, J-01 to J-05 (discovery started), clicking stopped 01:30 +07; then idle to the stop at 02:53.
Method: every TCP ClientHello server name (reassembled across segments), HTTP Host, QUIC v1 Initial server name (decrypted with the RFC 9001 initial keys) and DNS query sent by pid 22701 (capture-summarize.py and capture-quic-sni.py, process name:pid). Pid 22701 ran some DNS itself (7 queries to the router, tagged with the pid); the rest went through the system resolver, which is not attributed.
Cross-check: the live installation's Content-Security-Policy (curl, 2026-11-15) allows the page to connect only to `'self'` and `https://ougqjivkspuvlluqhhin.supabase.co`, scripts and fonts only from `'self'`.
Checked by three agents set to refute it (data fidelity, parser blind spots, unnamed destinations); their corrections are in this text.

## Result: names reached by pid 22701, classified (by the agent; not judged)

Counts are connections (TCP hellos without retransmits; QUIC Initials with a server name).

| Class | Names | When |
|---|---|---|
| Installation's own origin | `sdd-dist01-run3.vercel.app` (5 TCP, all to 216.198.79.131); `ougqjivkspuvlluqhhin.supabase.co` (1 TCP, 1 QUIC; pid 22701's own DNS asked for it) | hellos 01:27:01 to 01:29:11; data until 01:30:06; the last connection then carried one small record a minute until the server closed it at 01:35:06 |
| Google sign-in and its page resources | `accounts.google.com` (TCP, QUIC), `accounts.google.com.vn`, `accounts.youtube.com`, `google.com.vn` (TCP, QUIC), `www.google.com` (TCP, QUIC), `www.gstatic.com` (TCP, QUIC), `fonts.gstatic.com` (QUIC), `play.google.com` (TCP, QUIC), `lh3.googleusercontent.com` (QUIC), `oauthaccountmanager.googleapis.com`, `accountcapabilities-pa.googleapis.com` | 01:27:01 to 01:30:30 |
| Chrome's own services (any page, any profile) | update and component download: `update.googleapis.com`, `clients2.google.com` (TCP and HTTP), `clientservices.googleapis.com`, `clients2.googleusercontent.com`, HTTP `edgedl.me.gvt1.com` and `redirector.gvt1.com`, QUIC `rr1---sn-8pxuuxa-nbozy.gvt1.com`; Safe Browsing: `safebrowsing.google.com`, `safebrowsing.googleapis.com`; others: `optimizationguide-pa`, `content-autofill`, `passwordsleakcheck-pa`, `chromesyncpreview.pa`, `secureconnect-pa.clients6`, `securitydomain-pa`, `chromereporting-pa`, `chromewebstore`, `geminiweb-pa`, `www.googleapis.com`, `clients4.google.com`, `android.clients.google.com`, `m.google.com`, `beacons.gcp.gvt2.com` | 01:27:01 to 02:31:48 |
| Other | none | |

- Every remote address pid 22701 exchanged packets with (44, all IPv4) carries one of these names, except the router's DNS (192.168.101.1:53). Pid 22701 used only TCP 443, TCP 80, UDP 443 and UDP 53; no DNS-over-HTTPS name appears. All its hellos carry an ECH extension, but as Chrome's GREASE: the outer server names above are the real ones. 21 QUIC flows had no decryptable Initial; their addresses are Google's, named by the hellos above.
- During the idle hour (after 01:31:41) pid 22701 opened no connection to the installation's names. It opened QUIC to Google only: `clients4.google.com` 01:46, Google update addresses 01:57 and 01:58, `safebrowsing.googleapis.com` 02:01 and 02:31, `clientservices.googleapis.com` 02:27, with the DNS lookups before them. A plain HTTP connection to `edgedl.me.gvt1.com` stayed open without data until 01:40. Requests on connections already open are encrypted and not visible.
- Limits: 426,115 packets dropped by the kernel; some packets carry no process metadata and are not attributed (none of the unattributed hellos names the installation); Google names are classed by what they are, as the capture cannot tell a page's call from the browser's own (the CSP above forbids the page any call beyond its origin and its Supabase project); server-side calls the installation makes from Vercel are not visible to a client capture (procedure, known limit).
