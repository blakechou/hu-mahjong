// 角色語音：用瀏覽器內建的語音合成（不用音檔），每位角色音高、語速不同。
// 喊牌（碰、吃、槓、胡）會插隊立刻講；一般台詞如果有人正在講就略過，不會越積越多。

const VOICE_STYLE = {
  abo: { pitch: 0.85, rate: 1.0 },   // 老皮：低沉、慢條斯理
  azhu: { pitch: 1.2, rate: 1.18 },  // 1K：高亢、講很快
  lin: { pitch: 1.0, rate: 0.92 },   // 柏柏：平穩
  me: { pitch: 1.1, rate: 1.08 },    // 自己
};

// 去掉表情符號和括號裡的動作描述，不然會被唸出來
const clean = t => String(t)
  .replace(/\p{Extended_Pictographic}|️|‍/gu, '')
  .replace(/[（(][^）)]*[）)]/g, '')
  .replace(/[～~]/g, '')
  .trim();

class Voice {
  constructor() {
    this.enabled = true;
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    this.voices = [];
    if (this.synth) {
      const load = () => { this.voices = this.pickVoices(); };
      load();
      this.synth.addEventListener?.('voiceschanged', load);
    }
  }

  /** 找台灣華語的聲音；有好幾個就分給不同角色 */
  pickVoices() {
    const all = this.synth.getVoices();
    const tw = all.filter(v => /zh[-_]TW/i.test(v.lang));
    const cn = all.filter(v => /zh[-_]CN/i.test(v.lang));
    return tw.length ? [...tw, ...cn] : cn;
  }

  voiceFor(id) {
    if (!this.voices.length) return null;
    // 三位都是年輕男生：有男聲就優先用（macOS／iOS 有 Eddy、Reed、Rocko），找不到就輪流分配
    const want = { abo: ['Reed', 'Grandpa'], azhu: ['Eddy', 'Rocko'], lin: ['Rocko', 'Reed'], me: ['美佳', 'Meijia', 'Flo'] }[id] || [];
    for (const n of want) {
      const v = this.voices.find(x => x.name.startsWith(n) && /TW/i.test(x.lang)) || this.voices.find(x => x.name.startsWith(n));
      if (v) return v;
    }
    const order = { me: 0, lin: 1, abo: 2, azhu: 3 };
    return this.voices[(order[id] || 0) % this.voices.length];
  }

  /** urgent：喊牌，打斷正在講的話 */
  speak(id, text, urgent = false) {
    const s = this.synth;
    if (!this.enabled || !s) return;
    const words = clean(text);
    if (!words) return;
    if (urgent) s.cancel();
    else if (s.speaking || s.pending) return;
    const u = new SpeechSynthesisUtterance(words);
    const st = VOICE_STYLE[id] || VOICE_STYLE.me;
    const v = this.voiceFor(id);
    if (v) u.voice = v;
    u.lang = v?.lang || 'zh-TW';
    u.pitch = st.pitch;
    u.rate = st.rate * (urgent ? 1.1 : 1);
    u.volume = 1;
    s.speak(u);
  }

  /** iOS Safari 要在使用者點擊時先講過一次（空字串），之後才能自己發聲 */
  unlock() {
    if (this.unlocked || !this.synth) return;
    this.unlocked = true;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    this.synth.speak(u);
  }

  stop() { this.synth?.cancel(); }
}

export const voice = new Voice();
