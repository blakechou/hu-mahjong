// 畫面上的 HTML 介面：名牌、動作按鈕、喊聲泡泡、結算
import { tileName } from '../core/tiles.js';
import { STICKERS } from '../game/lines.js';
import { portraitSVG } from './portraits.js';
import { SCENES } from '../view3d/scenes.js';
import { SKINS } from '../view3d/skins.js';
import { Confetti } from './effects.js';

const SETTINGS_KEY = 'hu-mahjong-settings';
export function loadSettings() {
  const def = { coach: true, talk: true, stickers: true, sound: true, voice: true, scene: 'lounge', skin: 'jade' };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    // 舊版預設的素雅茶室換成新的木頭包廂（只換一次）
    if (!saved.v2) { delete saved.scene; saved.v2 = true; }
    return { ...def, ...saved };
  } catch (e) { return def; }
}
function saveSettings(v) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(v)); } catch (e) { /* 無痕模式存不了就算了 */ } }

const $ = sel => document.querySelector(sel);
const WIND = '東南西北';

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
        <label><input type="checkbox" data-k="voice"> 角色語音 <small>喊牌、台詞會唸出來</small></label>
        <div class="pick"><span>場景</span>${SCENES.map(x => `<button data-k="scene" data-v="${x.id}">${x.name}</button>`).join('')}</div>
        <div class="pick"><span>牌背</span>${SKINS.map(x => `<button data-k="skin" data-v="${x.id}"><i style="background:${x.color}"></i>${x.name}</button>`).join('')}</div>
        <button class="btn close">好</button>
      </div>
      <button class="iconbtn sticker-btn" title="嗆聲">💬</button>
      <button class="iconbtn sort-btn" title="理牌：照順序排好">理</button>
      <div class="panel stickers hidden">
        <div class="grid">${STICKERS.map(st => `<button class="stk" data-id="${st.id}"><span>${st.icon}</span>${st.text}</button>`).join('')}</div>
        <div class="targets hidden"><span>丟給：</span>${[1, 2, 3].map(k => `<button class="btn tgt" data-seat="${k}">${names[k]}</button>`).join('')}</div>
      </div>
      <div class="danmaku-layer"></div>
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
          <div class="cast">
            <div><b>老皮</b><span>穩穩仔做大牌</span></div>
            <div><b>1K</b><span>手腳緊、嘴閣較緊</span></div>
            <div><b>柏柏</b><span>防守滴水不漏</span></div>
          </div>
          <label class="namebox">你的名字 <input class="myname" maxlength="8" placeholder="雀友"></label>
          <button class="btn primary start">單人遊戲</button>
          <div class="mp">
            <button class="btn host">開房間</button>
            <div class="joinrow"><input class="code" maxlength="6" placeholder="房號" autocapitalize="off" autocomplete="off"><button class="btn join">加入</button></div>
          </div>
          <p class="mp-note">連線對戰：開房間後把房號或連結傳給朋友，空位由電腦補上</p>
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
    this.root.querySelector('.sort-btn').onclick = () => this.onSortHand?.();
  }

  bindSettings() {
    const panel = this.root.querySelector('.settings');
    const boxes = [...panel.querySelectorAll('input')];
    boxes.forEach(b => { b.checked = !!this.settings[b.dataset.k]; });
    this.root.querySelector('.gear').onclick = () => panel.classList.toggle('hidden');
    panel.querySelector('.close').onclick = () => panel.classList.add('hidden');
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

  /** 嗆聲貼圖：在畫面中央以大彈幕出現 */
  throwSticker(from, to, st) {
    const esc = x => String(x).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    this.danmaku(from, `<i class="dm-icon">${st.icon}</i>${esc(st.text)} <small>→ ${esc(this.names[to])}</small>`, 'sticker');
    this.onUi?.('whoosh');
    setTimeout(() => this.onUi?.('pop'), 300);
    this.onSpeak?.(from, st.text, false);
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

  /** 角色說話：彈幕從畫面中央飄過 */
  say(seat, text) {
    this.danmaku(seat, text);
    this.onSpeak?.(seat, text, false);
  }

  /** 中央彈幕：頭像＋名字＋內容，從右飄到左；同時好幾則就分到不同排 */
  danmaku(seat, html, kind = '') {
    const layer = this.danmakuEl || (this.danmakuEl = this.root.querySelector('.danmaku-layer'));
    const el = document.createElement('div');
    el.className = `danmaku ${kind}`;
    const face = this.faces[seat] ? `<span class="dm-face">${portraitSVG(this.faces[seat])}</span>` : '';
    el.innerHTML = `${face}<b class="dm-name">${this.names[seat]}</b><span class="dm-text"></span>`;
    el.querySelector('.dm-text').innerHTML = html;
    // 排：畫面中央附近 3 排，找最早空出來的那排
    const now = performance.now();
    this.lanes ||= [0, 0, 0];
    const order = [1, 0, 2];
    const lane = order.find(i => this.lanes[i] <= now) ?? order.reduce((a, b) => (this.lanes[a] <= this.lanes[b] ? a : b));
    el.style.top = `calc(${[34, 44, 54][lane]}% - 20px)`;
    layer.appendChild(el);
    const W = window.innerWidth, w = el.offsetWidth;
    const speed = Math.max(170, W / 6); // 每秒幾 px
    const dur = (W + w) / speed * 1000;
    this.lanes[lane] = now + (w + 60) / speed * 1000;
    const a = el.animate([{ transform: `translateX(${W}px)` }, { transform: `translateX(${-w - 20}px)` }], { duration: dur, easing: 'linear' });
    a.onfinish = () => el.remove();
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
    t.querySelector('.start').onclick = () => { this.hideTitle(); solo(name()); };
    t.querySelector('.host').onclick = () => host(name());
    t.querySelector('.join').onclick = () => {
      const code = codeEl.value.trim().toLowerCase();
      if (!code) return codeEl.focus();
      join(code, name());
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
      if (k === 0) { el.style.left = '12px'; el.style.top = ''; el.style.bottom = `${hudH + 6}px`; return; }
      const p = posFn(k);
      // 不要超出螢幕
      const half = el.offsetWidth / 2 + 6;
      p.x = Math.min(window.innerWidth - half, Math.max(half, p.x));
      p.y = Math.max(el.offsetHeight / 2 + 48, p.y);
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
      el.style.bottom = '';
    });
  }

  update({ dealer, streak, scores, turn, label, phase }) {
    this.root.querySelector('.label').textContent = label;
    this.tags.forEach((el, k) => {
      el.querySelector('.wind').textContent = WIND[(k - dealer + 4) % 4];
      el.querySelector('.score').textContent = scores[k] > 0 ? `+${scores[k]}` : String(scores[k]);
      el.querySelector('.badge').textContent = k === dealer ? (streak ? `莊 連${streak}` : '莊') : '';
      el.classList.toggle('active', turn === k && phase !== 'end');
    });
  }

  /** 某家喊聲：碰！吃！胡！在頭像旁邊蹦出大字 */
  shout(seat, text, kind = '', voice = true) {
    const b = this.tags[seat].querySelector('.bubble');
    b.textContent = text;
    b.className = 'bubble';
    void b.offsetWidth; // 重新觸發動畫
    b.className = `bubble show ${kind}`;
    clearTimeout(b._t);
    b._t = setTimeout(() => { b.className = 'bubble'; }, kind === 'big' ? 2600 : 1500);
    if (voice) this.onSpeak?.(seat, text, true);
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
      el.onclick = () => { this.actionsEl.innerHTML = ''; b.onClick(); };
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
    const rows = names.map((n, k) => `<tr><td>${n}</td><td class="${result.delta[k] > 0 ? 'up' : result.delta[k] < 0 ? 'down' : ''}">${result.delta[k] > 0 ? '+' : ''}${result.delta[k]}</td><td>${scores[k]}</td></tr>`).join('');
    el.innerHTML = `<div class="card">
      <p class="round">${label}</p>
      ${head}${body}
      <table class="scores"><tr><th></th><th>這局</th><th>總分</th></tr>${rows}</table>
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

  showFinal({ names, scores, onAgain }) {
    names = names.map(escapeHtml);
    const el = this.resultEl;
    const order = [0, 1, 2, 3].sort((a, b) => scores[b] - scores[a]);
    el.innerHTML = `<div class="card">
      <h2>一將結束</h2>
      <ol class="rank">${order.map((k, i) => `<li class="${i === 0 ? 'first' : ''}"><span>${names[k]}</span><b>${scores[k] > 0 ? '+' : ''}${scores[k]}</b></li>`).join('')}</ol>
      ${onAgain ? '<button class="btn primary again">再一將！</button>' : '<p class="wait">等房主決定要不要再一將…</p>'}
    </div>`;
    el.classList.remove('hidden');
    this.backBtn.classList.add('hidden');
    if (onAgain) el.querySelector('.again').onclick = () => { el.classList.add('hidden'); onAgain(); };
  }
}

export { $ };

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
