// 共用排行榜：存在 Supabase（免費的雲端資料庫），所有玩家看同一份。
// 設定方式見「排行榜設定.md」。url、key 還沒填的話，遊戲照常用本機排行榜。
// key 是 Supabase 的 anon public key，本來就是公開給瀏覽器用的；
// 資料庫那邊用規則限制只能「新增」和「讀取」，不能改、不能刪。
export const BOARD_CONFIG = {
  url: 'https://fmhtpryrojdgvujsouiu.supabase.co',
  key: 'sb_publishable_xPgtBnmTuegtzQbjS6O4zA_M5l0F_Vi',   // API Keys → Publishable key（sb_publishable_…）或舊版 anon public
};

const TABLE = 'scores';
const FACES = ['abo', 'azhu', 'lin', 'qi', 'mie', 'eddie'];
export const STAKE_IDS = ['100-50', '300-100', '500-200'];

export const globalBoardReady = () => !!(BOARD_CONFIG.url && BOARD_CONFIG.key);

function headers(extra = {}) {
  // 舊版 anon key 是 JWT（eyJ 開頭），要同時放在 Authorization；新版 sb_publishable_ 只放 apikey
  const auth = BOARD_CONFIG.key.startsWith('eyJ') ? { Authorization: `Bearer ${BOARD_CONFIG.key}` } : {};
  return { apikey: BOARD_CONFIG.key, ...auth, 'Content-Type': 'application/json', ...extra };
}

async function call(path, opts = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(`${BOARD_CONFIG.url.replace(/\/$/, '')}/rest/v1/${path}`, { ...opts, signal: ctl.signal });
    if (!res.ok) throw new Error(`排行榜連線失敗（${res.status}）`);
    return res;
  } finally { clearTimeout(timer); }
}

/** 前 n 名 */
export async function fetchTop(n = 20) {
  const res = await call(`${TABLE}?select=name,face,money,stakes,created_at&order=money.desc,created_at.asc&limit=${n}`, { headers: headers() });
  return res.json();
}

/** 送出一筆成績；回傳全服名次（1 起算） */
export async function submitScore({ name, face, money, stakes }) {
  const row = {
    name: String(name || '雀友').slice(0, 8),
    face: FACES.includes(face) ? face : null,
    money: Math.max(-200000, Math.min(200000, Math.round(money))),
    stakes: STAKE_IDS.includes(stakes) ? stakes : null,
  };
  try {
    await call(TABLE, { method: 'POST', headers: headers({ Prefer: 'return=minimal' }), body: JSON.stringify(row) });
  } catch (e) {
    // 資料庫還不認得新角色的話，先不帶頭像送一次
    if (!row.face) throw e;
    await call(TABLE, { method: 'POST', headers: headers({ Prefer: 'return=minimal' }), body: JSON.stringify({ ...row, face: null }) });
  }
  // 比我多錢的有幾筆 → 名次
  const res = await call(`${TABLE}?select=money&money=gt.${row.money}`, { method: 'HEAD', headers: headers({ Prefer: 'count=exact' }) });
  const total = Number((res.headers.get('content-range') || '').split('/')[1]);
  return Number.isFinite(total) ? total + 1 : null;
}
