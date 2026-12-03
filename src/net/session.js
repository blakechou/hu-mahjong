// 連線對局：房主端（HostSession）與玩家端（ClientSession）
import { openRoom, joinRoom, randomCode, cleanCode } from './room.js';
import { TableHost } from '../game/host.js';
import { PERSONAS, aiPersonas, shuffledIds } from '../ai/personas.js';

const PING_MS = 4000;
const LOST_MS = 15000;
const RETRY_MS = 3000;          // 斷線後每隔幾秒重連一次
const GIVE_UP_MS = 3 * 60000;   // 最多試多久
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 通行碼存在 localStorage：手機把分頁收掉重開也拿得回來，才回得到原本座位
const tokenKey = code => `hu-mahjong-token-${code}`;
function loadToken(code) {
  try { return localStorage.getItem(tokenKey(code)) || sessionStorage.getItem(tokenKey(code)) || ''; } catch (e) { return ''; }
}
function saveToken(code, t) {
  try { localStorage.setItem(tokenKey(code), t); } catch (e) { /* 無痕模式 */ }
  try { sessionStorage.setItem(tokenKey(code), t); } catch (e) { /* 無痕模式 */ }
}

export const cleanName = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿<>]/g, '').trim().slice(0, 8) || '雀友';

/** 本機玩家的接收端 */
export function localSink(ui) {
  return {
    state: (v, m) => ui.state(v, m),
    event: e => ui.event(e),
    say: (k, text, expr, sticky) => ui.say(k, text, expr, sticky),
    expr: (k, e, ms) => ui.expr(k, e, ms),
    sticker: (f, t, id) => ui.sticker(f, t, id),
    result: p => ui.result(p),
    final: p => ui.final(p),
    roundStart: () => ui.roundStart(),
    chat: (k, text) => ui.chat(k, text),
  };
}

/** 連線玩家的接收端：全部轉成訊息送出去 */
function remoteSink(conn) {
  const send = m => { if (conn.open) conn.send(m); };
  return {
    state: (v, m) => send({ t: 'state', v, m }),
    event: e => send({ t: 'event', e }),
    say: (k, text, expr, sticky) => send({ t: 'say', k, text, expr, sticky }),
    expr: (k, e, ms) => send({ t: 'expr', k, e, ms }),
    sticker: (f, to, id) => send({ t: 'sticker', f, to, id }),
    result: p => send({ t: 'result', p }),
    final: p => send({ t: 'final', p }),
    roundStart: () => send({ t: 'roundStart' }),
    chat: (k, text) => send({ t: 'chat', k, text }),
  };
}

const cleanAction = a => (a && typeof a === 'object'
  ? { type: String(a.type), ...(a.tile != null ? { tile: Number(a.tile) } : {}) }
  : null);

// ======================= 房主 =======================
export class HostSession {
  constructor({ hud, name, face = null, stakes = null }) {
    this.hud = hud;
    this.name = name;
    this.stakes = stakes;
    this.order = shuffledIds(); // 空位由哪些角色補上（大廳和開打時一致）
    this.seats = [{ kind: 'host', name, face }, null, null, null];
    this.started = false;
  }

  async open() {
    const { peer, code } = await openRoom();
    this.code = code;
    this.bindPeer(peer);
    this.ping = setInterval(() => { this.heartbeat(); this.revive(); }, PING_MS);
    // 手機切去別的 App 再回來、網路恢復：馬上檢查房間還在不在
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.revive(); });
    window.addEventListener('online', () => this.revive());
    this.showLobby();
    return code;
  }

  bindPeer(peer) {
    this.peer = peer;
    peer.on('connection', conn => this.onConn(conn));
    peer.on('disconnected', () => this.revive());
    peer.on('error', () => this.revive());
  }

  /** 房主跟配對伺服器斷了：先試著接回去，房間被收掉了就用同一個房號重開，玩家才連得回來 */
  async revive() {
    if (this.closing || this.reviving || !this.peer) return;
    this.reviving = true;
    // 等一下再看狀態：PeerJS 關掉時會先發 disconnected 才標成 destroyed，太早 reconnect 會留下佔著房號的連線
    await sleep(100);
    const p = this.peer;
    try {
      if (this.closing || (p.open && !p.disconnected && !p.destroyed)) return;
      if (!p.destroyed && p.disconnected) {
        try { p.reconnect(); } catch (e) { /* 已經關掉了，下面重開 */ }
        for (let i = 0; i < 20 && !p.open && !p.destroyed; i++) await sleep(250);
        if (p.open && !p.disconnected) return;
      }
      if (!p.destroyed) p.destroy();
      const { peer } = await openRoom(this.code);
      if (this.closing) { peer.destroy(); return; }
      this.bindPeer(peer);
    } catch (e) {
      // 伺服器還記著舊的房號、或網路還沒好：等下一次心跳再試
    } finally { this.reviving = false; }
  }

  /** 房主自己的玩家介面 */
  attach(ui) { this.ui = ui; }

  onConn(conn) {
    conn.lastSeen = Date.now();
    conn.on('data', m => { conn.lastSeen = Date.now(); this.onMsg(conn, m); });
    conn.on('close', () => this.onClose(conn));
    conn.on('error', () => this.onClose(conn));
  }

  onMsg(conn, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') return this.hello(conn, m);
    const k = conn.seat;
    if (k == null || this.seats[k]?.conn !== conn) return;
    if (m.t === 'act') this.host?.act(k, cleanAction(m.a));
    else if (m.t === 'sticker') this.host?.sticker(k, Number(m.to), String(m.id));
    else if (m.t === 'roll') this.host?.roll(k);
    else if (m.t === 'chat') this.host?.chat(k, m.text);
    else if (m.t === 'leave') conn.close();
  }

  hello(conn, m) {
    const name = cleanName(m.name);
    const token = typeof m.token === 'string' ? m.token.slice(0, 40) : '';
    // 斷線重連：用之前拿到的通行碼回到原本座位
    const back = token ? this.seats.findIndex(s => s && s.token === token) : -1;
    if (back > 0) {
      const s = this.seats[back];
      if (s.conn && s.conn !== conn) s.conn.close();
      s.conn = conn; s.connected = true;
      conn.seat = back;
      conn.send({ t: 'welcome', seat: back, token, code: this.code });
      if (this.started) {
        conn.send({ t: 'start' });
        this.host.rejoin(back, remoteSink(conn));
      } else this.showLobby();
      return;
    }
    if (this.started) { conn.send({ t: 'reject', why: '這桌已經開打了' }); setTimeout(() => conn.close(), 300); return; }
    const free = [1, 2, 3].find(i => !this.seats[i]);
    if (free == null) { conn.send({ t: 'reject', why: '房間已經滿了' }); setTimeout(() => conn.close(), 300); return; }
    const t = randomCode(16);
    // 選的角色已經有人用了，就不帶頭像
    const want = typeof m.face === 'string' && PERSONAS[m.face] ? m.face : null;
    const face = want && !this.seats.some(s => s && s.face === want) ? want : null;
    this.seats[free] = { kind: 'human', name, token: t, conn, connected: true, face };
    conn.seat = free;
    conn.send({ t: 'welcome', seat: free, token: t, code: this.code });
    this.showLobby();
  }

  onClose(conn) {
    const k = conn.seat;
    if (k == null) return;
    const s = this.seats[k];
    if (!s || s.conn !== conn) return;
    s.conn = null;
    s.connected = false;
    if (this.started) {
      this.host.takeover(k);
    } else {
      this.seats[k] = null;
      this.showLobby();
    }
  }

  heartbeat() {
    const now = Date.now();
    for (const s of this.seats) {
      if (!s?.conn) continue;
      if (now - s.conn.lastSeen > LOST_MS) { s.conn.close(); this.onClose(s.conn); continue; }
      if (s.conn.open) s.conn.send({ t: 'ping' });
    }
  }

  lobbyInfo() {
    const pool = this.aiPool();
    return this.seats.map(s => (s
      ? { name: s.name, kind: s.kind === 'host' ? 'host' : s.connected ? 'human' : 'away' }
      : { name: (pool.shift() || PERSONAS.lin).short, kind: 'ai' }));
  }

  /** 空位要補的電腦角色（避開玩家選的） */
  aiPool() { return aiPersonas(this.seats.filter(s => s?.face).map(s => s.face), this.order); }

  showLobby() {
    if (this.started) return;
    const seats = this.lobbyInfo();
    this.hud.showLobby({ code: this.code, seats, isHost: true, onStart: () => this.start(), onLeave: () => this.leave() });
    for (const s of this.seats) if (s?.conn?.open) s.conn.send({ t: 'lobby', code: this.code, seats });
  }

  start() {
    this.started = true;
    this.hud.hideLobby();
    const pool = this.aiPool();
    const seats = this.seats.map((s, k) => {
      if (k === 0) return { kind: 'local', name: this.name, face: s.face, sink: localSink(this.ui) };
      if (s && s.conn) return { kind: 'remote', name: s.name, face: s.face, sink: remoteSink(s.conn) };
      if (s) return { kind: 'ai', name: s.name, face: s.face };  // 開始前就斷線的人
      return { kind: 'ai', personaId: pool.shift()?.id };
    });
    // 開始前就斷線的人由電腦代打，回來還能接手
    this.host = new TableHost({ seats, timed: seats.some(s => s.kind === 'remote'), stakes: this.stakes });
    seats.forEach((s, k) => { if (k > 0 && this.seats[k] && s.kind === 'ai') this.host.seats[k].takeover = true; });
    for (const s of this.seats) if (s?.conn?.open) s.conn.send({ t: 'start' });
    this.host.newMatch();
  }

  leave() {
    this.closing = true;
    clearInterval(this.ping);
    for (const s of this.seats) s?.conn?.close();
    this.peer?.destroy();
    location.href = location.pathname;
  }
}

// ======================= 玩家 =======================
export class ClientSession {
  constructor({ hud }) {
    this.hud = hud;
    this.leaving = false;
  }

  async join(code, name, ui, face = null) {
    this.code = cleanCode(code);
    this.ui = ui;
    this.name = name;
    this.face = face;
    await this.connect();
    this.watch = setInterval(() => this.check(), 2000);
    // 手機切回來時，連線常常已經死了只是還沒發現：太久沒收到房主的心跳就直接重連
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.check(PING_MS * 2); });
    window.addEventListener('online', () => this.check(PING_MS * 2));
  }

  /** 連上房主，帶通行碼打招呼（重連時會回到原本座位） */
  async connect() {
    const { peer, conn } = await joinRoom(this.code);
    if (this.leaving) { peer.destroy(); return; }
    this.peer = peer;
    this.conn = conn;
    conn.on('data', m => { if (this.conn !== conn) return; this.lastSeen = Date.now(); this.onMsg(m); });
    conn.on('close', () => { if (this.conn === conn) this.drop(); });
    conn.on('error', () => { if (this.conn === conn) this.drop(); });
    this.lastSeen = Date.now();
    conn.send({ t: 'hello', name: this.name, token: loadToken(this.code), face: this.face });
  }

  check(limit = LOST_MS) {
    if (this.leaving || this.retrying) return;
    if (!this.conn?.open || Date.now() - this.lastSeen > limit) this.drop();
  }

  send(m) { if (this.conn?.open) this.conn.send(m); }

  onMsg(m) {
    if (!m || typeof m !== 'object') return;
    const ui = this.ui;
    switch (m.t) {
      case 'ping': this.send({ t: 'pong' }); break;
      case 'welcome':
        saveToken(this.code, m.token);
        break;
      case 'lobby':
        this.hud.showLobby({ code: m.code, seats: m.seats, isHost: false, onLeave: () => this.leave() });
        break;
      case 'reject':
        this.leaving = true;
        this.hud.notice(m.why, '回首頁', () => { location.href = location.pathname; });
        break;
      case 'start': this.hud.hideLobby(); this.hud.hideTitle(); break;
      case 'state': this.hud.hideLobby(); this.hud.hideTitle(); ui.state(m.v, m.m); break;
      case 'event': ui.event(m.e); break;
      case 'say': ui.say(m.k, m.text, m.expr, m.sticky); break;
      case 'expr': ui.expr(m.k, m.e, m.ms); break;
      case 'sticker': ui.sticker(m.f, m.to, m.id); break;
      case 'result': ui.result(m.p); break;
      case 'final': ui.final(m.p); break;
      case 'roundStart': ui.roundStart(); break;
      case 'chat': ui.chat(m.k, m.text); break;
    }
  }

  /** 斷線：自動一直重連，連回來就回到原本座位繼續打 */
  async drop() {
    if (this.leaving || this.retrying) return;
    this.retrying = true;
    const old = this.conn;
    this.conn = null;
    try { old?.close(); } catch (e) { /* 已經斷了 */ }
    this.peer?.destroy();
    this.peer = null;
    this.hud.notice('連線斷了，正在重新連線…', '離開', () => this.leave());
    const t0 = Date.now();
    while (!this.leaving && Date.now() - t0 < GIVE_UP_MS) {
      try {
        await this.connect();
        this.retrying = false;
        if (!this.leaving) this.hud.hideNotice();
        return;
      } catch (e) { await sleep(RETRY_MS); }
    }
    this.retrying = false;
    if (this.leaving) return;
    this.leaving = true;
    clearInterval(this.watch);
    this.hud.notice('連不回房主了。<br>房主可能已經離開，或網路不穩。', '再試一次', () => {
      location.href = `${location.pathname}?room=${this.code}`;
    });
  }

  leave() {
    this.leaving = true;
    this.send({ t: 'leave' });
    this.peer?.destroy();
    location.href = location.pathname;
  }
}
