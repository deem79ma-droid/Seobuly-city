// 서울 지도 데이터는 index.html에 넣지 않고 seoul/ 폴더에서 따로 받는다 (용량 줄이기 · 서버가 gzip/brotli로 압축해서 보냄)
const SEOUL_DATA = await (async () => {
  const V = '__SEOUL_VER__', SZ = __SEOUL_SIZES__; const TOT = SZ['geo.json'] + SZ['blocks.bin'] + SZ['dem.bin']; const got = {};
  const box = document.createElement('div'); box.id = 'seoulLoad';
  box.style.cssText = 'position:fixed;inset:0;z-index:99990;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#0d1622;color:#fff;font:600 16px/1.4 system-ui,sans-serif;text-align:center;padding:20px';
  box.innerHTML = '<div style="font-size:26px;font-weight:800">복작복작 미니서울</div><div id="seoulLoadT">서울 지도 받는 중… 0%</div><div style="width:min(420px,80vw);height:10px;border-radius:6px;background:#2a3646;overflow:hidden"><i id="seoulLoadB" style="display:block;height:100%;width:0;background:#ffd34a;transition:width .2s"></i></div>';
  const add = () => { if (document.body) document.body.appendChild(box); else addEventListener('DOMContentLoaded', () => document.body.appendChild(box)); }; add();
  const show = () => { let n = 0; for (const k in got) n += got[k]; const f = Math.min(1, n / TOT); const b = document.getElementById('seoulLoadB'), t = document.getElementById('seoulLoadT'); if (b) b.style.width = (f * 100).toFixed(0) + '%'; if (t) t.textContent = '서울 지도 받는 중… ' + (f * 100).toFixed(0) + '%'; };
  const get = async (f) => {
    const r = await fetch('seoul/' + f + '?v=' + V); if (!r.ok) throw new Error(f + ' (' + r.status + ')');
    if (!r.body || !r.body.getReader) { const a = new Uint8Array(await r.arrayBuffer()); got[f] = a.length; show(); return a; }
    const rd = r.body.getReader(); const parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; got[f] = n; show(); }
    const a = new Uint8Array(n); let o = 0; for (const p of parts) { a.set(p, o); o += p.length; } return a;
  };
  try {
    const [g, bl, dem] = await Promise.all([get('geo.json'), get('blocks.bin'), get('dem.bin')]);
    const d = JSON.parse(new TextDecoder().decode(g));
    const bi = new Int32Array(bl.buffer, bl.byteOffset, bl.byteLength >> 2); const B = new Array(bi.length); for (let i = 0; i < bi.length; i++) B[i] = (i % 5 === 4) ? bi[i] / 2 : bi[i] / 2;
    for (let i = 4; i < B.length; i += 5) B[i] = Math.round(B[i]); d.BLOCKS = B; d.DEM.u8 = dem;
    box.remove(); return d;
  } catch (e) {
    const local = location.protocol === 'file:';
    box.innerHTML = '<div style="font-size:22px;font-weight:800">지도를 불러오지 못했어요</div><div style="opacity:.85;max-width:520px">' + (local ? '파일을 바로 열면(file://) 지도 데이터를 읽을 수 없어요. index.html이 있는 폴더에서 <b>python3 -m http.server</b>를 실행하고 http://localhost:8000 으로 열어 주세요.' : '인터넷 연결을 확인하고 새로고침해 주세요.') + '<br><small style="opacity:.6">' + String(e && e.message || e) + '</small></div><button onclick="location.reload()" style="font:700 16px system-ui;padding:10px 22px;border-radius:10px;border:0;background:#ffd34a">다시 시도</button>';
    throw e;
  }
})();
