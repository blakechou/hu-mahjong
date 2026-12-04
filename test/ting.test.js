import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Round } from '../src/core/round.js';
import { parseTiles } from '../src/core/tiles.js';
import { scoreHand } from '../src/core/scoring.js';
import { decideTurn } from '../src/ai/ai.js';
import { PERSONAS } from '../src/ai/personas.js';

const T = s => parseTiles(s);
const names = r => r.items.map(i => i.name);

/** 擺好牌局：座位 p 剛摸到 drawn，輪到他 */
function rig(hands, p, drawn) {
  const r = new Round({ seed: 5, dealer: 0 });
  r.start();
  r.players.forEach((P, i) => { P.hand = T(hands[i]); P.melds = []; P.flowers = []; P.discards = []; P.ting = null; });
  r.players[p].hand.push(T(drawn)[0]);
  r.phase = 'turn'; r.turn = p; r.drawn = T(drawn)[0];
  return r;
}

const FILL = '135m 2468p 1357s 1234z';

test('莊家打第一張就宣告聽牌＝天聽，之後只能摸什麼打什麼', () => {
  const r = rig(['123m 456m 789m 123p 456p 1z', FILL, FILL, FILL], 0, '7z');
  const tings = r.legalActions(0).filter(a => a.type === 'ting').map(a => a.tile);
  assert.ok(tings.includes(T('7z')[0]), '打掉 7z 就單吊 1z');
  r.act(0, { type: 'ting', tile: T('7z')[0] });
  assert.equal(r.players[0].ting, 'tian');
  assert.equal(r.players[0].discards.length, 1);
  // 輪回來：摸到不要的牌只能打掉那張
  r.phase = 'turn'; r.turn = 0; r.players[0].hand.push(T('9s')[0]); r.drawn = T('9s')[0];
  const acts = r.legalActions(0);
  assert.deepEqual(acts, [{ type: 'discard', tile: T('9s')[0] }]);
});

test('聽牌的人別人打牌只能胡或過；能胡選過就失去天聽', () => {
  const r = rig(['123m 456m 789m 123p 456p 1z', '11z 456m 789m 123p 456p 9s', FILL, FILL], 0, '7z');
  r.act(0, { type: 'ting', tile: T('7z')[0] });
  r.phase = 'turn'; r.turn = 1; r.players[1].hand.push(T('1z')[0]); r.drawn = T('1z')[0];
  r.act(1, { type: 'discard', tile: T('1z')[0] });
  const opts = r.legalActions(0).map(a => a.type);
  assert.deepEqual(opts, ['hu', 'pass']);
  r.act(0, { type: 'pass' });
  assert.equal(r.players[0].ting, 'ting');
});

test('閒家前八張內宣告＝地聽；有人吃碰過就只是聽牌', () => {
  const r = rig([FILL, '123m 456m 789m 123p 456p 1z', FILL, FILL], 1, '7z');
  r.players[0].discards = [{ tile: T('9s')[0] }];
  r.act(1, { type: 'ting', tile: T('7z')[0] });
  assert.equal(r.players[1].ting, 'di');

  const r2 = rig([FILL, '123m 456m 789m 123p 456p 1z', FILL, FILL], 1, '7z');
  r2.openCall = true;
  r2.act(1, { type: 'ting', tile: T('7z')[0] });
  assert.equal(r2.players[1].ting, 'ting');
});

test('宣告聽牌後胡牌：天聽 8、地聽 4、聽牌 1，不重複算', () => {
  const hand = T('123m 456m 789m 123p 456p 11z');
  const base = { hand, melds: [], flowers: [], winTile: T('1z')[0], selfDraw: false, seatWind: 1, roundWind: 0 };
  assert.ok(names(scoreHand({ ...base, flags: { ting: 'tian' } })).includes('天聽'));
  const di = scoreHand({ ...base, flags: { ting: 'di' } });
  assert.ok(names(di).includes('地聽') && !names(di).includes('聽牌'));
  assert.ok(names(scoreHand({ ...base, flags: { ting: 'ting' } })).includes('聽牌'));
  assert.ok(!names(scoreHand({ ...base, flags: {} })).includes('聽牌'));
});

test('胡別人的牌湊成的刻子以碰優先，不算暗刻', () => {
  // 444m 35m 聽 4m：胡別人打的 4m → 444m 不算暗刻，只剩兩暗刻
  const r = scoreHand({
    hand: T('344445m 222s 555s 789s 55p'), melds: [], flowers: [], winTile: T('4m')[0],
    selfDraw: false, seatWind: 1, roundWind: 0, flags: {},
  });
  assert.ok(!names(r).includes('三暗刻'));
});

test('補花後的補牌自摸算槓上開花', () => {
  const r = new Round({ seed: 5, dealer: 0 });
  r.start();
  r.phase = 'turn';
  // 牌牆頭放一張花，尾巴放一張普通牌
  r.wall[r.head] = 34; r.wall[r.tail - 1] = T('1m')[0];
  r.drawFor(0, false);
  assert.equal(r.afterKan, true);
});

test('AI：聽得廣才宣告；聽牌後只會打摸到的那張', () => {
  const r = rig(['123m 456m 789m 123p 45p 99s', FILL, FILL, FILL], 0, '7z');
  const a = decideTurn(r, 0, PERSONAS.qi);
  assert.equal(a.type, 'ting');
  assert.equal(a.tile, T('7z')[0]);
  assert.equal(decideTurn(r, 0, PERSONAS.qi, { allowTing: false }).type, 'discard');
  r.act(0, a);
  r.phase = 'turn'; r.turn = 0; r.players[0].hand.push(T('9m')[0]); r.drawn = T('9m')[0];
  assert.deepEqual(decideTurn(r, 0, PERSONAS.qi), { type: 'discard', tile: T('9m')[0] });
});

test('不能明槓上家的牌，對家、上家打的可以槓', () => {
  for (const [who, canKan] of [[1, false], [2, true], [3, true]]) {
    const hands = [FILL + ' 9s', FILL, FILL, FILL];
    hands[who] = '555m 46m 2468p 1357s 1z';
    const r = rig(hands, 0, '5m');
    r.act(0, { type: 'discard', tile: T('5m')[0] });
    const types = r.legalActions(who).map(a => a.type);
    assert.equal(types.includes('kan'), canKan, `座位 ${who}`);
    assert.ok(types.includes('pon'));
  }
});
