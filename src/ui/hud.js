// 畫面上的 HTML 介面：名牌、動作按鈕、喊聲泡泡、結算
import { tileName } from '../core/tiles.js';
import { STICKERS } from '../game/lines.js';
import { portraitSVG } from './portraits.js';
import { SCENES } from '../view3d/scenes.js';
import { SKINS } from '../view3d/skins.js';
import { Confetti } from './effects.js';
import { PERSONA_LIST, CHAR_BLURB } from '../ai/personas.js';
import { STAKES, TAI_TABLE } from '../core/scoring.js';
import { loadBoard } from './board.js';
import { globalBoardReady, fetchTop } from '../net/globalBoard.js';

const STAKE_TEXT = { '100-50': '100／50', '300-100': '300／100', '500-200': '500／200' };

export const money = n => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US')}`;

const SETTINGS_KEY = 'hu-mahjong-settings';
export function loadSettings() {
  const def = { coach: true, talk: true, stickers: true, sound: true, scene: 'lounge', skin: 'jade' };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    // 舊版預設的素雅茶室換成新的木頭包廂（只換一次）
    if (!saved.v2) { delete saved.scene; saved.v2 = true; }
    // 舊場景（素雅茶室、柑仔店、騎樓、廟口夜市）已經拿掉
    if (saved.scene && !SCENES.some(s => s.id === saved.scene)) delete saved.scene;
    return { ...def, ...saved };
  } catch (e) { return def; }
}
function saveSettings(v) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(v)); } catch (e) { /* 無痕模式存不了就算了 */ } }

const $ = sel => document.querySelector(sel);
// 跟 style.css 的 @media (orientation: landscape) and (max-height: 520px) 一致
const shortLandscape = () => window.innerWidth > window.innerHeight && window.innerHeight <= 520;
const WIND = '東南西北';
const TING_NAME = { tian: '天聽', di: '地聽', ting: '聽' };

export class Hud {
  constructor(root, names, faces = []) {
    this.root = root;
    this.names = names;
    this.faces = faces;
    root.innerHTML = `
      <div class="tags">${[0, 1, 2, 3].map(k => `
        <div class="tag seat${k}${faces[k] ? ' has-face' : ''}" data-seat="${k}">
          <span class="face">${faces[k] ? portraitSVG(faces[k]) : ''}</span>
          <span class="wind"></span>
          <span class="who"><b class="name">${names[k]}</b><span class="score">0</span></span>
          <span class="badge"></span>
          <div class="bubble"></div>
        </div>`).join('')}
      </div>
      <div class="topbar"><span class="label"></span></div>
      <button class="iconbtn gear" title="設定">⚙</button>
      <div class="panel settings hidden">
        <h3>設定</h3>
        <label><input type="checkbox" data-k="coach"> 教學提示 <small>建議打哪張、聽哪幾張、危險牌</small></label>
        <label><input type="checkbox" data-k="talk"> 角色台詞</label>
        <label><input type="checkbox" data-k="stickers"> 嗆聲貼圖</label>
        <label><input type="checkbox" data-k="sound"> 音效</label>
        <div class="pick"><span>場景</span>${SCENES.map(x => `<button data-k="scene" data-v="${x.id}">${x.name}</button>`).join('')}</div>
        <div class="pick"><span>牌背</span>${SKINS.map(x => `<button data-k="skin" data-v="${x.id}"><i style="background:${x.color}"></i>${x.name}</button>`).join('')}</div>
        <div class="set-btns"><button class="btn pass tai-btn">📜 台數表</button><button class="btn close">好</button></div>
      </div>
      <button class="iconbtn sticker-btn" title="嗆聲">💬</button>
      <button class="iconbtn chat-btn" title="聊天">聊</button>
      <form class="chatbar hidden"><input class="chat-input" maxlength="40" placeholder="說點什麼…" autocomplete="off" enterkeyhint="send"><button class="btn primary chat-send" type="submit">送出</button></form>
      <div class="modal board hidden"></div>
      <div class="busted-layer"></div>
      <button class="iconbtn sort-btn" title="理牌：照順序排好">理</button>
      <div class="panel stickers hidden">
        <div class="grid">${STICKERS.map(st => `<button class="stk" data-id="${st.id}"><span>${st.icon}</span>${st.text}</button>`).join('')}</div>
        <div class="targets hidden"><span>丟給：</span>${[1, 2, 3].map(k => `<button class="btn tgt" data-seat="${k}">${names[k]}</button>`).join('')}</div>
      </div>
      <div class="pop-layer"></div>
      <div class="coachbar"></div>
      <div class="tip"></div>
      <div class="actions"></div>
      <div class="timer hidden"></div>
      <div class="modal lobby hidden"></div>
      <div class="modal notice hidden"></div>
      <div class="modal result hidden"></div>
      <button class="btn primary back-result hidden">回到結算</button>
      <div class="modal title">
        <div class="card">
          <h1>胡麻將</h1>
          <p class="sub">巷仔口的牌桌，三缺一，就等你</p>
          <p class="pick-label">選你的角色 <small>其他三位會坐上牌桌</small></p>
          <div class="cast">${PERSONA_LIST.map(p => `<button class="char" data-id="${p.id}">${portraitSVG(p.id)}<b>${p.name}</b><span>${CHAR_BLURB[p.id]}</span></button>`).join('')}</div>
          <p class="pick-label">底／台 <small>每人起始 $5,000</small></p>
          <div class="stakes-pick">${STAKES.map(s => `<button class="stk-opt" data-id="${s.id}"><b>${s.base}／${s.perTai}</b><small>底 ${s.base}・每台 ${s.perTai}</small></button>`).join('')}</div>
          <label class="namebox">你的名字 <input class="myname" maxlength="8" placeholder="雀友"></label>
          <button class="btn primary start">單人遊戲</button>
          <div class="mp">
            <button class="btn host">開房間</button>
            <div class="joinrow"><input class="code" maxlength="6" placeholder="房號" autocapitalize="off" autocomplete="off"><button class="btn join">加入</button></div>
          </div>
          <p class="mp-note">連線對戰：開房間後把房號或連結傳給朋友，空位由電腦補上（底台照房主選的）</p>
          <div class="title-btns"><button class="btn pass board-btn">🏆 排行榜</button><button class="btn pass tai-btn">📜 台數表</button></div>
        </div>
      </div>`;
    this.tags = [...root.querySelectorAll('.tag')];
    this.actionsEl = root.querySelector('.actions');
    this.tipEl = root.querySelector('.tip');
    this.resultEl = root.querySelector('.result');
    this.backBtn = root.querySelector('.back-result');
    this.backBtn.onclick = () => { this.backBtn.classList.add('hidden'); this.resultEl.classList.remove('hidden'); };
    this.titleEl = root.querySelector('.title');
    this.coachEl = root.querySelector('.coachbar');
    this.settings = loadSettings();
    this.bindSettings();
    this.bindStickers();
    this.bindChat();
    this.root.querySelector('.sort-btn').onclick = () => this.onSortHand?.();
  }

  bindSettings() {
    const panel = this.root.querySelector('.settings');
    const boxes = [...panel.querySelectorAll('input')];
    boxes.forEach(b => { b.checked = !!this.settings[b.dataset.k]; });
    this.root.querySelector('.gear').onclick = () => panel.classList.toggle('hidden');
    panel.querySelector('.close').onclick = () => panel.classList.add('hidden');
    panel.querySelector('.tai-btn').onclick = () => { panel.classList.add('hidden'); this.showTaiTable(); };
    const commit = () => {
      saveSettings(this.settings);
      this.applySettings();
      this.onSettings?.(this.settings);
    };
    boxes.forEach(b => b.onchange = () => { this.settings[b.dataset.k] = b.checked; commit(); });
    const picks = [...panel.querySelectorAll('.pick button')];
    const mark = () => picks.forEach(b => b.classList.toggle('on', this.settings[b.dataset.k] === b.dataset.v));
    picks.forEach(b => b.onclick = () => { this.settings[b.dataset.k] = b.dataset.v; mark(); commit(); });
    mark();
    this.applySettings();
    // 所有按鈕都有點擊聲
    this.root.addEventListener('click', e => { if (e.target.closest('button')) this.onUi?.('click'); });
  }

  applySettings() {
    this.root.querySelector('.sticker-btn').classList.toggle('hidden', !this.settings.stickers);
    if (!this.settings.coach) this.coach('');
  }

  bindStickers() {
    const btn = this.root.querySelector('.sticker-btn');
    const panel = this.root.querySelector('.stickers');
    const targets = panel.querySelector('.targets');
    let chosen = null;
    btn.onclick = () => {
      if (btn.disabled) return;
      chosen = null;
      targets.classList.add('hidden');
      panel.querySelectorAll('.stk').forEach(b => b.classList.remove('on'));
      panel.classList.toggle('hidden');
    };
    panel.querySelectorAll('.stk').forEach(b => b.onclick = () => {
      chosen = STICKERS.find(x => x.id === b.dataset.id);
      panel.querySelectorAll('.stk').forEach(x => x.classList.toggle('on', x === b));
      targets.classList.remove('hidden');
    });
    panel.querySelectorAll('.tgt').forEach(b => b.onclick = () => {
      if (!chosen) return;
      panel.classList.add('hidden');
      const to = Number(b.dataset.seat);
      this.throwSticker(0, to, chosen);
      this.onSticker?.(to, chosen);
      // 冷卻 5 秒
      btn.disabled = true;
      btn.classList.add('cool');
      setTimeout(() => { btn.disabled = false; btn.classList.remove('cool'); }, 5000);
    });
  }

  /** 嗆聲貼圖：從天而降砸在畫面中央 */
  throwSticker(from, to, st) {
    const esc = x => String(x).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    this.popText(from, `<i class="pop-icon">${st.icon}</i>${esc(st.text)}<small>→ ${esc(this.names[to])}</small>`, 'slam', 2400);
    this.onUi?.('whoosh');
    setTimeout(() => this.onUi?.('pop'), 220);
  }

  /** 換表情；ms 之後回到平常（0 表示不回復） */
  hideResult() { this.resultEl.classList.add('hidden'); this.backBtn.classList.add('hidden'); }

  setExpr(seat, expr, ms = 3200) {
    const id = this.faces[seat];
    if (!id) return;
    const el = this.tags[seat].querySelector('.face');
    if (el.dataset.expr !== expr) { el.innerHTML = portraitSVG(id, expr); el.dataset.expr = expr; }
    el.classList.remove('bounce'); void el.offsetWidth; el.classList.add('bounce');
    clearTimeout(el._t);
    if (ms) el._t = setTimeout(() => this.setExpr(seat, 'normal', 0), ms);
  }

  resetExpr() { [1, 2, 3].forEach(k => this.setExpr(k, 'normal', 0)); }

  /** 在某家名牌的位置噴紙屑 */
  celebrate(seat, big) {
    if (!this.confetti) this.confetti = new Confetti(this.root);
    const r = this.tags[seat].getBoundingClientRect();
    this.confetti.burst(r.left + r.width / 2, r.top + r.height / 2, big ? 160 : 90);
    if (big) setTimeout(() => this.confetti.burst(window.innerWidth / 2, window.innerHeight * 0.45, 120), 250);
  }

  /** 角色說話：在畫面中央彈出 */
  say(seat, text) {
    const esc = x => String(x).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    this.popText(seat, esc(text), 'talk', 1800 + text.length * 110);
  }

  /** 中央彈出的對話卡：頭像＋名字＋內容；同時好幾張就往上疊，最多 3 張 */
  popText(seat, html, kind, ms) {
    const layer = this.popEl || (this.popEl = this.root.querySelector('.pop-layer'));
    const el = document.createElement('div');
    el.className = `pop ${kind}`;
    const face = this.faces[seat] ? `<span class="pop-face">${portraitSVG(this.faces[seat])}</span>` : '';
    el.innerHTML = `${face}<div class="pop-body"><b class="pop-name">${this.names[seat]}</b><div class="pop-text">${html}</div></div>`;
    layer.appendChild(el);
    while (layer.children.length > 3) layer.firstElementChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 350); }, ms);
  }

  /** 教學提示列（手牌上方，常駐） */
  coach(html) {
    this.coachEl.innerHTML = html || '';
    this.coachEl.classList.toggle('show', !!html);
  }

  /** 開頭選單：單人、開房、加入 */
  onMenu({ solo, host, join }) {
    const t = this.titleEl;
    const nameEl = t.querySelector('.myname');
    const codeEl = t.querySelector('.code');
    try { nameEl.value = localStorage.getItem('hu-mahjong-name') || ''; } catch (e) { /* 無痕模式 */ }
    const name = () => {
      const n = nameEl.value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 8) || '雀友';
      try { localStorage.setItem('hu-mahjong-name', n); } catch (e) { /* 無痕模式 */ }
      return n;
    };
    const room = new URLSearchParams(location.search).get('room');
    if (room) { codeEl.value = room; t.querySelector('.join').classList.add('primary'); }
    // 選角色、選底台（記住上次的選擇）
    let pick = {};
    try { pick = JSON.parse(localStorage.getItem('hu-mahjong-pick') || '{}'); } catch (e) { /* 無痕模式 */ }
    const opts = { face: PERSONA_LIST.some(p => p.id === pick.face) ? pick.face : 'qi', stakes: STAKES.some(s => s.id === pick.stakes) ? pick.stakes : STAKES[0].id };
    const mark = () => {
      t.querySelectorAll('.char').forEach(b => b.classList.toggle('on', b.dataset.id === opts.face));
      t.querySelectorAll('.stk-opt').forEach(b => b.classList.toggle('on', b.dataset.id === opts.stakes));
      try { localStorage.setItem('hu-mahjong-pick', JSON.stringify(opts)); } catch (e) { /* 無痕模式 */ }
    };
    t.querySelectorAll('.char').forEach(b => b.onclick = () => { opts.face = b.dataset.id; mark(); });
    t.querySelectorAll('.stk-opt').forEach(b => b.onclick = () => { opts.stakes = b.dataset.id; mark(); });
    mark();
    t.querySelector('.board-btn').onclick = () => this.showBoard();
    t.querySelector('.tai-btn').onclick = () => this.showTaiTable();
    t.querySelector('.start').onclick = () => { this.hideTitle(); solo(name(), { ...opts }); };
    t.querySelector('.host').onclick = () => host(name(), { ...opts });
    t.querySelector('.join').onclick = () => {
      const code = codeEl.value.trim().toLowerCase();
      if (!code) return codeEl.focus();
      join(code, name(), { ...opts });
    };
  }

  hideTitle() { this.titleEl.classList.add('hidden'); }
  showTitle() { this.titleEl.classList.remove('hidden'); }

  /** 大廳：房號、座位、開始 */
  showLobby({ code, seats, isHost, onStart, onLeave }) {
    const el = this.root.querySelector('.lobby');
    const url = `${location.origin}${location.pathname}?room=${code}`;
    const kindText = { host: '房主', human: '玩家', ai: '電腦', away: '離線' };
    el.innerHTML = `<div class="card">
      <h2>房間 <span class="roomcode">${code}</span></h2>
      <p class="sub">把房號或連結傳給朋友</p>
      <div class="share"><input readonly value="${url}"><button class="btn copy">複製</button></div>
      <ul class="seats">${seats.map((x, i) => `<li class="${x.kind}"><span class="w">${'東南西北'[i]}位</span><b>${escapeHtml(x.name)}</b><small>${kindText[x.kind] || ''}</small></li>`).join('')}</ul>
      ${isHost ? '<button class="btn primary go">開始打牌</button>' : '<p class="wait">等房主開始…</p>'}
      <button class="btn pass leave">離開</button>
    </div>`;
    el.classList.remove('hidden');
    this.hideTitle();
    el.querySelector('.copy').onclick = () => {
      const inp = el.querySelector('.share input');
      inp.select();
      navigator.clipboard?.writeText(url).catch(() => document.execCommand('copy'));
      el.querySelector('.copy').textContent = '已複製';
    };
    if (isHost) el.querySelector('.go').onclick = () => onStart();
    el.querySelector('.leave').onclick = () => onLeave();
  }

  hideLobby() { this.root.querySelector('.lobby').classList.add('hidden'); }

  /** 簡單的通知框 */
  notice(text, button = '好', onClick) {
    const el = this.root.querySelector('.notice');
    el.innerHTML = `<div class="card"><p class="msg">${text}</p><button class="btn primary ok">${button}</button></div>`;
    el.classList.remove('hidden');
    el.querySelector('.ok').onclick = () => { el.classList.add('hidden'); onClick?.(); };
  }

  hideNotice() { this.root.querySelector('.notice').classList.add('hidden'); }

  /** 更新每家的名字與頭像（相對座位） */
  setPlayers(names, faces) {
    this.names = names;
    this.faces = faces;
    this.tags.forEach((el, k) => {
      el.querySelector('.name').textContent = names[k];
      el.classList.toggle('has-face', !!faces[k]);
      const f = el.querySelector('.face');
      f.innerHTML = faces[k] ? portraitSVG(faces[k]) : '';
      f.dataset.expr = 'normal';
    });
    this.root.querySelectorAll('.tgt').forEach(b => { b.textContent = names[Number(b.dataset.seat)]; });
    this.onPlayers?.(faces);
  }

  /** 倒數秒數（null 隱藏） */
  timer(sec) {
    const el = this.root.querySelector('.timer');
    if (sec == null) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.textContent = `⏱ ${Math.max(0, sec)}`;
    el.classList.toggle('urgent', sec <= 5);
  }

  /** 每一幀更新名牌位置 */
  placeTags(posFn, hudH) {
    this.tags.forEach((el, k) => {
      if (k === 0) {
        // 橫向又矮的手機：自己的名牌放到左上（資訊列下面），左下留給上家
        if (shortLandscape()) { el.style.left = '12px'; el.style.top = '46px'; el.style.bottom = ''; return; }
        el.style.left = '12px'; el.style.top = ''; el.style.bottom = `${hudH + 6}px`; return;
      }
      const p = posFn(k);
      // 不要超出螢幕，也不要壓到手牌
      const half = el.offsetWidth / 2 + 6;
      p.x = Math.min(window.innerWidth - half, Math.max(half, p.x));
      p.y = Math.min(window.innerHeight - hudH - el.offsetHeight / 2 - 4, p.y);
      p.y = Math.max(el.offsetHeight / 2 + 48, p.y);
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
      el.style.bottom = '';
    });
  }

  update({ dealer, streak, scores, turn, label, phase, ting = [] }) {
    this.root.querySelector('.label').textContent = label;
    this.tags.forEach((el, k) => {
      el.querySelector('.wind').textContent = WIND[(k - dealer + 4) % 4];
      const sc = el.querySelector('.score');
      sc.textContent = money(scores[k]);
      sc.classList.toggle('broke', scores[k] <= 0);
      const badge = [k === dealer ? (streak ? `莊 連${streak}` : '莊') : '', ting[k] ? TING_NAME[ting[k]] : ''].filter(Boolean).join(' ');
      el.querySelector('.badge').textContent = badge;
      el.classList.toggle('active', turn === k && phase !== 'end');
    });
  }

  /** 某家喊聲：碰！吃！胡！在頭像旁邊蹦出大字 */
  shout(seat, text, kind = '') {
    const b = this.tags[seat].querySelector('.bubble');
    b.textContent = text;
    b.className = 'bubble';
    void b.offsetWidth; // 重新觸發動畫
    b.className = `bubble show ${kind}`;
    clearTimeout(b._t);
    b._t = setTimeout(() => { b.className = 'bubble'; }, kind === 'big' ? 2600 : 1500);
  }

  tip(text) {
    this.tipEl.textContent = text || '';
    this.tipEl.classList.toggle('show', !!text);
  }

  /** 顯示動作按鈕；buttons = [{ label, kind, onClick }] */
  actions(buttons) {
    this.actionsEl.innerHTML = '';
    for (const b of buttons) {
      const el = document.createElement('button');
      el.className = `btn act ${b.kind || ''}`;
      el.innerHTML = b.label;
      el.onclick = () => {
        // 需要再確認的按鈕（例如可以胡卻按了碰）：第一下只換成確認字樣
        if (b.confirm && !el.classList.contains('confirm')) {
          el.classList.add('confirm');
          el.innerHTML = b.confirm;
          if (b.onWarn) b.onWarn();
          return;
        }
        this.actionsEl.innerHTML = '';
        b.onClick();
      };
      this.actionsEl.appendChild(el);
    }
  }

  setHudHeight(h) { this.root.style.setProperty('--hand-h', `${h}px`); }

  /** 一局結束的結算畫面 */
  showResult({ result, label, names, scores, dealer, over, onNext }) {
    names = names.map(escapeHtml); // 連線玩家的名字不能當 HTML
    const el = this.resultEl;
    let head, body = '';
    if (result.type === 'draw') {
      head = '<h2>流局</h2><p class="sub">海底摸完，無人胡牌</p>';
    } else {
      const w = names[result.winner];
      const how = result.special ? result.special : result.selfDraw ? '自摸' : `胡 ${names[result.from]} 放的槍`;
      head = `<h2>${w} <span class="hu">胡</span></h2>
        <p class="sub">${how}${result.tile != null ? `・${tileName(result.tile)}` : ''}</p>`;
      const winDealer = result.winner === dealer;
      const items = winDealer ? [...result.items, ...result.dealerItems] : result.items;
      const total = result.tai + (winDealer ? result.dealerTai : 0);
      const note = !winDealer && (result.from === dealer || result.from == null) ? `<p class="note">莊家另付 ${result.dealerTai} 台</p>` : '';
      body = `<ul class="tai">${items.map(i => `<li><span>${i.name}</span><b>${i.tai} 台</b></li>`).join('')}</ul>
        <p class="total">共 ${total} 台</p>${note}`;
    }
    const rows = names.map((n, k) => `<tr><td>${n}</td><td class="${result.delta[k] > 0 ? 'up' : result.delta[k] < 0 ? 'down' : ''}">${result.delta[k] > 0 ? '+' : ''}${money(result.delta[k])}</td><td class="${scores[k] <= 0 ? 'down' : ''}">${money(scores[k])}</td></tr>`).join('');
    el.innerHTML = `<div class="card">
      <p class="round">${label}</p>
      ${head}${body}
      <table class="scores"><tr><th></th><th>這局</th><th>身上</th></tr>${rows}</table>
      <div class="result-btns">
        <button class="btn peek">看牌桌</button>
        ${onNext ? `<button class="btn primary next">${over ? '看總成績' : '下一局'}</button>` : ''}
      </div>
      ${onNext ? '' : '<p class="wait">等房主開下一局…</p>'}
    </div>`;
    el.classList.remove('hidden');
    this.backBtn.classList.add('hidden');
    // 收起結算，攤開的牌整桌看得到
    el.querySelector('.peek').onclick = () => { el.classList.add('hidden'); this.backBtn.classList.remove('hidden'); };
    if (onNext) el.querySelector('.next').onclick = () => { el.classList.add('hidden'); onNext(); };
  }

  showFinal({ names, scores, onAgain, mine }) {
    names = names.map(escapeHtml);
    const el = this.resultEl;
    const order = [0, 1, 2, 3].sort((a, b) => scores[b] - scores[a]);
    el.innerHTML = `<div class="card">
      <h2>一將結束</h2>
      <ol class="rank">${order.map((k, i) => `<li class="${i === 0 ? 'first' : ''}${scores[k] <= 0 ? ' broke' : ''}"><span>${names[k]}${scores[k] <= 0 ? ' 👖' : ''}</span><b>${money(scores[k])}</b></li>`).join('')}</ol>
      ${mine != null ? `<p class="board-note">${mine > 0 ? `你這將排在排行榜第 ${mine} 名！` : '已記錄到排行榜'}</p>` : ''}
      <button class="btn pass board-btn">🏆 排行榜</button>
      ${onAgain ? '<button class="btn primary again">再一將！</button>' : '<p class="wait">等房主決定要不要再一將…</p>'}
    </div>`;
    el.classList.remove('hidden');
    this.backBtn.classList.add('hidden');
    el.querySelector('.board-btn').onclick = () => this.showBoard();
    if (onAgain) el.querySelector('.again').onclick = () => { el.classList.add('hidden'); onAgain(); };
  }

  /** 台數表 */
  showTaiTable() {
    const el = this.root.querySelector('.board');
    const groups = TAI_TABLE.map(g => `<h4>${g.group}</h4><table>${g.rows.map(([n, t, d]) => `<tr><th>${n}</th><td class="tai">${t}</td><td>${d}</td></tr>`).join('')}</table>`).join('');
    el.innerHTML = `<div class="card tai-card"><h2>📜 台數表</h2><p class="sub">台灣 16 張；胡牌時把符合的台數加起來</p><div class="tai-list">${groups}</div><button class="btn primary ok">好</button></div>`;
    el.classList.remove('hidden');
    el.querySelector('.ok').onclick = () => el.classList.add('hidden');
  }

  /** 一將結束畫面上的排行榜名次提示 */
  setBoardNote(text) {
    const el = this.resultEl.querySelector('.board-note');
    if (el) el.textContent = text;
  }

  /** 排行榜：全服（大家共用）／本機 */
  showBoard(tab = globalBoardReady() ? 'global' : 'local') {
    const el = this.root.querySelector('.board');
    const row = (r, i) => `<li class="${i < 3 ? `top${i + 1}` : ''}"><i>${['🥇', '🥈', '🥉'][i] || i + 1}</i><span class="bf">${portraitSVG(r.face) || ''}</span><span class="bn"><b>${escapeHtml(r.name)}</b><small>${escapeHtml(r.stakes || '')}${r.date ? `・${escapeHtml(r.date)}` : ''}</small></span><b class="${r.money <= 0 ? 'down' : ''}">${money(r.money)}</b></li>`;
    const empty = '<li class="empty">還沒有紀錄，打完一將就會上榜</li>';
    const tabs = globalBoardReady()
      ? `<div class="board-tabs"><button class="${tab === 'global' ? 'on' : ''}" data-tab="global">🌏 全服</button><button class="${tab === 'local' ? 'on' : ''}" data-tab="local">📱 本機</button></div>`
      : '';
    const sub = tab === 'global' ? '所有玩家一將打完身上剩多少錢' : '一將打完身上剩多少錢（這台裝置）';
    el.innerHTML = `<div class="card"><h2>🏆 排行榜</h2>${tabs}<p class="sub">${sub}</p><ol class="leader"></ol><button class="btn primary ok">好</button></div>`;
    el.classList.remove('hidden');
    el.querySelector('.ok').onclick = () => el.classList.add('hidden');
    el.querySelectorAll('.board-tabs button').forEach(b => b.onclick = () => this.showBoard(b.dataset.tab));
    const ol = el.querySelector('.leader');
    if (tab === 'local') { const list = loadBoard(); ol.innerHTML = list.length ? list.map(row).join('') : empty; return; }
    ol.innerHTML = '<li class="empty">載入中…</li>';
    fetchTop(20).then(list => {
      if (!ol.isConnected) return;
      ol.innerHTML = list.length ? list.map((r, i) => {
        const d = new Date(r.created_at);
        return row({ ...r, stakes: STAKE_TEXT[r.stakes] || '', date: Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}/${d.getDate()}` }, i);
      }).join('') : empty;
    }).catch(() => { if (ol.isConnected) ol.innerHTML = '<li class="empty">全服排行榜暫時連不上，稍後再試</li>'; });
  }

  /** 有人輸光：「輸到脫褲」大字＋褲子雨 */
  busted(seats) {
    const layer = this.root.querySelector('.busted-layer');
    const who = seats.map(k => escapeHtml(this.names[k])).join('、');
    const el = document.createElement('div');
    el.className = 'busted';
    el.innerHTML = `<div class="b-flash"></div><div class="b-who">${who}</div><div class="b-words">${[...'輸到脫褲'].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</div><div class="b-sub">錢輸光了！還是可以繼續打到這將結束</div>`;
    layer.appendChild(el);
    // 褲子、紙鈔從天上掉下來
    for (let i = 0; i < 26; i++) {
      const p = document.createElement('i');
      p.className = 'b-rain';
      p.textContent = i % 3 ? '👖' : '💸';
      p.style.left = `${Math.random() * 100}%`;
      p.style.animationDelay = `${0.3 + Math.random() * 1.4}s`;
      p.style.fontSize = `${26 + Math.random() * 30}px`;
      el.appendChild(p);
    }
    this.root.classList.add('quake');
    setTimeout(() => this.root.classList.remove('quake'), 700);
    this.onUi?.('lose');
    seats.forEach(k => this.setExpr(k, 'upset', 4000));
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, 3000);
  }

  /** 聊天：輸入框 */
  bindChat() {
    const btn = this.root.querySelector('.chat-btn');
    const bar = this.root.querySelector('.chatbar');
    const input = bar.querySelector('.chat-input');
    btn.onclick = () => {
      bar.classList.toggle('hidden');
      if (!bar.classList.contains('hidden')) input.focus();
    };
    bar.onsubmit = e => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      const now = Date.now();
      if (this.lastChat && now - this.lastChat < 1200) return;
      this.lastChat = now;
      this.onChat?.(text);
      input.value = '';
      bar.classList.add('hidden');
      input.blur();
    };
    input.addEventListener('keydown', e => { if (e.key === 'Escape') { bar.classList.add('hidden'); input.blur(); } });
  }

  /** 有人講話（聊天）：畫面中央彈出 */
  chat(seat, text) {
    this.popText(seat, escapeHtml(text), 'chat', 2400 + String(text).length * 100);
    this.onUi?.('pop');
  }
}


export { $ };

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
