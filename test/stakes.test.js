import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settle, stakesOf } from '../src/core/scoring.js';
import { Match } from '../src/core/match.js';
import { TableHost, START_MONEY } from '../src/game/host.js';

test('底台：照選的底與每台算錢', () => {
  const s = stakesOf('500-200');
  // 閒家放槍給閒家 3 台：500 + 3×200
  const d = settle({ winner: 1, from: 2, tai: 3, dealer: 0, streak: 0, ...s });
  assert.deepEqual(d, [0, 1100, -1100, 0]);
});

test('一將：每人從起始金額開始', () => {
  const m = new Match({ startMoney: 5000, stakes: stakesOf('100-50') });
  assert.deepEqual(m.scores, [5000, 5000, 5000, 5000]);
  assert.equal(m.newRound().stakes.perTai, 50);
});

test('選角色：電腦用玩家沒選的角色；聊天會送給每一家', () => {
  const got = [];
  const sink = { chat: (k, t) => got.push([k, t]), state() {}, event() {}, say() {}, expr() {}, sticker() {}, result() {}, final() {}, roundStart() {} };
  const host = new TableHost({ seats: [{ kind: 'local', name: '我', face: 'qi', sink }, { kind: 'ai' }, { kind: 'ai' }, { kind: 'ai' }] });
  assert.equal(START_MONEY, 5000);
  const faces = host.faces();
  assert.equal(faces[0], 'qi');
  assert.equal(new Set(faces).size, 4);
  assert.ok(faces.slice(1).every(f => ['abo', 'azhu', 'lin', 'mie', 'eddie'].includes(f)));
  host.talk = () => {};
  host.chat(0, '  哈囉<b>  ');
  assert.deepEqual(got, [[0, '哈囉<b>']]);
  host.chat(0, '洗版'); // 太快，不送
  assert.equal(got.length, 1);
});
