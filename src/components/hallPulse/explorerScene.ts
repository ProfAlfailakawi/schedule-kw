/**
 * ── مستكشف المباني ثلاثيّ الأبعاد (three.js) ────────────────────────────────
 *
 * مبانٍ صغيرة بلغة أفق افتتاحية اليوم: جدرانٌ خضراء داكنة عند الغسق، وحافّةٌ
 * ذهبية، ونوافذ تضيء بالقاعات المشغولة. ثلاث درجات:
 *  - الحرم: المباني متجاورة؛ لمسُ مبنى يفتحه.
 *  - المبنى: الأدوار تنفصل رأسياً بنابضٍ ناعم (الأرضي في الأسفل) ولكلٍّ عنوانه.
 *  - الدور: الكاميرا تقترب، والأدوار فوقه ترتفع وتشفّ، والقاعات بلاطاتٌ مضيئة:
 *    ذهبيٌّ دافئ = محاضرةٌ الآن، خافت = فارغة، ونبضٌ خفيف = تبدأ خلال 15 دقيقة.
 *
 * كائنٌ أمريّ لا يعرف الجدول ولا يكتب شيئاً؛ تقوده الواجهة بـsetData وsetView،
 * ويُفرغ كل ما أنشأه على الـGPU في dispose. الحلقة تنام حين يسكن المشهد.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { AR, countOf } from "../../utils/arabicCount";
import type { ExplorerBuilding, ExplorerRoom, ExplorerRoomState } from "../../utils/buildingExplorer";

export interface ExplorerView { building: string | null; floor: number | null; room: string | null }
export type ExplorerPick = { kind: "building"; building: string } | { kind: "floor"; building: string; floor: number } | { kind: "room"; building: string; floor: number; room: string } | { kind: "empty" };

const FLOOR_H = 0.62;
const OPEN_GAP = 0.62;
const LIFT_ABOVE = 2.4;
const DEPTH = 1.75;

/* لوحة الغسق: من افتتاحية اليوم (day-opening.css). */
const WALL = 0x1d3a33, WALL_DEEP = 0x0c1d19, GOLD = 0xe2bd76, LIT = 0xf6cf7a, HALO = 0xf2c56b, GLASS = 0x2a4740, SOON = 0xe9a75a;

interface Spring { x: number; v: number; to: number }
const spring = (x = 0): Spring => ({ x, v: 0, to: x });
function stepSpring(s: Spring, dt: number, k = 150, damp = 0.68): boolean {
  const c = 2 * Math.sqrt(k) * damp;
  const a = -k * (s.x - s.to) - c * s.v;
  s.v += a * dt; s.x += s.v * dt;
  if (Math.abs(s.x - s.to) < 1e-4 && Math.abs(s.v) < 1e-4) { s.x = s.to; s.v = 0; return false; }
  return true;
}

interface TileRig { room: ExplorerRoom; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; glow: THREE.Sprite; tag: HTMLDivElement; pos: THREE.Vector3 }
interface FloorRig {
  rank: number; index: number; short: string;
  group: THREE.Group;
  body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  windows: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
  canvas: HTMLCanvasElement; texture: THREE.CanvasTexture;
  rooms: ExplorerRoom[];
  lift: Spring; fade: Spring; tiles: Spring;
  tileGroup: THREE.Group | null; tileRigs: TileRig[];
  tag: HTMLDivElement;
  signature: string;
}
interface BuildingRig {
  data: ExplorerBuilding;
  group: THREE.Group; x: number; z: number; w: number;
  floors: FloorRig[];
  roof: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  fade: Spring; sink: Spring;
  tag: HTMLDivElement;
}

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,226,160,0.95)"); grad.addColorStop(0.35, "rgba(242,197,107,0.45)"); grad.addColorStop(1, "rgba(242,197,107,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class ExplorerScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  private camTarget = new THREE.Vector3();
  private camPos = new THREE.Vector3(0, 6, 14);
  private wantTarget = new THREE.Vector3();
  private wantDist = 14; private dist = 14;
  private azimuth = 0.35; private wantAzimuth = 0.35; private polar = 1.08; private wantPolar = 1.08;
  private buildings: BuildingRig[] = [];
  private view: ExplorerView = { building: null, floor: null, room: null };
  private raf = 0; private last = 0; private awakeUntil = 0;
  private W = 1; private H = 1;
  private ro: ResizeObserver;
  private disposables = new Set<{ dispose(): void }>();
  private glowTex: THREE.CanvasTexture;
  private tileGeo: THREE.BufferGeometry;
  private down: { x: number; y: number; az: number; pol: number; id: number } | null = null;
  private pinch: { d: number; dist: number } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private structure = "";
  private disposed = false;

  constructor(private opts: { host: HTMLElement; labels: HTMLElement; onPick: (pick: ExplorerPick) => void; phone?: boolean }) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.phone ? 1.75 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.className = "bx-canvas";
    opts.host.appendChild(this.renderer.domElement);

    this.scene.fog = new THREE.Fog(0x1a2a30, 20, 44);
    this.scene.add(new THREE.HemisphereLight(0x9fb7c4, 0x0b1512, 0.85));
    /* شمسٌ غاربة منخفضة تلمس الواجهات، وضوءٌ أزرق خافت من الخلف يرسم الحوافّ. */
    const sun = new THREE.DirectionalLight(0xffd2a0, 0.8); sun.position.set(-9, 3.2, 7); this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0x7d9cc2, 0.6); rim.position.set(7, 5, -8); this.scene.add(rim);

    this.glowTex = this.track(glowTexture());
    this.tileGeo = this.track(new RoundedBoxGeometry(1, 0.1, 1, 2, 0.03));

    /* أرضٌ داكنة بحلقةٍ ذهبية خافتة، ومدينةٌ بعيدة تعطي العمق ولا تُضاء. */
    /* الأرض بقعةٌ داكنة تذوب في سماء الغسق (لا لوحٌ أسود يحجبها). */
    const groundTex = this.track(this.groundTexture());
    const ground = new THREE.Mesh(this.track(new THREE.CircleGeometry(16, 64)), this.track(new THREE.MeshBasicMaterial({ map: groundTex, transparent: true, depthWrite: false })));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002; this.scene.add(ground);
    const ring = new THREE.Mesh(this.track(new THREE.RingGeometry(9.6, 9.66, 96)), this.track(new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.28 })));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.004; this.scene.add(ring);
    this.scene.add(this.cityBackdrop());

    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.onDown);
    el.addEventListener("pointermove", this.onMove);
    el.addEventListener("pointerup", this.onUp);
    el.addEventListener("pointercancel", this.onCancel);
    el.addEventListener("wheel", this.onWheel, { passive: false });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(opts.host);
    this.resize();
  }

  private track<T extends { dispose(): void }>(thing: T): T { this.disposables.add(thing); return thing; }

  private groundTexture(): THREE.CanvasTexture {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, "rgba(16,34,30,0.96)"); grad.addColorStop(0.55, "rgba(12,27,24,0.85)"); grad.addColorStop(1, "rgba(8,20,17,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  private cityBackdrop(): THREE.Object3D {
    const geo = this.track(new THREE.BoxGeometry(1, 1, 1));
    const mat = this.track(new THREE.MeshBasicMaterial({ color: 0x1b2c31 }));
    const count = 46;
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Matrix4();
    let k = 7;
    for (let i = 0; i < count; i++) {
      k = (k * 37 + 11) % 97;
      const a = (i / count) * Math.PI * 2, r = 22 + (k % 9);
      const h = 1.2 + ((k * 13) % 41) / 9, w = 1 + (k % 4) * 0.6;
      m.compose(new THREE.Vector3(Math.cos(a) * r, h / 2, Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a), new THREE.Vector3(w, h, w));
      mesh.setMatrixAt(i, m);
    }
    return mesh;
  }

  /* ── البيانات ── */
  setData(list: readonly ExplorerBuilding[]) {
    const structure = list.map(b => `${b.code}:${b.floors.map(f => `${f.rank}/${f.rooms.map(r => r.key).join(",")}`).join(";")}`).join("|");
    if (structure !== this.structure) { this.structure = structure; this.rebuild(list); }
    else {
      list.forEach((b, i) => {
        const rig = this.buildings[i]; rig.data = b;
        b.floors.forEach((f, j) => { const fr = rig.floors[j]; fr.rooms = f.rooms; this.paintWindows(fr); this.refreshTiles(fr); });
        this.writeBuildingTag(rig);
      });
    }
    this.wake(400);
  }

  private clearBuildings() {
    for (const b of this.buildings) {
      b.tag.remove();
      for (const f of b.floors) { f.tag.remove(); this.dropTiles(f); f.texture.dispose(); f.body.geometry.dispose(); f.body.material.dispose(); f.windows.forEach(w => { w.geometry.dispose(); w.material.dispose(); }); }
      b.roof.geometry.dispose(); b.roof.material.dispose();
      b.group.traverse(o => { const mesh = o as THREE.Mesh; if (mesh.isMesh && !b.floors.some(f => f.body === mesh || f.windows.includes(mesh as any)) && mesh !== b.roof) { mesh.geometry?.dispose(); (mesh.material as THREE.Material)?.dispose?.(); } });
      this.scene.remove(b.group);
    }
    this.buildings = [];
  }

  private rebuild(list: readonly ExplorerBuilding[]) {
    this.clearBuildings();
    const widths = list.map(b => Math.max(1.9, Math.min(4.4, 1.3 + Math.max(...b.floors.map(f => f.rooms.length), 1) * 0.36)));
    const spacing = 1.5;
    const total = widths.reduce((a, w) => a + w, 0) + spacing * Math.max(0, list.length - 1);
    let x = -total / 2;
    list.forEach((data, i) => {
      const w = widths[i];
      const cx = x + w / 2; x += w + spacing;
      const z = -Math.abs(cx) * 0.18; /* قوسٌ خفيف نحو الخلف */
      const group = new THREE.Group(); group.position.set(cx, 0, z); group.rotation.y = -cx * 0.035;
      this.scene.add(group);
      const floors = data.floors.map((f, index) => this.buildFloor(group, data, f.rank, f.short, f.rooms, index, w));
      const top = floors.length * FLOOR_H;
      /* السطح داكنٌ بإفريزٍ ذهبيّ رفيع حوله — كحافّة أفق الافتتاحية. */
      const roof = new THREE.Mesh(new RoundedBoxGeometry(w + 0.06, 0.06, DEPTH + 0.06, 2, 0.02), new THREE.MeshStandardMaterial({ color: 0x14292a, roughness: 0.7, transparent: true }));
      roof.position.y = top + 0.035; group.add(roof);
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.035, DEPTH + 0.16), new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.6, roughness: 0.3, emissive: 0x6b4a14, emissiveIntensity: 0.8, transparent: true }));
      cornice.position.y = -0.03; roof.add(cornice);
      /* لمسةٌ على السطح: غرفة درجٍ صغيرة بحافّةٍ ذهبية. */
      const cap = new THREE.Mesh(new RoundedBoxGeometry(Math.min(0.9, w * 0.3), 0.32, 0.6, 2, 0.04), new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.6, transparent: true }));
      cap.position.set(w * 0.22, top + 0.23, -0.25); group.add(cap);
      const tag = document.createElement("div"); tag.className = "bx-tag bx-tag-building"; this.opts.labels.appendChild(tag);
      const rig: BuildingRig = { data, group, x: cx, z, w, floors, roof, fade: spring(1), sink: spring(0), tag };
      this.writeBuildingTag(rig);
      this.buildings.push(rig);
    });
    this.applyView(true);
  }

  private writeBuildingTag(rig: BuildingRig) {
    const lit = rig.data.live;
    rig.tag.innerHTML = "";
    const b = document.createElement("b"); b.textContent = rig.data.label; rig.tag.appendChild(b);
    const s = document.createElement("small"); s.textContent = lit ? `مضاءٌ الآن: ${countOf(lit, AR.room)}` : "هادئ الآن"; rig.tag.appendChild(s);
  }

  private buildFloor(parent: THREE.Group, data: ExplorerBuilding, rank: number, short: string, rooms: ExplorerRoom[], index: number, w: number): FloorRig {
    const group = new THREE.Group(); group.position.y = index * FLOOR_H; group.userData = { building: data.code, floor: rank };
    parent.add(group);
    const body = new THREE.Mesh(new RoundedBoxGeometry(w, FLOOR_H * 0.9, DEPTH, 2, 0.045),
      new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.62, metalness: 0.08, emissive: WALL_DEEP, emissiveIntensity: 0.5, transparent: true }));
    body.position.y = FLOOR_H * 0.45; body.userData = { kind: "floor", building: data.code, floor: rank };
    group.add(body);
    /* حافّة الدور: خيطٌ ذهبيّ رفيع. */
    const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.018, DEPTH + 0.04), new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.5, roughness: 0.4, emissive: 0x3d2b0c, transparent: true, opacity: 0.7 }));
    lip.position.y = FLOOR_H * 0.9 + 0.009; group.add(lip);
    const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 64;
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    const windows = [1, -1].map(side => {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, FLOOR_H * 0.46), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }));
      plane.position.set(0, FLOOR_H * 0.47, side * (DEPTH / 2 + 0.004)); if (side < 0) plane.rotation.y = Math.PI;
      plane.userData = body.userData;
      group.add(plane); return plane;
    });
    const tag = document.createElement("div"); tag.className = "bx-tag bx-tag-floor"; tag.textContent = short; this.opts.labels.appendChild(tag);
    const rig: FloorRig = { rank, index, short, group, body, windows, canvas, texture, rooms, lift: spring(0), fade: spring(1), tiles: spring(0), tileGroup: null, tileRigs: [], tag, signature: "" };
    this.paintWindows(rig);
    return rig;
  }

  /** النوافذ: نافذةٌ لكل قاعة، تضيء ذهبياً حين تُشغل، وتتوهّج قليلاً قبل البدء. */
  private paintWindows(f: FloorRig) {
    const signature = f.rooms.map(r => r.state).join("");
    if (signature === f.signature) return;
    f.signature = signature;
    const g = f.canvas.getContext("2d")!; const W = f.canvas.width, H = f.canvas.height;
    g.clearRect(0, 0, W, H);
    const n = Math.max(3, f.rooms.length), gap = 10, ww = (W - gap * (n + 1)) / n;
    for (let i = 0; i < n; i++) {
      const state: ExplorerRoomState | "none" = f.rooms[i]?.state || "none";
      const x = gap + i * (ww + gap), y = 10, h = H - 20;
      g.save();
      if (state === "live") { g.shadowColor = "#f2c56b"; g.shadowBlur = 18; g.fillStyle = "#f6cf7a"; }
      else if (state === "soon") { g.shadowColor = "#e9a75a"; g.shadowBlur = 8; g.fillStyle = "rgba(233,167,90,0.55)"; }
      else { g.fillStyle = "rgba(163,189,179,0.10)"; }
      g.beginPath(); g.roundRect(x, y, ww, h, 4); g.fill();
      g.restore();
      g.strokeStyle = state === "live" ? "rgba(255,240,200,0.9)" : "rgba(163,189,179,0.22)"; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect(x, y, ww, h, 4); g.stroke();
      /* قاطعٌ رفيع في الزجاج */
      g.strokeStyle = state === "live" ? "rgba(140,96,30,0.35)" : "rgba(163,189,179,0.12)"; g.beginPath(); g.moveTo(x + ww / 2, y + 3); g.lineTo(x + ww / 2, y + h - 3); g.stroke();
    }
    f.texture.needsUpdate = true;
  }

  /* ── بلاطات القاعات (تُبنى حين يُفتح الدور وحده) ── */
  private ensureTiles(f: FloorRig, w: number) {
    if (f.tileGroup) return;
    const group = new THREE.Group(); group.position.y = FLOOR_H * 0.9 + 0.06; f.group.add(group); f.tileGroup = group;
    const n = Math.max(1, f.rooms.length);
    const cols = Math.max(1, Math.ceil(Math.sqrt(n * (w / DEPTH))));
    const rows = Math.ceil(n / cols);
    const pad = 0.16, gap = 0.1;
    const tw = (w - pad * 2 - gap * (cols - 1)) / cols, td = (DEPTH - pad * 2 - gap * (rows - 1)) / rows;
    f.rooms.forEach((room, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      /* من اليمين إلى اليسار كما يُقرأ */
      const x = w / 2 - pad - tw / 2 - c * (tw + gap), z = -DEPTH / 2 + pad + td / 2 + r * (td + gap);
      const mat = new THREE.MeshStandardMaterial({ color: GLASS, roughness: 0.45, metalness: 0.1, emissive: 0x000000, transparent: true });
      const mesh = new THREE.Mesh(this.tileGeo, mat);
      mesh.scale.set(tw, 1, td); mesh.position.set(x, 0, z);
      mesh.userData = { kind: "room", room: room.key };
      group.add(mesh);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: HALO, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      glow.scale.set(Math.max(tw, td) * 2.2, Math.max(tw, td) * 1.4, 1); glow.position.set(x, 0.12, z);
      group.add(glow);
      const tag = document.createElement("div"); tag.className = "bx-tag bx-tag-room"; tag.dir = "ltr"; tag.textContent = room.code; this.opts.labels.appendChild(tag);
      f.tileRigs.push({ room, mesh, glow, tag, pos: new THREE.Vector3(x, 0.16, z) });
    });
    this.refreshTiles(f);
  }

  private refreshTiles(f: FloorRig) {
    if (!f.tileGroup) return;
    const byKey = new Map(f.rooms.map(r => [r.key, r]));
    for (const t of f.tileRigs) {
      t.room = byKey.get(t.room.key) || t.room;
      const m = t.mesh.material;
      if (t.room.state === "live") { m.color.setHex(LIT); m.emissive.setHex(0xc98a2a); m.emissiveIntensity = 0.9; }
      else if (t.room.state === "soon") { m.color.setHex(0x8a6a3a); m.emissive.setHex(SOON); m.emissiveIntensity = 0.35; }
      else { m.color.setHex(GLASS); m.emissive.setHex(0x0b1815); m.emissiveIntensity = 0.4; }
      t.tag.classList.toggle("is-live", t.room.state === "live");
      t.tag.classList.toggle("is-soon", t.room.state === "soon");
    }
  }

  private dropTiles(f: FloorRig) {
    if (!f.tileGroup) return;
    for (const t of f.tileRigs) { t.mesh.material.dispose(); t.glow.material.dispose(); t.tag.remove(); }
    f.group.remove(f.tileGroup); f.tileGroup = null; f.tileRigs = [];
  }

  /* ── العرض ── */
  setView(view: ExplorerView) {
    this.view = { ...view };
    this.applyView(false);
  }

  private applyView(snap: boolean) {
    const { building, floor, room } = this.view;
    const active = building ? this.buildings.find(b => b.data.code === building) : null;
    for (const b of this.buildings) {
      const mine = b === active;
      b.fade.to = !active || mine ? 1 : 0.14;
      b.sink.to = !active || mine ? 0 : -0.25;
      b.floors.forEach((f, i) => {
        const chosen = active && mine && floor != null ? b.floors.findIndex(x => x.rank === floor) : -1;
        let lift = mine ? i * OPEN_GAP : 0;
        if (chosen >= 0 && i > chosen) lift += LIFT_ABOVE;
        f.lift.to = lift;
        f.fade.to = chosen >= 0 ? (i === chosen ? 1 : i > chosen ? 0.1 : 0.4) : 1;
        f.tiles.to = chosen === i ? 1 : 0;
        if (chosen === i) this.ensureTiles(f, b.w);
        if (snap) { f.lift.x = f.lift.to; f.fade.x = f.fade.to; f.tiles.x = f.tiles.to; f.lift.v = f.fade.v = f.tiles.v = 0; }
      });
      if (snap) { b.fade.x = b.fade.to; b.sink.x = b.sink.to; }
    }
    /* الكاميرا */
    if (!active) {
      const span = Math.max(6, this.buildings.reduce((m, b) => Math.max(m, Math.abs(b.x) + b.w / 2), 0) * 2);
      const tall = Math.max(1, ...this.buildings.map(b => b.floors.length)) * FLOOR_H;
      this.wantTarget.set(0, tall * 0.45, 0);
      this.wantDist = Math.max(8, span * (this.W < this.H ? 1.55 : 0.95) + 3);
      this.wantPolar = 1.12;
    } else {
      const chosen = floor != null ? active.floors.findIndex(f => f.rank === floor) : -1;
      if (chosen >= 0) {
        const y = chosen * FLOOR_H + chosen * OPEN_GAP + FLOOR_H;
        this.wantTarget.set(active.x, y, active.z);
        this.wantDist = Math.max(4.2, active.w * (this.W < this.H ? 2.3 : 1.5) + 1.6);
        this.wantPolar = 0.78;
      } else {
        const h = active.floors.length * (FLOOR_H + OPEN_GAP);
        this.wantTarget.set(active.x, h * 0.45, active.z);
        this.wantDist = Math.max(6, (h + active.w) * (this.W < this.H ? 1.55 : 1.05) + 2);
        this.wantPolar = 1.18;
      }
    }
    for (const b of this.buildings) for (const f of b.floors) for (const t of f.tileRigs) t.tag.classList.toggle("is-selected", t.room.key === room);
    if (snap) { this.camTarget.copy(this.wantTarget); this.dist = this.wantDist; this.polar = this.wantPolar; }
    this.wake(2600);
  }

  /* ── الحلقة ── */
  private wake(ms: number) {
    this.awakeUntil = Math.max(this.awakeUntil, performance.now() + ms);
    if (!this.raf && !this.disposed) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); }
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (this.disposed) return;
    const dt = Math.min(1 / 30, (now - this.last) / 1000 || 1 / 60);
    this.last = now;
    let moving = false;
    const pulse = 0.5 + 0.5 * Math.sin(now / 420);
    let anySoon = false;
    for (const b of this.buildings) {
      moving = stepSpring(b.fade, dt, 90, 1) || moving;
      moving = stepSpring(b.sink, dt, 90, 1) || moving;
      b.group.position.y = b.sink.x;
      for (const f of b.floors) {
        moving = stepSpring(f.lift, dt) || moving;
        moving = stepSpring(f.fade, dt, 90, 1) || moving;
        moving = stepSpring(f.tiles, dt, 120, 0.7) || moving;
        f.group.position.y = f.index * FLOOR_H + f.lift.x;
        const o = Math.max(0, Math.min(1, b.fade.x * f.fade.x));
        f.body.material.opacity = o; f.body.material.depthWrite = o > 0.6;
        f.windows.forEach(w => { w.material.opacity = o; });
        (f.group.children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material.opacity = 0.7 * o;
        if (f.tileGroup) {
          const s = Math.max(0.001, f.tiles.x);
          f.tileGroup.scale.set(1, s, 1); f.tileGroup.visible = f.tiles.x > 0.02;
          for (const t of f.tileRigs) {
            const sel = t.room.key === this.view.room;
            t.mesh.position.y = sel ? 0.07 : 0;
            t.mesh.material.opacity = Math.min(1, f.tiles.x);
            const want = t.room.state === "live" ? 0.85 : t.room.state === "soon" ? 0.25 + 0.45 * pulse : 0;
            if (t.room.state === "soon") { anySoon = true; t.mesh.material.emissiveIntensity = 0.2 + 0.5 * pulse; }
            t.glow.material.opacity = want * Math.min(1, f.tiles.x);
          }
        }
        if (f.tileGroup && f.tiles.to === 0 && f.tiles.x < 0.01) this.dropTiles(f);
      }
      const roofY = b.floors.length ? b.floors[b.floors.length - 1].group.position.y + FLOOR_H : 0;
      b.roof.position.y = roofY + 0.035; b.roof.material.opacity = b.fade.x * (b.floors[b.floors.length - 1]?.fade.x ?? 1);
      (b.roof.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material.opacity = b.roof.material.opacity;
      const cap = b.group.children[b.group.children.length - 1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      cap.position.y = roofY + 0.23; cap.material.opacity = b.roof.material.opacity;
    }
    /* الكاميرا تنزلق إلى هدفها */
    const k = 1 - Math.exp(-dt * 4.2);
    const before = this.camTarget.distanceTo(this.wantTarget) + Math.abs(this.dist - this.wantDist) + Math.abs(this.azimuth - this.wantAzimuth) + Math.abs(this.polar - this.wantPolar);
    this.camTarget.lerp(this.wantTarget, k);
    this.dist += (this.wantDist - this.dist) * k;
    this.azimuth += (this.wantAzimuth - this.azimuth) * Math.min(1, k * 1.6);
    this.polar += (this.wantPolar - this.polar) * k;
    if (before > 1e-3) moving = true;
    this.placeCamera();
    this.renderer.render(this.scene, this.camera);
    this.placeTags();
    if (moving || anySoon || now < this.awakeUntil || this.down) this.raf = requestAnimationFrame(this.frame);
  };

  private placeCamera() {
    const sinP = Math.sin(this.polar);
    this.camPos.set(
      this.camTarget.x + this.dist * sinP * Math.sin(this.azimuth),
      this.camTarget.y + this.dist * Math.cos(this.polar),
      this.camTarget.z + this.dist * sinP * Math.cos(this.azimuth),
    );
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  private v = new THREE.Vector3();
  private placeTag(el: HTMLElement, world: THREE.Vector3, show: boolean) {
    if (!show) { el.style.opacity = "0"; el.style.visibility = "hidden"; return; }
    this.v.copy(world).project(this.camera);
    if (this.v.z > 1) { el.style.visibility = "hidden"; return; }
    el.style.visibility = "visible"; el.style.opacity = "1";
    el.style.transform = `translate(-50%, -100%) translate(${((this.v.x + 1) / 2) * this.W}px, ${((1 - this.v.y) / 2) * this.H}px)`;
  }

  private placeTags() {
    const { building, floor } = this.view;
    const w = new THREE.Vector3();
    for (const b of this.buildings) {
      const mine = b.data.code === building;
      const top = (b.floors.length ? b.floors[b.floors.length - 1].group.position.y + FLOOR_H : 0) + 0.55;
      w.set(0, top, 0); b.group.localToWorld(w);
      this.placeTag(b.tag, w, !building);
      for (const f of b.floors) {
        w.set(-b.w / 2 - 0.12, FLOOR_H * 0.5, DEPTH / 2); f.group.localToWorld(w);
        this.placeTag(f.tag, w, mine && (floor == null || f.rank === floor));
        f.tag.classList.toggle("is-chosen", mine && f.rank === floor);
        for (const t of f.tileRigs) {
          w.copy(t.pos); f.tileGroup!.localToWorld(w);
          this.placeTag(t.tag, w, f.tiles.x > 0.6);
        }
      }
    }
  }

  /* ── اللمس ── */
  private onDown = (e: PointerEvent) => {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: this.wantDist };
      this.down = null; return;
    }
    this.down = { x: e.clientX, y: e.clientY, az: this.wantAzimuth, pol: this.wantPolar, id: e.pointerId };
    try { this.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* لا شيء */ }
    this.wake(300);
  };
  private onMove = (e: PointerEvent) => {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.wantDist = Math.max(3, Math.min(40, this.pinch.dist * (this.pinch.d / Math.max(20, d))));
      this.wake(300); return;
    }
    if (!this.down || e.pointerId !== this.down.id) return;
    const dx = e.clientX - this.down.x, dy = e.clientY - this.down.y;
    this.wantAzimuth = this.down.az - dx * 0.006;
    this.wantPolar = Math.max(0.45, Math.min(1.42, this.down.pol - dy * 0.004));
    this.wake(300);
  };
  private onUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    const d = this.down; this.down = null;
    if (!d || d.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7) return;
    this.opts.onPick(this.pick(e.clientX, e.clientY));
  };
  private onCancel = (e: PointerEvent) => { this.pointers.delete(e.pointerId); this.down = null; this.pinch = null; };
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.wantDist = Math.max(3, Math.min(40, this.wantDist * (1 + Math.sign(e.deltaY) * 0.08)));
    this.wake(400);
  };

  private ray = new THREE.Raycaster();
  private pick(clientX: number, clientY: number): ExplorerPick {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(p, this.camera);
    const { building, floor } = this.view;
    const targets: THREE.Object3D[] = [];
    for (const b of this.buildings) {
      if (building && b.data.code !== building) continue;
      for (const f of b.floors) {
        if (f.tileGroup && f.tiles.x > 0.5) targets.push(...f.tileRigs.map(t => t.mesh));
        if (b.fade.x > 0.5 && f.fade.x > 0.3) targets.push(f.body, ...f.windows);
      }
    }
    for (const hit of this.ray.intersectObjects(targets, false)) {
      const u = hit.object.userData as { kind: string; building?: string; floor?: number; room?: string };
      if (u.kind === "room" && building && floor != null) return { kind: "room", building, floor, room: u.room! };
      if (u.kind === "floor") {
        if (!building || u.building !== building) return { kind: "building", building: u.building! };
        return { kind: "floor", building: u.building!, floor: u.floor! };
      }
    }
    /* المباني الخافتة: لمسُها يفتحها هي. */
    if (building) {
      const all: THREE.Object3D[] = [];
      for (const b of this.buildings) if (b.data.code !== building) for (const f of b.floors) all.push(f.body);
      const hit = this.ray.intersectObjects(all, false)[0];
      if (hit) return { kind: "building", building: (hit.object.userData as any).building };
    }
    return { kind: "empty" };
  }

  private resize() {
    const r = this.opts.host.getBoundingClientRect();
    this.W = Math.max(1, Math.round(r.width)); this.H = Math.max(1, Math.round(r.height));
    this.renderer.setSize(this.W, this.H, false);
    this.renderer.domElement.style.width = `${this.W}px`; this.renderer.domElement.style.height = `${this.H}px`;
    this.camera.aspect = this.W / this.H;
    this.camera.updateProjectionMatrix();
    this.applyView(false);
  }

  dispose() {
    this.disposed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener("pointerdown", this.onDown);
    el.removeEventListener("pointermove", this.onMove);
    el.removeEventListener("pointerup", this.onUp);
    el.removeEventListener("pointercancel", this.onCancel);
    el.removeEventListener("wheel", this.onWheel);
    this.clearBuildings();
    this.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry?.dispose(); (m.material as THREE.Material)?.dispose?.(); } });
    this.disposables.forEach(d => d.dispose());
    this.disposables.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    el.remove();
  }
}

export function explorerWebglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}
