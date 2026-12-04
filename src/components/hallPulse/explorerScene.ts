/**
 * ── مستكشف المباني ثلاثيّ الأبعاد (three.js) ────────────────────────────────
 *
 * مشهدٌ بلغة افتتاحية اليوم: قبّة سماءٍ تتبع ساعة العرض (فجرٌ، نهار، غسقٌ
 * برقوقيّ، ليلٌ بنجومٍ وهلال)، وضباب أفق، وساحةٌ مصقولة تعكس السماء بشبكةٍ
 * خافتة، ومبانٍ زجاجية خضراء داكنة بإفريزٍ ذهبيّ ونوافذ كهرمانية. ثلاث درجات:
 *  - الحرم: المباني متجاورة؛ لمسُ مبنى يفتحه.
 *  - المبنى: الأدوار تنفصل رأسياً بنابضٍ متتابع (الأرضي في الأسفل) ولكلٍّ عنوانه.
 *  - الدور: الكاميرا تقترب، والأدوار فوقه ترتفع وتشفّ، والقاعات بلاطاتٌ مضيئة:
 *    ذهبيٌّ دافئ = محاضرةٌ الآن، زجاجٌ بارد خافت = فارغة، ونَفَسٌ هادئ = تبدأ خلال 15 دقيقة.
 *
 * التوهّج: UnrealBloomPass على الأجهزة القادرة، وهالاتٌ رخيصة (sprites) على
 * الهاتف والأجهزة الضعيفة، حيث تُطفأ الانعكاسات أيضاً.
 *
 * كائنٌ أمريّ لا يعرف الجدول ولا يكتب شيئاً؛ تقوده الواجهة بـsetData وsetView
 * وsetTime، ويُفرغ كل ما أنشأه على الـGPU في dispose. الحلقة تقف حين تُخفى الصفحة.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { AR, countOf } from "../../utils/arabicCount";
import { explorerSky, type ExplorerBuilding, type ExplorerRoom, type ExplorerRoomState, type Rgb } from "../../utils/buildingExplorer";
import { OTHER_FLOOR_RANK } from "../../utils/roomFloor";

export interface ExplorerView { building: string | null; floor: number | null; room: string | null }
export type ExplorerPick = { kind: "building"; building: string } | { kind: "floor"; building: string; floor: number } | { kind: "room"; building: string; floor: number; room: string } | { kind: "empty" };

const FLOOR_H = 0.62;
const BODY_H = FLOOR_H * 0.9;
const OPEN_GAP = 0.72;
const LIFT_ABOVE = 2.6;
const DEPTH = 1.8;
const FOV = 36;
const AZ0 = 0.42;

/* لوحة الافتتاحية (day-opening.css): جدارٌ أخضر داكن، ذهبٌ هادئ، كهرمانٌ دافئ. */
const WALL = 0x1b3a33, STONE = 0x0d1f1b, GOLD = 0xd9ab58, LIT = 0xf6cf7a, AMBER = 0xf2b450, GLASS = 0x2c5a58, SOON = 0xe9a75a;

type Disposable = { dispose(): void };
interface Spring { x: number; v: number; to: number }
const spring = (x = 0): Spring => ({ x, v: 0, to: x });
function stepSpring(s: Spring, dt: number, k = 150, damp = 0.68): boolean {
  const c = 2 * Math.sqrt(k) * damp;
  const a = -k * (s.x - s.to) - c * s.v;
  s.v += a * dt; s.x += s.v * dt;
  if (Math.abs(s.x - s.to) < 1e-4 && Math.abs(s.v) < 1e-4) { s.x = s.to; s.v = 0; return false; }
  return true;
}
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

interface Faded { m: THREE.Material; base: number; solid: boolean }
interface TileRig {
  room: ExplorerRoom; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  spill: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  tag: HTMLDivElement; pos: THREE.Vector3; h: number; rise: Spring; grow: Spring; at: number;
}
interface Halo { sprite: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; soon: boolean }
interface FloorRig {
  rank: number; index: number; short: string; w: number; d: number;
  group: THREE.Group;
  body: THREE.Mesh;
  hits: THREE.Object3D[];
  mats: Faded[];
  face: { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture };
  side: { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture };
  plan: { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture };
  halos: Halo[]; haloGroup: THREE.Group;
  rooms: ExplorerRoom[];
  lift: Spring; fade: Spring; tiles: Spring; liftAt: number; liftNext: number;
  tileGroup: THREE.Group | null; tileRigs: TileRig[]; tileOwned: Disposable[];
  tag: HTMLDivElement;
  signature: string;
}
interface BuildingRig {
  data: ExplorerBuilding;
  group: THREE.Group; x: number; z: number; w: number;
  floors: FloorRig[];
  roof: THREE.Group; roofMats: Faded[]; baseMats: Faded[];
  pool: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  owned: Disposable[];
  fade: Spring; sink: Spring; roofOff: Spring;
  tag: HTMLDivElement;
}

function radialTexture(stops: Array<[number, string]>, size = 128): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function moonTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const halo = g.createRadialGradient(128, 128, 30, 128, 128, 128);
  halo.addColorStop(0, "rgba(214,226,255,0.2)"); halo.addColorStop(0.35, "rgba(214,226,255,0.07)"); halo.addColorStop(1, "rgba(214,226,255,0)");
  g.fillStyle = halo; g.fillRect(0, 0, 256, 256);
  const disc = document.createElement("canvas"); disc.width = disc.height = 256;
  const d = disc.getContext("2d")!;
  d.fillStyle = "#f4ecd2"; d.beginPath(); d.arc(128, 128, 46, 0, Math.PI * 2); d.fill();
  d.globalCompositeOperation = "destination-out";
  d.beginPath(); d.arc(148, 116, 42, 0, Math.PI * 2); d.fill();
  g.drawImage(disc, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAG = /* glsl */`
uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 ground; uniform vec3 sunDir; uniform vec3 sunColor; uniform float glow;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.07, h));
  col = mix(col, top, smoothstep(0.035, 0.2, h));
  /* هالة الشمس: واسعةٌ قرب الأفق، تدفئ الضباب حولها. */
  float s = max(dot(d, normalize(sunDir)), 0.0);
  float low = 1.0 - smoothstep(0.0, 0.45, abs(h));
  col += sunColor * glow * (pow(s, 5.0) * 0.5 * low + pow(s, 18.0) * 0.3);
  col = mix(col, ground, smoothstep(0.0, -0.1, h));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const GROUND_VERT = /* glsl */`
uniform mat4 textureMatrix;
varying vec4 vUv; varying vec3 vWorld;
void main() {
  vUv = textureMatrix * vec4(position, 1.0);
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const GROUND_FRAG = /* glsl */`
uniform vec3 color; uniform vec3 haze; uniform vec3 gridColor; uniform sampler2D tDiffuse; uniform float mirror; uniform float sheen;
varying vec4 vUv; varying vec3 vWorld;
void main() {
  float r = length(vWorld.xz);
  vec3 col = color;
  /* ساحةٌ مصقولة: انعكاسٌ ناعم يشتدّ بعيداً عن العين (فرينل مبسّط). */
  vec3 view = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - clamp(view.y, 0.0, 1.0), 2.2);
  if (mirror > 0.0) col = mix(col, texture2DProj(tDiffuse, vUv).rgb, mirror * (0.35 + 0.65 * fres));
  else col = mix(col, haze, sheen * fres);
  /* شبكةٌ ذهبية خافتة تذوب مع البعد. */
  vec2 p = vWorld.xz / 1.2;
  vec2 g = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(1e-4));
  float line = 1.0 - min(min(g.x, g.y), 1.0);
  col += gridColor * line * 0.11 * smoothstep(20.0, 3.0, r);
  col = mix(col, haze, smoothstep(13.0, 58.0, r));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface ExplorerSceneOptions {
  /** حاوية اللوحة: بملء المستكشف. */
  host: HTMLElement;
  /** المسرح بين الشريطين: فيه يُوسَّط المشهد. */
  frame: HTMLElement;
  labels: HTMLElement;
  onPick: (pick: ExplorerPick) => void;
  phone?: boolean;
}

export class ExplorerScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);
  private target = [spring(0), spring(1), spring(0)];
  private dist = spring(14); private polar = spring(1.43);
  private azimuth = AZ0; private wantAzimuth = AZ0; private parallax = 0; private wantParallax = 0;
  private shiftX = spring(0); private shiftY = spring(0);
  private buildings: BuildingRig[] = [];
  private view: ExplorerView = { building: null, floor: null, room: null };
  private viewAt = 0;
  private raf = 0; private last = 0;
  private W = 1; private H = 1; private fw = 1; private fh = 1; private ox = 0; private oy = 0;
  private ro: ResizeObserver;
  private disposables = new Set<Disposable>();
  private glowTex: THREE.CanvasTexture; private shadowTex: THREE.CanvasTexture;
  private down: { x: number; y: number; az: number; pol: number; id: number } | null = null;
  private pinch: { d: number; dist: number } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private hoverRoom: string | null = null; private hoverAt = 0;
  private structure = ""; private list: readonly ExplorerBuilding[] = [];
  private portrait = false;
  private disposed = false;
  readonly lowPower: boolean;
  /* السماء والضوء */
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private stars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private sun: THREE.Sprite; private moon: THREE.Sprite;
  private hemi: THREE.HemisphereLight; private key: THREE.DirectionalLight; private rim: THREE.DirectionalLight;
  private fog = new THREE.Fog(0x234040, 22, 96);
  private ground: THREE.Mesh; private groundUniforms: Record<string, THREE.IUniform>;
  private cityMat: THREE.MeshBasicMaterial;
  private ring: THREE.MeshBasicMaterial;
  private night = 0; private minute = -1;
  private pmrem: THREE.PMREMGenerator; private envTarget: THREE.WebGLRenderTarget | null = null; private envScene = new THREE.Scene(); private envDirtyAt = 0;
  private composer: EffectComposer | null = null; private bloom: UnrealBloomPass | null = null;
  private hdr = 1;

  constructor(private opts: ExplorerSceneOptions) {
    const nav = navigator as Navigator & { deviceMemory?: number };
    this.lowPower = Boolean(opts.phone) || (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory || 8) <= 4;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: this.lowPower ? "low-power" : "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.lowPower ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.domElement.className = "bx-canvas";
    opts.host.appendChild(this.renderer.domElement);

    this.scene.fog = this.fog;
    this.hemi = new THREE.HemisphereLight(0x9fc4c0, 0x0b1512, 0.9); this.scene.add(this.hemi);
    /* مفتاحٌ دافئ من الأمام يلمس الواجهات، وحافّةٌ باردة من الخلف ترسم الأطراف. */
    this.key = new THREE.DirectionalLight(0xffd9a8, 1.5); this.key.position.set(-5, 6.5, 8); this.scene.add(this.key);
    this.rim = new THREE.DirectionalLight(0x86a8dc, 0.9); this.rim.position.set(8, 4.5, -5); this.scene.add(this.rim);

    this.glowTex = this.track(radialTexture([[0, "rgba(255,232,176,1)"], [0.3, "rgba(246,200,112,0.5)"], [0.65, "rgba(242,180,80,0.12)"], [1, "rgba(242,180,80,0)"]]));
    this.shadowTex = this.track(radialTexture([[0, "rgba(0,0,0,0.78)"], [0.45, "rgba(0,0,0,0.5)"], [1, "rgba(0,0,0,0)"]]));

    /* ── قبّة السماء ── */
    const skyUniforms = {
      top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, ground: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 0.2, -1) }, sunColor: { value: new THREE.Color() }, glow: { value: 1 },
    };
    const skyMat = this.track(new THREE.ShaderMaterial({ uniforms: skyUniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false }));
    const skyGeo = this.track(new THREE.SphereGeometry(180, 48, 24));
    this.sky = new THREE.Mesh(skyGeo, skyMat); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.scene.add(this.sky);
    this.envScene.add(new THREE.Mesh(skyGeo, skyMat));
    this.pmrem = new THREE.PMREMGenerator(this.renderer);

    /* نجومٌ ثابتة المواضع: تظهر بقدر الليل. */
    const starCount = this.lowPower ? 220 : 420;
    const pos = new Float32Array(starCount * 3);
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < starCount; i++) {
      const a = rnd() * Math.PI * 2, e = 0.03 + rnd() * rnd() * 1.3;
      pos[i * 3] = Math.cos(e) * Math.sin(a) * 170; pos[i * 3 + 1] = Math.sin(e) * 170; pos[i * 3 + 2] = Math.cos(e) * Math.cos(a) * 170;
    }
    const starGeo = this.track(new THREE.BufferGeometry()); starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(starGeo, this.track(new THREE.PointsMaterial({ color: 0xfff4dc, size: 3.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false, map: this.glowTex, blending: THREE.AdditiveBlending })));
    this.stars.renderOrder = -9; this.stars.frustumCulled = false; this.scene.add(this.stars);

    const sunTex = this.track(radialTexture([[0, "rgba(255,236,190,1)"], [0.13, "rgba(255,224,160,1)"], [0.19, "rgba(246,196,104,0.6)"], [0.5, "rgba(242,180,90,0.14)"], [1, "rgba(242,180,90,0)"]], 256));
    this.sun = new THREE.Sprite(this.track(new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })));
    this.sun.renderOrder = -8; this.scene.add(this.sun);
    this.moon = new THREE.Sprite(this.track(new THREE.SpriteMaterial({ map: this.track(moonTexture()), transparent: true, depthWrite: false, fog: false, opacity: 0 })));
    this.moon.renderOrder = -8; this.scene.add(this.moon);

    /* ── الساحة: أرضٌ مصقولة تعكس السماء والمباني (مرآةٌ حقيقية على الأجهزة القادرة). ── */
    const groundGeo = this.track(new THREE.CircleGeometry(150, 72));
    const shader = {
      name: "ExplorerGround",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() }, haze: { value: new THREE.Color() }, gridColor: { value: new THREE.Color(GOLD) }, mirror: { value: 0 }, sheen: { value: 0.5 } },
      vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG,
    };
    if (this.lowPower) {
      const mat = this.track(new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(shader.uniforms), vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG }));
      mat.uniforms.color.value = new THREE.Color(STONE);
      this.ground = new THREE.Mesh(groundGeo, mat); this.groundUniforms = mat.uniforms;
    } else {
      const mirror = new Reflector(groundGeo, { color: STONE, textureWidth: 1024, textureHeight: 1024, multisample: 4, shader, clipBias: 0.003 });
      this.track(mirror);
      this.groundUniforms = (mirror.material as THREE.ShaderMaterial).uniforms;
      this.groundUniforms.mirror.value = 0.42;
      /* المرآة لا ترى قرصَي الشمس والهلال: ينعكس وهجُهما لا قرصٌ ثانٍ على الأرض. */
      const reflect = mirror.onBeforeRender;
      mirror.onBeforeRender = (...args) => {
        const sun = this.sun.visible, moon = this.moon.visible;
        this.sun.visible = false; this.moon.visible = false;
        reflect.apply(mirror, args);
        this.sun.visible = sun; this.moon.visible = moon;
      };
      this.ground = mirror;
    }
    this.ground.rotation.x = -Math.PI / 2; this.scene.add(this.ground);
    this.ring = this.track(new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.32, depthWrite: false }));
    for (const [r, width] of [[10.4, 0.05], [10.9, 0.018]] as const) {
      const ring = new THREE.Mesh(this.track(new THREE.RingGeometry(r, r + width, 128)), this.ring);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.006; this.scene.add(ring);
    }
    this.cityMat = this.track(new THREE.MeshBasicMaterial({ color: 0x12292a, fog: false }));
    this.scene.add(this.cityBackdrop());

    /* ── التوهّج ── */
    if (!this.lowPower) {
      try {
        const rt = this.track(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
        this.composer = new EffectComposer(this.renderer, rt);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.45, 0.62, 0.86);
        this.composer.addPass(this.bloom);
        this.composer.addPass(new OutputPass());
        this.hdr = 1.22;
      } catch { this.composer = null; this.bloom = null; this.hdr = 1; }
    }

    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.onDown);
    el.addEventListener("pointermove", this.onMove);
    el.addEventListener("pointerup", this.onUp);
    el.addEventListener("pointercancel", this.onCancel);
    el.addEventListener("pointerleave", this.onLeave);
    el.addEventListener("wheel", this.onWheel, { passive: false });
    document.addEventListener("visibilitychange", this.onVisible);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(opts.host); this.ro.observe(opts.frame);
    this.setTime(10 * 60);
    this.resize();
    this.start();
  }

  private track<T extends Disposable>(thing: T): T { this.disposables.add(thing); return thing; }

  /** مدينةٌ بعيدة خافتة يبتلعها ضباب الأفق — كأفق الافتتاحية الخلفيّ. */
  private cityBackdrop(): THREE.Object3D {
    const geo = this.track(new THREE.BoxGeometry(1, 1, 1));
    const count = 96;
    const mesh = new THREE.InstancedMesh(geo, this.cityMat, count);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    let k = 7;
    for (let i = 0; i < count; i++) {
      k = (k * 37 + 11) % 97;
      const a = (i / count) * Math.PI * 2 + (k % 5) * 0.012, r = 46 + (k % 13) * 2.1;
      const h = 1.2 + ((k * 13) % 41) / 11, w = 1.8 + (k % 4) * 0.7;
      m.compose(new THREE.Vector3(Math.sin(a) * r, h / 2, Math.cos(a) * r), q.setFromAxisAngle(up, a), new THREE.Vector3(w, h, w));
      mesh.setMatrixAt(i, m);
    }
    mesh.frustumCulled = false;
    return mesh;
  }

  /* ── الوقت: السماء والضوء يتبعان ساعة العرض ── */
  setTime(minute: number) {
    if (minute === this.minute) return;
    this.minute = minute;
    const sky = explorerSky(minute);
    this.night = sky.night;
    const day = 1 - sky.night;
    const u = this.sky.material.uniforms;
    const set = (c: THREE.Color, rgb: Rgb, gain = 1) => c.setRGB(Math.min(1, (rgb[0] / 255) * gain), Math.min(1, (rgb[1] / 255) * gain), Math.min(1, (rgb[2] / 255) * gain), THREE.SRGBColorSpace);
    set(u.top.value, sky.top, 1.08 + 0.3 * Math.max(sky.night, sky.warm));
    set(u.horizon.value, sky.horizon, 0.62 + 0.2 * sky.warm);
    u.mid.value.copy(u.top.value).lerp(u.horizon.value, 0.5);
    const haze = new THREE.Color(); set(haze, sky.horizon, 0.46 + 0.1 * sky.warm - 0.1 * sky.night); haze.lerp(u.top.value, 0.3 * sky.warm);
    u.ground.value.copy(haze).multiplyScalar(0.55);
    this.fog.color.copy(haze);
    (this.groundUniforms.haze.value as THREE.Color).copy(haze);
    this.cityMat.color.copy(u.horizon.value).lerp(u.top.value, 0.55).multiplyScalar(0.72);
    /* الشمس قوسٌ منخفض خلف المباني (الصباح يميناً والمساء يساراً كما يُقرأ)، والهلال يطلع مع الليل. */
    const spread = 0.62 * Math.atan(Math.tan((FOV * Math.PI) / 360) * (this.W / Math.max(1, this.H)));
    const low = this.portrait ? 0.5 : 1;
    const place = (sprite: THREE.Sprite, offset: number, elevation: number, size: number) => {
      const a = AZ0 + Math.PI + offset;
      sprite.position.set(Math.sin(a) * Math.cos(elevation), Math.sin(elevation), Math.cos(a) * Math.cos(elevation)).multiplyScalar(160);
      sprite.scale.setScalar(size);
    };
    const sunElev = ((2.6 + 4.4 * Math.sin(Math.PI * sky.arc)) * low - 7 * sky.night) * Math.PI / 180;
    place(this.sun, (sky.arc - 0.5) * 2 * spread, sunElev, (26 + 8 * sky.warm) * (this.portrait ? 0.62 : 1));
    place(this.moon, spread * 0.7, (8.5 * (this.portrait ? 0.62 : 1) - 8 * day) * Math.PI / 180, 20);
    this.sun.material.opacity = day; this.sun.visible = day > 0.01;
    this.sun.material.color.setRGB(1, 0.9 - 0.2 * sky.warm, 0.72 - 0.3 * sky.warm).multiplyScalar(this.hdr > 1 ? 1.05 : 0.92);
    this.moon.material.opacity = sky.night; this.moon.visible = sky.night > 0.01;
    u.sunDir.value.copy(sky.night > 0.6 ? this.moon.position : this.sun.position).normalize();
    u.sunColor.value.setRGB(0.5, 0.8, 0.7).lerp(new THREE.Color(1, 0.55, 0.28), sky.warm).lerp(new THREE.Color(0.35, 0.45, 0.7), sky.night);
    u.glow.value = (0.14 + 0.5 * sky.warm) * day + 0.08 * sky.night;
    /* الضوء */
    this.hemi.intensity = 0.95 * day + 0.66 * sky.night;
    this.hemi.color.setRGB(0.62, 0.78, 0.76).lerp(new THREE.Color(0.36, 0.46, 0.68), sky.night);
    this.key.intensity = (1.5 + 0.3 * sky.warm) * day + 0.34 * sky.night;
    this.key.color.setRGB(1, 0.86 - 0.16 * sky.warm, 0.68 - 0.26 * sky.warm).lerp(new THREE.Color(0.56, 0.68, 0.95), sky.night);
    this.rim.intensity = 0.9 * day + 0.75 * sky.night;
    this.ring.opacity = 0.28 + 0.14 * sky.night;
    this.renderer.toneMappingExposure = 1.18 - 0.06 * sky.night;
    if (this.bloom) this.bloom.strength = 0.4 + 0.24 * sky.night + 0.06 * sky.warm;
    for (const b of this.buildings) this.lightPool(b);
    this.envDirtyAt = performance.now() + (this.envTarget ? 140 : 0);
  }

  /** انعكاس السماء على الزجاج: خريطة بيئةٍ صغيرة من القبّة نفسها، تُجدَّد حين تتغيّر الساعة. */
  private refreshEnv() {
    this.envDirtyAt = 0;
    const next = this.pmrem.fromScene(this.envScene, 0, 1, 400);
    this.scene.environment = next.texture;
    this.scene.environmentIntensity = 1.25;
    this.envTarget?.dispose();
    this.envTarget = next;
  }

  /* ── البيانات ── */
  setData(list: readonly ExplorerBuilding[]) {
    this.list = list;
    const structure = `${this.portrait ? "p" : "l"}#${list.map(b => `${b.code}:${b.floors.map(f => `${f.rank}/${f.rooms.map(r => r.key).join(",")}`).join(";")}`).join("|")}`;
    if (structure !== this.structure) { this.structure = structure; this.rebuild(list); }
    else {
      list.forEach((b, i) => {
        const rig = this.buildings[i]; rig.data = b;
        b.floors.forEach((f, j) => { const fr = rig.floors[j]; fr.rooms = f.rooms; this.paintFloor(fr); this.refreshTiles(fr); });
        this.writeBuildingTag(rig); this.lightPool(rig);
      });
    }
  }

  private clearBuildings() {
    for (const b of this.buildings) {
      b.tag.remove();
      for (const f of b.floors) { f.tag.remove(); this.dropTiles(f); this.dropHalos(f); }
      b.owned.forEach(d => d.dispose());
      this.scene.remove(b.group);
    }
    this.buildings = [];
  }

  private rebuild(list: readonly ExplorerBuilding[]) {
    this.clearBuildings();
    const widths = list.map(b => Math.max(2.1, Math.min(4.6, 1.4 + Math.max(...b.floors.map(f => f.rooms.length), 1) * 0.36)));
    /* صفٌّ واحد على العريض؛ وعلى الطوليّ صفّان متخالفان فلا تصغر المباني. */
    const perRow = this.portrait ? Math.min(2, Math.max(1, list.length)) : Math.min(6, Math.max(1, list.length));
    const rows = Math.ceil(list.length / perRow);
    const spacing = this.portrait ? 1.1 : 1.7;
    list.forEach((data, i) => {
      const row = Math.floor(i / perRow), first = row * perRow, inRow = Math.min(perRow, list.length - first);
      const rowWidths = widths.slice(first, first + inRow);
      const total = rowWidths.reduce((a, w) => a + w, 0) + spacing * (inRow - 1);
      /* من اليمين إلى اليسار كما يُقرأ: الأول في اليمين. */
      let right = total / 2;
      for (let j = first; j < i; j++) right -= widths[j] + spacing;
      const w = widths[i];
      const cx = right - w / 2;
      const z = -Math.abs(cx) * 0.16 - (rows - 1 - row) * (DEPTH + 2.6) + (rows - 1) * (DEPTH + 2.6) / 2;
      const group = new THREE.Group(); group.position.set(cx, 0, z); group.rotation.y = -cx * 0.03;
      this.scene.add(group);
      const owned: Disposable[] = [];
      const own = <T extends Disposable>(t: T): T => { owned.push(t); return t; };

      /* قاعدةٌ حجرية وظلّ تماسٍّ ناعم، وبركة ضوءٍ دافئ أمام الواجهة بقدر ما فيها من قاعاتٍ مضاءة. */
      const baseMats: Faded[] = [];
      const plinthMat = own(new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.55, metalness: 0.3 }));
      const plinth = new THREE.Mesh(own(new RoundedBoxGeometry(w + 0.26, 0.07, DEPTH + 0.26, 2, 0.02)), plinthMat); plinth.position.y = 0.035; group.add(plinth);
      baseMats.push({ m: plinthMat, base: 1, solid: true });
      const shadowMat = own(new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.85 }));
      const shadow = new THREE.Mesh(own(new THREE.PlaneGeometry(w + 2.6, DEPTH + 2.6)), shadowMat); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.004; shadow.renderOrder = 1; group.add(shadow);
      baseMats.push({ m: shadowMat, base: 0.85, solid: false });
      const poolMat = own(new THREE.MeshBasicMaterial({ map: this.glowTex, color: AMBER, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      const pool = new THREE.Mesh(own(new THREE.PlaneGeometry(w * 1.5, 2.6)), poolMat); pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.008, DEPTH / 2 + 0.95); pool.renderOrder = 2; group.add(pool);

      const floors = data.floors.map((f, index) => this.buildFloor(group, own, data, f.rank, f.short, f.rooms, index, w));
      /* السطح: بلاطةٌ داكنة بإفريزٍ ذهبيّ رفيع حولها وغرفة درجٍ صغيرة — كحافّة أفق الافتتاحية. */
      const topFloor = floors[floors.length - 1];
      const rw = topFloor?.w ?? w, rd = topFloor?.d ?? DEPTH;
      const roof = new THREE.Group(); group.add(roof);
      const roofMats: Faded[] = [];
      const slabMat = own(new THREE.MeshStandardMaterial({ color: 0x17332c, roughness: 0.34, metalness: 0.5 }));
      const slab = new THREE.Mesh(own(new RoundedBoxGeometry(rw + 0.1, 0.07, rd + 0.1, 2, 0.02)), slabMat); slab.position.y = 0.035; roof.add(slab);
      const goldMat = own(new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.85, roughness: 0.28, emissive: 0xb0843a, emissiveIntensity: 0.3 }));
      const cornice = new THREE.Mesh(own(new RoundedBoxGeometry(rw + 0.24, 0.045, rd + 0.24, 2, 0.02)), goldMat); cornice.position.y = -0.012; roof.add(cornice);
      const capMat = own(new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.4, metalness: 0.4 }));
      const capW = Math.min(0.9, rw * 0.3);
      const cap = new THREE.Mesh(own(new RoundedBoxGeometry(capW, 0.3, 0.6, 2, 0.04)), capMat); cap.position.set(-rw * 0.22, 0.22, -rd * 0.14); roof.add(cap);
      const capTrim = new THREE.Mesh(own(new RoundedBoxGeometry(capW + 0.04, 0.016, 0.64, 2, 0.006)), goldMat); capTrim.position.set(-rw * 0.22, 0.375, -rd * 0.14); roof.add(capTrim);
      roofMats.push({ m: slabMat, base: 1, solid: true }, { m: goldMat, base: 1, solid: true }, { m: capMat, base: 1, solid: true });

      const tag = document.createElement("div"); tag.className = "bx-tag bx-tag-building"; this.opts.labels.appendChild(tag);
      const rig: BuildingRig = { data, group, x: cx, z, w, floors, roof, roofMats, baseMats, pool, owned, fade: spring(1), sink: spring(0), roofOff: spring(0), tag };
      this.writeBuildingTag(rig); this.lightPool(rig);
      this.buildings.push(rig);
    });
    this.applyView(true);
  }

  private lightPool(rig: BuildingRig) {
    const share = rig.data.rooms ? rig.data.live / rig.data.rooms : 0;
    rig.pool.userData.strength = Math.min(1, share * 1.6 + (rig.data.live ? 0.18 : 0)) * (0.3 + 0.5 * this.night);
  }

  private writeBuildingTag(rig: BuildingRig) {
    const lit = rig.data.live;
    rig.tag.innerHTML = "";
    rig.tag.classList.toggle("is-lit", lit > 0);
    const b = document.createElement("b"); b.textContent = rig.data.label; rig.tag.appendChild(b);
    const s = document.createElement("small"); s.textContent = lit ? `مضاءٌ الآن: ${countOf(lit, AR.room)}` : "هادئ الآن"; rig.tag.appendChild(s);
  }

  private canvasTexture(own: <T extends Disposable>(t: T) => T, w: number, h: number) {
    const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
    const texture = own(new THREE.CanvasTexture(canvas)); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    return { canvas, texture };
  }

  private buildFloor(parent: THREE.Group, own: <T extends Disposable>(t: T) => T, data: ExplorerBuilding, rank: number, short: string, rooms: ExplorerRoom[], index: number, bw: number): FloorRig {
    /* «مرافق أخرى» لا دور لها: جناحٌ زجاجيّ أصغر فوق السطح، لا طابقٌ كالطوابق. */
    const other = rank === OTHER_FLOOR_RANK && index > 0;
    const w = other ? bw * 0.76 : bw, d = other ? DEPTH * 0.8 : DEPTH;
    const group = new THREE.Group(); group.position.y = index * FLOOR_H + 0.07;
    parent.add(group);
    const pickData = { kind: "floor", building: data.code, floor: rank };
    const mats: Faded[] = [];
    const hits: THREE.Object3D[] = [];
    /* جسدٌ زجاجيّ أخضر داكن يعكس السماء. */
    const bodyMat = own(new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.3, metalness: 0.62, emissive: 0x071512, emissiveIntensity: 0.6 }));
    const body = new THREE.Mesh(own(new RoundedBoxGeometry(w, BODY_H, d, 4, 0.06)), bodyMat);
    body.position.y = BODY_H / 2; body.userData = pickData; group.add(body); hits.push(body);
    mats.push({ m: bodyMat, base: 1, solid: true });
    /* حزامٌ ذهبيّ رفيع عند بلاطة الدور، وتحته ظلٌّ يوحي بالعمق. */
    const lipMat = own(new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.85, roughness: 0.3, emissive: 0xb0843a, emissiveIntensity: 0.26 }));
    const lip = new THREE.Mesh(own(new RoundedBoxGeometry(w + 0.07, 0.03, d + 0.07, 2, 0.012)), lipMat); lip.position.y = BODY_H - 0.03; group.add(lip);
    mats.push({ m: lipMat, base: 1, solid: true });
    const sillMat = own(new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.6, metalness: 0.2 }));
    const sill = new THREE.Mesh(own(new RoundedBoxGeometry(w + 0.05, 0.05, d + 0.05, 2, 0.012)), sillMat); sill.position.y = 0.03; group.add(sill);
    mats.push({ m: sillMat, base: 1, solid: true });

    /* الواجهتان: نافذةٌ لكل قاعة. والجانبان: زجاجٌ يشفّ عن دفء الدور. */
    const face = this.canvasTexture(own, 1024, 160), side = this.canvasTexture(own, 512, 160), plan = this.canvasTexture(own, 512, 256);
    const winH = BODY_H * 0.74;
    const faceMat = own(new THREE.MeshBasicMaterial({ map: face.texture, transparent: true, depthWrite: false })); faceMat.color.setScalar(this.hdr);
    const sideMat = own(new THREE.MeshBasicMaterial({ map: side.texture, transparent: true, depthWrite: false })); sideMat.color.setScalar(this.hdr);
    mats.push({ m: faceMat, base: 1, solid: false }, { m: sideMat, base: 1, solid: false });
    const faceGeo = own(new THREE.PlaneGeometry(w * 0.95, winH)), sideGeo = own(new THREE.PlaneGeometry(d * 0.9, winH));
    for (const s of [1, -1]) {
      const plane = new THREE.Mesh(faceGeo, faceMat);
      plane.position.set(0, BODY_H * 0.5, s * (d / 2 + 0.006)); if (s < 0) plane.rotation.y = Math.PI;
      plane.userData = pickData; group.add(plane); hits.push(plane);
      const flank = new THREE.Mesh(sideGeo, sideMat);
      flank.position.set(s * (w / 2 + 0.006), BODY_H * 0.5, 0); flank.rotation.y = s * Math.PI / 2;
      flank.userData = pickData; group.add(flank); hits.push(flank);
    }
    /* وجه البلاطة: مخطّط القاعات يسيل عليه ضوءُ المضاء منها (يُرى حين تنفصل الأدوار). */
    const planMat = own(new THREE.MeshBasicMaterial({ map: plan.texture, transparent: true, depthWrite: false })); planMat.color.setScalar(Math.min(this.hdr, 1.35));
    const top = new THREE.Mesh(own(new THREE.PlaneGeometry(w - 0.1, d - 0.1)), planMat); top.rotation.x = -Math.PI / 2; top.position.y = BODY_H + 0.002; top.userData = pickData; group.add(top); hits.push(top);
    mats.push({ m: planMat, base: 1, solid: false });

    /* المدخل: بابٌ دافئ بإطارٍ ذهبيّ ومظلّة، على الجانب الظاهر من الدور الأرضي. */
    if (index === 0) {
      const frameMat = own(new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.85, roughness: 0.3, emissive: 0xb0843a, emissiveIntensity: 0.3 }));
      const doorMat = own(new THREE.MeshBasicMaterial({ color: AMBER }));
      const portal = new THREE.Group(); portal.position.set(w / 2, 0, d * 0.2); group.add(portal);
      const frame = new THREE.Mesh(own(new RoundedBoxGeometry(0.05, 0.4, 0.34, 2, 0.012)), sillMat); frame.position.set(0.012, 0.2, 0); portal.add(frame);
      const door = new THREE.Mesh(own(new THREE.PlaneGeometry(0.24, 0.32)), doorMat); door.rotation.y = Math.PI / 2; door.position.set(0.04, 0.18, 0); portal.add(door);
      const canopy = new THREE.Mesh(own(new RoundedBoxGeometry(0.17, 0.022, 0.42, 2, 0.006)), sillMat); canopy.position.set(0.085, 0.41, 0); portal.add(canopy);
      const edge = new THREE.Mesh(own(new RoundedBoxGeometry(0.014, 0.026, 0.43, 2, 0.004)), frameMat); edge.position.set(0.172, 0.41, 0); portal.add(edge);
      const step = new THREE.Mesh(own(new RoundedBoxGeometry(0.22, 0.03, 0.46, 2, 0.008)), sillMat); step.position.set(0.1, -0.03, 0); portal.add(step);
      mats.push({ m: frameMat, base: 1, solid: true }, { m: doorMat, base: 1, solid: true });
    }
    const haloGroup = new THREE.Group(); group.add(haloGroup);
    const tag = document.createElement("div"); tag.className = `bx-tag bx-tag-floor${other ? " is-other" : ""}`; tag.textContent = short; this.opts.labels.appendChild(tag);
    const rig: FloorRig = {
      rank, index, short, w, d, group, body, hits, mats, face, side, plan, halos: [], haloGroup, rooms,
      lift: spring(0), fade: spring(1), tiles: spring(0), liftAt: 0, liftNext: 0, tileGroup: null, tileRigs: [], tileOwned: [], tag, signature: "",
    };
    this.paintFloor(rig);
    return rig;
  }

  /** خلايا القاعات على بلاطة الدور: من اليمين إلى اليسار كما يُقرأ. */
  private cells(f: FloorRig) {
    const n = Math.max(1, f.rooms.length);
    const cols = Math.max(1, Math.ceil(Math.sqrt(n * (f.w / f.d))));
    const rows = Math.ceil(n / cols);
    const pad = 0.17, gap = 0.1;
    const tw = (f.w - pad * 2 - gap * (cols - 1)) / cols, td = (f.d - pad * 2 - gap * (rows - 1)) / rows;
    return f.rooms.map((room, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      return { room, tw, td, x: f.w / 2 - pad - tw / 2 - c * (tw + gap), z: -f.d / 2 + pad + td / 2 + r * (td + gap) };
    });
  }

  /** يرسم نوافذ الدور ومخطّط بلاطته: نافذةٌ لكل قاعة، تضيء كهرمانيةً حين تُشغل. */
  private paintFloor(f: FloorRig) {
    const signature = f.rooms.map(r => r.state).join("");
    if (signature === f.signature) return;
    f.signature = signature;
    const live = f.rooms.filter(r => r.state === "live").length;
    /* ── الواجهة ── */
    {
      const g = f.face.canvas.getContext("2d")!; const W = f.face.canvas.width, H = f.face.canvas.height;
      g.clearRect(0, 0, W, H);
      const n = Math.max(3, f.rooms.length), margin = 26, gap = Math.max(10, 26 - n), y = 30, h = H - 60;
      const ww = (W - margin * 2 - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) {
        /* من اليمين إلى اليسار على الواجهة الأمامية. */
        const state: ExplorerRoomState | "none" = f.rooms[i]?.state || "none";
        const x = W - margin - ww - i * (ww + gap);
        this.paintWindow(g, x, y, ww, h, state);
      }
      f.face.texture.needsUpdate = true;
    }
    /* ── الجانب ── */
    {
      const g = f.side.canvas.getContext("2d")!; const W = f.side.canvas.width, H = f.side.canvas.height;
      g.clearRect(0, 0, W, H);
      const n = 3, margin = 30, gap = 22, y = 30, h = H - 60, ww = (W - margin * 2 - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) this.paintWindow(g, margin + i * (ww + gap), y, ww, h, live && i === 1 ? "warm" : "none");
      f.side.texture.needsUpdate = true;
    }
    /* ── البلاطة ── */
    {
      const g = f.plan.canvas.getContext("2d")!; const W = f.plan.canvas.width, H = f.plan.canvas.height;
      g.clearRect(0, 0, W, H);
      g.fillStyle = "rgba(13,32,28,0.95)"; g.beginPath(); g.roundRect(0, 0, W, H, 14); g.fill();
      const sx = W / (f.w - 0.1), sz = H / (f.d - 0.1);
      for (const c of this.cells(f)) {
        const cx = W / 2 + c.x * sx, cz = H / 2 + c.z * sz, cw = c.tw * sx, ch = c.td * sz;
        if (c.room.state !== "free") {
          const r = Math.max(cw, ch) * 0.95;
          const grad = g.createRadialGradient(cx, cz, 0, cx, cz, r);
          const a = c.room.state === "live" ? 0.85 : 0.36;
          grad.addColorStop(0, `rgba(255,214,130,${a})`); grad.addColorStop(0.45, `rgba(242,180,80,${a * 0.42})`); grad.addColorStop(1, "rgba(242,180,80,0)");
          g.fillStyle = grad; g.fillRect(cx - r, cz - r, r * 2, r * 2);
        }
        g.strokeStyle = c.room.state === "live" ? "rgba(255,226,160,0.8)" : c.room.state === "soon" ? "rgba(233,167,90,0.6)" : "rgba(150,190,182,0.2)"; g.lineWidth = 2;
        g.beginPath(); g.roundRect(cx - cw / 2, cz - ch / 2, cw, ch, 7); g.stroke();
      }
      g.strokeStyle = "rgba(226,189,118,0.3)"; g.lineWidth = 3; g.beginPath(); g.roundRect(1.5, 1.5, W - 3, H - 3, 13); g.stroke();
      f.plan.texture.needsUpdate = true;
    }
    this.buildHalos(f);
  }

  private paintWindow(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, state: ExplorerRoomState | "none" | "warm") {
    g.save();
    if (state === "live") {
      g.shadowColor = "rgba(246,190,96,0.9)"; g.shadowBlur = 22;
      const grad = g.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, "#ffd98a"); grad.addColorStop(0.5, "#f4c166"); grad.addColorStop(1, "#e09a3c");
      g.fillStyle = grad;
    } else if (state === "soon") {
      g.shadowColor = "rgba(233,167,90,0.7)"; g.shadowBlur = 14;
      const grad = g.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, "rgba(240,186,110,0.62)"); grad.addColorStop(1, "rgba(200,128,60,0.42)");
      g.fillStyle = grad;
    } else if (state === "warm") {
      const grad = g.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, "rgba(246,207,122,0.3)"); grad.addColorStop(1, "rgba(200,140,70,0.16)");
      g.fillStyle = grad;
    } else {
      const grad = g.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, "rgba(150,205,198,0.22)"); grad.addColorStop(0.5, "rgba(60,110,108,0.14)"); grad.addColorStop(1, "rgba(120,180,176,0.18)");
      g.fillStyle = grad;
    }
    g.beginPath(); g.roundRect(x, y, w, h, 7); g.fill();
    g.restore();
    const lit = state === "live";
    /* إطارٌ رفيع وقواطع الزجاج. */
    g.strokeStyle = lit ? "rgba(255,244,214,0.95)" : state === "soon" ? "rgba(240,186,110,0.8)" : "rgba(160,205,196,0.34)"; g.lineWidth = 2;
    g.beginPath(); g.roundRect(x, y, w, h, 7); g.stroke();
    g.strokeStyle = lit ? "rgba(150,98,30,0.42)" : "rgba(160,205,196,0.16)"; g.lineWidth = 2;
    const panes = w > 150 ? 3 : 2;
    for (let p = 1; p < panes; p++) { g.beginPath(); g.moveTo(x + (w * p) / panes, y + 5); g.lineTo(x + (w * p) / panes, y + h - 5); g.stroke(); }
    if (!lit && state !== "soon") {
      /* لمعةٌ مائلة خفيفة على الزجاج المطفأ. */
      g.save(); g.beginPath(); g.roundRect(x, y, w, h, 7); g.clip();
      g.fillStyle = "rgba(220,245,240,0.06)"; g.beginPath(); g.moveTo(x + w * 0.1, y + h); g.lineTo(x + w * 0.45, y); g.lineTo(x + w * 0.62, y); g.lineTo(x + w * 0.27, y + h); g.fill();
      g.restore();
    }
  }

  /** هالات الواجهة: نَفَسُ «تبدأ قريباً» دائماً، وهالة المضاء حين لا bloom. */
  private dropHalos(f: FloorRig) {
    for (const h of f.halos) { h.sprite.material.dispose(); h.sprite.geometry.dispose(); f.haloGroup.remove(h.sprite); }
    f.halos = [];
  }
  private buildHalos(f: FloorRig) {
    this.dropHalos(f);
    const n = Math.max(3, f.rooms.length), W = 1024, margin = 26, gap = Math.max(10, 26 - n);
    const ww = (W - margin * 2 - gap * (n - 1)) / n, unit = (f.w * 0.95) / W;
    f.rooms.forEach((room, i) => {
      if (room.state === "free" || (room.state === "live" && this.hdr > 1)) return;
      const cx = (W - margin - ww / 2 - i * (ww + gap) - W / 2) * unit;
      for (const s of [1, -1]) {
        /* لوحٌ موازٍ للواجهة (لا sprite يواجه الكاميرا فيقطعه الجدار). */
        const sprite = new THREE.Mesh(new THREE.PlaneGeometry(ww * unit * 2.1, BODY_H * 1.8), new THREE.MeshBasicMaterial({ map: this.glowTex, color: room.state === "live" ? AMBER : SOON, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
        sprite.position.set(cx * s, BODY_H * 0.5, s * (f.d / 2 + 0.02)); if (s < 0) sprite.rotation.y = Math.PI; sprite.renderOrder = 4;
        f.haloGroup.add(sprite); f.halos.push({ sprite, soon: room.state === "soon" });
      }
    });
  }

  /* ── بلاطات القاعات (تُبنى حين يُفتح الدور وحده) ── */
  private ensureTiles(f: FloorRig) {
    if (f.tileGroup) return;
    const group = new THREE.Group(); group.position.y = BODY_H + 0.012; f.group.add(group); f.tileGroup = group;
    const now = performance.now();
    this.cells(f).forEach((c, i) => {
      const h = 0.14;
      const geo = new RoundedBoxGeometry(c.tw, h, c.td, 3, Math.min(0.045, c.tw / 4, c.td / 4));
      const mat = new THREE.MeshStandardMaterial({ color: GLASS, roughness: 0.22, metalness: 0.5, transparent: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(c.x, h / 2, c.z);
      mesh.userData = { kind: "room", room: c.room.key };
      group.add(mesh);
      /* الضوء يسيل من القاعة المضاءة على البلاطة حولها. */
      const spillGeo = new THREE.PlaneGeometry(c.tw * 2.1, c.td * 2.1);
      const spillMat = new THREE.MeshBasicMaterial({ map: this.glowTex, color: AMBER, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
      const spill = new THREE.Mesh(spillGeo, spillMat); spill.rotation.x = -Math.PI / 2; spill.position.set(c.x, 0.004, c.z); spill.renderOrder = 3;
      group.add(spill);
      f.tileOwned.push(geo, mat, spillGeo, spillMat);
      const tag = document.createElement("div"); tag.className = "bx-tag bx-tag-room"; tag.dir = "ltr"; tag.textContent = c.room.code; this.opts.labels.appendChild(tag);
      f.tileRigs.push({ room: c.room, mesh, spill, tag, pos: new THREE.Vector3(c.x, h + 0.1, c.z), h, rise: spring(0), grow: spring(0), at: now + 260 + i * 34 });
    });
    this.refreshTiles(f);
  }

  private refreshTiles(f: FloorRig) {
    if (!f.tileGroup) return;
    const byKey = new Map(f.rooms.map(r => [r.key, r]));
    for (const t of f.tileRigs) {
      t.room = byKey.get(t.room.key) || t.room;
      const m = t.mesh.material;
      if (t.room.state === "live") { m.color.setHex(0xf0c060); m.emissive.setHex(0xe09a35); m.emissiveIntensity = this.hdr > 1 ? 0.7 : 0.6; m.roughness = 0.4; m.metalness = 0.1; }
      else if (t.room.state === "soon") { m.color.setHex(0x8a6a3a); m.emissive.setHex(SOON); m.emissiveIntensity = 0.3; m.roughness = 0.35; m.metalness = 0.3; }
      else { m.color.setHex(GLASS); m.emissive.setHex(0x14403d); m.emissiveIntensity = 0.7; m.roughness = 0.2; m.metalness = 0.55; }
      t.spill.material.color.setHex(t.room.state === "soon" ? SOON : AMBER);
      t.tag.classList.toggle("is-live", t.room.state === "live");
      t.tag.classList.toggle("is-soon", t.room.state === "soon");
    }
  }

  private dropTiles(f: FloorRig) {
    if (!f.tileGroup) return;
    for (const t of f.tileRigs) t.tag.remove();
    f.tileOwned.forEach(d => d.dispose()); f.tileOwned = [];
    f.group.remove(f.tileGroup); f.tileGroup = null; f.tileRigs = [];
  }

  /* ── العرض ── */
  setView(view: ExplorerView) {
    const moved = view.building !== this.view.building || view.floor !== this.view.floor;
    this.view = { ...view };
    this.applyView(false, moved);
  }

  /** المسافة التي تُدخل مستطيلاً (عرضاً × ارتفاعاً) في المسرح بين الشريطين. */
  private fit(width: number, height: number): number {
    const t = Math.tan((FOV * Math.PI) / 360);
    const tv = t * (this.fh / this.H), th = t * (this.fw / this.H);
    return Math.max(height / 2 / tv, width / 2 / th);
  }

  private applyView(snap: boolean, moved = true) {
    const { building, floor, room } = this.view;
    const now = performance.now();
    if (moved) this.viewAt = now;
    const active = building ? this.buildings.find(b => b.data.code === building) : null;
    for (const b of this.buildings) {
      const mine = b === active;
      b.fade.to = !active || mine ? 1 : 0;
      b.sink.to = 0;
      const chosen = active && mine && floor != null ? b.floors.findIndex(x => x.rank === floor) : -1;
      b.floors.forEach((f, i) => {
        let lift = mine ? i * OPEN_GAP : 0;
        if (chosen >= 0 && i > chosen) lift += LIFT_ABOVE;
        /* الأدوار تنفصل متتابعةً من الأرض إلى السطح. */
        if (moved && Math.abs(lift - f.liftNext) > 1e-3) { f.liftNext = lift; f.liftAt = now + (snap ? 0 : i * 70); }
        f.fade.to = chosen >= 0 && i > chosen ? 0.06 : 1;
        f.tiles.to = chosen === i ? 1 : 0;
        if (chosen === i) this.ensureTiles(f);
        if (snap) { f.liftNext = lift; f.lift.x = f.lift.to = lift; f.fade.x = f.fade.to; f.tiles.x = f.tiles.to; f.lift.v = f.fade.v = f.tiles.v = 0; }
      });
      /* الدور الأعلى مختاراً: السطح يرتفع ويشفّ كما ترتفع الأدوار فوق غيره. */
      b.roofOff.to = chosen >= 0 && chosen === b.floors.length - 1 ? 1 : 0;
      if (snap) { b.fade.x = b.fade.to; b.sink.x = b.sink.to; b.roofOff.x = b.roofOff.to; }
    }
    /* الكاميرا */
    let tx = 0, ty = 1, tz = 0, dist = 14, polar = 1.43;
    if (!active) {
      const xs = this.buildings.map(b => [b.x - b.w / 2, b.x + b.w / 2]).flat(), zs = this.buildings.map(b => b.z);
      const span = xs.length ? Math.max(...xs) - Math.min(...xs) : 6;
      const depth = zs.length ? Math.max(...zs) - Math.min(...zs) : 0;
      const tall = Math.max(1, ...this.buildings.map(b => b.floors.length)) * FLOOR_H;
      tx = xs.length ? (Math.max(...xs) + Math.min(...xs)) / 2 : 0; tz = zs.length ? (Math.max(...zs) + Math.min(...zs)) / 2 : 0;
      ty = tall * 0.5 + (this.portrait ? 0.5 : 0.85);
      dist = this.fit(span + depth * 0.5 + (this.portrait ? 0.7 : 2), tall + depth * 0.3 + 2.7) + DEPTH;
      polar = this.portrait ? 1.46 : 1.43;
    } else {
      const chosen = floor != null ? active.floors.findIndex(f => f.rank === floor) : -1;
      if (chosen >= 0) {
        const f = active.floors[chosen];
        const y = chosen * FLOOR_H + chosen * OPEN_GAP + FLOOR_H + 0.1;
        tx = active.x; ty = y; tz = active.z;
        dist = this.fit(f.w + 1.3, f.d * 0.75 + 1.5) + 0.6;
        polar = 0.74;
      } else {
        const h = active.floors.length * FLOOR_H + (active.floors.length - 1) * OPEN_GAP + 0.5;
        tx = active.x; ty = h * 0.5; tz = active.z;
        dist = this.fit(active.w + 3.2, h + 1.7) + DEPTH * 0.6;
        polar = 1.34;
      }
    }
    this.target[0].to = tx; this.target[1].to = ty; this.target[2].to = tz; this.dist.to = dist; this.polar.to = polar;
    if (moved) this.wantAzimuth = AZ0;
    /* البطاقة تغطّي جانباً (أو أسفل الهاتف): المشهد ينزاح عنها. */
    this.shiftX.to = room && !this.portrait && this.fw > 760 ? Math.min(180, this.fw * 0.14) : 0;
    this.shiftY.to = room && this.portrait ? -this.fh * 0.2 : 0;
    for (const b of this.buildings) for (const f of b.floors) for (const t of f.tileRigs) t.tag.classList.toggle("is-selected", t.room.key === room);
    if (snap) {
      for (const s of [...this.target, this.dist, this.polar, this.shiftX, this.shiftY]) { s.x = s.to; s.v = 0; }
      this.azimuth = this.wantAzimuth;
    }
  }

  /* ── الحلقة ── */
  private start() {
    if (!this.raf && !this.disposed && !document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); }
  }
  private onVisible = () => { if (document.hidden) { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; } else this.start(); };

  private fadeMats(list: Faded[], o: number) {
    for (const f of list) {
      const v = f.base * o;
      f.m.opacity = v;
      if (f.solid) { f.m.transparent = o < 0.995; f.m.depthWrite = o > 0.55; }
      f.m.visible = v > 0.004;
    }
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (this.disposed) return;
    const dt = Math.min(1 / 30, (now - this.last) / 1000 || 1 / 60);
    this.last = now;
    if (this.envDirtyAt && now >= this.envDirtyAt) this.refreshEnv();
    /* نَفَسٌ هادئ: دورةٌ كل 3.2 ثانية. */
    const breath = 0.5 + 0.5 * Math.sin((now / 1000) * (Math.PI * 2 / 3.2));
    for (const b of this.buildings) {
      stepSpring(b.fade, dt, 70, 1);
      stepSpring(b.sink, dt, 90, 1);
      b.group.position.y = b.sink.x;
      this.fadeMats(b.baseMats, b.fade.x);
      const share = b.pool.userData.strength as number || 0;
      b.pool.material.opacity = share * b.fade.x * (this.view.building === b.data.code ? 0.5 : 1);
      for (const f of b.floors) {
        if (f.lift.to !== f.liftNext && now >= f.liftAt) f.lift.to = f.liftNext;
        stepSpring(f.lift, dt, 105, 0.56);
        stepSpring(f.fade, dt, 70, 1);
        stepSpring(f.tiles, dt, 120, 1);
        f.group.position.y = f.index * FLOOR_H + 0.07 + f.lift.x;
        const o = clamp01(b.fade.x * f.fade.x);
        this.fadeMats(f.mats, o);
        for (const h of f.halos) h.sprite.material.opacity = o * (h.soon ? 0.2 + 0.6 * breath : 0.5);
        if (f.tileGroup) {
          const show = f.tiles.x;
          f.tileGroup.visible = show > 0.02;
          for (const t of f.tileRigs) {
            const sel = t.room.key === this.view.room, hover = t.room.key === this.hoverRoom;
            t.grow.to = f.tiles.to && now >= t.at ? 1 : 0;
            stepSpring(t.grow, dt, 160, f.tiles.to ? 0.5 : 1);
            t.rise.to = sel ? 0.13 : hover ? 0.06 : 0;
            stepSpring(t.rise, dt, 220, 0.55);
            const s = Math.max(0.001, t.grow.x);
            t.mesh.scale.set(1, s, 1);
            t.mesh.position.y = (t.h * s) / 2 + t.rise.x;
            t.mesh.material.opacity = clamp01(t.grow.x * 1.4) * (t.room.state === "free" ? 0.86 : 1) * clamp01(show * 1.5);
            const lit = t.room.state === "live" ? 0.62 : t.room.state === "soon" ? 0.14 + 0.5 * breath : 0;
            if (t.room.state === "soon") t.mesh.material.emissiveIntensity = 0.16 + 0.75 * breath * (this.hdr > 1 ? 1.3 : 1);
            t.spill.material.opacity = lit * clamp01(t.grow.x) * show;
          }
        }
        if (f.tileGroup && f.tiles.to === 0 && f.tiles.x < 0.01) this.dropTiles(f);
      }
      const topFloor = b.floors[b.floors.length - 1];
      stepSpring(b.roofOff, dt, 70, 0.8);
      b.roof.position.y = (topFloor ? topFloor.group.position.y + BODY_H + 0.015 : 0.07) + b.roofOff.x * LIFT_ABOVE;
      this.fadeMats(b.roofMats, clamp01(b.fade.x * (topFloor?.fade.x ?? 1) * (1 - 0.94 * clamp01(b.roofOff.x))));
    }
    /* الكاميرا: نابضٌ يتجاوز هدفه قليلاً ثم يستقرّ، ودورانٌ خافت حين تسكن اليد. */
    for (const s of this.target) stepSpring(s, dt, 26, 0.86);
    stepSpring(this.dist, dt, 22, 0.8);
    stepSpring(this.polar, dt, 22, 0.9);
    stepSpring(this.shiftX, dt, 40, 1); stepSpring(this.shiftY, dt, 40, 1);
    const k = 1 - Math.exp(-dt * 5);
    this.azimuth += (this.wantAzimuth - this.azimuth) * k;
    this.parallax += (this.wantParallax - this.parallax) * (1 - Math.exp(-dt * 2.4));
    const idle = this.down ? 0 : Math.sin(now / 5200) * 0.055;
    this.placeCamera(idle + this.parallax);
    this.stars.material.opacity = this.night * (0.82 + 0.18 * Math.sin(now / 900));
    this.stars.visible = this.night > 0.01;
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
    this.placeTags(now);
    if (!document.hidden) this.raf = requestAnimationFrame(this.frame);
  };

  private placeCamera(sway: number) {
    const az = this.azimuth + sway, polar = Math.max(0.3, Math.min(1.5, this.polar.x)), dist = Math.max(2, this.dist.x);
    const sinP = Math.sin(polar);
    const tx = this.target[0].x, ty = this.target[1].x, tz = this.target[2].x;
    this.camera.position.set(tx + dist * sinP * Math.sin(az), Math.max(0.35, ty + dist * Math.cos(polar)), tz + dist * sinP * Math.cos(az));
    this.camera.lookAt(tx, ty, tz);
    this.camera.setViewOffset(this.W, this.H, -(this.ox + this.shiftX.x), -(this.oy + this.shiftY.x), this.W, this.H);
    this.camera.updateMatrixWorld();
  }

  private v = new THREE.Vector3();
  private w = new THREE.Vector3();
  private placeTag(el: HTMLElement, world: THREE.Vector3, show: boolean, anchor: string) {
    if (!show) { if (el.style.opacity !== "0") el.style.opacity = "0"; return; }
    this.v.copy(world).project(this.camera);
    if (this.v.z > 1) { el.style.opacity = "0"; return; }
    el.style.opacity = "1";
    let x = ((this.v.x + 1) / 2) * this.W;
    /* عنوان الدور يُرسم يسار مرساه: لا يخرج من حافّة الشاشة الضيّقة. */
    if (anchor.startsWith("-100%")) x = Math.max(x, (el.offsetWidth || 64) + 8);
    el.style.transform = `translate(${anchor}) translate(${x.toFixed(1)}px, ${(((1 - this.v.y) / 2) * this.H).toFixed(1)}px)`;
  }

  private placeTags(now: number) {
    const { building, floor } = this.view;
    const w = this.w;
    /* العناوين تظهر بعد أن تستقرّ الحركة. */
    const settled = now - this.viewAt;
    for (const b of this.buildings) {
      const mine = b.data.code === building;
      const topFloor = b.floors[b.floors.length - 1];
      w.set(0, (topFloor ? topFloor.group.position.y + BODY_H : 0) + 0.62, 0); b.group.localToWorld(w);
      this.placeTag(b.tag, w, !building && settled > 380, "-50%, -100%");
      for (const f of b.floors) {
        w.set(-f.w / 2 - 0.16, BODY_H * 0.5, f.d / 2); f.group.localToWorld(w);
        this.placeTag(f.tag, w, mine && (floor == null || f.rank === floor) && settled > 620 + f.index * 90, "-100%, -50%");
        f.tag.classList.toggle("is-chosen", mine && f.rank === floor);
        for (const t of f.tileRigs) {
          w.copy(t.pos); w.y += t.rise.x; f.tileGroup!.localToWorld(w);
          this.placeTag(t.tag, w, f.tiles.to === 1 && t.grow.x > 0.7, "-50%, -100%");
        }
      }
    }
  }

  /* ── اللمس ── */
  private onDown = (e: PointerEvent) => {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: this.dist.to };
      this.down = null; return;
    }
    this.down = { x: e.clientX, y: e.clientY, az: this.wantAzimuth, pol: this.polar.to, id: e.pointerId };
    try { this.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* لا شيء */ }
  };
  private onMove = (e: PointerEvent) => {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.dist.to = Math.max(3, Math.min(60, this.pinch.dist * (this.pinch.d / Math.max(20, d))));
      return;
    }
    if (!this.down || e.pointerId !== this.down.id) {
      /* الفأرة فوق المشهد: اختلافُ منظرٍ خفيف، والبلاطة تحت المؤشر ترتفع. */
      if (e.pointerType === "mouse" && !this.pointers.size) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.wantParallax = -((e.clientX - rect.left) / rect.width - 0.5) * 0.09;
        const now = performance.now();
        if (now - this.hoverAt > 48) {
          this.hoverAt = now;
          const pick = this.pick(e.clientX, e.clientY);
          this.hoverRoom = pick.kind === "room" ? pick.room : null;
          this.renderer.domElement.style.cursor = pick.kind === "empty" ? "grab" : "pointer";
        }
      }
      return;
    }
    const dx = e.clientX - this.down.x, dy = e.clientY - this.down.y;
    this.wantAzimuth = this.down.az - dx * 0.006;
    this.polar.to = Math.max(0.45, Math.min(1.46, this.down.pol - dy * 0.004));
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
  private onLeave = () => { this.hoverRoom = null; this.wantParallax = 0; };
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.dist.to = Math.max(3, Math.min(60, this.dist.to * (1 + Math.sign(e.deltaY) * 0.08)));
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
        if (b.fade.x > 0.5 && f.fade.x > 0.3) targets.push(...f.hits);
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
      if (hit) return { kind: "building", building: (hit.object.userData as { building: string }).building };
    }
    return { kind: "empty" };
  }

  private resize() {
    if (this.disposed) return;
    const r = this.opts.host.getBoundingClientRect(), fr = this.opts.frame.getBoundingClientRect();
    this.W = Math.max(1, Math.round(r.width)); this.H = Math.max(1, Math.round(r.height));
    this.fw = Math.max(1, fr.width || this.W); this.fh = Math.max(1, fr.height || this.H);
    this.ox = fr.width ? fr.left + fr.width / 2 - (r.left + r.width / 2) : 0;
    this.oy = fr.height ? fr.top + fr.height / 2 - (r.top + r.height / 2) : 0;
    this.renderer.setSize(this.W, this.H, false);
    this.renderer.domElement.style.width = `${this.W}px`; this.renderer.domElement.style.height = `${this.H}px`;
    if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(this.W, this.H); }
    this.camera.aspect = this.W / this.H;
    const portrait = this.fw < this.fh * 0.82, turned = portrait !== this.portrait;
    this.portrait = portrait;
    const minute = this.minute; this.minute = -1; this.setTime(minute);
    if (turned && this.list.length) { this.setData(this.list); return; }
    this.applyView(false, false);
  }

  dispose() {
    this.disposed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    document.removeEventListener("visibilitychange", this.onVisible);
    const el = this.renderer.domElement;
    el.removeEventListener("pointerdown", this.onDown);
    el.removeEventListener("pointermove", this.onMove);
    el.removeEventListener("pointerup", this.onUp);
    el.removeEventListener("pointercancel", this.onCancel);
    el.removeEventListener("pointerleave", this.onLeave);
    el.removeEventListener("wheel", this.onWheel);
    this.clearBuildings();
    this.scene.environment = null;
    this.envTarget?.dispose(); this.envTarget = null;
    this.pmrem.dispose();
    this.bloom?.dispose();
    this.composer?.dispose();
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
