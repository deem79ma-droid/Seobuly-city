// @v 2026101219
// ================= 지도 아이콘: 이모티콘 대신 직접 그린 배지 =================
// 이모티콘은 빌드할 때 전부 지운다(build.py). 지도·미니맵 표시는 색 배지 + 한 글자로 그린다.
const BADGE = {
  police: ['경', '#2f5fd0'], hospital: ['병', '#d84848'], dealer: ['차', '#4f6274'], factory: ['공', '#7a6a50'], school: ['학', '#b8823a'],
  academy: ['원', '#9a7448'], food: ['식', '#e0702a'], pcbang: ['PC', '#5a3ab0'], gym: ['헬', '#3a3f4a'], pool: ['수', '#2a98c8'],
  zoo: ['동', '#4a8a3a'], gun: ['총', '#7a3a2a'], clothes: ['옷', '#b8488f'], club: ['클', '#8a3ad0'], casino: ['카', '#b8902a'],
  hotel: ['호', '#2a9a98'], parking: ['P', '#2a6ad0'], court: ['법', '#86763a'],
  plotEmpty: ['매', '#2a8a4a'], plotBuild: ['공', '#c8902a'], plotMine: ['내', '#ff6a3a'], plotOther: ['건', '#6f7686'],
  car: ['차', '#3a7ad0'], taxi: ['T', '#d8a818'], raid: ['!', '#e03030'], army: ['군', '#4a5a32'], job: ['일', '#e8a018'], patient: ['+', '#d84848'],
};
function mapBadge(x, k, px, py, size = 16, label) {
  const b = BADGE[k] || ['·', '#666']; const t = label || b[0]; const s = Math.max(10, size);
  x.save(); x.font = `900 ${Math.round(s * 0.62)}px "Noto Sans KR",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = Math.max(s, x.measureText(t).width + s * 0.45), h = s, r = s * 0.28, X = px - w / 2, Y = py - h / 2;
  x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
  x.fillStyle = b[1]; x.fill(); x.lineWidth = Math.max(1.5, s * 0.1); x.strokeStyle = 'rgba(255,255,255,.92)'; x.stroke();
  x.fillStyle = '#fff'; x.fillText(t, px, py + s * 0.04); x.restore();
}
// 목적지 핀 (빨간 물방울 모양)
function mapPin(x, px, py, s = 18, col = '#ff3b4a') {
  x.save(); x.beginPath(); x.arc(px, py - s * 0.62, s * 0.38, Math.PI * 0.85, Math.PI * 2.15); x.lineTo(px, py); x.closePath();
  x.fillStyle = col; x.fill(); x.lineWidth = Math.max(1.5, s * 0.09); x.strokeStyle = '#fff'; x.stroke();
  x.beginPath(); x.arc(px, py - s * 0.62, s * 0.14, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.restore();
}
// 메뉴 왼쪽 아이콘 칸이 비면 숨긴다 · 나침반 목적지 표시
(() => { const st = document.createElement('style'); st.textContent = `.item .ic:empty{display:none}#navCmp .wp{width:9px;height:9px;margin-top:6px;background:#ff3b4a;border:2px solid #fff;transform:translateX(-50%) rotate(45deg)!important;border-radius:2px}`; document.head.appendChild(st); })();
// ================= 폰 앱 아이콘: 글자 타일 대신 직접 그린 선 아이콘 (SVG, 외부 파일 없음) =================
// [제목에 들어 있는 낱말, 아이콘 모양(24x24 선), 색상(hue)] — 위에서부터 처음 맞는 것을 쓴다
const APP_ICON_PATH = {
  build: 'M3 21h18M5 21V10M19 21V10M9 21v-7M15 21v-7M2 10l10-6 10 6z', news: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7M7 16h4',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5l-2 5-5 2 2-5z', book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7',
  brief: 'M3 8h18v11H3zM8 8V5h8v3M3 13h18', map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', key: 'M8 15a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 11h9M18 11v3M21 11v2',
  car: 'M5 15l1.5-5h11l1.5 5M3 15h18v4H3zM7 19v2M17 19v2', taxi: 'M5 15l1.5-5h11l1.5 5M3 15h18v4H3zM7 19v2M17 19v2M10 10V7h4v3',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4', invite: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M19 8v6M16 11h6',
  med: 'M4 7h16v13H4zM9 7V4h6v3M12 10v7M8.5 13.5h7', food: 'M4 10h16v2a8 8 0 0 1-16 0zM8 7c0-2 2-2 2-4M13 7c0-2 2-2 2-4',
  paw: 'M12 14c-3 0-5 3-5 5 0 1.5 2 1.5 5 1.5s5 0 5-1.5c0-2-2-5-5-5zM5 11a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0M16 11a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0M8 6a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0M13 6a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4', film: 'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4',
  play: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10 8l6 4-6 4z', save: 'M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7', exit: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3', mouse: 'M7 9a5 5 0 0 1 10 0v6a5 5 0 0 1-10 0zM12 4v5',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7M12 17h.01', flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  clip: 'M8 3h8v3H8zM6 5H5v16h14V5h-1M9 12h6M9 16h4', trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M10 17h4v4',
  msg: 'M4 5h16v11H9l-5 4z', heart: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z',
  coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2',
  back: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4', bomb: 'M11 8a6.5 6.5 0 1 0 .01 0zM14 7l3-3M18 3l1 1', home: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', dance: 'M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 8l-4 4 3 1-2 8M12 8l4 3 3-2M11 13l4 3-1 5',
  chat: 'M4 5h16v11H9l-5 4zM8 10h8M8 13h5', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  bank: 'M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18M12 3l9 5H3z', phone: 'M7 2h10v20H7zM11 18h2',
};
const APP_ICONS = [
  [/정치|경제|정부|선거/, 'build', 220], [/일보|뉴스|속보/, 'news', 200], [/장소|길 ?안내|내비/, 'compass', 170], [/가이드/, 'book', 30], [/튜토리얼/, 'flag', 45],
  [/직업|일자리|구직/, 'brief', 25], [/지도/, 'map', 140], [/내 차|차 부르기|차고|열쇠/, 'key', 200], [/택시/, 'taxi', 48], [/경찰|신고|112/, 'shield', 215],
  [/초대|친구/, 'invite', 280], [/구급|치료|병원|건강|보험/, 'med', 355], [/도시락|먹기|음식|식사/, 'food', 20], [/반려|강아지|고양이/, 'paw', 35],
  [/춤/, 'dance', 300], [/시점|1인칭|3인칭/, 'eye', 190], [/그래픽|품질/, 'sliders', 230], [/연출|컷신/, 'film', 260], [/인트로/, 'play', 260],
  [/저장/, 'save', 210], [/나가기|메인 화면|로비/, 'exit', 0], [/쉬운 조작|끼임|사격 보정/, 'target', 15], [/감도/, 'mouse', 230], [/조작법|도움/, 'help', 205],
  [/의뢰|게시판|퀘스트/, 'clip', 95], [/경력|커리어|이력/, 'chart', 120], [/랭킹|업적|순위/, 'trophy', 45], [/현상금/, 'target', 0], [/문자|메시지|SMS/, 'msg', 130],
  [/채팅/, 'chat', 130], [/생활|도시|시스템/, 'home', 160], [/음악|BGM|배경음/, 'music', 290], [/사진/, 'camera', 320], [/뒤보기/, 'back', 200],
  [/수류탄|폭탄|지뢰/, 'bomb', 10], [/무기/, 'target', 0], [/평판|명성|인기/, 'star', 50], [/은행|대출|카드|빚/, 'bank', 150], [/돈|송금/, 'coin', 120], [/폰|휴대폰/, 'phone', 230],
];
function appIcon(title) {
  const t = String(title || ''); for (const [re, k, h] of APP_ICONS) if (re.test(t)) return { svg: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${APP_ICON_PATH[k]}"/></svg>`, h };
  return null;
}
