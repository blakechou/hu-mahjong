// 排行榜：一將打完、玩家身上剩多少錢，存在這台裝置上（前 20 名）
const KEY = 'hu-mahjong-board';
const MAX = 20;

export function loadBoard() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter(r => r && typeof r.money === 'number') : [];
  } catch (e) { return []; }
}

/** 記一筆；回傳名次（1 起算），沒擠進榜就回傳 0 */
export function addRecord({ name, face, money, stakes }) {
  const d = new Date();
  const rec = { name: String(name).slice(0, 8), face: face || null, money, stakes, date: `${d.getMonth() + 1}/${d.getDate()}`, t: d.getTime() };
  const list = loadBoard();
  list.push(rec);
  list.sort((a, b) => b.money - a.money || a.t - b.t);
  const top = list.slice(0, MAX);
  try { localStorage.setItem(KEY, JSON.stringify(top)); } catch (e) { /* 無痕模式存不了 */ }
  return top.indexOf(rec) + 1;
}
