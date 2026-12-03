// 場景：木頭包廂（用 3D 搭的房間）＋三張背景圖場景
import * as THREE from 'three';

export const SCENES = [
  { id: 'lounge', name: '木頭包廂' },
  { id: 'hall', name: '金燈麻將館' },
  { id: 'night', name: '信義夜景' },
  { id: 'pink', name: '粉粉小屋' },
];

const FLOOR_Y = -6;

function tex(w, h, drawFn, repeat) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  drawFn(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  t.anisotropy = 8;
  return t;
}

function noise(ctx, w, h, amt) {
  const img = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * amt;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}


// ---------- 木頭包廂（用角色圖的背景：木牆、層架燈、盆栽、檯燈） ----------
let roomImg = null;
const roomReady = new Promise(res => {
  const im = new Image();
  im.onload = () => { roomImg = im; res(im); };
  im.onerror = () => res(null);
  im.src = './room.jpg';
});
// 背景圖裡乾淨的一段木牆（沒有被人擋住），拿來往兩邊接
const CLEAN = { x: 410, w: 195 };
const ROOM_BAND_H = 222; // 背景圖最下面幾排有雜點，不用

/** 等背景圖載好才畫的貼圖 */
function lazyTex(w, h, drawFn) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#2a1a10'; ctx.fillRect(0, 0, w, h);
  roomReady.then(im => { if (im) { drawFn(ctx, w, h, im); t.needsUpdate = true; } });
  return t;
}

// 牆面：寬 W 單位、高 H 單位，圖那條放在 bandY（離地板）
const LOUNGE = { backW: 170, H: 64, bandW: 110, bandBottom: 0.2 };
function loungeBack() {
  const { backW, H, bandW, bandBottom } = LOUNGE;
  const ppu = 26, w = Math.round(backW * ppu), h = Math.round(H * ppu);
  return lazyTex(w, h, (ctx, w, h, im) => {
    const bw = bandW * ppu, bh = bw * ROOM_BAND_H / im.width;
    const by = h - bandBottom * ppu - bh, bx = (w - bw) / 2;
    // 先用乾淨那段木牆鋪滿整面
    const sw = CLEAN.w * (bw / im.width);
    for (let x = bx - Math.ceil(bx / sw) * sw; x < w; x += sw) ctx.drawImage(im, CLEAN.x, 0, CLEAN.w, ROOM_BAND_H, x, by, sw, bh);
    ctx.drawImage(im, 0, 0, im.width, ROOM_BAND_H, bx, by, bw, bh);
    // 往下：木板一路延伸到地板
    ctx.drawImage(ctx.canvas, 0, by + bh - 40, w, 30, 0, by + bh - 10, w, h - (by + bh) + 10);
    ctx.fillStyle = 'rgba(15,8,4,0.35)'; ctx.fillRect(0, by + bh, w, h);
    // 往上：天花板那段暗下去
    ctx.drawImage(ctx.canvas, 0, by, w, 6, 0, 0, w, by + 2);
    const g = ctx.createLinearGradient(0, 0, 0, by + 4);
    g.addColorStop(0, 'rgba(12,7,4,1)'); g.addColorStop(1, 'rgba(12,7,4,0.55)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, by + 4);
  });
}
function loungeSide() {
  return lazyTex(1024, 1024, (ctx, w, h, im) => {
    const ppu = 1024 / 60, bh = 11 * ppu, sw = CLEAN.w * bh / ROOM_BAND_H, by = h - LOUNGE.bandBottom * ppu * 0.9 - bh;
    for (let x = 0; x < w; x += sw) ctx.drawImage(im, CLEAN.x, 0, CLEAN.w, ROOM_BAND_H, x, by, sw, bh);
    ctx.drawImage(ctx.canvas, 0, by + bh - 40, w, 30, 0, by + bh - 10, w, h - (by + bh) + 10);
    ctx.drawImage(ctx.canvas, 0, by, w, 6, 0, 0, w, by + 2);
    ctx.fillStyle = 'rgba(10,6,3,0.45)'; ctx.fillRect(0, 0, w, h);
  });
}
// 地板：暖咖啡色的磨石地磚
const loungeFloor = () => tex(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#6a4c3b'; ctx.fillRect(0, 0, w, h);
  const colors = ['#5c4133', '#7a5947', '#634738', '#86654f', '#4e372b'];
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = colors[i % colors.length];
    const r = 0.6 + Math.random() * 1.6;
    ctx.fillRect(Math.random() * w, Math.random() * h, r, r);
  }
  ctx.strokeStyle = 'rgba(30,18,10,0.5)'; ctx.lineWidth = 3;
  for (let i = 0; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * w / 2, 0); ctx.lineTo(i * w / 2, h); ctx.moveTo(0, i * h / 2); ctx.lineTo(w, i * h / 2); ctx.stroke(); }
  noise(ctx, w, h, 6);
}, 9);


// ---------- 組合 ----------
function floor(group, map) {
  const f = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ map, roughness: 0.9, color: 0x8a8a8a }));
  f.rotation.x = -Math.PI / 2;
  f.position.y = FLOOR_Y;
  f.receiveShadow = true;
  group.add(f);
}


// 背景圖場景：整張圖當畫面背景（照螢幕比例裁切），桌子下面只留一片接影子的透明地板
const IMAGE_SCENES = {
  hall: { image: './scenes/mahjong-hall.webp', background: 0x2a1810, hemi: [0xffe8cc, 0x4a2c1a, 1.0], warm: 1.1 },
  night: { image: './scenes/night-view.webp', background: 0x1c1838, hemi: [0xdcd6ff, 0x3a3050, 1.0], warm: 0.8 },
  pink: { image: './scenes/pink-room.webp', background: 0xe8b8a8, hemi: [0xfff0f0, 0x9a6a5a, 1.2], warm: 0.7 },
};

function shadowFloor(group) {
  const f = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.35 }));
  f.rotation.x = -Math.PI / 2;
  f.position.y = FLOOR_Y;
  f.receiveShadow = true;
  group.add(f);
}

/** 場景 id 不認得（舊版存的柑仔店之類）就回到木頭包廂 */
export const sceneId = id => (SCENES.some(s => s.id === id) ? id : 'lounge');

/** 建立場景，回傳 { group, background, image?, hemi:[天空色, 地面色, 強度], warm:暖色燈強度 } */
export function buildScene(id) {
  const group = new THREE.Group();
  const img = IMAGE_SCENES[id];
  if (img) {
    shadowFloor(group);
    return { group, ...img };
  }
  floor(group, loungeFloor());
  const { backW, H } = LOUNGE;
  // 背景圖本身已經打好光，直接照原色貼
  const back = new THREE.Mesh(new THREE.PlaneGeometry(backW, H), new THREE.MeshBasicMaterial({ map: loungeBack(), toneMapped: false, fog: false, color: 0xe8e0d8 }));
  // 牆要夠後面：對面那位的立牌是往後仰的，頭頂會跑到 z≈-28
  back.position.set(0, FLOOR_Y + H / 2, -36);
  group.add(back);
  const sideMat = new THREE.MeshStandardMaterial({ map: loungeSide(), roughness: 0.95, color: 0xa09080 });
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(90, H), sideMat);
    side.position.set(sx * backW / 2, FLOOR_Y + H / 2, 9);
    side.rotation.y = -sx * Math.PI / 2;
    group.add(side);
  }
  return { group, background: 0x160e09, hemi: [0xffeedd, 0x3a2618, 0.95], warm: 1.0 };
}
