"""Per-process hello scan of an Apple pcapng capture: TCP ClientHello SNI (reassembled by sequence) and QUIC v1 Initial SNI
(decrypted with the RFC 9001 initial keys), with ECH extension presence. macOS only (CommonCrypto).
Usage: python3 -I capture-quic-sni.py capture.pcap PID out.json"""
import mmap, struct, sys, collections, ipaddress, ctypes, hmac, hashlib, json
cc = ctypes.CDLL('/usr/lib/system/libcommonCrypto.dylib')
def ecb(key, block):
    out = ctypes.create_string_buffer(len(block)); mv = ctypes.c_size_t()
    r = cc.CCCrypt(0, 0, 2, key, len(key), None, block, len(block), out, len(block), ctypes.byref(mv)); assert r == 0
    return out.raw
def hkdf_extract(salt, ikm): return hmac.new(salt, ikm, hashlib.sha256).digest()
def expand_label(sec, label, ln):
    full = b'tls13 ' + label
    info = struct.pack('>H', ln) + bytes([len(full)]) + full + b'\0'
    out = b''; t = b''; i = 1
    while len(out) < ln:
        t = hmac.new(sec, t + info + bytes([i]), hashlib.sha256).digest(); out += t; i += 1
    return out[:ln]
SALT1 = bytes.fromhex('38762cf7f55934b34d179ae6a4c80cadccbb7f0a')
SALT2 = bytes.fromhex('0dede3def700a6db819381be6e269dcbf9bd2ed9')
def varint(b, o):
    l = 1 << (b[o] >> 6); v = b[o] & 0x3f
    for i in range(1, l): v = (v << 8) | b[o + i]
    return v, o + l
def quic_initial(d):
    """returns list of (dcid, version, [(offset,data)]) for each client Initial in datagram"""
    res = []; o = 0
    while o < len(d) and d[o] & 0x80:
        b0 = d[o]; ver = struct.unpack_from('>I', d, o + 1)[0]
        ptype = (b0 >> 4) & 3
        p = o + 5; dl = d[p]; dcid = bytes(d[p + 1:p + 1 + dl]); p += 1 + dl
        sl = d[p]; p += 1 + sl
        isinit = (ver == 1 and ptype == 0) or (ver == 0x6b3343cf and ptype == 1)
        if isinit:
            tl, p = varint(d, p); p += tl
        ln, p = varint(d, p)
        if not isinit: o = p + ln; continue
        salt, lab = (SALT1, b'quic ') if ver == 1 else (SALT2, b'quicv2 ')
        cis = expand_label(hkdf_extract(salt, dcid), b'client in', 32)
        key = expand_label(cis, lab + b'key', 16); iv = expand_label(cis, lab + b'iv', 12); hp = expand_label(cis, lab + b'hp', 16)
        mask = ecb(hp, bytes(d[p + 4:p + 20]))
        fb = b0 ^ (mask[0] & 0x0f); pnl = (fb & 3) + 1
        pn = int.from_bytes(bytes(x ^ y for x, y in zip(d[p:p + pnl], mask[1:1 + pnl])), 'big')
        ct = bytes(d[p + pnl:p + ln - 16])
        nonce = (int.from_bytes(iv, 'big') ^ pn).to_bytes(12, 'big')
        ks = b''.join(ecb(key, nonce + struct.pack('>I', 2 + i)) for i in range((len(ct) + 15) // 16))
        pt = bytes(x ^ y for x, y in zip(ct, ks))
        frames = []; q = 0
        try:
            while q < len(pt):
                ft = pt[q]
                if ft in (0, 1): q += 1
                elif ft in (2, 3):
                    q += 1; _, q = varint(pt, q); _, q = varint(pt, q); n, q = varint(pt, q); _, q = varint(pt, q)
                    for _ in range(n): _, q = varint(pt, q); _, q = varint(pt, q)
                    if ft == 3:
                        for _ in range(3): _, q = varint(pt, q)
                elif ft == 6:
                    q += 1; off, q = varint(pt, q); l, q = varint(pt, q); frames.append((off, pt[q:q + l])); q += l
                else: frames.append(('?frame', ft)); break
        except IndexError: frames.append(('?trunc', q))
        res.append((dcid, ver, frames)); o = p + ln
    return res
def ch_info(p):
    """p: handshake msg bytes starting at type(1). returns (sni, ext list)"""
    if len(p) < 38 or p[0] != 1: return None
    o = 4 + 2 + 32; o += 1 + p[o]; o += 2 + struct.unpack_from('>H', p, o)[0]; o += 1 + p[o]
    ee = o + 2 + struct.unpack_from('>H', p, o)[0]; o += 2; sni = None; exts = []
    while o + 4 <= min(ee, len(p)):
        et, el = struct.unpack_from('>HH', p, o); o += 4
        exts.append((et, el))
        if et == 0: nl = struct.unpack_from('>H', p, o + 3)[0]; sni = p[o + 5:o + 5 + nl].decode('ascii', 'replace').lower()
        o += el
    return sni, exts

path = sys.argv[1]; PID = int(sys.argv[2])
f = open(path, 'rb'); m = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
end = len(m); off = 0; E = '<'; ifaces = []; procs = []
st = collections.Counter()
tcp = {}      # flow -> dict(syn_ts, segs{seq:payload}, dport)
quicc = collections.defaultdict(lambda: dict(frames=[], dst=None, t=None, ver=None, n=0))
udp_ports = collections.Counter(); other = collections.Counter()
inst_other = []
while off + 12 <= end:
    btype, blen = struct.unpack_from(E + 'II', m, off)
    if btype == 0x0A0D0D0A:
        E = '<' if m[off + 8:off + 12] == b'\x4d\x3c\x2b\x1a' else '>'; btype, blen = struct.unpack_from(E + 'II', m, off)
    if blen < 12: break
    if btype == 1:
        body = m[off + 8:off + blen - 4]; ifaces.append(struct.unpack_from(E + 'H', body, 0)[0])
    elif btype == 0x80000001:
        procs.append(struct.unpack_from(E + 'I', m, off + 8)[0])
    elif btype == 6:
        body = m[off + 8:off + blen - 4]
        iid, th, tl, cap, orig = struct.unpack_from(E + 'IIIII', body, 0)
        lt = ifaces[iid]; t = ((th << 32) | tl) / 1e6
        o = 20 + ((cap + 3) & ~3); p1 = p3 = None
        while o + 4 <= len(body):
            c, ln = struct.unpack_from(E + 'HH', body, o)
            if c == 0: break
            if c in (0x8001, 0x8003) and ln >= 4:
                i = struct.unpack_from(E + 'I', body, o + 4)[0]; pid = procs[i] if i < len(procs) else None
                if c == 0x8001: p1 = pid
                else: p3 = pid
            o += 4 + ((ln + 3) & ~3)
        parser_pid = p3 if p3 is not None else p1   # parser: last of 8001/8003 seen, break at 8003
        mine = PID in (p1, p3)
        if mine and parser_pid != PID: st['pid in 8001/8003 but parser picks other'] += 1
        if p1 is None and p3 is None: st['no proc meta'] += 1
        data = body[20:20 + cap]
        if lt == 1:
            et = struct.unpack_from('>H', data, 12)[0]; ip = data[14:]
            if et == 0x8100: st['vlan'] += 1; et = struct.unpack_from('>H', data, 16)[0]; ip = data[18:]
        elif lt == 0: ip = data[4:]
        else: st['lt%d' % lt] += 1; off += blen; continue
        if not ip: off += blen; continue
        v = ip[0] >> 4
        if v == 4: hl = (ip[0] & 15) * 4; proto = ip[9]; src = bytes(ip[12:16]); dst = str(ipaddress.ip_address(bytes(ip[16:20]))); l4 = ip[hl:]
        elif v == 6: proto = ip[6]; src = bytes(ip[8:24]); dst = str(ipaddress.ip_address(bytes(ip[24:40]))); l4 = ip[40:]
        else: off += blen; continue
        if v == 6 and proto not in (6, 17): st['ipv6 nexthdr %d' % proto] += 1
        if mine:
            st['ipv%d' % v] += 1; st['lt%d' % lt] += 1
            if proto == 17:
                sp, dp = struct.unpack_from('>HH', l4, 0); udp_ports[dp] += 1
                pl = bytes(l4[8:])
                if pl and pl[0] & 0x80 and dp != 53:
                    try:
                        for dcid, ver, fr in quic_initial(pl):
                            k = (src, sp, dst, dp, dcid); q = quicc[k]; q['frames'] += fr; q['dst'] = dst; q['ver'] = ver; q['n'] += 1
                            q['t'] = t if q['t'] is None else q['t']
                    except Exception as e: st['quic err ' + type(e).__name__] += 1
            elif proto == 6:
                sp, dp, seq = struct.unpack_from('>HHI', l4, 0); fl = l4[13]; doff = (l4[12] >> 4) * 4
                k = (src, sp, dst, dp)
                if fl & 2 and not fl & 16: tcp[k] = dict(t=t, isn=seq, segs={}, dup=0)
                pay = bytes(l4[doff:])
                if pay and k in tcp:
                    s = tcp[k]
                    if seq in s['segs']: s['dup'] += 1
                    elif len(s['segs']) < 12: s['segs'][seq] = pay
                elif pay: st['tcp data no syn'] += 1
            else: other[proto] += 1
        else:
            # installation-relevant hellos attributed elsewhere
            if proto == 6 and len(l4) >= 20:
                doff = (l4[12] >> 4) * 4; pay = bytes(l4[doff:doff + 2000])
                if b'ougqjivkspuvlluqhhin' in pay or b'sdd-dist01-run3' in pay:
                    inst_other.append((t, p1, p3, dst, struct.unpack_from('>H', l4, 2)[0]))
            if dst in ('104.18.38.10', '172.64.149.246', '216.198.79.131'): st['pkts to inst IPs from pid %s/%s' % (p1, p3)] += 1
    off += blen
# TCP: reassemble
hellos = []
for k, s in tcp.items():
    segs = s['segs']; stream = b''; nxt = s['isn'] + 1
    while nxt in segs: stream += segs[nxt]; nxt += len(segs[nxt])
    if len(segs) and not stream: st['tcp gap at start'] += 1
    if not stream: st['tcp flow no data (dport %d)' % k[3]] += 1; continue
    if stream[0] == 0x16 and stream[5] == 1:
        rl = struct.unpack_from('>H', stream, 3)[0]
        info = ch_info(stream[5:5 + rl])
        sni, exts = info if info else (None, [])
        hellos.append(dict(t=s['t'], dst=k[2], dport=k[3], sni=sni, ech=[e for e in exts if e[0] == 0xfe0d], complete=len(stream) >= 5 + rl, dup=s['dup']))
    else:
        hellos.append(dict(t=s['t'], dst=k[2], dport=k[3], sni=None, first=stream[:8].hex(), ech=[]))
qs = []
for k, q in quicc.items():
    buf = bytearray(4000); have = set()
    for fr in q['frames']:
        if isinstance(fr[0], int):
            o, dd = fr
            if o + len(dd) <= 4000: buf[o:o + len(dd)] = dd; have.update(range(o, o + len(dd)))
    n = 0
    while n in have: n += 1
    info = None
    if n >= 4 and buf[0] == 1:
        ln = int.from_bytes(buf[1:4], 'big')
        if n >= 4 + ln: info = ch_info(bytes(buf[:4 + ln]))
    qs.append(dict(t=q['t'], dst=k[2], dport=k[3], ver=q['ver'], pkts=q['n'], contig=n, sni=info[0] if info else None,
                   ech=[e for e in info[1] if e[0] == 0xfe0d] if info else None, bad=[f for f in q['frames'] if not isinstance(f[0], int)]))
json.dump(dict(stats=st, udp_ports=udp_ports, other_proto=other, tcp_hellos=sorted(hellos, key=lambda h: h['t']),
               quic=sorted(qs, key=lambda h: h['t']), inst_other=inst_other), open(sys.argv[3], 'w'), indent=1, default=str)
print(st)
