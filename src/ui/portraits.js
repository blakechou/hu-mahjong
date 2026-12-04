// 三位牌友的頭像（從角色圖裁下來的大頭照），表情用一個小表情符號疊在角落
//   normal 平常、proud 得意、upset 懊惱、nervous 緊張、laugh 大笑
export const EXPRESSIONS = ['normal', 'proud', 'upset', 'nervous', 'laugh'];

// 角色 id → 圖檔名（id 沿用舊的，牌風參數、台詞都掛在這個 id 上）
export const CHAR_FILES = { abo: 'laopi', azhu: '1k', lin: 'bobo', qi: 'aqi', mie: 'meme', eddie: 'eddie' };
const EMOJI = { proud: '😏', upset: '😣', nervous: '😰', laugh: '😆' };

export function portraitSVG(id, expr = 'normal') {
  const f = CHAR_FILES[id];
  if (!f) return '';
  const e = EMOJI[expr];
  return `<img src="./chars/${f}-face.jpg" alt="" draggable="false">${e ? `<i class="emo">${e}</i>` : ''}`;
}
