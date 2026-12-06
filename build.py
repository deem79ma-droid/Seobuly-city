import glob, os, sys, hashlib, json
root = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(root, 'src')
import re
# 폰에서 받으면 이름이 "70_net-6.js", "70_net (1).js" 처럼 바뀔 때가 있다 → 같은 파일이 두 벌이면 게임이 멈춘다.
# 그래서 이름 뒤 숫자를 떼고 같은 파일끼리 묶은 뒤, 첫 줄 "// @v 숫자"가 가장 큰 것(같으면 나중 이름) 하나만 쓴다.
def _base(path): return re.sub(r'(\s*\(\d+\)|-\d+)+\.js$', '.js', os.path.basename(path))
def _ver(path):
    with open(path, encoding='utf-8') as fh: m = re.match(r'//\s*@v\s*(\d+)', fh.readline())
    return int(m.group(1)) if m else 0
_pick = {}
for f in sorted(glob.glob(src + '/[0-9]*.js')):
    b = _base(f); cur = _pick.get(b)
    if cur is None or (_ver(f), f) >= (_ver(cur), cur): _pick[b] = f
_dups = [f for f in glob.glob(src + '/[0-9]*.js') if f not in _pick.values()]
if _dups: print('중복 파일 무시:', ', '.join(os.path.basename(f) for f in sorted(_dups)))
# ---- src/game.js 가 있으면 그 파일 하나만 쓴다 (나눠진 00_~99_ 파일은 무시) ----
_one = os.path.join(src, 'game.js')
if os.path.exists(_one):
    _pick = {'game.js': _one}; print('src/game.js 하나로 빌드 (00_~99_ 파일은 쓰지 않음)')
js = '\n'.join(open(_pick[b], encoding='utf-8').read() for b in sorted(_pick))
# ---- 복작복작 미니서울: 실제 서울 데이터(src/seoul_data.js)를 게임 코드 안 표시 자리에 넣는다 ----
_sd = os.path.join(src, 'seoul_data.js')
if '/*__SEOUL_DATA__*/' in js:
    if not os.path.exists(_sd): raise SystemExit('src/seoul_data.js 가 없습니다 (tools/seoul/step*.py 로 만드세요)')
    # 용량 줄이기: 지도 데이터는 index.html 안에 넣지 않고 seoul/ 폴더의 압축 잘 되는 파일로 따로 내려받는다
    #   seoul/geo.json  (도로·구·물·역 등, gzip/brotli로 약 1/4)  · seoul/blocks.bin (블록 Int32 ×2 = 0.5m 단위) · seoul/dem.bin (표고 Uint8)
    import struct as _st, base64 as _b64, hashlib as _hl
    _txt = open(_sd, encoding='utf-8').read(); _d = json.loads(_txt[_txt.index('{'):_txt.rindex('}') + 1])
    _bl = _d.pop('BLOCKS'); _blb = _st.pack('<%di' % len(_bl), *[int(round(v * 2)) for v in _bl])
    _dem = _b64.b64decode(_d['DEM'].pop('b64'))
    _gj = json.dumps(_d, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    _SEOUL_FILES = {'geo.json': _gj, 'blocks.bin': _blb, 'dem.bin': _dem}
    _ver = _hl.sha256(_gj + _blb + _dem).hexdigest()[:10]
    _sizes = {k: len(v) for k, v in _SEOUL_FILES.items()}
    _loader = open(os.path.join(root, 'src', 'seoul_loader.js'), encoding='utf-8').read().replace('__SEOUL_VER__', _ver).replace('__SEOUL_SIZES__', json.dumps(_sizes))
    js = js.replace('/*__SEOUL_DATA__*/', _loader, 1)

# ================= 빌드 검사: 주석에 먹힌 코드 찾기 =================
# "코드; // 설명 const x = 1; foo();" 처럼 한 줄 뒤쪽 주석 안에 코드가 들어가면 그 코드는 조용히 죽는다
# (에러도 안 난다). 파일을 합치거나 줄바꿈이 사라질 때 생기는 실수라서, 배포 전에 걸러낸다.
#   끄기: SKIPCHECK=1
def _line_comment_at(line):
    """한 줄에서 문자열 밖의 '//' 위치를 찾는다 (없으면 -1). 정규식 리터럴까지는 보지 않는다."""
    q = None; i = 0; n = len(line)
    while i < n:
        c = line[i]
        if q:
            if c == '\\': i += 2; continue
            if c == q: q = None
        elif c in '\'"`': q = c
        elif c == '/' and line[i:i + 2] == '//': return i
        i += 1
    return -1
_CODEISH = re.compile(r'(\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=|\b[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\([^()]*\)\s*;|\b[A-Za-z_$][\w$.]*\s*=[^=][^;]*;)')
def _swallowed(files):
    bad = []
    for f in files:
        for no, line in enumerate(open(f, encoding='utf-8').read().split('\n'), 1):
            k = _line_comment_at(line)
            if k <= 0 or not line[:k].strip(): continue  # 줄 맨 앞 주석은 설명글
            cm = line[k + 2:].strip()
            if _CODEISH.search(cm) and re.search(r'[가-힣]', cm) and (cm.endswith((';', '}')) or re.search(r';\s*//', cm)):
                bad.append((os.path.basename(f), no, cm[:90]))
    return bad
if os.environ.get('SKIPCHECK') != '1':
    _bad = _swallowed(sorted(_pick.values()))
    if _bad:
        print('\n❌ 주석 안에 코드가 먹혔을 가능성이 있는 줄 (줄바꿈이 빠진 것 같음):')
        for fn, no, cm in _bad: print(f'   {fn}:{no}  // {cm}')
        print('   → 해당 줄에서 코드 앞에 줄바꿈을 넣거나, 일부러 쓴 거라면 SKIPCHECK=1 로 빌드하세요.')
        raise SystemExit(1)

# ---- 관리자 공개키 ----
# 관리자 비밀번호는 코드/저장소에 넣지 않는다. ADMIN_PW(평문)는 환경변수/GitHub 시크릿으로만 전달되고,
# 빌드 결과물에는 Ed25519 "공개키"만 들어간다 (서명 검증용, 공개돼도 안전).
#   seed = PBKDF2-HMAC-SHA256(pw, 'sbc3d-admin-ed25519-v2', 150000, 32)  → 개인키 (관리자 브라우저에서만 계산)
#   pub  = Ed25519 공개키(seed)
# ADMIN_PUB(64 hex)를 직접 넘겨도 된다.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from adminkey import ed25519_pub, admin_seed
pub = os.environ.get('ADMIN_PUB', '').strip().lower()
pw = os.environ.get('ADMIN_PW', '')
if not pub and pw:
    pub = ed25519_pub(admin_seed(pw)).hex()
if pub and (len(pub) != 64 or any(c not in '0123456789abcdef' for c in pub)):
    raise SystemExit('ADMIN_PUB must be 64 hex chars')
js = js.replace("'__ADMIN_PUB__'", "'" + pub + "'")
# ---- 게임 서버 주소 (GitHub Actions가 Cloudflare에 서버를 배포한 뒤 넣어준다. 없으면 P2P) ----
srv = os.environ.get('SERVER_URL', '').strip().rstrip('/')
if srv and not srv.startswith('http'): srv = 'https://' + srv
js = js.replace("'__SERVER_URL__'", "'" + srv.replace("'", '') + "'") if srv else js
out_dir = os.environ.get('OUT_DIR', root)
os.makedirs(out_dir, exist_ok=True)
open(os.path.join(out_dir, 'game.mjs'), 'w', encoding='utf-8').write(js)
tpl = open(os.path.join(src, 'template.html'), encoding='utf-8').read()
# ---- 사이트 주소 (canonical · og:url · og:image · sitemap). GitHub Actions가 Cloudflare Pages 주소를 넣어준다 ----
site = (os.environ.get('SITE_URL', '').strip() or 'https://absolute-thing.pages.dev').rstrip('/')
if not site.startswith('http'): site = 'https://' + site
tpl = tpl.replace('__SITE_URL__', site.replace('"', ''))
# ---- 이모티콘 전부 지우기 (저퀄리티 느낌 → 글씨·직접 그린 아이콘으로) ----
# ★☆ 같은 기호는 남긴다 (수배 별 등). 이모티콘 뒤에 붙은 공백 하나도 같이 지운다.
_KEEP = set('★☆✓✔✕✖✦▲▼◀▶●○◆◇■□')
_EMO = re.compile('[\U0001F000-\U0001FAFF\u2600-\u27BF\u2300-\u23FF\u2B00-\u2BFF\u21A9\u21AA\u2139\u203C\u2049\u3297\u3299]')
def _strip(t):
    out = []; i = 0; n = len(t)
    while i < n:
        ch = t[i]
        if _EMO.match(ch) and ch not in _KEEP:
            i += 1
            while i < n and t[i] in '\uFE0F\u200D\u20E3' or (i < n and t[i - 1] == '\u200D' and _EMO.match(t[i])): i += 1
            if i < n and t[i] == ' ': i += 1
            continue
        if ch in '\uFE0F\u20E3': i += 1; continue
        out.append(ch); i += 1
    return ''.join(out)
if os.environ.get('KEEP_EMOJI') != '1':
    js = _strip(js); tpl = _strip(tpl)
    open(os.path.join(out_dir, 'game.mjs'), 'w', encoding='utf-8').write(js)
# ---- 용량 줄이기: esbuild로 압축 (공백·주석 제거 + 변수 이름 줄이기) ----
# 화면에 들어가는 코드만 압축한다. 위아래 검사는 원본 js로 한다. 끄기: MINIFY=0
def _minify(code):
    if os.environ.get('MINIFY', '1') == '0': return code
    import shutil as _s, subprocess as _p
    exe = _s.which('esbuild')
    cmd = [exe] if exe else (['npx', '--yes', 'esbuild@0.24.2'] if _s.which('npx') else None)
    if not cmd: print('압축 생략 (esbuild 없음)'); return code
    try:
        r = _p.run(cmd + ['--minify', '--charset=utf8', '--loader=js', '--legal-comments=none', '--log-level=error'],
                   input=code.encode('utf-8'), capture_output=True, timeout=300)
        m = r.stdout.decode('utf-8')
        if r.returncode or len(m) < len(code) // 4:
            print('압축 실패 → 원본 사용:', r.stderr.decode('utf-8', 'replace')[:500]); return code
        print('압축: %d KB → %d KB' % (len(code.encode()) // 1024, len(m.encode()) // 1024))
        return m.strip()
    except Exception as e:
        print('압축 생략:', e); return code
jsm = _minify(js)
# 용량 줄이기: 게임 코드는 index.html 밖 app.<지문>.mjs 파일로 (브라우저가 따로 캐시 · index.html은 가볍게). 끄기: INLINE_JS=1
if os.environ.get('INLINE_JS') != '1' and re.search(r'<script type="module">\s*/\*__JS__\*/\s*</script>', tpl):
    _an = 'app.' + hashlib.sha256(jsm.encode('utf-8')).hexdigest()[:10] + '.mjs'
    for _old in glob.glob(os.path.join(out_dir, 'app.*.mjs')): os.remove(_old)
    open(os.path.join(out_dir, _an), 'w', encoding='utf-8').write(jsm)
    tpl = re.sub(r'<script type="module">\s*/\*__JS__\*/\s*</script>', '<script type="module" src="%s"></script>' % _an, tpl, count=1)
    jsm = ''
    print('게임 코드 →', _an, '%d KB' % (os.path.getsize(os.path.join(out_dir, _an)) // 1024))
if not jsm and '/*__JS__*/' not in tpl: out = tpl
elif '/*__JS__*/' in tpl:
    out = tpl.replace('/*__JS__*/', jsm, 1)
elif '/*__GAME_JS__*/' in tpl:
    out = tpl.replace('/*__GAME_JS__*/', jsm, 1)
else:
    raise SystemExit('template is missing /*__JS__*/ (or /*__GAME_JS__*/)')
# ================= 보안: CDN 파일 무결성(SRI) + 콘텐츠 보안 정책(CSP) =================
# SRI: 빌드할 때 CDN 파일을 받아 지문(sha384)을 찍어 둔다 → CDN 파일이 바뀌거나 조작되면 브라우저가 실행을 거부한다.
#      (빌드하는 곳이 인터넷에 못 붙으면 SRI만 빼고 정상 빌드. SRI=0 으로 끌 수 있다)
# CSP: 이 페이지가 실행할 수 있는 스크립트(우리 코드 지문 + 허용한 CDN)와 접속할 수 있는 서버를 정해 둔다
#      → 채팅·이름 등에 악성 코드가 섞여 들어와도 실행되지 않는다 (XSS 차단)
import base64, urllib.request, urllib.parse
PEER = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js'
TROOT = 'https://cdn.jsdelivr.net/npm/three@0.160.0/'
def _sri(data): return 'sha384-' + base64.b64encode(hashlib.sha384(data).digest()).decode()
def _fetch(url):
    loc = os.environ.get('SRI_LOCAL_THREE')  # 테스트용: three 파일을 로컬 폴더에서 읽는다
    if loc and url.startswith(TROOT): return open(os.path.join(loc, url[len(TROOT):]), 'rb').read()
    if os.environ.get('SRI_LOCAL_PEER') and url == PEER: return open(os.environ['SRI_LOCAL_PEER'], 'rb').read()
    req = urllib.request.Request(url, headers={'User-Agent': 'seobuly-build', 'Accept-Encoding': 'identity'})
    with urllib.request.urlopen(req, timeout=25) as r:
        if r.status != 200: raise RuntimeError('HTTP %d' % r.status)
        return r.read()
sri = {}
if os.environ.get('SRI', '1') != '0':
    try:
        pj = _fetch(PEER)
        if b'Peer' not in pj or len(pj) < 20000: raise RuntimeError('peerjs 파일이 이상함')
        sri[PEER] = _sri(pj)
        todo = [TROOT + 'build/three.module.js'] + [TROOT + 'examples/jsm/' + m for m in re.findall(r"from 'three/addons/([^']+)'", js)]
        seen = set()
        while todo:
            u = todo.pop()
            if u in seen: continue
            seen.add(u); data = _fetch(u)
            if len(data) < 200: raise RuntimeError('파일이 너무 작음: ' + u)
            sri[u] = _sri(data)
            for rel in re.findall(r"""(?:from|import)\s*['"](\.{1,2}/[^'"]+)['"]""", data.decode('utf-8', 'replace')):
                todo.append(urllib.parse.urljoin(u, rel))
        print('SRI: CDN 파일', len(sri), '개 지문 등록')
    except Exception as e:
        print('SRI 생략 (CDN에 연결할 수 없음):', e); sri = {}
_pa = (' integrity="%s" crossorigin="anonymous"' % sri[PEER]) if PEER in sri else ''
out = out.replace(' __SRI_PEERJS__', _pa).replace('__SRI_PEERJS2__', _pa)
if sri:
    def _imap(mm):
        o = json.loads(mm.group(1)); o['integrity'] = {u: h for u, h in sri.items() if u.startswith(TROOT)}
        return '<script type="importmap">' + json.dumps(o, separators=(',', ':')) + '</script>'
    out = re.sub(r'<script type="importmap">(.*?)</script>', _imap, out, count=1, flags=re.S)
_inl = re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', out, flags=re.S)
_hs = ' '.join("'sha256-%s'" % base64.b64encode(hashlib.sha256(x.encode('utf-8')).digest()).decode() for x in _inl)
_conn = ["'self'", 'https://0.peerjs.com', 'wss://0.peerjs.com', 'https://cdn.jsdelivr.net']
if srv:
    _h = urllib.parse.urlparse(srv).netloc
    if _h: _conn += ['https://' + _h, 'wss://' + _h]
CSP = '; '.join([
    "default-src 'self'",
    "script-src 'self' " + _hs + ' https://cdn.jsdelivr.net https://unpkg.com',
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    'connect-src ' + ' '.join(_conn),
    "media-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-src 'none'", "manifest-src 'self'",
    'upgrade-insecure-requests',
])
if os.environ.get('CSP') == '0': CSP = ''
out = out.replace('<meta http-equiv="Content-Security-Policy" content="__CSP__">\n', ('<meta http-equiv="Content-Security-Policy" content="%s">\n' % CSP) if CSP else '')
# 인라인 스크립트를 넣은 뒤 script-src 해시를 다시 찍는다.
# 템플릿에 예전 배포본의 sha256이 그대로 있어도, 합쳐진 게임 코드와 맞춘다.
def _csp_hashes(html):
    bodies = re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', html, flags=re.S)
    if not bodies:
        raise SystemExit('no inline scripts to hash')
    parts = []
    for body in bodies:
        digest = hashlib.sha256(body.encode('utf-8')).digest()
        parts.append("'sha256-%s'" % base64.b64encode(digest).decode('ascii'))
    return ' '.join(parts)
def _rewrite_csp(html):
    hashed = _csp_hashes(html)
    def repl(m):
        policy = re.sub(
            r"script-src [^;]*",
            "script-src 'self' " + hashed + " https://cdn.jsdelivr.net https://unpkg.com",
            m.group(1),
            count=1,
        )
        return 'content="' + policy + '"'
    rewritten, n = re.subn(r'content="(default-src[^"]*)"', repl, html, count=1)
    if n != 1 and os.environ.get('CSP') != '0':
        raise SystemExit('CSP script-src hash was not rewritten')
    return rewritten
if os.environ.get('CSP') != '0':
    out = _rewrite_csp(out)
open(os.path.join(out_dir, 'index.html'), 'w', encoding='utf-8').write(out)
# ---- 검색엔진/공유용 정적 파일 (og.png, robots.txt, sitemap.xml) → 배포 폴더로 복사 ----
import shutil
for f in ('og.png', 'robots.txt', 'sitemap.xml', '_headers'):  # _headers: Cloudflare Pages 보안 헤더 (다른 사이트 안에 끼워 넣기 차단 등)
    s_, d_ = os.path.join(root, f), os.path.join(out_dir, f)
    if os.path.exists(s_) and os.path.abspath(s_) != os.path.abspath(d_): shutil.copyfile(s_, d_)
# ---- 공식 홈페이지 (home.html) → 배포 폴더로. 실시간 접속자용 게임 서버 주소를 넣어준다 ----
_hp = os.path.join(root, 'home.html')
if os.path.exists(_hp):
    _ht = open(_hp, encoding='utf-8').read().replace("'__SERVER_URL__'", "'" + srv.replace("'", '') + "'")
    open(os.path.join(out_dir, 'home.html'), 'w', encoding='utf-8').write(_ht)
if os.path.abspath(out_dir) != root:  # sitemap 주소를 실제 사이트 주소로
    _sm = os.path.join(out_dir, 'sitemap.xml')
    if os.path.exists(_sm):
        _x = re.sub(r'<loc>[^<]*</loc>', '<loc>' + site + '/</loc>', open(_sm, encoding='utf-8').read())
        open(_sm, 'w', encoding='utf-8').write(_x)
# ---- 사람 3D 모델 (models/*.glb) → 배포 폴더로 복사 ----
for _dn, _ext in (('models', '.glb'), ('music', '.mp3')):  # 3D 모델 · 배경음악 파일 복사
    _md = os.path.join(root, _dn)
    if os.path.isdir(_md) and os.path.abspath(_md) != os.path.abspath(os.path.join(out_dir, _dn)):
        os.makedirs(os.path.join(out_dir, _dn), exist_ok=True)
        for _r, _ds, _fs in os.walk(_md):  # 하위 폴더에 들어가 있어도 찾아서 music/ 바로 아래로 모은다
            for f in _fs:
                if f.endswith(_ext): shutil.copyfile(os.path.join(_r, f), os.path.join(out_dir, _dn, f))

# ---- 서울 지도 데이터 파일 (index.html 밖, seoul/ 폴더) ----
if '_SEOUL_FILES' in globals():
    os.makedirs(os.path.join(out_dir, 'seoul'), exist_ok=True)
    for _k, _v in _SEOUL_FILES.items():
        open(os.path.join(out_dir, 'seoul', _k), 'wb').write(_v)
        if len(_v) > 25 * 1024 * 1024: raise SystemExit('seoul/%s 가 25MB를 넘습니다 (Cloudflare Pages 한도)' % _k)
    print('seoul/ 데이터:', ', '.join('%s %dKB' % (k, len(v) // 1024) for k, v in _SEOUL_FILES.items()))

if os.environ.get('SKIPCHECK') != '1':  # 선언 안 된 대문자 전역(파일 누락 등) 차단
    _decl = set(re.findall(r'\b(?:const|let|var|class|function)\s+([A-Za-z_$][\w$]*)', js))
    _decl |= set(re.findall(r'[,;]\s*([A-Z][A-Z0-9_]{2,})\s*=(?!=)', js))
    _decl |= set(re.findall(r'\bimport\s*\{([^}]*)\}', js) and [x.strip().split(' as ')[-1] for g in re.findall(r'\bimport\s*\{([^}]*)\}', js) for x in g.split(',')])
    _decl |= set(re.findall(r'\bimport\s+\*\s+as\s+(\w+)', js)) | set(re.findall(r'\bimport\s+(\w+)\s+from', js))
    _use = set(re.findall(r'(?<![\w$.\'"`])([A-Z][A-Z0-9_]{2,})\.(?=[A-Za-z_])', re.sub(r'//[^\n]*|/\*.*?\*/', '', js, flags=re.S)))
    _ok = {'JSON','Math','Object','Array','Number','String','Promise','Date','Map','Set','INFINITY','NaN','Peer','WebGL2RenderingContext','URLSearchParams'}
    _miss = sorted(x for x in _use if x not in _decl and x not in _ok)
    if _miss: print('❌ 선언 안 된 전역(파일 누락?):', ', '.join(_miss)); raise SystemExit(1)
import shutil as _sh, subprocess as _sp
if os.environ.get('SKIPCHECK') != '1' and _sh.which('node'):  # 문법 검사 (배포 전에 깨진 파일 차단)
    _r = _sp.run(['node', '--check', os.path.join(out_dir, 'game.mjs')], capture_output=True, text=True)
    if _r.returncode: print('❌ 문법 오류:\n' + _r.stderr[:1500]); raise SystemExit(1)
print(len(out) // 1024, 'KB', len(js.splitlines()), 'lines', '| admin:', 'ON' if pub else 'OFF', '| server:', srv or 'P2P')