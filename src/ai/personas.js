// 六位牌友的牌風參數（老皮、1K、柏柏、阿祺、咩咩、Eddie哥）（同一套 AI，參數不同）
//   bigHand  做大牌傾向：越高越願意為了清一色／混一色／碰碰胡放慢速度
//   call     吃碰積極度：越高越常吃碰
//   defense  防守：有人可能聽牌時，越高越會改打安全牌
//   think    出牌思考時間（毫秒）
export const PERSONAS = {
  abo: {
    id: 'abo', name: '老皮', short: '老皮',
    bigHand: 0.8, call: 0.25, defense: 0.55, think: 1100,
  },
  azhu: {
    id: 'azhu', name: '1K', short: '1K',
    bigHand: 0.15, call: 0.95, defense: 0.2, think: 450,
  },
  lin: {
    id: 'lin', name: '柏柏', short: '柏柏',
    bigHand: 0.4, call: 0.5, defense: 0.95, think: 800,
  },
  qi: {
    id: 'qi', name: '阿祺', short: '阿祺',
    bigHand: 0.6, call: 0.55, defense: 0.45, think: 650,
  },
  mie: {
    id: 'mie', name: '咩咩', short: '咩咩',
    bigHand: 0.35, call: 0.7, defense: 0.6, think: 600,
  },
  eddie: {
    id: 'eddie', name: 'Eddie哥', short: 'Eddie',
    bigHand: 0.5, call: 0.4, defense: 0.55, think: 700,
  },
};

// 可以選的角色（順序就是選角畫面的順序）
export const PERSONA_LIST = [PERSONAS.abo, PERSONAS.azhu, PERSONAS.lin, PERSONAS.qi, PERSONAS.mie, PERSONAS.eddie];
export const CHAR_BLURB = { abo: '穩穩仔做大牌', azhu: '手腳緊、嘴閣較緊', lin: '防守滴水不漏', qi: '笑笑仔，膽量大', mie: '甜甜笑，偷偷胡', eddie: '帽子壓低，話不多' };

/** 角色順序洗亂（每將由誰上桌隨機決定） */
export function shuffledIds(rand = Math.random) {
  const ids = PERSONA_LIST.map(p => p.id);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids;
}

/** 玩家選走的角色以外，照 order 的順序分給電腦（沒給 order 就隨機） */
export function aiPersonas(taken, order = shuffledIds()) {
  return order.filter(id => !taken.includes(id)).map(id => PERSONAS[id]);
}

// 座位 1 下家、2 對家、3 上家
export const SEAT_PERSONAS = [null, PERSONAS.abo, PERSONAS.azhu, PERSONAS.lin];
