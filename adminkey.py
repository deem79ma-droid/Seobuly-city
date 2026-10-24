# 관리자 비밀번호 → Ed25519 공개키 (build.py와 배포 워크플로가 같이 쓴다). 공개키만 밖으로 나간다.
import hashlib, os, sys
P = 2 ** 255 - 19
D = -121665 * pow(121666, P - 2, P) % P
def _inv(x): return pow(x, P - 2, P)
def _add(a, b):
    A = (a[1] - a[0]) * (b[1] - b[0]) % P; B = (a[1] + a[0]) * (b[1] + b[0]) % P
    C = 2 * a[3] * b[3] * D % P; Dd = 2 * a[2] * b[2] % P
    E, F, G, H = B - A, Dd - C, Dd + C, B + A
    return (E * F % P, G * H % P, F * G % P, E * H % P)
def _mul(s, pt):
    q = (0, 1, 1, 0)
    while s > 0:
        if s & 1: q = _add(q, pt)
        pt = _add(pt, pt); s >>= 1
    return q
def _recover_x(y, sign):
    x2 = (y * y - 1) * _inv(D * y * y + 1) % P
    x = pow(x2, (P + 3) // 8, P)
    if (x * x - x2) % P: x = x * pow(2, (P - 1) // 4, P) % P
    if (x & 1) != sign: x = P - x
    return x
_GY = 4 * _inv(5) % P; _GX = _recover_x(_GY, 0); _G = (_GX, _GY, 1, _GX * _GY % P)
def ed25519_pub(seed):
    h = hashlib.sha512(seed).digest(); a = int.from_bytes(h[:32], 'little')
    a &= (1 << 254) - 8; a |= (1 << 254)
    pt = _mul(a, _G); zi = _inv(pt[2]); x = pt[0] * zi % P; y = pt[1] * zi % P
    return (y | ((x & 1) << 255)).to_bytes(32, 'little')
def admin_seed(pw):
    return hashlib.pbkdf2_hmac('sha256', pw.encode('utf-8'), b'sbc3d-admin-ed25519-v2', 150000, 32)


def admin_pub(pw): return ed25519_pub(admin_seed(pw)).hex()
if __name__ == '__main__':
    # 배포용: 환경변수 ADMIN_PW(또는 ADMIN_PUB)로 공개키 출력. 비밀번호는 출력하지 않는다
    p = os.environ.get('ADMIN_PUB', '').strip().lower() or (admin_pub(os.environ['ADMIN_PW']) if os.environ.get('ADMIN_PW') else '')
    print(p or 'none')
