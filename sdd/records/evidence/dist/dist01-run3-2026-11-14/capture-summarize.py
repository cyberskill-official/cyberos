"""Summarize an Apple pcapng capture: DNS query names and TLS SNI per process, with first/last time.
Usage: python3 -I pcapsum.py capture.pcap out.json"""
import json, mmap, struct, sys, collections, ipaddress

path, out = sys.argv[1], sys.argv[2]
f = open(path, 'rb'); m = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
end = len(m); off = 0; E = '<'
ifaces = []          # (linktype, tsres)
procs = []           # process info blocks, in order: name
sni = collections.defaultdict(lambda: [0, None, None, set()])   # (proc, name) -> count, first, last, dst ips
dnsq = collections.defaultdict(lambda: [0, None, None])
quic = collections.defaultdict(lambda: [0, None, None])          # (proc, dstip) -> ...
answers = collections.defaultdict(set)                            # ip -> names
stats = collections.Counter()
pend = {}                                                          # (src, sport, dst) -> partial ClientHello

def opts(buf, o):
    while o + 4 <= len(buf):
        code, ln = struct.unpack_from(E + 'HH', buf, o)
        if code == 0: break
        yield code, buf[o + 4:o + 4 + ln]
        o += 4 + ((ln + 3) & ~3)

def qname(d, o, depth=0):
    labels = []
    while o < len(d) and depth < 20:
        ln = d[o]
        if ln == 0: return '.'.join(labels), o + 1
        if ln & 0xC0 == 0xC0:
            p = ((ln & 0x3F) << 8) | d[o + 1]
            n, _ = qname(d, p, depth + 1); labels.append(n); return '.'.join(labels), o + 2
        labels.append(d[o + 1:o + 1 + ln].decode('ascii', 'replace')); o += 1 + ln
    return '.'.join(labels), o

def bump(tab, key, t):
    r = tab[key]; r[0] += 1
    r[1] = t if r[1] is None else min(r[1], t); r[2] = t if r[2] is None else max(r[2], t)
    return r

def parse_dns(d, proc, t):
    if len(d) < 12: return
    flags, qd, an = struct.unpack_from('>HHH', d, 2)
    o = 12; names = []
    for _ in range(qd):
        n, o = qname(d, o); o += 4; names.append(n)
    if not flags & 0x8000:
        for n in names: bump(dnsq, (proc, n.lower()), t)
        return
    for _ in range(an):
        if o >= len(d): break
        n, o = qname(d, o)
        if o + 10 > len(d): break
        typ, _, _, rdl = struct.unpack_from('>HHIH', d, o); o += 10
        if typ == 1 and rdl == 4: answers[str(ipaddress.ip_address(d[o:o + 4]))].add(n.lower())
        if typ == 28 and rdl == 16: answers[str(ipaddress.ip_address(d[o:o + 16]))].add(n.lower())
        o += rdl

def parse_sni(p):
    if len(p) < 43 or p[0] != 0x16 or p[5] != 1: return None
    o = 43
    o += 1 + p[o]                                   # session id
    if o + 2 > len(p): return None
    o += 2 + struct.unpack_from('>H', p, o)[0]      # cipher suites
    if o >= len(p): return None
    o += 1 + p[o]                                   # compression
    if o + 2 > len(p): return None
    ext_end = o + 2 + struct.unpack_from('>H', p, o)[0]; o += 2
    while o + 4 <= min(ext_end, len(p)):
        et, el = struct.unpack_from('>HH', p, o); o += 4
        if et == 0 and o + 5 <= len(p):
            nl = struct.unpack_from('>H', p, o + 3)[0]
            return p[o + 5:o + 5 + nl].decode('ascii', 'replace').lower()
        o += el
    return None

def packet(lt, data, proc, t):
    if lt == 1:
        if len(data) < 14: return
        et = struct.unpack_from('>H', data, 12)[0]; ip = data[14:]
        if et == 0x8100: et = struct.unpack_from('>H', data, 16)[0]; ip = data[18:]
    elif lt == 0:
        ip = data[4:]; et = 0x0800 if (ip and ip[0] >> 4 == 4) else 0x86DD
    elif lt in (12, 101):
        ip = data; et = 0x0800 if (ip and ip[0] >> 4 == 4) else 0x86DD
    else:
        stats['linktype %d' % lt] += 1; return
    if not ip: return
    if ip[0] >> 4 == 4:
        hl = (ip[0] & 15) * 4; proto = ip[9]; src = ip[12:16]; dst = str(ipaddress.ip_address(ip[16:20])); l4 = ip[hl:]
    elif ip[0] >> 4 == 6 and len(ip) >= 40:
        proto = ip[6]; src = ip[8:24]; dst = str(ipaddress.ip_address(ip[24:40])); l4 = ip[40:]
    else:
        return
    if proto == 17 and len(l4) >= 8:
        sp, dp = struct.unpack_from('>HH', l4, 0)
        if 53 in (sp, dp): parse_dns(l4[8:], proc, t); stats['dns'] += 1
        elif dp == 443: bump(quic, (proc, dst), t); stats['quic'] += 1
    elif proto == 6 and len(l4) >= 20:
        sp, dp = struct.unpack_from('>HH', l4, 0); doff = (l4[12] >> 4) * 4
        if dp == 443:
            # ClientHello can span TCP segments (Chrome's post-quantum key share): join until the TLS record is whole
            pay = bytes(l4[doff:]); key = (src, sp, dst)
            if key in pend: pay = pend.pop(key) + pay
            elif not (len(pay) > 5 and pay[0] == 0x16 and pay[5] == 1): return
            if len(pay) < 5 + struct.unpack_from('>H', pay, 3)[0] and len(pay) < 20000:
                pend[key] = pay; return
            n = parse_sni(pay)
            if n: bump(sni, (proc, n), t)[3].add(dst); stats['clienthello'] += 1
        elif dp == 80 and l4[doff:doff + 4] in (b'GET ', b'POST', b'HEAD'):
            host = [l for l in l4[doff:doff + 2000].split(b'\r\n') if l.lower().startswith(b'host:')]
            bump(sni, (proc, 'http:' + (host[0][5:].strip().decode('ascii', 'replace') if host else dst)), t)

while off + 12 <= end:
    btype, blen = struct.unpack_from(E + 'II', m, off)
    if btype == 0x0A0D0D0A:
        E = '<' if m[off + 8:off + 12] == b'\x4d\x3c\x2b\x1a' else '>'
        btype, blen = struct.unpack_from(E + 'II', m, off)
    if blen < 12: break
    body = m[off + 8:off + blen - 4]
    if btype == 1:
        lt = struct.unpack_from(E + 'H', body, 0)[0]; res = 6
        for c, v in opts(body, 8):
            if c == 9: res = v[0]
        ifaces.append((lt, res))
    elif btype == 0x80000001:
        pid = struct.unpack_from(E + 'I', body, 0)[0]; name = str(pid)
        for c, v in opts(body, 4):
            if c == 2: name = v.split(b'\0')[0].decode('utf-8', 'replace')
        procs.append("%s:%d" % (name, pid))
    elif btype == 6:
        iid, th, tl, cap, orig = struct.unpack_from(E + 'IIIII', body, 0)
        lt, res = ifaces[iid] if iid < len(ifaces) else (1, 6)
        ts = ((th << 32) | tl) / (10 ** res if not res & 0x80 else 2 ** (res & 0x7F))
        data = body[20:20 + cap]; proc = '?'
        for c, v in opts(body, 20 + ((cap + 3) & ~3)):
            if c in (0x8001, 0x8003) and len(v) >= 4:
                i = struct.unpack_from(E + 'I', v, 0)[0]
                if i < len(procs): proc = procs[i]
                if c == 0x8003: break
        stats['packets'] += 1
        try: packet(lt, data, proc, ts)
        except Exception: stats['errors'] += 1
    off += blen

def rows(tab, extra=None):
    return [dict(proc=k[0], name=k[1], count=v[0], first=v[1], last=v[2], **(extra(k, v) if extra else {}))
            for k, v in sorted(tab.items(), key=lambda kv: -kv[1][0])]
json.dump(dict(stats=stats, interfaces=ifaces, processes=sorted(set(procs)),
               sni=rows(sni, lambda k, v: dict(dst=sorted(v[3])[:5])), dns=rows(dnsq),
               quic=rows(quic, lambda k, v: dict(names=sorted(answers.get(k[1], []))))),
          open(out, 'w'), indent=1, default=list)
print(stats)
