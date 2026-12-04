// 3D 牌桌：主場景（透視鏡頭看整張桌子）＋ 手牌層（正交鏡頭固定在畫面下方，手機也好點）
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { faceTexture, FONT } from './tileFaces.js';
import { SKINS, backTexture } from './skins.js';
import { buildScene, sceneId } from './scenes.js';
import { CHAR_FILES } from '../ui/portraits.js';

export const TW = 1, TH = 1.35, TD = 0.78;
const FRONT_D = 0.5, BACK_D = TD - FRONT_D;
const LIE_Y = TD / 2;
const WIND_CH = '東南西北';
// 版面（每家自己的座標：自己在 +z 那一邊）
const TABLE_HALF = 13;          // 絨布半寬
const HAND_Z = 11.0;            // 對手手牌、副露
const WALL_PITCH = TW + 0.03;   // 牌墩間距
const WALL_D = (18 * WALL_PITCH - TH) / 2;  // 牌墩內緣到中心的距離（四面牌墩排成風車形）
const WALL_X0 = WALL_D + TH - TW / 2;       // 每面牌墩最右邊那墩的 x

// 牌：前半象牙白、後半牌背顏色，都是圓角；牌面與牌背花紋是貼在表面的薄片
const R = 0.09;
const geoFront = new RoundedBoxGeometry(TW, TH, FRONT_D, 2, R);
const geoBack = new RoundedBoxGeometry(TW, TH, BACK_D, 2, R);
const geoFace = new THREE.PlaneGeometry(TW - 2 * R + 0.02, TH - 2 * R + 0.02);
// 牌的材質：象牙白與牌背都有一層亮光漆
const ivoryMat = new THREE.MeshPhysicalMaterial({ color: 0xe6dcc3, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.3 });
const backMat = new THREE.MeshPhysicalMaterial({ color: 0x1f7a55, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.15 });
const backFaceMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.15 });
const faceMats = new Map();

// 坐在桌邊的三位牌友（去背的角色圖，當成永遠面向鏡頭的立牌）
// 每位都有三個角度：正面（坐對面）、-L 面向左（坐右邊）、-R 面向右（坐左邊）
// h：立牌高度。照「桌面大約在扶手、手肘的高度」來抓：圖裡扶手約在離地 43% 的地方，桌面離地 6.8
const CHAR_ART = {
  laopi: { h: 17.8 },
  '1k': { h: 17.8 },
  bobo: { h: 17.8 },
  aqi: { h: 17.8 },
  meme: { h: 17.8 },
  eddie: { h: 17.8 },
};
const SEAT_VIEW = { 1: '-L', 2: '', 3: '-R' };
// 對面那位離鏡頭遠、看起來比較小，放大一點補回來（以桌面高度為準放大，桌面仍在手肘）
const SEAT_SCALE = { 1: 1, 2: 1.28, 3: 1 };
const FLOOR = -6.95; // 人放大後地板跟著往下，桌面仍在手肘高度
const CHAR_SPOT = {
  1: new THREE.Vector3(17.4, FLOOR, -0.5),
  2: new THREE.Vector3(0.3, FLOOR, -17.2),
  3: new THREE.Vector3(-17.4, FLOOR, -0.5),
};
// 有角色時名牌的位置（在人旁邊，不要擋到臉）
const TAG_SPOT = {
  1: new THREE.Vector3(16.4, -1.2, 5.2),
  2: new THREE.Vector3(9.4, 7.0, -18),
  3: new THREE.Vector3(-16.4, -1.2, 5.2),
};
// 直向手機：頭像那一排的高度，以及桌子上方要空出來的高度（像素）
const PORTRAIT_TAG_Y = 84;
const PORTRAIT_TOP = 124;
const charTex = new Map();
function charTexture(file) {
  if (!charTex.has(file)) {
    const t = new THREE.TextureLoader().load(`./chars/${file}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    charTex.set(file, t);
  }
  return charTex.get(file);
}
const charGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
// 房間與角色畫在第一層，畫完清掉深度再畫桌子和牌：桌子永遠蓋在人前面
const BACK_LAYER = 1;

function faceMat(t, renderer) {
  // 牌面不上亮光漆：反光會讓花色看起來霧霧的
  if (!faceMats.has(t)) faceMats.set(t, new THREE.MeshStandardMaterial({ map: faceTexture(t, renderer), roughness: 0.7, envMapIntensity: 0.15, color: 0xeeeeee }));
  return faceMats.get(t);
}

export function makeTile(t, renderer) {
  const g = new THREE.Group();
  const front = new THREE.Mesh(geoFront, ivoryMat);
  front.position.z = TD / 2 - FRONT_D / 2;
  const back = new THREE.Mesh(geoBack, backMat);
  back.position.z = -TD / 2 + BACK_D / 2;
  const bf = new THREE.Mesh(geoFace, backFaceMat);
  bf.position.z = -TD / 2 - 0.002;
  bf.rotation.y = Math.PI;
  front.castShadow = back.castShadow = true;
  front.receiveShadow = back.receiveShadow = true;
  g.add(front, back, bf);
  if (t != null) {
    const face = new THREE.Mesh(geoFace, faceMat(t, renderer));
    face.position.z = TD / 2 + 0.002;
    g.add(face);
  }
  g.userData.tile = t;
  return g;
}

/** 換牌背 */
export function setSkin(id) {
  const s = SKINS.find(x => x.id === id) || SKINS[0];
  backMat.color.set(s.color);
  backFaceMat.map = backTexture(s.id);
  backFaceMat.needsUpdate = true;
}
setSkin('jade');

function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, cv };
}

export class TableView {
  constructor(container) {
    this.container = container;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.autoClear = false;
    r.outputColorSpace = THREE.SRGBColorSpace;
    // Neutral 色調：保留顏色的飽和度，不會像 ACES 那樣把紅綠洗淡
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 0.88;
    container.appendChild(r.domElement);
    // 柔和的環境反射，讓牌面與木頭有光澤
    const pmrem = new THREE.PMREMGenerator(r);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2b1d14);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);

    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.28;
    this.hud = new THREE.Scene();
    this.hud.environment = this.envMap;
    this.hud.environmentIntensity = 0.2;
    this.hudCam = new THREE.OrthographicCamera(0, 1, 1, 0, -2000, 2000);
    this.hudCam.position.z = 1000; // 點擊用的射線要從手牌前方射出

    this.buildLights();
    this.buildTable();
    this.setScene('lounge');
    this.seatGroups = [0, 1, 2, 3].map(k => {
      const g = new THREE.Group();
      g.rotation.y = k * Math.PI / 2;
      this.scene.add(g);
      return g;
    });
    this.charGroup = new THREE.Group();
    this.scene.add(this.charGroup);
    this.charSeats = new Set();
    this.wallGroup = new THREE.Group();
    this.fx = new THREE.Group();     // 骰子、抓位、抓牌時飛來飛去的牌
    this.scene.add(this.wallGroup, this.fx);
    this.anims = [];
    this.handGroup = new THREE.Group();
    this.hud.add(this.handGroup);
    // 教學提示：建議打的那張上方的金色小箭頭
    this.hintMarker = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 3), new THREE.MeshBasicMaterial({ color: 0xffc23d }));
    this.hintMarker.rotation.x = Math.PI;
    this.hintMarker.visible = false;
    this.hud.add(this.hintMarker);
    this.hintTile = null;

    // 最後打出的牌上方的小指標
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 4), new THREE.MeshBasicMaterial({ color: 0xff4a3d }));
    this.marker.rotation.x = Math.PI;
    this.marker.visible = false;
    this.scene.add(this.marker);

    this.tweens = [];
    this.handTiles = [];
    this.hover = -1;
    this.selected = -1;
    this.interactive = false;
    this.allowed = null;
    this.onTileClick = null;
    this.lastKey = '';
    this.raycaster = new THREE.Raycaster();

    // 開始前桌上就擺好完整的牌墩
    this.renderWall({ dice: null, wallHead: 0, wallTail: 0, dealer: 0 });
    this.bindPointer();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(now => this.frame(now));
    // 分頁在背景時瀏覽器會暫停畫面更新；用計時器讓動畫照樣跑完，牌局才不會卡住
    setInterval(() => { const t = performance.now(); if (t - (this.lastNow || 0) > 300) this.frame(t); }, 200);
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xfff3dd, 0x3a2a1e, 0.75);
    this.scene.add(this.hemi);
    // 桌子上方的燈泡（暖色）
    this.warm = new THREE.PointLight(0xffc27a, 60, 40, 1.4);
    this.warm.position.set(0, 13, 0);
    this.scene.add(this.warm);
    const d = new THREE.DirectionalLight(0xfff6ea, 1.15);
    d.position.set(-7, 20, 11);
    d.castShadow = true;
    d.shadow.mapSize.set(2048, 2048);
    d.shadow.radius = 4;
    const s = d.shadow.camera;
    s.left = -16; s.right = 16; s.top = 16; s.bottom = -16;
    d.shadow.bias = -0.0004;
    d.shadow.normalBias = 0.02;
    this.scene.add(d);
    // 燈光兩個圖層（房間＋角色、桌子）都要照
    for (const l of [this.hemi, this.warm, d]) l.layers.enableAll();
    this.hud.add(new THREE.AmbientLight(0xffffff, 0.55));
    const hd = new THREE.DirectionalLight(0xffffff, 1.25);
    hd.position.set(-0.5, 1, 0.35);
    this.hud.add(hd);
  }

  buildTable() {
    // 絨布：深綠底、細細的織紋，外圈一條金色細框
    const { tex } = canvasTexture(1024, 1024, (ctx, w, h) => {
      ctx.fillStyle = '#1d6644'; ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 0.07;
      for (let y = 0; y < h; y += 3) { ctx.fillStyle = y % 6 ? '#000' : '#fff'; ctx.fillRect(0, y, w, 1); }
      for (let x = 0; x < w; x += 3) { ctx.fillStyle = x % 6 ? '#000' : '#fff'; ctx.fillRect(x, 0, 1, h); }
      ctx.globalAlpha = 1;
      const img = ctx.getImageData(0, 0, w, h);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (Math.random() - 0.5) * 14;
        img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
      }
      ctx.putImageData(img, 0, 0);
      const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.12, w / 2, h / 2, w * 0.74);
      g.addColorStop(0, 'rgba(255,255,210,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0.38)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(232,190,100,0.55)'; ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.035, h * 0.035, w * 0.93, h * 0.93);
      ctx.strokeStyle = 'rgba(232,190,100,0.25)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9);
    });
    tex.anisotropy = 8;
    const felt = new THREE.Mesh(new THREE.PlaneGeometry(TABLE_HALF * 2, TABLE_HALF * 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.97 }));
    felt.rotation.x = -Math.PI / 2;
    felt.receiveShadow = true;
    this.scene.add(felt);
    // 木框：圓角、木紋、亮光漆
    const grain = canvasTexture(512, 128, (ctx, w, h) => {
      ctx.fillStyle = '#6a3618'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) {
        ctx.strokeStyle = `rgba(${30 + Math.random() * 40},${12 + Math.random() * 15},0,${0.15 + Math.random() * 0.25})`;
        ctx.lineWidth = 1 + Math.random() * 2.5;
        const y = Math.random() * h;
        ctx.beginPath(); ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x / 70 + i) * 4);
        ctx.stroke();
      }
    }).tex;
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    grain.repeat.set(3, 1);
    const wood = new THREE.MeshPhysicalMaterial({ map: grain, roughness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.25 });
    this.woodMat = wood;
    const railLen = TABLE_HALF * 2 + 2.6;
    for (let k = 0; k < 4; k++) {
      const b = new THREE.Mesh(new RoundedBoxGeometry(railLen, 1.0, 1.3, 3, 0.3), wood);
      b.position.set(0, 0.3, TABLE_HALF + 0.65);
      const g = new THREE.Group(); g.rotation.y = k * Math.PI / 2; g.add(b);
      b.castShadow = b.receiveShadow = true;
      this.scene.add(g);
    }
    // 桌板厚度與桌腳
    const slab = new THREE.Mesh(new THREE.BoxGeometry(railLen, 1.0, railLen), wood);
    slab.position.y = -0.52;
    slab.receiveShadow = true;
    this.scene.add(slab);
    const legX = TABLE_HALF - 0.4;
    for (const [x, z] of [[-legX, -legX], [legX, -legX], [-legX, legX], [legX, legX]]) {
      const leg = new THREE.Mesh(new RoundedBoxGeometry(1.4, 5.2, 1.4, 2, 0.15), wood);
      leg.position.set(x, -3.6, z);
      leg.castShadow = true;
      this.scene.add(leg);
    }

    // 中央的風位盤
    const plate = canvasTexture(512, 512, () => {});
    this.plateCanvas = plate.cv;
    this.plateTex = plate.tex;
    const pm = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.25, 4.6), [
      wood, wood, new THREE.MeshPhysicalMaterial({ map: plate.tex, roughness: 0.5, clearcoat: 0.6 }), wood, wood, wood,
    ]);
    pm.position.y = 0.125;
    pm.receiveShadow = true;
    this.scene.add(pm);
  }

  /** 換場景：木頭包廂、金燈麻將館、信義夜景、粉粉小屋 */
  setScene(id) {
    id = sceneId(id);
    if (id === this.sceneId) return;
    this.sceneId = id;
    if (this.sceneGroup) this.scene.remove(this.sceneGroup);
    const sc = buildScene(id);
    this.sceneGroup = sc.group;
    sc.group.traverse(o => o.layers.set(BACK_LAYER));
    this.scene.add(sc.group);
    this.scene.background = new THREE.Color(sc.background);
    this.bgTex = null;
    if (sc.image) {
      // 背景圖：載好才換上（同一張圖只載一次）
      this.bgCache ||= {};
      const tex = this.bgCache[sc.image] ||= new THREE.TextureLoader().load(sc.image, () => this.fitBackground());
      tex.colorSpace = THREE.SRGBColorSpace;
      this.bgTex = tex;
      this.fitBackground();
    }
    this.hemi.color.set(sc.hemi[0]);
    this.hemi.groundColor.set(sc.hemi[1]);
    this.hemi.intensity = sc.hemi[2];
    this.warm.intensity = 32 * sc.warm;
    // 霧從桌子後面才開始，只讓遠處的牆、地板淡掉
    const d = this.camDist || 30;
    this.scene.fog = sc.image ? null : new THREE.Fog(sc.background, d + 14, d + 60);
  }

  /** 背景圖照畫面比例裁切（像 CSS 的 cover），不要被拉扁 */
  fitBackground() {
    const tex = this.bgTex, im = tex?.image;
    if (!im?.width) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    const a = size.x / Math.max(1, size.y), ia = im.width / im.height;
    if (a > ia) { tex.repeat.set(1, ia / a); tex.offset.set(0, (1 - tex.repeat.y) * 0.45); }
    else { tex.repeat.set(a / ia, 1); tex.offset.set((1 - tex.repeat.x) / 2, 0); }
    this.scene.background = tex;
  }

  drawPlate(s) {
    const ctx = this.plateCanvas.getContext('2d');
    const w = 512;
    ctx.fillStyle = '#4a2814'; ctx.fillRect(0, 0, w, w);
    ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 6; ctx.strokeRect(14, 14, w - 28, w - 28);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // 每家的門風，寫在靠近那家的那一邊；座位 0 在下方
    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.translate(w / 2, w / 2);
      ctx.rotate(-k * Math.PI / 2);
      const active = s.turn === k && s.phase !== 'end';
      if (active) {
        ctx.fillStyle = 'rgba(255,190,60,0.9)';
        ctx.beginPath(); ctx.roundRect(-70, 140, 140, 92, 16); ctx.fill();
      }
      ctx.fillStyle = active ? '#3a1a08' : (k === s.dealer ? '#ff6b4a' : '#f3e2b8');
      ctx.font = `900 76px ${FONT}`;
      ctx.fillText(WIND_CH[(k - s.dealer + 4) % 4], 0, 188);
      ctx.restore();
    }
    ctx.fillStyle = '#f3e2b8';
    ctx.font = `900 40px ${FONT}`;
    ctx.fillText(s.label || '', w / 2, w / 2 - 34);
    ctx.font = `700 56px ${FONT}`;
    ctx.fillStyle = '#ffd36b';
    ctx.fillText(String(Math.max(0, s.remaining)), w / 2, w / 2 + 34);
    this.plateTex.needsUpdate = true;
  }

  // ---------- 版面 ----------
  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.W = w; this.H = h;
    this.renderer.setSize(w, h);
    // 手牌大小：直向螢幕排成兩排，牌才不會太小
    this.rows = w < h * 0.8 ? 2 : 1;
    this.tw = this.rows === 2
      ? Math.max(20, Math.min((w - 16) / 9.6, h * 0.075, 64))
      : Math.max(20, Math.min(w / 19.2, h * 0.11, 64));
    this.hudH = this.rows * this.tw * TH * 0.92 + this.tw * 0.9;
    this.hudCam.left = 0; this.hudCam.right = w; this.hudCam.top = h; this.hudCam.bottom = 0;
    this.hudCam.updateProjectionMatrix();
    // 主鏡頭：讓整張桌子落在手牌上方的區域
    const cam = this.camera;
    cam.aspect = w / h;
    // 鏡頭：整張桌子＋坐在旁邊的人＋對面那位的頭都要看得到（像在桌邊坐著看過去）
    const portrait = w < h;
    // 直向手機：不放人物，三家只用小頭像排在桌子上方，桌子撐滿寬度
    this.portrait = portrait;
    this.charGroup.visible = !portrait;
    const elev = THREE.MathUtils.degToRad(portrait ? 58 : 40);
    const target = new THREE.Vector3(0, 0, 0);
    // 以桌子為主：左右桌緣、靠自己那邊的桌角都要在畫面裡，
    // 對面桌緣最高只到畫面上方約 1/4 處，上面留給對面那位的臉（人會自己縮放塞進來）
    let must;
    if (portrait) {
      // 上面留給頂端資訊列＋三家的頭像那一排
      const E = TABLE_HALF + 1.3, topY = 1 - 2 * PORTRAIT_TOP / h;
      must = [
        { p: new THREE.Vector3(-E, 0.8, -E), maxY: topY, maxX: 0.99 }, { p: new THREE.Vector3(E, 0.8, -E), maxY: topY, maxX: 0.99 },
        { p: new THREE.Vector3(-E, 0.8, 11.5), maxX: 0.99 }, { p: new THREE.Vector3(E, 0.8, 11.5), maxX: 0.99 },
      ];
    } else {
      // 橫向：桌子（含木框）撐滿畫面中間的大框：左右各留約 19% 給旁邊兩位，上面留 20% 給對面那位，
      // 靠自己那邊的桌緣躲到手牌後面
      const E = TABLE_HALF + 1.3, sideX = 0.62, topY = 0.52;
      must = [
        { p: new THREE.Vector3(-E, 0.8, -E), maxY: topY, maxX: sideX }, { p: new THREE.Vector3(E, 0.8, -E), maxY: topY, maxX: sideX },
        { p: new THREE.Vector3(-E, 0.8, 11.5), maxX: sideX + 0.02 }, { p: new THREE.Vector3(E, 0.8, 11.5), maxX: sideX + 0.02 },
      ];
    }
    cam.setViewOffset(w, h, 0, this.hudH / 2, w, h);
    const fits = d => {
      cam.position.set(0, Math.sin(elev) * d, Math.cos(elev) * d).add(target);
      cam.lookAt(target);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      // 靠近自己的桌緣可以躲到手牌後面（自己打出去的牌在桌子中間偏下，不會被擋）
      const bottom = -1 - 2 * (this.hudH * 0.55) / h;
      return must.every(({ p, maxY = 0.99, maxX = 1 }) => { const q = p.clone().project(cam); return Math.abs(q.x) <= maxX && q.y <= maxY && q.y >= bottom; });
    };
    // 對準點前後挪，找出桌子能放最大的那個
    const minDist = () => { let lo = 8, hi = 160; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; } return hi; };
    let best = { d: Infinity, z: 0 };
    for (let z = -8; z <= 6; z += 0.5) { target.z = z; const d = minDist(); if (d < best.d) best = { d, z }; }
    target.z = best.z;
    const dist = best.d;
    fits(dist);
    this.camDist = dist;
    if (this.scene.fog) { this.scene.fog.near = dist + 14; this.scene.fog.far = dist + 60; }
    this.fitBackground();
    cam.setViewOffset(w, h, 0, this.hudH / 2, w, h);
    cam.updateProjectionMatrix();
    this.layoutHand();
  }

  // ---------- 畫面更新 ----------
  /**
   * s：給座位 0 看的牌局狀態（Round.viewFor(0) 加上 label）
   */
  render(s) {
    this.state = s;
    this.drawPlate(s);
    for (const g of this.seatGroups) g.clear();
    const key = s.lastDiscard ? `${s.lastDiscard.seat}:${s.lastDiscard.index}` : '';
    const fresh = key !== this.lastKey;
    this.lastKey = key;
    this.marker.visible = false;

    s.players.forEach((P, k) => {
      const g = this.seatGroups[k];
      // 牌河：每排 6 張
      P.discards.forEach((d, i) => {
        if (d.taken) return;
        const m = makeTile(d.tile, this.renderer);
        const col = i % 6, row = Math.floor(i / 6);
        m.rotation.x = -Math.PI / 2;
        m.position.set(-2.6 + col * TW * 1.04, LIE_Y, 3.1 + row * TH * 1.04);
        g.add(m);
        const isLast = s.lastDiscard && s.lastDiscard.seat === k && s.lastDiscard.index === i && s.phase !== 'end';
        if (isLast) {
          this.lastDiscardMesh = m;
          this.marker.visible = true;
          if (fresh) this.animDiscard(m, k);
        }
      });
      // 副露：從右邊往左排；新亮出來的那組從桌子中間滑過來
      let x = 11.6;
      const mz = HAND_Z;
      this.meldCounts = this.meldCounts || [0, 0, 0, 0];
      const prevMelds = Math.min(this.meldCounts[k], P.melds.length);
      this.meldCounts[k] = P.melds.length;
      for (let mi = P.melds.length - 1; mi >= 0; mi--) {
        const meld = P.melds[mi];
        const tiles = meld.tiles;
        for (let j = tiles.length - 1; j >= 0; j--) {
          const hidden = meld.type === 'ankan' && (j === 0 || j === 3);
          const m = makeTile(hidden ? null : tiles[j], this.renderer);
          m.rotation.x = hidden ? Math.PI / 2 : -Math.PI / 2;
          x -= TW / 2;
          m.position.set(x, LIE_Y, mz);
          if (mi >= prevMelds && s.phase !== 'end') this.slideIn(m, new THREE.Vector3(0, 1.6, 4.5), j * 40);
          x -= TW / 2;
          g.add(m);
        }
        x -= 0.25;
      }
      const meldLeft = x;
      // 花牌：放在自己牌河右手邊的角落
      P.flowers.forEach((f, i) => {
        const m = makeTile(f, this.renderer);
        m.rotation.x = -Math.PI / 2;
        m.scale.setScalar(0.75);
        m.position.set(4.0 + (i % 4) * 0.8, LIE_Y * 0.75, 4.4 + Math.floor(i / 4) * 1.1);
        g.add(m);
      });
      // 對手的手牌（立著，背面朝桌子中央）；結束時攤開
      if (k !== 0) {
        const n = P.handCount;
        const reveal = s.phase === 'end' && P.hand;
        const width = n * TW * 1.03;
        const right = Math.min(meldLeft - 0.4, width / 2);
        for (let i = 0; i < n; i++) {
          const m = makeTile(reveal ? P.hand[i] : null, this.renderer);
          const px = right - width + i * TW * 1.03 + TW / 2;
          if (reveal) {
            m.rotation.x = -Math.PI / 2;
            m.position.set(px, LIE_Y, HAND_Z);
            // 剛結束：手牌往前倒下攤開
            if (this.prevPhase !== 'end') this.tipOver(m, i * 25);
          }
          else m.position.set(px, TH / 2, HAND_Z + 0.1);
          g.add(m);
        }
      }
    });
    this.renderWall(s);
    this.buildHand(s);
    this.prevPhase = s.phase;
  }

  // ---------- 牌的動畫 ----------
  /** 打出去的牌：從那家手邊拋物線飛到牌河，邊飛邊從立著轉成躺平 */
  animDiscard(m, seatRel) {
    const to = m.position.clone();
    const from = seatRel === 0 ? new THREE.Vector3(0, 1.4, TABLE_HALF + 0.5) : new THREE.Vector3(0, TH / 2, HAND_Z - 0.4);
    const r0 = seatRel === 0 ? -0.6 : 0;
    m.position.copy(from);
    m.rotation.x = r0;
    this.animate(300, t => {
      const e = 1 - Math.pow(1 - t, 3);
      m.position.lerpVectors(from, to, e);
      m.position.y += Math.sin(Math.PI * t) * 1.4;
      m.rotation.x = r0 + (-Math.PI / 2 - r0) * e;
      m.rotation.z = (1 - e) * 0.35;
    }, () => { m.position.copy(to); m.rotation.set(-Math.PI / 2, 0, 0); this.onLand?.(); });
  }

  /** 從 from（同一家的座標）滑到現在的位置 */
  slideIn(m, from, delay = 0) {
    const to = m.position.clone();
    m.position.copy(from);
    m.visible = delay === 0;
    setTimeout(() => {
      m.visible = true;
      this.animate(320, t => {
        const e = 1 - Math.pow(1 - t, 3);
        m.position.lerpVectors(from, to, e);
        m.position.y += Math.sin(Math.PI * t) * 0.8;
      }, () => m.position.copy(to));
    }, delay);
  }

  /** 立著的牌往前倒下（結束時攤牌） */
  tipOver(m, delay) {
    const to = m.position.clone();
    m.rotation.x = 0;
    m.position.y = TH / 2;
    setTimeout(() => this.animate(260, t => {
      const e = t * t;
      m.rotation.x = -Math.PI / 2 * e;
      m.position.y = TH / 2 + (to.y - TH / 2) * e;
    }, () => { m.rotation.x = -Math.PI / 2; m.position.copy(to); }), delay);
  }

  /** 摸牌：從牌墩飛到那家手上（head／tail 是摸之前已經被拿走幾張） */
  drawFly(s, seatRel, fromTail, head, tail) {
    if (!s.dice) return;
    const info = this.breakInfo(s);
    let g, layer;
    if (fromTail) {
      g = ((info.n - 1 - Math.floor(tail / 2)) % 72 + 72) % 72;
      layer = tail % 2 ? 0 : 1;
    } else {
      g = (info.n + Math.floor(head / 2)) % 72;
      layer = head % 2 ? 0 : 1;
    }
    const { pos, seat } = this.stackPos(g, layer, info);
    // 先把牌墩上那張藏起來，畫面才不會有兩張
    this.wallKey = '';
    this.flyTile(pos, this.handPos(seatRel), 300, seat * Math.PI / 2);
  }

  // ---------- 牌墩 ----------
  /**
   * 72 墩排成一圈：從開門那面牌墩（莊家擲骰決定）的右邊數過去，
   * 順時針往下一家（上家）的牌墩接下去。抓牌從開門處往左拿，補花、槓從另一頭拿。
   */
  breakInfo(s) {
    const total = s.dice ? s.dice.reduce((a, b) => a + b, 0) : 0;
    const dealer = s.dealer ?? 0;
    // 從莊家算起逆時針數到第 total 家（莊家自己是 1）
    const ws = total ? (dealer + total - 1) % 4 : 0;
    return { ws, n: total || 0 };
  }

  /** 第 g 墩（0~71）、第 layer 層在世界座標的位置與所屬牌墩 */
  stackPos(g, layer, info) {
    const w = ((info.ws - Math.floor(g / 18)) % 4 + 4) % 4;
    const i = g % 18;
    const v = new THREE.Vector3(WALL_X0 - i * WALL_PITCH, LIE_Y + layer * TD, WALL_D + TH / 2);
    v.applyAxisAngle(new THREE.Vector3(0, 1, 0), w * Math.PI / 2);
    return { pos: v, seat: w };
  }

  /** 第 g 墩還剩幾層（頭尾各被拿了幾張） */
  stackLayers(g, info, head, tail) {
    const fromHead = ((g - info.n) % 72 + 72) % 72;          // 從開門往左數第幾墩
    const fromTail = ((info.n - 1 - g) % 72 + 72) % 72;      // 從開門往右數第幾墩
    let layers = 2;
    const hs = Math.floor(head / 2), ts = Math.floor(tail / 2);
    if (fromHead < hs) return 0;
    if (fromHead === hs && head % 2) layers--;
    if (fromTail < ts) return 0;
    if (fromTail === ts && tail % 2) layers--;
    return layers;
  }

  renderWall(s) {
    const info = this.breakInfo(s);
    const head = s.wallHead || 0, tail = s.wallTail || 0;
    const key = `${info.ws}:${info.n}:${head}:${tail}:${s.dice ? 1 : 0}`;
    if (key === this.wallKey) return;
    this.wallKey = key;
    this.wallGroup.clear();
    for (let g = 0; g < 72; g++) {
      const layers = s.dice || head + tail === 0 ? this.stackLayers(g, info, head, tail) : 2;
      for (let layer = 0; layer < layers; layer++) {
        const { pos, seat } = this.stackPos(g, layer, info);
        const m = makeTile(null, this.renderer);
        m.rotation.set(Math.PI / 2, 0, 0, 'YXZ');
        m.rotation.y = seat * Math.PI / 2;
        m.position.copy(pos);
        this.wallGroup.add(m);
      }
    }
  }

  // ---------- 動畫小工具 ----------
  /** 跑一段 ms 毫秒的動畫，fn(t) 的 t 從 0 到 1 */
  animate(ms, fn, done) {
    this.anims.push({ t0: performance.now(), ms, fn, done });
  }

  wait(ms) { return new Promise(r => setTimeout(r, ms)); }

  /** 一張牌從 from 飛到 to（世界座標），飛完就消失 */
  flyTile(from, to, ms = 260, rotY = 0) {
    const m = makeTile(null, this.renderer);
    m.rotation.set(Math.PI / 2, rotY, 0, 'YXZ');
    m.position.copy(from);
    this.fx.add(m);
    this.animate(ms, t => {
      const e = 1 - Math.pow(1 - t, 3);
      m.position.lerpVectors(from, to, e);
      m.position.y += Math.sin(Math.PI * t) * 1.6;
    }, () => this.fx.remove(m));
  }

  /** 某家手牌那一帶的世界座標（抓牌飛過去的目的地） */
  handPos(seatRel) {
    const v = new THREE.Vector3(0, TH / 2, seatRel === 0 ? TABLE_HALF + 1 : HAND_Z);
    return v.applyAxisAngle(new THREE.Vector3(0, 1, 0), seatRel * Math.PI / 2);
  }

  /** 抓牌：從開門處拿 count 張飛到某家（第 headFrom 張開始） */
  dealGrab(s, headFrom, count, seatRel) {
    const info = this.breakInfo(s);
    for (let j = 0; j < count; j++) {
      const idx = headFrom + j;
      const g = (info.n + Math.floor(idx / 2)) % 72;
      const { pos, seat } = this.stackPos(g, idx % 2 ? 0 : 1, info);
      setTimeout(() => this.flyTile(pos, this.handPos(seatRel), 280, seat * Math.PI / 2), j * 30);
    }
  }

  // ---------- 骰子 ----------
  /** 擲三顆骰子：從 seatRel 那一家丟到桌子中央，最後停在 values */
  rollDice(values, seatRel, onBounce) {
    return new Promise(resolve => {
      this.clearDice();
      const yAxis = new THREE.Vector3(0, 1, 0);
      const dice = values.map((v, i) => {
        const d = makeDie();
        const startLocal = new THREE.Vector3(-1.2 + i * 1.2, 2.6, 8);
        const endLocal = new THREE.Vector3(-1.4 + i * 1.4 + (Math.random() - 0.5) * 0.6, 0.25 + DIE / 2, 1.2 + (Math.random() - 0.5) * 1.2);
        const from = startLocal.applyAxisAngle(yAxis, seatRel * Math.PI / 2);
        const to = endLocal.applyAxisAngle(yAxis, seatRel * Math.PI / 2);
        const final = dieQuaternion(v, Math.random() * Math.PI * 2);
        const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        const spin = 14 + Math.random() * 8;
        d.position.copy(from);
        this.fx.add(d);
        return { d, from, to, final, axis, spin };
      });
      this.dice = dice.map(x => x.d);
      let bounced = 0;
      this.animate(1300, t => {
        const e = 1 - Math.pow(1 - t, 2.2);
        // 彈跳：三下，一下比一下低
        const hop = Math.abs(Math.sin(Math.PI * 3 * Math.pow(t, 0.8))) * 2.4 * Math.pow(1 - t, 1.6);
        const nb = Math.floor(3 * Math.pow(t, 0.8));
        if (nb > bounced) { bounced = nb; onBounce?.(); }
        for (const x of dice) {
          x.d.position.lerpVectors(x.from, x.to, e);
          x.d.position.y = x.to.y + hop + (1 - e) * (x.from.y - x.to.y) * 0.4;
          const q = new THREE.Quaternion().setFromAxisAngle(x.axis, x.spin * Math.pow(1 - t, 2));
          x.d.quaternion.copy(x.final).multiply(q);
        }
      }, resolve);
    });
  }

  clearDice() { (this.dice || []).forEach(d => this.fx.remove(d)); this.dice = []; }

  // ---------- 抓位 ----------
  /** 四張風牌蓋在桌上，每家輪流抓一張翻開。picks：[{ seatRel, wind }]，依抓的順序 */
  async seatDraw(picks, onPick) {
    this.clearDice();
    const tiles = [0, 1, 2, 3].map(i => {
      const m = makeTile(null, this.renderer);
      m.rotation.set(Math.PI / 2, 0, 0, 'YXZ');
      m.position.set(-1.65 + i * 1.1, 0.25 + LIE_Y, 0);
      this.fx.add(m);
      return m;
    });
    await this.wait(500);
    const yAxis = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < picks.length; i++) {
      const { seatRel, wind } = picks[i];
      const m = tiles[i];
      // 換成有牌面的牌（翻開時才看得到）
      const faced = makeTile(27 + wind, this.renderer);
      faced.position.copy(m.position);
      faced.rotation.copy(m.rotation);
      this.fx.remove(m);
      this.fx.add(faced);
      tiles[i] = faced;
      const from = faced.position.clone();
      const to = new THREE.Vector3(-0.6 + (i % 2) * 1.2, LIE_Y, 6.2).applyAxisAngle(yAxis, seatRel * Math.PI / 2);
      const yaw = seatRel * Math.PI / 2;
      await new Promise(res => this.animate(650, t => {
        const e = 1 - Math.pow(1 - t, 3);
        faced.position.lerpVectors(from, to, e);
        faced.position.y += Math.sin(Math.PI * t) * 2;
        faced.rotation.set(Math.PI / 2 - Math.PI * e, yaw * e, 0, 'YXZ');
      }, res));
      onPick?.(i);
      await this.wait(250);
    }
    await this.wait(1400);
    tiles.forEach(m => this.fx.remove(m));
  }

  // ---------- 自己的手牌（畫面下方） ----------
  /** 照自訂順序排；新進來的牌插在數字順序該在的位置 */
  orderTiles(base) {
    const sorted = base.slice().sort((a, b) => a - b);
    if (!this.customOrder) return sorted;
    const left = new Map();
    for (const t of base) left.set(t, (left.get(t) || 0) + 1);
    const out = [];
    for (const t of this.customOrder) {
      if (left.get(t) > 0) { out.push(t); left.set(t, left.get(t) - 1); }
    }
    for (const t of sorted) {
      if (!(left.get(t) > 0)) continue;
      left.set(t, left.get(t) - 1);
      // 放在同一種花色裡數字該在的位置；手上沒有同花色就放最後
      const suit = x => (x < 27 ? Math.floor(x / 9) : x >= 31 ? 4 : 3);
      let j = -1;
      out.forEach((x, i) => { if (suit(x) === suit(t) && x <= t) j = i; });
      if (j >= 0) out.splice(j + 1, 0, t);
      else {
        const k = out.findIndex(x => suit(x) === suit(t));
        if (k >= 0) out.splice(k, 0, t); else out.push(t);
      }
    }
    this.customOrder = out.slice();
    return out;
  }

  /** 理牌：回到依序排列 */
  sortHand() {
    this.customOrder = null;
    this.drawnMergedKey = null;
    if (this.state) this.buildHand(this.state);
  }

  buildHand(s) {
    const me = s.players[0];
    const old = new Map();
    for (const m of this.handTiles) old.set(m.userData.key, m);
    this.handGroup.clear();
    this.handTiles = [];
    if (!me.hand) { this.layoutHand(); return; }
    const tiles = me.hand.slice();
    let drawn = null;
    if (s.drawn != null && s.phase === 'turn' && s.turn === 0) {
      const i = tiles.lastIndexOf(s.drawn);
      tiles.splice(i, 1);
      drawn = s.drawn;
    }
    const dk = drawn != null ? `${s.remaining}:${drawn}` : '';
    // 玩家把摸進來的牌拖進手牌裡了：當成一般手牌排
    if (drawn != null && this.drawnMergedKey === dk) { tiles.push(drawn); drawn = null; }
    const list = this.orderTiles(tiles).map(t => ({ t, drawn: false }));
    if (drawn != null) list.push({ t: drawn, drawn: true });
    const freshDraw = dk && dk !== this.drawKey;
    this.drawKey = dk;
    const seen = new Map();
    list.forEach(({ t, drawn: d }) => {
      const n = (seen.get(t) || 0) + 1;
      seen.set(t, n);
      const key = d ? `${t}#d` : `${t}#${n}`;
      let m = old.get(key) || (d ? null : old.get(`${t}#d`));
      if (m) old.delete(m.userData.key);
      const isNew = !m;
      if (!m) {
        m = makeTile(t, this.renderer);
        m.rotation.x = -0.32;
      }
      m.userData.key = key;
      m.userData.tile = t;
      m.userData.drawn = d;
      m.userData.fresh = isNew;
      this.handGroup.add(m);
      this.handTiles.push(m);
    });
    if (freshDraw) {
      const m = this.handTiles.at(-1);
      m.userData.fresh = true;
      m.userData.dropIn = true;
    }
    if (this.selected >= this.handTiles.length) this.selected = -1;
    this.layoutHand();
  }

  /** 算每張手牌該在的位置（真正移動在 frame() 裡慢慢靠過去） */
  layoutHand() {
    if (!this.handTiles) return;
    const tw = this.tw;
    const drag = this.drag?.moved ? this.drag : null;
    // 拖曳中：被拖的牌不佔位置，插入點空出一格
    let order = this.handTiles.slice();
    if (drag) {
      order = order.filter(m => m !== drag.mesh);
      order.splice(drag.insert ?? order.length, 0, drag.mesh);
    }
    const n = order.length;
    const hasDrawn = order.some(m => m.userData.drawn && m !== drag?.mesh);
    const gap = hasDrawn ? tw * 0.4 : 0;
    const rowH = TH * tw * 0.92;
    const y0 = tw * 0.45 + (TH * tw) / 2;
    const rows = [];
    if (this.rows === 2) {
      const plain = n - (hasDrawn ? 1 : 0);
      const top = Math.ceil(plain / 2);
      rows.push(order.slice(0, top), order.slice(top));
    } else rows.push(order);
    const widest = Math.max(...rows.map(r => r.length * tw + (r.some(m => m.userData.drawn && m !== drag?.mesh) ? gap : 0)));
    const left = (this.W - widest) / 2 + tw / 2;
    this.slots = [];
    rows.forEach((row, ri) => {
      let x = left;
      const y = y0 + (rows.length - 1 - ri) * rowH;
      row.forEach(m => {
        const i = this.handTiles.indexOf(m);
        if (m.userData.drawn && m !== drag?.mesh) x += gap;
        m.scale.setScalar(tw);
        const up = i === this.selected ? 0.34 : i === this.hover && this.canClick(i) && !drag ? 0.2 : 0;
        m.userData.tx = x;
        m.userData.ty = y + up * tw;
        m.userData.tz = ri * 10;
        this.slots.push({ x, y });
        if (m.userData.fresh) {
          // 新出現的牌直接放好；剛摸進來的那張從上面落下
          m.userData.fresh = false;
          m.position.set(x, m.userData.dropIn ? y + tw * 2.2 : y, ri * 10);
          m.userData.dropIn = false;
        }
        x += tw;
      });
    });
    if (drag) {
      drag.mesh.userData.tx = drag.px;
      drag.mesh.userData.ty = drag.py;
      drag.mesh.userData.tz = 200;
    }
    const hm = this.hintTile == null || drag ? null : [...this.handTiles].reverse().find(m => m.userData.tile === this.hintTile);
    this.hintMarker.visible = !!hm && this.interactive;
    this.hintMesh = hm;
    if (hm) this.hintMarker.scale.setScalar(tw);
  }

  setHint(tile) { this.hintTile = tile; this.layoutHand(); }

  /** 讓玩家可以點牌（allowedTiles：可以打的牌，null 表示都可以） */
  setInteractive(on, allowedTiles = null) {
    this.interactive = on;
    this.allowed = allowedTiles ? new Set(allowedTiles) : null;
    if (!on) this.selected = -1;
    this.layoutHand();
  }

  canClick(i) {
    if (!this.interactive) return false;
    const t = this.handTiles[i]?.userData.tile;
    return !this.allowed || this.allowed.has(t);
  }

  bindPointer() {
    const el = this.renderer.domElement;
    const toHud = e => {
      const rect = el.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: rect.height - (e.clientY - rect.top), rect };
    };
    const pick = e => {
      const { rect } = toHud(e);
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(ndc, this.hudCam);
      const hits = this.raycaster.intersectObjects(this.handTiles, true);
      if (!hits.length) return -1;
      let o = hits[0].object;
      while (o.parent && !this.handTiles.includes(o)) o = o.parent;
      return this.handTiles.indexOf(o);
    };
    el.addEventListener('pointerdown', e => {
      const i = pick(e);
      if (i < 0) return;
      this.drag = { mesh: this.handTiles[i], i, sx: e.clientX, sy: e.clientY, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* 不支援就算了 */ }
    });
    el.addEventListener('pointermove', e => {
      const d = this.drag;
      if (d) {
        if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 8) {
          d.moved = true;
          this.selected = -1;
          el.style.cursor = 'grabbing';
        }
        if (d.moved) {
          const p = toHud(e);
          d.px = p.x;
          d.py = p.y + this.tw * 0.3;
          // 插到最近的空位
          const others = this.handTiles.filter(m => m !== d.mesh);
          let best = others.length, bestDist = Infinity;
          this.layoutHand();
          (this.slots || []).forEach((sl, idx) => {
            const dist = Math.abs(sl.x - p.x) + Math.abs(sl.y - p.y) * 0.6;
            if (dist < bestDist) { bestDist = dist; best = idx; }
          });
          d.insert = Math.min(best, others.length);
          this.layoutHand();
        }
        return;
      }
      if (e.pointerType === 'touch') return;
      const i = pick(e);
      if (i !== this.hover) {
        this.hover = i;
        el.style.cursor = i >= 0 ? (this.canClick(i) ? 'pointer' : 'grab') : 'default';
        this.layoutHand();
        this.onHover?.(i >= 0 ? this.handTiles[i].userData.tile : null);
      }
    });
    const endDrag = () => {
      const d = this.drag;
      this.drag = null;
      el.style.cursor = 'default';
      if (!d?.moved) return false;
      // 排出新的順序；摸進來的牌被拖的話變成一般手牌，沒被拖就留在最右邊
      const others = this.handTiles.filter(m => m !== d.mesh);
      const insert = Math.min(d.insert ?? others.length, others.length);
      others.splice(insert, 0, d.mesh);
      const drawnMesh = this.handTiles.find(m => m.userData.drawn);
      if (d.mesh === drawnMesh) { this.drawnMergedKey = this.drawKey; d.mesh.userData.drawn = false; }
      const rest = others.filter(m => !m.userData.drawn);
      this.customOrder = rest.map(m => m.userData.tile);
      this.handTiles = drawnMesh && drawnMesh !== d.mesh ? [...rest, drawnMesh] : rest;
      this.layoutHand();
      return true;
    };
    el.addEventListener('pointercancel', () => { this.drag = null; this.layoutHand(); });
    el.addEventListener('pointerleave', () => { if (!this.drag) { this.hover = -1; this.layoutHand(); this.onHover?.(null); } });
    el.addEventListener('pointerup', e => {
      if (endDrag()) return;
      const i = pick(e);
      if (i < 0) { this.selected = -1; this.layoutHand(); return; }
      if (!this.canClick(i)) return;
      const tile = this.handTiles[i].userData.tile;
      // 手機：第一下選起來，第二下打出去；滑鼠：直接打出去
      if (e.pointerType === 'touch' && this.selected !== i) {
        this.selected = i;
        this.layoutHand();
        this.onHover?.(tile);
        return;
      }
      this.selected = -1;
      this.onTileClick?.(tile);
    });
  }

  /** 換上坐在桌邊的角色：faces[相對座位] = 角色 id（真人玩家是 null，就空著） */
  setCharacters(faces) {
    this.charGroup.clear();
    this.charSeats.clear();
    for (const r of [1, 2, 3]) {
      const file = CHAR_FILES[faces?.[r]];
      if (!file) continue;
      const art = CHAR_ART[file];
      const tex = charTexture(file + SEAT_VIEW[r]);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false, fog: false });
      const m = new THREE.Mesh(charGeo, mat);
      const fit = () => {
        const img = tex.image;
        const aspect = img && img.width ? img.width / img.height : 0.85;
        const hh = art.h * SEAT_SCALE[r];
        m.scale.set(hh * aspect, hh, 1);
        m.userData.base = m.scale.clone();
      };
      // 圖還沒載好就晚一點再算比例
      const tryFit = () => { fit(); if (!tex.image?.width && m.parent) setTimeout(tryFit, 120); };
      setTimeout(tryFit, 0);
      fit();
      m.position.copy(CHAR_SPOT[r]);
      m.position.y = 0.8 - (0.8 - FLOOR) * SEAT_SCALE[r];
      m.userData.seat = r;
      m.layers.set(BACK_LAYER);
      this.charGroup.add(m);
      this.charSeats.add(r);
    }
  }

  /** 某家名牌在畫面上的位置（像素） */
  seatScreenPos(k) {
    // 直向：三家排成一排在桌子上方（左＝上家、中＝對家、右＝下家）
    if (this.portrait) return { x: this.W * (k === 2 ? 0.5 : k === 1 ? 0.83 : 0.17), y: PORTRAIT_TAG_Y };
    const v = this.charSeats.has(k)
      ? TAG_SPOT[k].clone()
      : new THREE.Vector3(0, 1.8, 12.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), k * Math.PI / 2);
    v.project(this.camera);
    return { x: (v.x + 1) / 2 * this.W, y: (1 - v.y) / 2 * this.H };
  }

  // ---------- 動畫 ----------
  tween(obj, prop, from, to, ms, onUpdate) {
    obj[prop] = from;
    this.tweens = this.tweens.filter(t => !(t.obj === obj && t.prop === prop));
    this.tweens.push({ obj, prop, from, to, ms, t0: performance.now(), onUpdate });
  }

  frame(now) {
    this.anims = this.anims.filter(a => {
      const t = Math.min(1, (now - a.t0) / a.ms);
      a.fn(t);
      if (t >= 1) { a.done?.(); return false; }
      return true;
    });
    this.tweens = this.tweens.filter(tw => {
      const k = Math.min(1, (now - tw.t0) / tw.ms);
      const e = 1 - Math.pow(1 - k, 3);
      tw.obj[tw.prop] = tw.from + (tw.to - tw.from) * e;
      tw.onUpdate?.();
      return k < 1;
    });
    if (this.marker.visible && this.lastDiscardMesh) {
      const p = new THREE.Vector3();
      this.lastDiscardMesh.getWorldPosition(p);
      this.marker.position.set(p.x, p.y + 1.1 + Math.sin(now / 220) * 0.15, p.z);
    }
    // 手牌慢慢靠到目標位置（拖曳、理牌、摸牌都會很順）
    const dt = Math.min(0.05, (now - (this.lastNow || now)) / 1000);
    this.lastNow = now;
    const k = 1 - Math.exp(-dt * 18);
    for (const m of this.handTiles) {
      const u = m.userData;
      if (u.tx == null) continue;
      m.position.x += (u.tx - m.position.x) * k;
      m.position.y += (u.ty - m.position.y) * k;
      m.position.z = u.tz;
    }
    if (this.hintMarker.visible && this.hintMesh) {
      this.hintMarker.rotation.y = now / 500;
      this.hintMarker.position.set(this.hintMesh.position.x, this.hintMesh.position.y + TH * this.tw * 0.5 + this.tw * 0.32, 300);
    }
    for (const c of this.charGroup.children) {
      c.quaternion.copy(this.camera.quaternion);
      // 直向手機：左右兩位坐到對面的兩個桌角，才不會被螢幕邊切掉
      const r = c.userData.seat;
      const narrow = this.W < this.H;
      if (r !== 2) {
        c.position.x = Math.sign(CHAR_SPOT[r].x) * (narrow ? 12.6 : Math.abs(CHAR_SPOT[r].x));
        c.position.z = narrow ? -13.5 : CHAR_SPOT[r].z;
      }
      // 人的大小跟著畫面調：頭頂要留在畫面裡（上面還有一條狀態列）
      const base = c.userData.base;
      if (base) {
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion);
        // 橫向時對面那位的頭可以頂到畫面最上緣（狀態列只在左上角，不會擋到他）
        const topY = r === 2 && !narrow ? 1 - 2 * 6 / this.H : 1 - 2 * 52 / this.H;
        const headIn = f => c.position.clone().addScaledVector(up, base.y * f * 0.98).project(this.camera).y <= topY;
        let f = r !== 2 && narrow ? 0.82 : 1;
        if (!headIn(f)) {
          let lo = 0.4, hi = f;
          for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (headIn(mid)) lo = mid; else hi = mid; }
          f = lo;
        }
        c.scale.copy(base).multiplyScalar(f);
      }
    }
    const r = this.renderer;
    r.clear();
    const cam = this.camera;
    cam.layers.set(BACK_LAYER);
    r.render(this.scene, cam);
    r.clearDepth();
    cam.layers.set(0);
    // 背景是純色時 three.js 每次 render 都會清畫面，第二層先拿掉
    const bg = this.scene.background;
    this.scene.background = null;
    r.render(this.scene, cam);
    this.scene.background = bg;
    r.clearDepth();
    // 手牌不套用電影色調，牌面顏色才鮮明
    r.toneMapping = THREE.NoToneMapping;
    r.render(this.hud, this.hudCam);
    r.toneMapping = THREE.NeutralToneMapping;
    this.onFrame?.(now);
  }
}

// ---------- 骰子 ----------
const DIE = 0.62;
const dieGeo = new RoundedBoxGeometry(DIE, DIE, DIE, 3, 0.1);
const dieBody = new THREE.MeshPhysicalMaterial({ color: 0xfbf8f1, roughness: 0.3, clearcoat: 0.8 });
const pipGeo = new THREE.PlaneGeometry(DIE * 0.86, DIE * 0.86);
const pipMats = {};
function pipMat(v) {
  if (pipMats[v]) return pipMats[v];
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const P = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]],
    5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]], 6: [[.27, .22], [.73, .22], [.27, .5], [.73, .5], [.27, .78], [.73, .78]] }[v];
  ctx.fillStyle = v === 1 || v === 4 ? '#c8202a' : '#1b1b1f';
  for (const [x, y] of P) { ctx.beginPath(); ctx.arc(x * 128, y * 128, v === 1 ? 26 : 12, 0, Math.PI * 2); ctx.fill(); }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (pipMats[v] = new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
}
// 每一面的點數與法向量：+y 1、-y 6、+x 2、-x 5、+z 3、-z 4（對面相加為 7）
const FACES = [[1, [0, 1, 0]], [6, [0, -1, 0]], [2, [1, 0, 0]], [5, [-1, 0, 0]], [3, [0, 0, 1]], [4, [0, 0, -1]]];
function makeDie() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(dieGeo, dieBody);
  body.castShadow = true;
  g.add(body);
  for (const [v, n] of FACES) {
    const p = new THREE.Mesh(pipGeo, pipMat(v));
    const normal = new THREE.Vector3(...n);
    p.position.copy(normal).multiplyScalar(DIE / 2 + 0.002);
    p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    g.add(p);
  }
  return g;
}
/** 讓點數 v 朝上的旋轉（再繞 y 軸轉 yaw） */
function dieQuaternion(v, yaw) {
  const n = new THREE.Vector3(...FACES.find(f => f[0] === v)[1]);
  const q = new THREE.Quaternion().setFromUnitVectors(n, new THREE.Vector3(0, 1, 0));
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(q);
}
