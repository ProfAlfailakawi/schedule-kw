/**
 * ── مشهد نبض القاعات (three.js) ──────────────────────────────────────────────
 *
 * كائنٌ أمريّ يملك المشهد والكاميرا وحلقة الرسم، وتقوده الواجهة بثلاث رسائل:
 * «هذه ألوان القاعات الآن» (setVisuals)، و«انقل هذه الشعب» (fly)، و«أظهر مبنى
 * الجار» (setNeighbour). لا يعرف شيئاً عن الجدول ولا يكتب شيئاً.
 *
 * يُحمَّل كسولاً مع الميزة كلها، ويُفرغ كل ما أنشأه على الـGPU عند الإغلاق.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { FLOOR_H, HALL_D, HALL_H, HALL_W, type PulseLayout } from "../../utils/hallPulse";
import { HallInterior, type InteriorData } from "./pulseInterior";
import { AMBER, CampusWorld, GOLD, STONE, WALL } from "./campusWorld";
import { RIVER_GHOST, clampTagBox, riverLoad, riverSwell, riverWidth, type River, type TagRect } from "../../utils/studentRivers";

export type { InteriorData } from "./pulseInterior";

export interface HallVisual {
  color: number;
  /** ارتفاع «منسوب» الطلبة داخل القاعة: 0 فارغة، 1 ملأى، وفوق 1 تفيض. */
  level: number;
  occupied: boolean;
  pulse?: boolean;
  dim?: boolean;
  /** إطارٌ أخضر يتنفّس: قاعةٌ فارغة تصلح (أين أضع شعبة؟ / قاعات الجار). */
  glow?: boolean;
  /** قاعةٌ في معاينة النقل. */
  ghost?: boolean;
  /** طبقة التسجيل: لونٌ هادئ يتنفّس في الإطار والوهج (ثابتٌ مع تقليل الحركة) — فيها فرقٌ مع ملف التسجيل. */
  mark?: number;
  /** شارةٌ بجانب اللافتة: عدد الفروق. */
  badge?: string;
  /** «آلة الزمن» (FR-SCH-102): قاعةٌ لم يستعملها القسم في الفصل المعروض — تذوي حتى تكاد تختفي، وتعود حين يُستعمل. */
  absent?: boolean;
  /** «أين تكرر الضغط»: عدد الفصول التي ضاقت فيها القاعة (2 فأكثر) — ندوبٌ بجانب لافتتها تبقى طوال الرحلة. */
  scar?: number;
  label: string;
  showLabel?: boolean;
}

export interface FlightPair { from: string; to: string; color: number; delay?: number }

/** علامة مسار التنقّل: عند محطةٍ (hop = null) أو بين محطتين بنسبةٍ من الطريق. */
export interface PathMarker { stop: number; hop: number | null; progress: number }

interface RoomRig {
  key: string;
  group: THREE.Group;
  shell: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  fill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  edges: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  tag: HTMLDivElement;
  target: HallVisual;
  level: number;
  color: THREE.Color;
  base: THREE.Vector3;
  flashAt: number;
  /** نافذةٌ أمامية تضيء حين تُشغل القاعة. */
  win: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** وهجٌ رخيص (sprite إضافي) فوق المضغوطة والمختارة، بدل معالجةٍ لاحقة ثقيلة. */
  halo: THREE.Sprite;
  building: string;
  floorIndex: number;
  /** الطوابق المنفرجة: ارتفاعٌ إضافي وشفافية للطوابق فوق الطابق المختار. */
  liftY: number;
  liftWant: number;
  fadeK: number;
  fadeWant: number;
  /** حضور القاعة في الفصل المعروض (آلة الزمن): 1 حاضرة، وتذوي إلى ظلٍّ حين لم تُستعمل. */
  presK: number;
  /** شفافية النافذة والوهج بعد التخفيف (تُحفظ هنا لا في المادة: المادة تُرسم بحالتين عند «قبل وبعد»). */
  winO: number;
  haloO: number;
  /** «قبل وبعد»: حالة القاعة على الجانب الآخر من الفاصل، بتخفيفها الخاص. */
  alt: HallVisual | null;
  altLevel: number;
  altColor: THREE.Color;
  altWinO: number;
  altHaloO: number;
}

interface SlabRig {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; building: string; floorIndex: number; baseY: number; liftY: number; fadeK: number;
  /** «ضمّ المساء»: 1 طابقٌ يبقى مضاءً، و-1 طابقٌ ينطفئ، و0 كما هو؛ وmoodK تخفيفه. */
  mood: number; moodK: number;
  /** جسد الطابق الزجاجيّ وحزامه الذهبيّ (وسطح المبنى على أعلاه): يشفّ مع البلاطة. */
  extras: Array<{ m: THREE.Material & { opacity: number }; base: number }>;
}
/** «ضمّ المساء»: الطابق الذي يبقى مضاءً يتوهّج، والذي ينطفئ يعتم. المفتاح «المبنى|ترتيب الطابق». */
export type FloorMood = Map<string, "off" | "keep">;

/** نسبة ما تملؤه المباني من اللوحة عند الإطار الآلي. */
const FRAME_FILL = 0.74;

const GLASS = new THREE.Color(0x9fd2c8);
const BRASS = new THREE.Color(0xe2bd76);
const CALM = new THREE.Color(0x4fd3a1);
/* حوافّ القاعات ذهبٌ هادئ بلغة مستكشف المباني (كانت خطوطاً خضراء باهتة تضيع في الليل). */
const EDGE = new THREE.Color(0xd9ab58);
const WINDOW_WARM = new THREE.Color(0xffe2a8);
/** ختم الاعتماد (FR-DSH-037): ذهب النوافذ حين تضيء القاعات كلها معاً. */
const SEAL_GOLD = new THREE.Color(0xffd36e);
const PATH_GLOW = new THREE.Color(0x7fe0ff);
/** حركة الطلبة (FR-SCH-103): من الهادئ (نعناعي) إلى المزدحم (مرجاني) مروراً بالكهرماني؛ والأساتذة خيطٌ نحاسي. */
const RIVER_CALM = new THREE.Color(0x6ff0d0), RIVER_BUSY = new THREE.Color(0xffc861), RIVER_CROWD = new THREE.Color(0xff6f61);
const RIVER_TEACHER = new THREE.Color(0xe2bd76);
function riverColor(load: number, out: THREE.Color) {
  return load < 0.5 ? out.copy(RIVER_CALM).lerp(RIVER_BUSY, load / 0.5) : out.copy(RIVER_BUSY).lerp(RIVER_CROWD, (load - 0.5) / 0.5);
}
/* النهر أنبوبٌ يضيق ويتّسع في المظلّل (لا يُعاد بناؤه مع الساعة)، وضوءٌ يجري على طوله نحو المصبّ،
   وحافّته أخفّ من قلبه فيبدو سائلاً متوهّجاً لا أنبوباً صلباً. */
const RIVER_VERT = `
uniform float uShrink;
varying vec2 vUv; varying vec3 vN; varying vec3 vView;
void main() {
  vUv = uv;
  vec3 p = position - normal * uShrink;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const RIVER_FRAG = `
uniform vec3 uColor; uniform float uOpacity; uniform float uTime; uniform float uLen; uniform float uSoft;
varying vec2 vUv; varying vec3 vN; varying vec3 vView;
void main() {
  float facing = abs(dot(normalize(vN), normalize(vView)));
  float core = mix(pow(facing, 1.6), pow(facing, 0.6) * 0.5, uSoft);
  float s = fract(vUv.x * uLen * 0.45 - uTime);
  float stripe = smoothstep(0.0, 0.18, s) * (1.0 - smoothstep(0.18, 0.62, s));
  float ends = smoothstep(0.0, 0.07, vUv.x) * (1.0 - smoothstep(0.93, 1.0, vUv.x));
  vec3 c = uColor * (0.6 + 0.8 * core) + vec3(1.0) * stripe * core * 0.55 * (1.0 - uSoft);
  float a = uOpacity * ends * (core * (0.75 + 0.5 * stripe));
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;
/** «ماذا لو، باللمس»: ألوان القاعات للشعبة المحمولة — بألوان الملاءمة نفسها (مناسبة، ممتلئة، مضغوطة). */
export const DROP_GREEN = 0x4fd3a1, DROP_AMBER = 0xf0b24a, DROP_RED = 0xf0674f;
const SLAB = new THREE.Color(STONE), SLAB_KEEP = new THREE.Color(0x2f7f6a), SLAB_OFF = new THREE.Color(0x050c0b);

function paneTexture() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(1, "rgba(235,235,235,0.92)");
  g.fillStyle = grad; g.fillRect(0, 0, 256, 128);
  /* انعكاسٌ مائل خافت، وقائمان داكنان، وإطارٌ رفيع. */
  g.fillStyle = "rgba(255,255,255,0.35)";
  g.beginPath(); g.moveTo(40, 0); g.lineTo(90, 0); g.lineTo(50, 128); g.lineTo(0, 128); g.fill();
  g.fillStyle = "rgba(10,24,22,0.85)";
  for (const x of [84, 170]) g.fillRect(x, 0, 4, 128);
  g.strokeStyle = "rgba(10,24,22,0.9)"; g.lineWidth = 6; g.strokeRect(3, 3, 250, 122);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,0.9)");
  r.addColorStop(0.25, "rgba(255,255,255,0.45)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class PulseScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 600);
  private rooms = new Map<string, RoomRig>();
  private nbRooms = new Map<string, RoomRig>();
  private nbGroup = new THREE.Group();
  private nbAlpha = 0;
  private nbWanted = 0;
  private nbLayout: PulseLayout | null = null;
  private buildingTags: Array<{ el: HTMLDivElement; pos: THREE.Vector3 }> = [];
  private nbBuildingTags: Array<{ el: HTMLDivElement; pos: THREE.Vector3 }> = [];
  private disposables: Array<{ dispose: () => void }> = [];
  private shellGeo: THREE.BufferGeometry;
  private fillGeo: THREE.BufferGeometry;
  private edgeGeo: THREE.BufferGeometry;
  private ghostGeo: THREE.BufferGeometry;
  private winGeo: THREE.BufferGeometry;
  private flights: Array<{ curve: THREE.QuadraticBezierCurve3; line: THREE.Line; mesh: THREE.Mesh; start: number; end: number; color: THREE.Color; to: string }> = [];
  private hold = new Map<string, number>();
  private raf = 0;
  private last = performance.now();
  private az = 0.38; private pol = 1.3; private radius = 40;
  private azT = 0.38; private polT = 1.3; private radiusT = 40;
  private target = new THREE.Vector3(); private targetT = new THREE.Vector3();
  private fitRadius = 40; private home = new THREE.Vector3();
  private drag: { x: number; y: number; moved: number; id: number } | null = null;
  private pinch: { d: number; r: number } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private hovered: string | null = null;
  private selected: string | null = null;
  private W = 1; private H = 1;
  private ro: ResizeObserver | null = null;
  private io: IntersectionObserver | null = null;
  private visible = true;
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private v3 = new THREE.Vector3();
  private tmp = new THREE.Color();
  /** لون طبقة التسجيل للقاعة التي تُرسم الآن (لا يُنشأ لونٌ في كل إطار). */
  private markColor = new THREE.Color();
  private disposed = false;
  private sized = false;
  private slabs: SlabRig[] = [];
  /** عالم المستكشف نفسه: السماء والساحة والضوء والتوهّج (campusWorld). */
  private world!: CampusWorld;
  private pools: Array<THREE.MeshBasicMaterial> = [];
  readonly lowPower: boolean;
  private glowTex!: THREE.CanvasTexture;
  /** زجاج النافذة بقوائمه كنوافذ المستكشف: أبيض يلوّنه لون حالة القاعة. */
  private paneTex!: THREE.CanvasTexture;
  private sunT = 0.3;
  private sunWant = 0.3;
  private explodeOf: { building: string; floor: number } | null = null;
  private pathGroup = new THREE.Group();
  /* ── حركة الطلبة ── */
  private riverGroup = new THREE.Group();
  private rivers: Array<{
    river: River; curve: THREE.QuadraticBezierCurve3; radius: number;
    core: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>; glow: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial> | null;
    points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> | null; phases: Float32Array; speed: number;
    feet: THREE.Sprite[]; swell: number; dim: number;
  }> = [];
  private riverMinute = 0;
  private riverTag: HTMLDivElement | null = null;
  private riverFocus: { id: string; text: string; live: boolean } | null = null;
  private riverAvoid: TagRect[] = [];
  private riverAvoidAt = -1e9;
  private riverTagSize = { w: 0, h: 0 };
  private pathCurves: Array<THREE.Curve<THREE.Vector3> | null> = [];
  private pathStops: Array<THREE.Vector3 | null> = [];
  private pathMarker: THREE.Mesh | null = null;
  private pathHalo: THREE.Sprite | null = null;
  private pathMats: THREE.Material[] = [];
  private pathGeos: THREE.BufferGeometry[] = [];
  private markerState: PathMarker | null = null;
  private markerPos = new THREE.Vector3();
  private markerHas = false;
  private lastInput = 0;
  private homePol = 1.3;
  /** الشاشة الطويلة (الهاتف): الكاميرا أعلى قليلاً والمباني في عمود. */
  private narrowView = false;
  private worldScale = 1;
  /** «قبل وبعد»: موضع الفاصل 0–1 من يسار اللوحة؛ يساره «بعد» ويمينه «قبل». null = لا فاصل. */
  private split: number | null = null;
  /** «ضمّ المساء»: لافتة «يبقى مضاءً» على كل طابقٍ يبقى، ومزاج الطوابق مفعّل أم لا. */
  private floorTags = new Map<string, { el: HTMLDivElement; pos: THREE.Vector3 }>();
  private moodOn = false;
  /** «وضع العرض»: المستطيل الحرّ من اللوحة (بالبكسل) الذي يُؤطَّر فيه المشهد؛ null = اللوحة كلها. */
  private frameT: FrameRect | null = null;
  private frameNow: FrameRect | null = null;
  /** «اليوم يمرّ أمامك»: الكاميرا تدور ببطء مع الشمس ما لم يمسك القارئ المشهد. */
  private cineOn = false;
  private cineFree = false;
  private spot = false;
  private lastTap: { key: string; t: number; x: number; y: number } | null = null;
  /** «القاعة من الداخل». */
  private interior: HallInterior | null = null;
  private mode: "campus" | "entering" | "inside" | "leaving" = "campus";
  private modeAt = -1e9;
  private pendingInterior: InteriorData | null = null;
  private savedView: { az: number; pol: number; radius: number; target: THREE.Vector3 } | null = null;
  private veil: HTMLDivElement;
  /* مظلّلات القاعة من الداخل تُبنى مرةً قبل الدخول (compileAsync)، فلا يقف المشهد فارغاً ثواني
     على الجهاز المثقل. «warm» قاعةٌ لا تُرسم تُبقي المظلّلات المبنيّة حيّةً في ذاكرة الراسم. */
  private warm: HallInterior | null = null;
  private warmState: "none" | "pending" | "ready" = "none";
  /* «ماذا لو، باللمس»: ضغطةٌ تنتظر أن تطول، وشعبةٌ محمولة، وألوان القاعات لها، والشبح وقوسه. */
  private press: { key: string; id: number; moved: number; timer: number; x: number; y: number } | null = null;
  private carry: { key: string; id: number; over: string | null; x: number; y: number } | null = null;
  private dropTones: Map<string, number> | null = null;
  private ghost: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;
  private ghostHalo: THREE.Sprite | null = null;
  private arc: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial> | null = null;
  private ghostPos = new THREE.Vector3();
  private ghostWant = new THREE.Vector3();
  private ghostColor = new THREE.Color(0xe2bd76);
  private ghostFrom = new THREE.Vector3();
  private ghostBack: { key: string; t0: number } | null = null;
  private shakes = new Map<string, number>();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private interiorReady = false;

  constructor(private opts: {
    canvas: HTMLCanvasElement;
    host: HTMLElement;
    labels: HTMLElement;
    layout: PulseLayout;
    reduced: boolean;
    /** الهاتف: المباني في عمود، والكاميرا من أعلى ليظهر كل مبنى. */
    topDown?: boolean;
    /** حركةٌ محيطة هادئة (دورانٌ بطيء جداً) على الشاشات الواسعة، لا مع تقليل الحركة. */
    ambient?: boolean;
    onPick: (key: string | null, neighbour: boolean) => void;
    onHover?: (key: string | null) => void;
    /** ضغطتان على قاعة: ادخلها. */
    onEnter?: (key: string) => void;
    /** ضغطتان داخل القاعة: اخرج. */
    onLeave?: () => void;
    /**
     * «ماذا لو، باللمس»: هل تُلتقط شعبة هذه القاعة بضغطةٍ مطوّلة؟ (رئيس اللجنة وحده، والقاعة مشغولة
     * في لحظة الساعة). بلا هذا الاستدعاء لا سحب أبداً: القراءة وحدها كما كانت.
     */
    canDrag?: (key: string) => boolean;
    onDragStart?: (key: string) => void;
    /** القاعة تحت الإصبع أثناء السحب (أو null) وموضعه داخل اللوحة. */
    onDragOver?: (key: string | null, x: number, y: number) => void;
    /** الإفلات: true = قُبلت النقلة (يختفي الشبح)، false = يعود الشبح إلى قاعته بهزّةٍ لطيفة. */
    onDrop?: (key: string | null) => boolean;
    /** انقطع السحب (إصبعٌ ثانٍ أو إلغاء المتصفح): يعود الشبح بلا هزّة. */
    onDragCancel?: () => void;
  }) {
    const nav = navigator as Navigator & { deviceMemory?: number };
    this.lowPower = Boolean(opts.topDown) || (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory || 8) <= 4;
    const renderer = new THREE.WebGLRenderer({ canvas: opts.canvas, antialias: true, alpha: true, powerPreference: this.lowPower ? "low-power" : "high-performance" });
    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.lowPower ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    /* ظلال القاعة من الداخل وحدها؛ المباني بظلّ تماسٍّ ناعم كالمستكشف. */
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.glowTex = glowTexture();
    this.paneTex = paneTexture();
    this.disposables.push(this.glowTex, this.paneTex);
    this.shellGeo = new RoundedBoxGeometry(HALL_W, HALL_H, HALL_D, 3, 0.16);
    this.fillGeo = new RoundedBoxGeometry(HALL_W * 0.86, 1, HALL_D * 0.86, 2, 0.1);
    this.fillGeo.translate(0, 0.5, 0);
    this.edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(HALL_W * 0.985, HALL_H * 0.985, HALL_D * 0.985));
    this.ghostGeo = new RoundedBoxGeometry(HALL_W * 0.78, HALL_H * 0.72, HALL_D * 0.78, 2, 0.12);
    this.winGeo = new THREE.PlaneGeometry(HALL_W * 0.84, HALL_H * 0.66);
    this.disposables.push(this.shellGeo, this.fillGeo, this.edgeGeo, this.ghostGeo, this.winGeo);

    /* ستارٌ يعتم لحظة العبور إلى داخل القاعة والخروج منها. */
    this.veil = document.createElement("div");
    this.veil.className = "hp-veil";
    this.veil.setAttribute("aria-hidden", "true");
    const wait = document.createElement("span");
    wait.className = "hp-veil-wait";
    wait.textContent = "يُجهَّز المشهد…";
    this.veil.appendChild(wait);
    opts.host.appendChild(this.veil);
    this.build(opts.layout);
    this.scene.add(this.nbGroup, this.pathGroup, this.riverGroup);

    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(opts.host);
    this.io = new IntersectionObserver(entries => { this.visible = entries.some(e => e.isIntersecting); if (this.visible) this.kick(); });
    this.io.observe(opts.host);
    document.addEventListener("visibilitychange", this.onVisibility);

    const c = opts.canvas;
    c.addEventListener("pointerdown", this.onDown);
    c.addEventListener("pointermove", this.onMove);
    c.addEventListener("pointerup", this.onUp);
    c.addEventListener("pointercancel", this.onCancel);
    c.addEventListener("pointerleave", this.onLeave);
    c.addEventListener("wheel", this.onWheel, { passive: false });
    c.addEventListener("dblclick", this.onDouble);
    this.kick();
  }

  /* ── البناء ─────────────────────────────────────────────────────────────── */
  private build(layout: PulseLayout) {
    /* العالم نفسه الذي في مستكشف المباني، بمقياس هذا المجسّم: سماءٌ تتبع الساعة، وساحةٌ مصقولة، ومدينةٌ بعيدة. */
    const scale = THREE.MathUtils.clamp(Math.max(layout.width, layout.depth) / 15, 2.4, 9);
    this.worldScale = scale;
    this.camera.far = Math.max(600, 230 * scale); this.camera.updateProjectionMatrix();
    this.world = new CampusWorld(this.scene, this.renderer, this.camera, { center: new THREE.Vector3(layout.cx, -0.16, layout.cz), scale, lowPower: this.lowPower, azimuth: 0.38, fov: this.camera.fov, mirror: 0.2 });
    this.world.setTime(10 * 60);
    this.buildBlock(layout, this.scene, this.rooms, this.buildingTags, false);
    /* الهدف في منتصف حجم المباني: فيقع الإطار الآلي عليها لا على الأرض أمامها. */
    this.home.set(layout.cx, layout.height * 0.4, layout.cz);
    this.target.copy(this.home); this.targetT.copy(this.home);
  }

  /** مبنى بلغة المستكشف: قاعدةٌ حجرية وظلّ تماسّ وبركة ضوءٍ دافئ، وطوابق زجاجٍ أخضر داكن بحزامٍ ذهبيّ، وسطحٌ بإفريزٍ ذهبيّ. */
  private dressBuilding(b: PulseLayout["buildings"][number], parent: THREE.Object3D) {
    const own = <T extends { dispose: () => void }>(t: T): T => { this.disposables.push(t); return t; };
    const plinthMat = own(new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.55, metalness: 0.3 }));
    const plinth = new THREE.Mesh(own(new RoundedBoxGeometry(b.w + 0.9, 0.12, b.d + 0.9, 2, 0.04)), plinthMat);
    plinth.position.set(b.cx, -0.16 + 0.06, b.cz); parent.add(plinth);
    const shadowMat = own(new THREE.MeshBasicMaterial({ map: this.world.shadowTex, transparent: true, depthWrite: false, opacity: 0.85 }));
    const shadow = new THREE.Mesh(own(new THREE.PlaneGeometry(b.w + 6, b.d + 6)), shadowMat);
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(b.cx, -0.15, b.cz); shadow.renderOrder = 1; parent.add(shadow);
    const poolMat = own(new THREE.MeshBasicMaterial({ map: this.world.glowTex, color: AMBER, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.2 }));
    const pool = new THREE.Mesh(own(new THREE.PlaneGeometry(b.w * 1.4, 5)), poolMat);
    pool.rotation.x = -Math.PI / 2; pool.position.set(b.cx, -0.145, b.cz + b.d / 2 + 2.4); pool.renderOrder = 2; parent.add(pool);
    this.pools.push(poolMat);
  }

  private buildBlock(layout: PulseLayout, parent: THREE.Object3D, into: Map<string, RoomRig>, tags: Array<{ el: HTMLDivElement; pos: THREE.Vector3 }>, neighbour: boolean) {
    const slabMat = new THREE.MeshStandardMaterial({ color: neighbour ? 0x24473f : 0x17332c, roughness: 0.34, metalness: 0.5, emissive: 0xb0843a, emissiveIntensity: 0.05, transparent: neighbour, opacity: neighbour ? 0 : 1 });
    this.disposables.push(slabMat);
    for (const b of layout.buildings) {
      const slabGeo = new RoundedBoxGeometry(b.w + 0.5, 0.16, b.d + 0.5, 2, 0.07);
      this.disposables.push(slabGeo);
      if (!neighbour) this.dressBuilding(b, parent);
      /* جسد الطابق: زجاجٌ أخضر داكن يعكس السماء ويشفّ عن ضوء القاعات، وحزامٌ ذهبيّ عند سقفه — كأدوار المستكشف. */
      const bodyH = FLOOR_H - 0.2, bodyGeo = neighbour ? null : new RoundedBoxGeometry(b.w + 0.3, bodyH, b.d + 0.3, 3, 0.1);
      const lipGeo = neighbour ? null : new RoundedBoxGeometry(b.w + 0.42, 0.08, b.d + 0.42, 2, 0.03);
      if (bodyGeo && lipGeo) this.disposables.push(bodyGeo, lipGeo);
      for (let f = 0; f < b.floors; f++) {
        const mat = neighbour ? slabMat : slabMat.clone();
        if (!neighbour) { mat.transparent = true; mat.color.setHex(STONE); mat.roughness = 0.6; mat.metalness = 0.2; this.disposables.push(mat); }
        const slab = new THREE.Mesh(slabGeo, mat);
        slab.position.set(b.cx, f * FLOOR_H - 0.06, b.cz);
        parent.add(slab);
        if (!neighbour && bodyGeo && lipGeo) {
          const extras: SlabRig["extras"] = [];
          const bodyMat = new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.42, metalness: 0.58, transparent: true, opacity: 0.66, depthWrite: false, emissive: 0x071512, emissiveIntensity: 0.6 });
          const body = new THREE.Mesh(bodyGeo, bodyMat); body.position.y = 0.08 + bodyH / 2; body.renderOrder = 3; slab.add(body);
          const lipMat = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.85, roughness: 0.3, emissive: 0xb0843a, emissiveIntensity: 0.3, transparent: true });
          const lip = new THREE.Mesh(lipGeo, lipMat); lip.position.y = 0.08 + bodyH; slab.add(lip);
          this.disposables.push(bodyMat, lipMat);
          extras.push({ m: bodyMat, base: 0.66 }, { m: lipMat, base: 1 });
          if (f === b.floors - 1) {
            /* السطح: بلاطةٌ داكنة بإفريزٍ ذهبيّ وغرفة درجٍ صغيرة — كحافّة أفق المستكشف. */
            const roofMat = new THREE.MeshStandardMaterial({ color: 0x17332c, roughness: 0.34, metalness: 0.5, transparent: true });
            const roof = new THREE.Mesh(new RoundedBoxGeometry(b.w + 0.5, 0.16, b.d + 0.5, 2, 0.05), roofMat); roof.position.y = FLOOR_H; slab.add(roof);
            const cornice = new THREE.Mesh(new RoundedBoxGeometry(b.w + 0.7, 0.1, b.d + 0.7, 2, 0.04), lipMat); cornice.position.y = FLOOR_H - 0.04; slab.add(cornice);
            const capMat = new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.4, metalness: 0.4, transparent: true });
            const capW = Math.min(2.4, b.w * 0.28);
            const cap = new THREE.Mesh(new RoundedBoxGeometry(capW, 0.7, 1.4, 2, 0.08), capMat); cap.position.set(-b.w * 0.22, FLOOR_H + 0.43, -b.d * 0.14); slab.add(cap);
            const capTrim = new THREE.Mesh(new RoundedBoxGeometry(capW + 0.1, 0.05, 1.5, 2, 0.02), lipMat); capTrim.position.set(-b.w * 0.22, FLOOR_H + 0.8, -b.d * 0.14); slab.add(capTrim);
            this.disposables.push(roofMat, capMat, roof.geometry, cornice.geometry, cap.geometry, capTrim.geometry);
            extras.push({ m: roofMat, base: 1 }, { m: capMat, base: 1 });
          }
          this.slabs.push({ mesh: slab, building: b.code, floorIndex: f, baseY: slab.position.y, liftY: 0, fadeK: 1, mood: 0, moodK: 0, extras });
        }
      }
      const el = document.createElement("div");
      el.className = `hp-tag hp-tag-building${neighbour ? " is-neighbour" : ""}`;
      el.textContent = b.label;
      this.opts.labels.appendChild(el);
      /* اسم المبنى على عتبته الأمامية فوق الأرض، لا فوق سطحه حيث يغطّي مبنى خلفه. */
      tags.push({ el, pos: new THREE.Vector3(b.cx, -0.1, b.cz + b.d / 2 + 0.75) });
    }
    for (const spot of layout.spots.values()) {
      const group = new THREE.Group();
      group.position.set(spot.x, spot.y, spot.z);
      const shell = new THREE.Mesh(this.shellGeo, new THREE.MeshPhysicalMaterial({
        color: GLASS, roughness: 0.32, metalness: 0, transmission: 0, transparent: true, opacity: neighbour ? 0 : 0.16,
        clearcoat: 0.6, clearcoatRoughness: 0.4, depthWrite: false,
      }));
      const fill = new THREE.Mesh(this.fillGeo, new THREE.MeshStandardMaterial({ color: CALM, roughness: 0.45, metalness: 0.05, emissive: CALM, emissiveIntensity: 0.25, transparent: true, opacity: 0 }));
      fill.position.y = -HALL_H * 0.43;
      fill.scale.y = 0.001;
      const edges = new THREE.LineSegments(this.edgeGeo, new THREE.LineBasicMaterial({ color: EDGE, transparent: true, opacity: neighbour ? 0 : 0.55 }));
      shell.userData.key = spot.key; shell.userData.neighbour = neighbour;
      /* نافذةٌ على الواجهة الأمامية: تضيء دافئةً حين تُشغل القاعة. */
      const win = new THREE.Mesh(this.winGeo, new THREE.MeshBasicMaterial({ map: this.paneTex, color: WINDOW_WARM, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      win.renderOrder = 4;
      /* الصفّ الأمامي نافذته على واجهة المبنى نفسها (فوق الزجاج الداكن)، وما خلفه من داخل الطابق. */
      const bld = layout.buildings.find(x => x.code === spot.building);
      const face = bld ? bld.cz + bld.d / 2 + 0.165 - spot.z : HALL_D / 2;
      win.position.set(0, HALL_H * 0.02, face < HALL_D / 2 + 1 ? face : HALL_D / 2 + 0.012);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xf0674f, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.scale.set(HALL_W * 2.2, HALL_W * 2.2, 1);
      halo.position.set(0, HALL_H * 0.2, 0);
      group.add(fill, shell, edges, win, halo);
      parent.add(group);
      const tag = document.createElement("div");
      tag.className = `hp-tag${neighbour ? " is-neighbour" : ""}`;
      tag.hidden = true;
      this.opts.labels.appendChild(tag);
      into.set(spot.key, {
        key: spot.key, group, shell, fill, edges, tag, win, halo,
        target: { color: 0xcfe9df, level: 0, occupied: false, label: "" },
        level: 0, color: new THREE.Color(GLASS), base: group.position.clone(), flashAt: 0,
        building: spot.building, floorIndex: spot.floorIndex, liftY: 0, liftWant: 0, fadeK: 1, fadeWant: 1, presK: 1,
        winO: 0, haloO: 0, alt: null, altLevel: 0, altColor: new THREE.Color(GLASS), altWinO: 0, altHaloO: 0,
      });
    }
  }

  /* ── الحالة ────────────────────────────────────────────────────────────── */
  setVisuals(visuals: Map<string, HallVisual>, selected: string | null) {
    for (const [key, rig] of this.rooms) {
      const v = visuals.get(key);
      if (v) rig.target = v;
    }
    if (selected !== this.selected) this.selected = selected;
    this.kick();
  }

  /**
   * «قبل وبعد بسحبة»: حالةٌ ثانية للقاعات تُرسم يمين الفاصل (القاعات كما هي الآن)، والحالة
   * الأساسية يساره (بعد الترتيب) — مشهدٌ واحد يُرسم مرتين بالمقصّ، لا سياق WebGL ثانٍ.
   */
  setCompare(visuals: Map<string, HallVisual> | null, split = 0.5) {
    for (const [key, rig] of this.rooms) {
      const v = visuals ? visuals.get(key) || null : null;
      if (v && !rig.alt) {
        /* أول ظهور: بالحالة كاملةً، لا صعوداً من الفراغ. */
        rig.altLevel = v.occupied ? Math.min(1.12, Math.max(0.08, v.level)) : 0;
        rig.altColor.setHex(v.occupied ? v.color : GLASS.getHex());
        rig.altWinO = v.occupied && !v.dim ? 0.7 : 0;
        rig.altHaloO = 0;
      }
      rig.alt = v;
    }
    this.split = visuals ? THREE.MathUtils.clamp(split, 0, 1) : null;
    this.kick();
  }
  setSplit(split: number) {
    if (this.split == null) return;
    this.split = THREE.MathUtils.clamp(split, 0, 1);
    this.kick();
  }

  /**
   * «ضمّ المساء»: الطوابق التي تنطفئ تعتم، والتي تبقى تتوهّج بلافتة «يبقى مضاءً مساءً».
   * null يعيد الطوابق كما هي. (جانب «الآن» من الفاصل يُرسم بطوابقه المعتادة.)
   */
  setFloorMood(mood: FloorMood | null) {
    this.moodOn = Boolean(mood && mood.size);
    for (const sl of this.slabs) {
      const m = mood?.get(`${sl.building}|${sl.floorIndex}`);
      sl.mood = m === "keep" ? 1 : m === "off" ? -1 : 0;
    }
    const wanted = new Set<string>();
    if (mood) for (const [key, m] of mood) if (m === "keep") wanted.add(key);
    for (const [key, t] of this.floorTags) if (!wanted.has(key)) { t.el.remove(); this.floorTags.delete(key); }
    for (const key of wanted) {
      if (this.floorTags.has(key)) continue;
      const [code, idx] = [key.slice(0, key.lastIndexOf("|")), Number(key.slice(key.lastIndexOf("|") + 1))];
      const b = this.opts.layout.buildings.find(x => x.code === code);
      if (!b) continue;
      const el = document.createElement("div");
      el.className = "hp-tag hp-tag-floor";
      el.textContent = "☾ يبقى مضاءً مساءً";
      this.opts.labels.appendChild(el);
      /* على الحافة الأمامية للطابق، تحت قاعاته: لا تغطّي لافتات القاعات. */
      this.floorTags.set(key, { el, pos: new THREE.Vector3(b.cx, idx * FLOOR_H - 0.1, b.cz + b.d / 2 + 1.05) });
    }
    this.kick();
  }

  /**
   * «وضع العرض»: يُؤطَّر المشهد في المستطيل الحرّ من اللوحة (ما لا يغطّيه التعليق الكبير)، فتملؤه المباني
   * كبيرةً متوازنة بدل أن تصغر في ركن. إسقاطٌ خارج المحور (setViewOffset) فيبقى ما حول المستطيل مرسوماً،
   * والإطار الآلي والاقتراب من القاعة يُحسبان عليه. null يعيد اللوحة كلها.
   */
  setFrame(rect: FrameRect | null) {
    const next = rect && rect.w >= 120 && rect.h >= 120 ? { x: rect.x, y: rect.y, w: rect.w, h: rect.h } : null;
    const a = this.frameT, same = a && next ? Math.abs(a.x - next.x) + Math.abs(a.y - next.y) + Math.abs(a.w - next.w) + Math.abs(a.h - next.h) < 2 : a === next;
    if (same) return;
    this.frameT = next;
    if (this.opts.reduced || !this.sized) this.frameNow = next ? { ...next } : null;
    else if (!this.frameNow) this.frameNow = { x: 0, y: 0, w: this.W, h: this.H };
    this.resize();
  }

  private fullFrame(): FrameRect { return { x: 0, y: 0, w: this.W, h: this.H }; }

  /** الإسقاط من الإطار الجاري: صورة الكاميرا بقياس المستطيل، واللوحة نافذةٌ عليها. */
  private project() {
    const f = this.frameNow;
    if (!f) { this.camera.aspect = this.W / this.H; this.camera.clearViewOffset(); }
    else this.camera.setViewOffset(Math.max(1, f.w), Math.max(1, f.h), -f.x, -f.y, this.W, this.H);
    this.camera.updateProjectionMatrix();
  }

  /** دوران العرض: 0 أول اليوم و1 آخره؛ null ينهيه ويعيد المنظر. */
  cinema(progress: number | null) {
    if (progress == null) {
      if (this.cineOn && !this.cineFree && !this.spot) this.azT = this.narrowView ? 0.22 : 0.38;
      this.cineOn = false; this.cineFree = false;
      this.kick();
      return;
    }
    if (!this.cineOn) { this.cineOn = true; this.cineFree = false; }
    if (!this.cineFree && !this.opts.reduced && !this.spot) {
      const sweep = this.narrowView ? 0.26 : 0.52;
      this.azT = sweep - 2 * sweep * THREE.MathUtils.clamp(progress, 0, 1);
    }
    this.kick();
  }

  /** يقترب من قاعةٍ بعينها (أشدّ لحظة)، و null يعيد المنظر الكامل. */
  spotlight(key: string | null, opts: { pull?: number; zoom?: number } = {}) {
    const rig = key ? this.rooms.get(key) : null;
    if (!rig) {
      if (this.spot) { this.spot = false; this.targetT.copy(this.home); this.radiusT = this.fitRadius; this.kick(); }
      return;
    }
    if (this.opts.reduced) return;
    this.spot = true;
    this.targetT.lerpVectors(this.home, rig.group.getWorldPosition(new THREE.Vector3()), opts.pull ?? 0.82);
    this.radiusT = Math.max(this.fitRadius * (opts.zoom ?? 0.58), 16);
    this.kick();
  }

  /* ── القاعة من الداخل ─────────────────────────────────────────────────── */
  get inside() { return this.mode === "inside" || this.mode === "entering"; }

  /** نوافذ القاعة من الداخل تُري سماء الساعة نفسها التي فوق المباني. */
  private withSky(data: InteriorData): InteriorData { return { ...data, sky: this.world.skyColors() }; }

  enter(key: string, raw: InteriorData) {
    const data = this.withSky(raw);
    const rig = this.rooms.get(key);
    if (!rig || this.mode === "entering" || this.mode === "inside") { if (this.interior) this.interior.apply(data); return; }
    this.pendingInterior = data;
    this.veil.style.setProperty("--hp-veil-c", `#${data.color.toString(16).padStart(6, "0")}`);
    if (!this.savedView) this.savedView = { az: this.azT, pol: this.polT, radius: this.radiusT, target: this.targetT.clone() };
    this.drag = null; this.pinch = null;
    /* تقليل الحركة: لا اقتراب؛ الستار قائمٌ من أول لحظة حتى تجهز القاعة ثم تظهر بلا تلاشٍ. */
    if (this.opts.reduced) { this.mode = "entering"; this.modeAt = -1e9; this.kick(); return; }
    this.mode = "entering"; this.modeAt = performance.now();
    this.targetT.copy(rig.group.getWorldPosition(new THREE.Vector3()));
    this.radiusT = Math.max(3.6, this.fitRadius * 0.14);
    this.kick();
  }

  setInterior(raw: InteriorData) {
    const data = this.withSky(raw);
    this.pendingInterior = data;
    this.interior?.apply(data);
    this.kick();
  }

  leave() {
    if (this.mode === "campus" || this.mode === "leaving") return;
    if (this.mode === "entering" || this.opts.reduced) { this.closeInterior(); this.mode = "campus"; this.modeAt = this.opts.reduced ? -1e9 : performance.now(); this.kick(); return; }
    this.mode = "leaving"; this.modeAt = performance.now();
    this.kick();
  }

  /** يجهّز مظلّلات القاعة من الداخل في الخلفية (حين تُختار قاعة)، فيكون الدخول فورياً في الغالب. */
  prepareInterior(data: InteriorData) {
    if (this.warmState !== "none" || this.disposed) return;
    this.warmState = "pending";
    const idle = (fn: () => void) => {
      const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
      if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 900 }); else window.setTimeout(fn, 160);
    };
    idle(() => {
      if (this.disposed || this.warm) return;
      const warm = new HallInterior(data, { labels: this.opts.labels, reduced: this.opts.reduced });
      warm.frameFor(this.W / this.H, true);
      this.warm = warm;
      this.compile(warm).then(() => { if (this.warm === warm) this.warmState = "ready"; });
    });
  }

  /** بناء المظلّلات بلا حجب الخيط الرئيسي حيث يدعم المتصفّح ذلك؛ وأي فشلٍ = نرسم كالمعتاد. */
  private compile(interior: HallInterior): Promise<void> {
    const r = this.renderer as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<unknown> };
    if (!r.compileAsync) return Promise.resolve();
    return r.compileAsync(interior.scene, interior.camera).then(() => undefined, () => undefined);
  }

  private openInterior() {
    this.interior?.dispose();
    const interior = new HallInterior(this.pendingInterior!, { labels: this.opts.labels, reduced: this.opts.reduced });
    this.interior = interior;
    interior.frameFor(this.W / this.H, true);
    this.interiorReady = false;
    /* يُرسم الستار ونصّ الانتظار أولاً، ثم تُبنى المظلّلات (فوراً إن جُهّزت مسبقاً). */
    requestAnimationFrame(() => window.setTimeout(() => {
      if (this.interior !== interior) return;
      this.compile(interior).then(() => { if (this.interior === interior) { this.interiorReady = true; this.kick(); } });
    }, 0));
  }

  private closeInterior() {
    this.interior?.dispose();
    this.interior = null;
    this.interiorReady = false;
    this.veil.classList.remove("is-waiting");
    this.opts.labels.classList.remove("is-inside");
    const v = this.savedView; this.savedView = null;
    if (v) { this.azT = v.az; this.polT = v.pol; this.radiusT = v.radius; this.targetT.copy(v.target); }
  }

  setNeighbour(layout: PulseLayout | null, visuals: Map<string, HallVisual> | null) {
    if (layout && layout !== this.nbLayout) {
      this.clearNeighbour();
      this.nbLayout = layout;
      this.buildBlock(layout, this.nbGroup, this.nbRooms, this.nbBuildingTags, true);
    }
    this.nbWanted = layout ? 1 : 0;
    if (visuals) for (const [key, rig] of this.nbRooms) {
      const v = visuals.get(key);
      if (v) { rig.target = v; if (rig.tag.textContent !== v.label) rig.tag.textContent = v.label; }
    }
    this.kick();
  }

  private clearNeighbour() {
    for (const rig of this.nbRooms.values()) { rig.shell.material.dispose(); rig.fill.material.dispose(); rig.edges.material.dispose(); rig.win.material.dispose(); rig.halo.material.dispose(); rig.tag.remove(); }
    this.nbRooms.clear();
    this.nbBuildingTags.forEach(t => t.el.remove());
    this.nbBuildingTags = [];
    this.nbGroup.clear();
    this.nbLayout = null;
  }

  /** يقترب بلطف من قاعة ويبقيها في الوسط. */
  focus(key: string | null) {
    const rig = key ? this.rooms.get(key) || this.nbRooms.get(key) : null;
    if (!rig) return;
    const p = rig.group.getWorldPosition(new THREE.Vector3());
    /* انحيازٌ لطيف نحو القاعة دون تقريبٍ يُخرج بقية المباني من الإطار. */
    this.targetT.lerpVectors(this.home, p, 0.3);
    this.kick();
  }

  resetView() {
    if (this.interior && this.mode === "inside") { this.interior.reset(); this.kick(); return; }
    this.spot = false;
    this.azT = this.narrowView ? 0.22 : 0.38; this.polT = this.homePol; this.radiusT = this.fitRadius;
    this.targetT.copy(this.home);
    if (this.nbWanted && this.nbLayout) this.includeNeighbour();
    this.kick();
  }

  private includeNeighbour() {
    if (!this.nbLayout) return;
    const minX = Math.min(this.opts.layout.cx - this.opts.layout.width / 2, this.nbLayout.cx - this.nbLayout.width / 2);
    const maxX = Math.max(this.opts.layout.cx + this.opts.layout.width / 2, this.nbLayout.cx + this.nbLayout.width / 2);
    this.targetT.set((minX + maxX) / 2, this.home.y, this.home.z);
    const depth = Math.max(this.opts.layout.depth, this.nbLayout.depth);
    this.radiusT = this.fitExact(minX, maxX, this.home.z - depth / 2, this.home.z + depth / 2, this.opts.layout.height, this.targetT);
  }

  showNeighbourView(on: boolean) {
    if (on) this.includeNeighbour();
    else { this.targetT.copy(this.home); this.radiusT = this.fitRadius; }
    this.kick();
  }

  /** الشمس تتبع ساعة المشهد: زاويتها ولونها وشدّتها، والسماء معها. */
  setTimeOfDay(minute: number, dayStart: number, dayEnd: number) {
    this.sunWant = THREE.MathUtils.clamp((minute - dayStart) / Math.max(1, dayEnd - dayStart), 0, 1);
    if (this.opts.reduced) this.sunT = this.sunWant;
    /* السماء والضوء كما في المستكشف: الساعة نفسها تقود الفجر والنهار والغسق والليل. */
    this.world.setTime(Math.round(minute));
    const night = this.world.night;
    for (const m of this.pools) m.opacity = 0.14 + 0.42 * night;
    this.kick();
  }

  /** الطوابق المنفرجة: ما فوق الطابق المختار من المبنى نفسه يرتفع ويشفّ؛ null يعيدها. */
  explode(building: string | null, floor: number) {
    const next = building == null ? null : { building, floor };
    if (JSON.stringify(next) === JSON.stringify(this.explodeOf)) return;
    this.explodeOf = next;
    for (const rig of this.rooms.values()) {
      const above = next && rig.building === next.building && rig.floorIndex > next.floor;
      rig.liftWant = above ? 1.9 + (rig.floorIndex - next!.floor) * 0.9 : 0;
      rig.fadeWant = above ? 0.12 : 1;
    }
    this.kick();
  }
  get exploded() { return this.explodeOf != null; }

  /** مسار التنقّل: أنبوبٌ متوهّج من قاعة إلى قاعة بترتيب المحاضرات. null يمحوه. */
  setPath(keys: string[] | null) {
    this.clearPath();
    if (!keys || keys.length < 1) { this.kick(); return; }
    const stops = keys.map(key => {
      const rig = this.rooms.get(key);
      if (!rig) return null;
      const p = rig.group.getWorldPosition(new THREE.Vector3());
      p.y += HALL_H * 0.62;
      return p;
    });
    if (!stops.some(Boolean)) { this.kick(); return; }
    this.pathStops = stops;
    /* المسار طبقة إرشادٍ فوق الحرم؛ يبقى مقروءاً حتى حين يمرّ خلف مبنى أو طابق. */
    const core = new THREE.MeshBasicMaterial({ color: PATH_GLOW, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    const glow = new THREE.MeshBasicMaterial({ color: PATH_GLOW, transparent: true, opacity: 0.18, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    this.pathMats.push(core, glow);
    for (let i = 0; i + 1 < stops.length; i++) {
      const a = stops[i], b = stops[i + 1];
      if (!a || !b) { this.pathCurves.push(null); continue; }
      const d = a.distanceTo(b);
      if (d < 0.05) { this.pathCurves.push(null); continue; }
      const mid = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, 1.4 + d * 0.22, 0));
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      this.pathCurves.push(curve);
      const g1 = new THREE.TubeGeometry(curve, 48, 0.07, 8, false);
      const g2 = new THREE.TubeGeometry(curve, 48, 0.22, 8, false);
      this.pathGeos.push(g1, g2);
      const line = new THREE.Mesh(g1, core), halo = new THREE.Mesh(g2, glow);
      line.renderOrder = halo.renderOrder = 12;
      this.pathGroup.add(line, halo);
    }
    /* حلقةٌ عند كل محطة. */
    const ringGeo = new THREE.TorusGeometry(0.55, 0.05, 8, 40);
    ringGeo.rotateX(Math.PI / 2);
    this.pathGeos.push(ringGeo);
    stops.forEach(p => {
      if (!p) return;
      const ring = new THREE.Mesh(ringGeo, core); ring.renderOrder = 12;
      ring.position.copy(p); ring.position.y -= 0.05; this.pathGroup.add(ring);
    });
    const markerGeo = new THREE.SphereGeometry(0.26, 20, 14);
    this.pathGeos.push(markerGeo);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false });
    const haloMat = new THREE.SpriteMaterial({ map: this.glowTex, color: PATH_GLOW, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    this.pathMats.push(markerMat, haloMat);
    this.pathMarker = new THREE.Mesh(markerGeo, markerMat);
    this.pathMarker.renderOrder = 13;
    this.pathHalo = new THREE.Sprite(haloMat);
    this.pathHalo.renderOrder = 13;
    this.pathHalo.scale.set(2.2, 2.2, 1);
    this.pathGroup.add(this.pathMarker, this.pathHalo);
    this.markerHas = false;
    this.kick();
  }

  setMarker(state: PathMarker | null) {
    this.markerState = state;
    this.kick();
  }

  private clearPath() {
    this.pathGroup.clear();
    this.pathGeos.forEach(g => g.dispose());
    this.pathMats.forEach(m => m.dispose());
    this.pathGeos = []; this.pathMats = []; this.pathCurves = []; this.pathStops = [];
    this.pathMarker = null; this.pathHalo = null; this.markerState = null; this.markerHas = false;
  }

  /* ── حركة الطلبة (FR-SCH-103) ───────────────────────────────────────────── */
  /** وسط القاعات المرسومة من قائمة؛ null إن لم تُرسم منها قاعة (قاعة فصلٍ سابق خرجت من السجل). */
  private centroid(keys: readonly string[]): THREE.Vector3 | null {
    const sum = new THREE.Vector3();
    let n = 0;
    for (const key of keys) {
      const rig = this.rooms.get(key);
      if (!rig) continue;
      sum.add(rig.base);
      n += 1;
    }
    return n ? sum.multiplyScalar(1 / n) : null;
  }

  /**
   * الأنهار: لكل نهرٍ قوسٌ متوهّج بين المبنيين (أو منحنىً صغير أمام واجهة المبنى بين طابقين)، سماكته
   * من تقدير المنتقلين ولونه من حمله، وجسيماتٌ تجري نحو المصبّ — إلا مع تقليل الحركة: أنهارٌ ساكنة
   * بلا جسيمات. null يمحوها.
   */
  setRivers(list: readonly River[] | null) {
    this.clearRivers();
    if (!list || !list.length) { this.kick(); return; }
    const narrow = Boolean(this.opts.topDown);
    for (const river of list) {
      const a = this.centroid(river.fromKeys), b = this.centroid(river.toKeys);
      if (!a || !b) continue;
      const floor = river.kind === "floor";
      a.y += HALL_H * (floor ? 0.05 : 0.55); b.y += HALL_H * (floor ? 0.05 : 0.55);
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      if (floor) {
        /* بين طابقين: ينحني أمام الواجهة لا داخل المبنى. */
        a.z += HALL_D * 0.5; b.z += HALL_D * 0.5;
        mid.z += HALL_D * 0.5 + 1.6;
      } else {
        mid.y = Math.max(a.y, b.y) + 1.6 + d * 0.3;
        /* نهران بين المبنيين نفسيهما في اتجاهين متعاكسين: كلٌّ على جانبه فلا ينطبقان. */
        mid.add(new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize().multiplyScalar(Math.min(1.4, 0.35 + d * 0.05)));
      }
      if (a.distanceTo(b) < 0.05) continue;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const teacher = river.who === "teachers";
      const radius = riverWidth(river);
      const color = teacher ? RIVER_TEACHER.clone() : riverColor(riverLoad(river.students), new THREE.Color());
      const len = curve.getLength();
      const mat = (soft: number) => new THREE.ShaderMaterial({
        vertexShader: RIVER_VERT, fragmentShader: RIVER_FRAG, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: color.clone() }, uOpacity: { value: 0 }, uTime: { value: 0 }, uLen: { value: len }, uShrink: { value: 0 }, uSoft: { value: soft } },
      });
      const segs = Math.max(32, Math.min(96, Math.round(len * 3)));
      const core = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 10, false), mat(0));
      core.renderOrder = 9;
      let glow: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial> | null = null;
      if (!teacher) {
        glow = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius * 2.6 + 0.12, 10, false), mat(1));
        glow.renderOrder = 8;
        this.riverGroup.add(glow);
      }
      this.riverGroup.add(core);
      /* الجسيمات: نقاط ضوءٍ تجري نحو المصبّ، عددها من التقدير (لا أعيان فيها). لا جسيمات مع تقليل الحركة. */
      let points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> | null = null;
      let phases = new Float32Array(0);
      if (!this.opts.reduced && !teacher && river.students > 0) {
        const count = Math.max(6, Math.min(narrow ? 18 : 42, Math.round(river.students / (narrow ? 8 : 4))));
        phases = new Float32Array(count);
        for (let i = 0; i < count; i++) phases[i] = (i + Math.random() * 0.8) / count;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
        points = new THREE.Points(geo, new THREE.PointsMaterial({
          map: this.glowTex, color: color.clone().lerp(new THREE.Color(0xffffff), 0.45), size: Math.max(0.32, radius * 2.4),
          transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
        }));
        points.renderOrder = 10;
        points.frustumCulled = false;
        this.riverGroup.add(points);
      }
      /* نبعٌ ومصبّ: توهّجٌ صغير عند طرفي النهر. */
      const feet = teacher ? [] : [a, b].map(p => {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: color.clone(), transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
        sp.renderOrder = 7;
        sp.position.copy(p);
        const k = (floor ? 1.2 : 2) + radius * 5;
        sp.scale.set(k, k, 1);
        this.riverGroup.add(sp);
        return sp;
      });
      this.rivers.push({ river, curve, radius, core, glow, points, phases, speed: 0.06 + 2.4 / Math.max(6, len), feet, swell: -1, dim: floor ? 0.6 : teacher ? 0.75 : 1 });
    }
    if (!this.riverTag) {
      const el = document.createElement("div");
      el.className = "hp-tag hp-river-tag";
      el.hidden = true;
      this.opts.labels.appendChild(el);
      this.riverTag = el;
    }
    this.kick();
  }

  /** ساعة المشهد للأنهار: تنتفخ عند التبدّل وتخبو بينه. */
  setRiverClock(minute: number) {
    if (minute === this.riverMinute) return;
    this.riverMinute = minute;
    if (this.rivers.length) this.kick();
  }

  /** لافتة أزحم معبر فوق قمة قوسه: «نحو N طالباً · مبنى 1 ← مبنى 3 · 10:50». */
  setRiverFocus(focus: { id: string; text: string; live: boolean } | null) {
    this.riverFocus = focus;
    if (this.riverTag && focus) {
      if (this.riverTag.dataset.k !== focus.text) {
        this.riverTag.dataset.k = focus.text;
        this.riverAvoidAt = -1e9;
        this.riverTag.textContent = focus.text;
        /* السماكة تقدير: يقولها الوسم على اللافتة نفسها. */
        const est = document.createElement("em");
        est.textContent = "تقدير";
        this.riverTag.appendChild(est);
      }
      this.riverTag.classList.toggle("is-live", focus.live);
    }
    this.kick();
  }

  private clearRivers() {
    for (const r of this.rivers) {
      r.core.geometry.dispose(); r.core.material.dispose();
      if (r.glow) { r.glow.geometry.dispose(); r.glow.material.dispose(); }
      if (r.points) { r.points.geometry.dispose(); r.points.material.dispose(); }
      r.feet.forEach(f => f.material.dispose());
    }
    this.riverGroup.clear();
    this.rivers = [];
    if (this.riverTag) this.riverTag.hidden = true;
  }

  /** إطار الأنهار: يعيد true ما دام فيها ما يتحرّك. */
  private tickRivers(dt: number, now: number): boolean {
    if (!this.rivers.length) return false;
    const reduced = this.opts.reduced;
    const k = reduced ? 1 : 1 - Math.exp(-dt * 5);
    const t = now / 1000;
    let moving = false;
    for (const r of this.rivers) {
      const want = riverSwell(r.river, this.riverMinute);
      if (r.swell < 0) r.swell = want;
      r.swell += (want - r.swell) * k;
      if (Math.abs(want - r.swell) > 0.002) moving = true;
      const e = r.swell;
      const level = RIVER_GHOST + (1 - RIVER_GHOST) * e;
      /* ينتفخ: الأنبوب يضيق إلى ثلثه بين التبدّلات ويبلغ عرضه كاملاً عنده. */
      const core = r.core.material.uniforms;
      core.uShrink.value = r.radius * 0.66 * (1 - e);
      core.uOpacity.value = level * r.dim * (r.river.who === "teachers" ? 0.8 : 0.95);
      const flow = reduced ? 0.35 : t * r.speed * 2.2;
      core.uTime.value = flow;
      if (r.glow) {
        const g = r.glow.material.uniforms;
        g.uShrink.value = (r.radius * 2.6 + 0.12) * 0.7 * (1 - e);
        g.uOpacity.value = (0.05 + 0.32 * e) * r.dim;
        g.uTime.value = flow;
      }
      r.feet.forEach(f => { f.material.opacity = (reduced ? 0.55 : 0.45 + 0.15 * Math.sin(now / 260)) * e * r.dim; });
      if (r.points) {
        r.points.material.opacity = Math.min(1, e * 1.15) * r.dim;
        r.points.visible = e > 0.02;
        if (r.points.visible) {
          const pos = r.points.geometry.getAttribute("position") as THREE.BufferAttribute;
          /* تمايلٌ خفيف حول قلب النهر: جمعٌ يمشي لا خطٌّ واحد. */
          const wob = r.radius * 0.9 * e;
          for (let i = 0; i < r.phases.length; i++) {
            const p = r.curve.getPoint((r.phases[i] + t * r.speed) % 1);
            pos.setXYZ(i, p.x + Math.sin(i * 12.9898 + t * 1.3) * wob, p.y + Math.cos(i * 4.1414 + t * 1.7) * wob * 0.6, p.z + Math.sin(i * 7.233 + t) * wob);
          }
          pos.needsUpdate = true;
          moving = true;
        }
      }
      /* الضوء الجاري على المجرى يتحرّك ما دام النهر مرئياً — ولو أثراً خافتاً بلا نقاط والساعة واقفة؛
         ومع تقليل الحركة الضوء ثابت فتنام الحلقة. */
      if (!reduced && core.uOpacity.value > 0.004) moving = true;
    }
    return moving;
  }

  fly(pairs: FlightPair[]) {
    if (this.opts.reduced || !pairs.length) return;
    const t0 = performance.now();
    pairs.forEach((p, k) => {
      const a = this.rooms.get(p.from), b = this.rooms.get(p.to) || this.nbRooms.get(p.to);
      if (!a || !b) return;
      const from = a.group.getWorldPosition(new THREE.Vector3());
      const to = b.group.getWorldPosition(new THREE.Vector3());
      const dist = from.distanceTo(to);
      const mid = from.clone().add(to).multiplyScalar(0.5).add(new THREE.Vector3(0, 2.4 + dist * 0.16, 1.2));
      const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(56)),
        new THREE.LineBasicMaterial({ color: BRASS, transparent: true, opacity: 0, depthWrite: false }));
      const mesh = new THREE.Mesh(this.ghostGeo, new THREE.MeshStandardMaterial({ color: BRASS, emissive: BRASS, emissiveIntensity: 0.8, transparent: true, opacity: 0.94, depthWrite: false }));
      mesh.visible = false;
      this.scene.add(line, mesh);
      const start = t0 + ((p.delay || 0) + k * 0.12) * 1000, end = start + 1150;
      this.hold.set(p.from, start);
      this.hold.set(p.to, Math.max(this.hold.get(p.to) || 0, end));
      this.flights.push({ curve, line, mesh, start, end, color: new THREE.Color(p.color), to: p.to });
    });
    this.kick();
  }

  /* ── «ماذا لو، باللمس» ─────────────────────────────────────────────────── */
  /** ألوان القاعات للشعبة المحمولة (أخضر/كهرماني/أحمر)، وnull يعيدها كما هي. */
  setDropTones(tones: Map<string, number> | null) {
    this.dropTones = tones;
    this.kick();
  }
  /** هزّةٌ لطيفة لقاعة (إفلاتٌ مرفوض)، وومضةٌ بدلها مع تقليل الحركة. */
  shake(key: string) {
    const rig = this.rooms.get(key);
    if (!rig) return;
    if (this.opts.reduced) rig.flashAt = performance.now(); else this.shakes.set(key, performance.now());
    this.kick();
  }
  get carrying() { return Boolean(this.carry); }
  private ensureGhost() {
    if (this.ghost) return;
    this.ghost = new THREE.Mesh(this.ghostGeo, new THREE.MeshStandardMaterial({ color: BRASS, emissive: BRASS, emissiveIntensity: 0.9, transparent: true, opacity: 0.9, depthWrite: false, roughness: 0.3 }));
    this.ghostHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: BRASS, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.ghostHalo.scale.set(HALL_W * 2.6, HALL_W * 2.6, 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(33 * 3), 3));
    this.arc = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: BRASS, transparent: true, opacity: 0.85, depthWrite: false }));
    this.ghost.visible = this.ghostHalo.visible = this.arc.visible = false;
    this.ghost.renderOrder = this.ghostHalo.renderOrder = this.arc.renderOrder = 5;
    this.scene.add(this.ghost, this.ghostHalo, this.arc);
  }
  private beginCarry() {
    const p = this.press;
    this.press = null;
    if (!p || this.mode !== "campus" || this.pointers.size !== 1 || !this.opts.canDrag?.(p.key)) return;
    const rig = this.rooms.get(p.key);
    if (!rig) return;
    this.ensureGhost();
    this.drag = null;
    this.carry = { key: p.key, id: p.id, over: null, x: p.x, y: p.y };
    this.ghostBack = null;
    rig.group.getWorldPosition(this.ghostFrom);
    this.ghostFrom.y += HALL_H * 0.2;
    this.ghostPos.copy(this.ghostFrom);
    this.ghostWant.copy(this.ghostFrom).add(new THREE.Vector3(0, HALL_H * 0.9, 0));
    this.ghostColor.copy(BRASS);
    this.ghost!.visible = this.ghostHalo!.visible = this.arc!.visible = true;
    try { this.opts.canvas.setPointerCapture?.(p.id); } catch { /* المؤشّر انتهى */ }
    this.opts.canvas.style.cursor = "grabbing";
    if (this.hovered) { this.hovered = null; this.opts.onHover?.(null); }
    this.opts.onDragStart?.(p.key);
    this.kick();
  }
  private moveCarry(clientX: number, clientY: number) {
    const c = this.carry!;
    const r = this.opts.canvas.getBoundingClientRect();
    c.x = clientX; c.y = clientY;
    const hit = this.pick(clientX, clientY);
    const over = hit && !hit.neighbour ? hit.key : null;
    c.over = over;
    const rig = over ? this.rooms.get(over) : null;
    if (rig) {
      rig.group.getWorldPosition(this.ghostWant);
      this.ghostWant.y += HALL_H * 0.95;
    } else {
      /* فوق الأرض: الشبح يتبع الإصبع على مستوى طابق الشعبة. */
      this.plane.constant = -(this.ghostFrom.y + HALL_H * 0.6);
      const at = this.ray.ray.intersectPlane(this.plane, this.v3);
      if (at) this.ghostWant.copy(at);
    }
    this.opts.onDragOver?.(over, clientX - r.left, clientY - r.top);
    this.kick();
  }
  private endCarry(drop: boolean) {
    const c = this.carry;
    if (!c) return;
    this.carry = null;
    this.opts.canvas.style.cursor = "";
    let ok = false;
    if (drop) ok = Boolean(this.opts.onDrop?.(c.over));
    else this.opts.onDragCancel?.();
    if (ok || this.opts.reduced) this.hideGhost();
    /* يعود الشبح إلى قاعته، وتهتزّ القاعة التي رُفض الإفلات فيها (وتومض مع تقليل الحركة). */
    else this.ghostBack = { key: c.key, t0: performance.now() };
    if (drop && !ok && c.over && c.over !== c.key) this.shake(c.over);
    this.kick();
  }
  private hideGhost() {
    this.ghostBack = null;
    if (this.ghost) this.ghost.visible = false;
    if (this.ghostHalo) this.ghostHalo.visible = false;
    if (this.arc) this.arc.visible = false;
  }
  private cancelPress() {
    if (this.press) window.clearTimeout(this.press.timer);
    this.press = null;
  }

  /* ── الكاميرا والإدخال ─────────────────────────────────────────────────── */
  private radiusFor(width: number, depth: number, height: number) {
    const vfov = (this.camera.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    const span = Math.max(width + 4, depth * 0.8 + 4);
    const byW = span / 2 / Math.tan(hfov / 2);
    /* الشاشة الطويلة تنظر من أعلى (pol أصغر)، فيدخل عمق المباني في الارتفاع كله. */
    const byH = (height + depth * (this.narrowView ? 0.95 : 0.5) + 4) / 2 / Math.tan(vfov / 2);
    return Math.max(14, Math.max(byW, byH) * 1.12);
  }

  /** الإطار الآلي: أقرب بُعدٍ تملأ فيه حدودُ المباني FRAME_FILL من اللوحة من زاوية النظر الحالية. */
  private fitExact(minX: number, maxX: number, minZ: number, maxZ: number, height: number, target: THREE.Vector3) {
    const corners: THREE.Vector3[] = [];
    for (const x of [minX, maxX]) for (const z of [minZ, maxZ]) for (const y of [-0.2, height]) corners.push(new THREE.Vector3(x, y, z));
    const cam = this.camera.clone();
    /* الملاءمة على المستطيل الهدف وحده، لا على اللوحة كلها ولا على إطارٍ في منتصف انزلاقه. */
    cam.clearViewOffset();
    const goal = this.frameT || this.fullFrame();
    cam.aspect = goal.w / goal.h; cam.updateProjectionMatrix();
    const az = this.azT, pol = this.polT;
    const fits = (r: number) => {
      const s = Math.sin(pol);
      cam.position.set(target.x + r * s * Math.sin(az), target.y + r * Math.cos(pol), target.z + r * s * Math.cos(az));
      cam.lookAt(target);
      cam.updateMatrixWorld();
      let m = 0;
      for (const c of corners) { const p = c.clone().project(cam); if (p.z > 1) return false; m = Math.max(m, Math.abs(p.x), Math.abs(p.y)); }
      return m <= FRAME_FILL;
    };
    let lo = 4, hi = 400;
    for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
    return hi;
  }

  private resize() {
    const r = this.opts.host.getBoundingClientRect();
    this.W = Math.max(1, Math.round(r.width)); this.H = Math.max(1, Math.round(r.height));
    this.renderer.setSize(this.W, this.H, false);
    this.camera.aspect = this.W / this.H;
    this.world.setSize(this.W, this.H);
    /* «وضع العرض»: الإطار الآلي يُحسب على المستطيل الحرّ (frameT)، والإسقاط ينزلق إليه في الحلقة. */
    if (this.frameT) { this.camera.aspect = this.frameT.w / this.frameT.h; if (!this.frameNow || this.opts.reduced) this.frameNow = { ...this.frameT }; }
    this.project();
    const L = this.opts.layout;
    const first = !this.sized;
    if (first && (this.opts.topDown || this.camera.aspect < 0.9)) { this.narrowView = true; this.homePol = 0.95; this.pol = this.polT = 0.95; this.az = this.azT = 0.22; }
    const ratio = this.radiusT / this.fitRadius;
    this.fitRadius = this.fitExact(L.cx - L.width / 2 - 0.4, L.cx + L.width / 2 + 0.4, L.cz - L.depth / 2 - 0.4, L.cz + L.depth / 2 + 0.4, L.height, this.home);
    /* ضباب الأفق يبدأ خلف المباني من بُعد الكاميرا، كما في المستكشف: لا يغسل النوافذ على الهاتف البعيد. */
    this.world.fog.near = this.fitRadius * 1.1;
    this.world.fog.far = this.fitRadius * 1.1 + 74 * this.worldScale;
    /* اللافتات تكبر مع اللوحة: مقروءةٌ على الحاسوب الكبير، ولا تزحم الهاتف. */
    this.opts.labels.style.setProperty("--hp-tag-size", `${THREE.MathUtils.clamp(Math.round(this.W / 82), 11, 16)}px`);
    /* أول قياسٍ يضع الكاميرا مباشرةً؛ وما بعده يحفظ نسبة التقريب التي اختارها القارئ. */
    this.radiusT = first ? this.fitRadius : this.fitRadius * ratio;
    if (first) { this.radius = this.radiusT; this.sized = true; }
    if (this.nbWanted) this.includeNeighbour();
    this.interior?.frameFor(this.camera.aspect, false);
    this.kick();
  }

  private pick(clientX: number, clientY: number): { key: string; neighbour: boolean } | null {
    const r = this.opts.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const meshes: THREE.Object3D[] = [...this.rooms.values()].map(x => x.shell);
    if (this.nbAlpha > 0.5) this.nbRooms.forEach(x => meshes.push(x.shell));
    const hit = this.ray.intersectObjects(meshes, false)[0];
    return hit ? { key: hit.object.userData.key, neighbour: Boolean(hit.object.userData.neighbour) } : null;
  }

  private onDown = (e: PointerEvent) => {
    this.lastInput = performance.now();
    if (this.mode === "entering" || this.mode === "leaving") return;
    if (this.cineOn) this.cineFree = true;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      /* إصبعٌ ثانٍ: الكاميرا لا السحب — الضغطة المنتظرة تُلغى، والمحمولة تعود. */
      this.cancelPress();
      if (this.carry) this.endCarry(false);
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), r: this.radiusT };
      this.drag = null;
    } else {
      this.drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
      if (this.opts.canDrag && this.mode === "campus" && e.button === 0) {
        const hit = this.pick(e.clientX, e.clientY);
        if (hit && !hit.neighbour && this.opts.canDrag(hit.key)) {
          this.cancelPress();
          const wait = e.pointerType === "mouse" ? 180 : 300;
          this.press = { key: hit.key, id: e.pointerId, moved: 0, x: e.clientX, y: e.clientY, timer: window.setTimeout(() => this.beginCarry(), wait) };
        }
      }
    }
  };
  private onMove = (e: PointerEvent) => {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.interior && this.mode === "inside") { this.interior.zoom(this.pinch.d / Math.max(1, d)); this.pinch.d = d; this.kick(); return; }
      this.radiusT = THREE.MathUtils.clamp(this.pinch.r * (this.pinch.d / Math.max(1, d)), this.fitRadius * 0.45, this.fitRadius * 1.8);
      this.kick();
      return;
    }
    if (this.carry && this.carry.id === e.pointerId) { if (e.pointerType !== "mouse") e.preventDefault(); this.moveCarry(e.clientX, e.clientY); return; }
    if (this.press && this.press.id === e.pointerId) {
      /* الضغطة المطوّلة تنتظر يداً ثابتة: حركةٌ قبلها تدويرٌ كالمعتاد. */
      this.press.moved += Math.abs(e.clientX - this.press.x) + Math.abs(e.clientY - this.press.y);
      this.press.x = e.clientX; this.press.y = e.clientY;
      if (this.press.moved <= 8) { if (this.drag) { this.drag.x = e.clientX; this.drag.y = e.clientY; } return; }
      this.cancelPress();
    }
    if (this.drag && this.drag.id === e.pointerId) {
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      this.drag.moved += Math.abs(dx) + Math.abs(dy);
      this.drag.x = e.clientX; this.drag.y = e.clientY;
      if (this.drag.moved > 6) {
        if (e.pointerType !== "mouse") e.preventDefault();
        this.opts.canvas.setPointerCapture?.(e.pointerId);
        if (this.interior && this.mode === "inside") this.interior.orbit(-dx * 0.0065, -dy * 0.005);
        else {
          this.azT = THREE.MathUtils.clamp(this.azT - dx * 0.0065, -1.25, 1.25);
          this.polT = THREE.MathUtils.clamp(this.polT - dy * 0.005, 0.62, 1.42);
        }
        this.kick();
      }
      return;
    }
    if (e.pointerType === "mouse" && this.mode === "campus") {
      const hit = this.pick(e.clientX, e.clientY);
      const key = hit ? hit.key : null;
      if (key !== this.hovered) {
        this.hovered = key;
        this.opts.canvas.style.cursor = key ? "pointer" : "grab";
        this.opts.onHover?.(key);
        this.kick();
      }
    }
  };
  private onUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.press && this.press.id === e.pointerId) this.cancelPress();
    if (this.carry && this.carry.id === e.pointerId) { this.moveCarry(e.clientX, e.clientY); this.endCarry(true); this.drag = null; this.lastTap = null; return; }
    if (this.pinch) { if (this.pointers.size < 2) this.pinch = null; this.drag = null; return; }
    const d = this.drag; this.drag = null;
    if (!d || d.moved > 8) return;
    const t = performance.now();
    const twice = (key: string) => {
      const last = this.lastTap;
      const again = Boolean(last && last.key === key && t - last.t < 420 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 28);
      this.lastTap = again ? null : { key, t, x: e.clientX, y: e.clientY };
      return again;
    };
    /* داخل القاعة: ضغطتان متتاليتان تخرجان منها. */
    if (this.mode !== "campus") { if (this.mode === "inside" && twice("@inside")) this.opts.onLeave?.(); return; }
    const hit = this.pick(e.clientX, e.clientY);
    /* ضغطتان على القاعة نفسها: ادخلها (والأولى اختارتها). */
    if (hit && !hit.neighbour && twice(hit.key)) { this.opts.onEnter?.(hit.key); return; }
    if (!hit || hit.neighbour) this.lastTap = null;
    this.opts.onPick(hit ? hit.key : null, hit ? hit.neighbour : false);
  };
  private onCancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId); this.drag = null; this.pinch = null;
    this.cancelPress();
    if (this.carry && this.carry.id === e.pointerId) this.endCarry(false);
  };
  private onLeave = () => { if (this.hovered) { this.hovered = null; this.opts.onHover?.(null); this.kick(); } };
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.lastInput = performance.now();
    if (this.mode === "entering" || this.mode === "leaving") return;
    if (this.interior && this.mode === "inside") { this.interior.zoom(Math.exp(e.deltaY * 0.0012)); this.kick(); return; }
    this.radiusT = THREE.MathUtils.clamp(this.radiusT * Math.exp(e.deltaY * 0.0012), this.fitRadius * 0.45, this.fitRadius * 1.8);
    this.kick();
  };
  /* ضغطتان على الأرض الفارغة تعيدان المنظر؛ وعلى قاعةٍ تدخلانها (من onUp). */
  private onDouble = (e: MouseEvent) => { if (this.mode === "campus" && !this.pick(e.clientX, e.clientY)) this.resetView(); };
  private onVisibility = () => { if (!document.hidden) this.kick(); };

  /* ── ختم الاعتماد (FR-DSH-037): لحظةٌ واحدة تضيء فيها نوافذ القاعات كلها معاً بذهبٍ ثم تهدأ ── */
  private sealAt = -1e9;
  private sealMs = 0;
  /** يبدأ اللحظة بمدّتها، و0 يوقفها فوراً. لا يغيّر شيئاً من حالة المشهد غير لون النوافذ ووهجها. */
  celebrate(ms = 3000) {
    this.sealMs = Math.max(0, ms);
    this.sealAt = ms > 0 ? performance.now() : -1e9;
    this.kick();
  }
  /** شدّة اللحظة الآن 0–1: صعودٌ ناعم، ثباتٌ قصير، ثم هدوء. */
  private sealGlow(now: number): number {
    if (!this.sealMs) return 0;
    const u = (now - this.sealAt) / this.sealMs;
    if (u < 0 || u >= 1) return 0;
    const s = (x: number) => x * x * (3 - 2 * x);
    return u < 0.2 ? s(u / 0.2) : u < 0.55 ? 1 : 1 - s((u - 0.55) / 0.45);
  }

  /** يوقظ حلقة الرسم؛ وتنام وحدها حين يسكن كل شيء. */
  kick() {
    if (this.disposed || this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  rotateBy(dAz: number, dPol: number) {
    if (this.interior && this.mode === "inside") { this.interior.orbit(dAz, dPol); this.kick(); return; }
    if (this.cineOn) this.cineFree = true;
    this.azT = THREE.MathUtils.clamp(this.azT + dAz, -1.25, 1.25);
    this.polT = THREE.MathUtils.clamp(this.polT + dPol, 0.62, 1.42);
    this.kick();
  }
  zoomBy(f: number) {
    if (this.interior && this.mode === "inside") { this.interior.zoom(f); this.kick(); return; }
    this.radiusT = THREE.MathUtils.clamp(this.radiusT * f, this.fitRadius * 0.45, this.fitRadius * 1.8);
    this.kick();
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (this.disposed) return;
    /* وقت الإطار قد يسبق لحظة الإيقاظ على جهازٍ مثقل: لا زمن سالب، وإلا انقلب التخفيف تباعداً. */
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now;
    const reduced = this.opts.reduced;
    const k = reduced ? 1 : 1 - Math.exp(-dt * 7);
    let busy = false;

    /* الإطار ينزلق إلى المستطيل الحرّ الجديد مع كل خطوةٍ من المجلس، لا يقفز. */
    if (this.frameNow) {
      const goal = this.frameT || this.fullFrame(), f = this.frameNow, fk = reduced ? 1 : 1 - Math.exp(-dt * 4);
      f.x += (goal.x - f.x) * fk; f.y += (goal.y - f.y) * fk; f.w += (goal.w - f.w) * fk; f.h += (goal.h - f.h) * fk;
      const left = Math.abs(goal.x - f.x) + Math.abs(goal.y - f.y) + Math.abs(goal.w - f.w) + Math.abs(goal.h - f.h);
      if (left < 0.5) { if (this.frameT) Object.assign(f, goal); else this.frameNow = null; } else busy = true;
      this.project();
    }

    /* الشمس: من الشرق صباحاً إلى الغرب مساءً، ولونها يدفأ في الطرفين. */
    this.sunT += (this.sunWant - this.sunT) * (reduced ? 1 : 1 - Math.exp(-dt * 2.5));
    if (Math.abs(this.sunWant - this.sunT) > 0.0005) busy = true;
    /* حركةٌ محيطة: انجرافٌ بطيءٌ جداً حين لا يلمس أحدٌ المشهد. */
    const drifting = Boolean(this.opts.ambient) && !reduced && now - this.lastInput > 6000 && !this.drag && !this.pinch && !this.carry && !this.cineOn && this.mode === "campus";
    if (drifting) { this.azT = THREE.MathUtils.clamp(this.azT + dt * 0.012 * Math.sin(now / 14000 + 1), -1.25, 1.25); busy = true; }

    /* الكاميرا: تخميدٌ ناعم نحو الهدف. */
    /* العبور إلى الداخل والاقتراب من أشدّ لحظة أهدأ من سحب اليد. */
    const slow = this.mode !== "campus" || this.spot || now - this.modeAt < 1400;
    const kc = reduced ? 1 : slow ? 1 - Math.exp(-dt * 3.6) : k;
    this.az += (this.azT - this.az) * (this.cineOn && !this.cineFree && !reduced ? 1 - Math.exp(-dt * 2.2) : k); this.pol += (this.polT - this.pol) * k; this.radius += (this.radiusT - this.radius) * kc;
    this.target.lerp(this.targetT, kc);
    if (Math.abs(this.azT - this.az) + Math.abs(this.polT - this.pol) + Math.abs(this.radiusT - this.radius) * 0.05 + this.target.distanceTo(this.targetT) > 0.002) busy = true;
    const s = Math.sin(this.pol);
    this.camera.position.set(this.target.x + this.radius * s * Math.sin(this.az), this.target.y + this.radius * Math.cos(this.pol), this.target.z + this.radius * s * Math.cos(this.az));
    this.camera.lookAt(this.target);

    this.nbAlpha += (this.nbWanted - this.nbAlpha) * (reduced ? 1 : 1 - Math.exp(-dt * 3.2));
    if (Math.abs(this.nbWanted - this.nbAlpha) > 0.003) busy = true;
    this.nbGroup.visible = this.nbAlpha > 0.01;

    const breathe = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(now / 340);
    /* يلوّن موادّ القاعة من حالةٍ بعينها: الأساسية كل إطار، والأخرى قبل رسم جانبها من الفاصل. */
    const paint = (rig: RoomRig, v: HallVisual, level: number, color: THREE.Color, winO: number, haloO: number, fade: number, flash: boolean) => {
      const sel = rig.key === this.selected, hov = rig.key === this.hovered, fk = rig.fadeK * (sel || hov ? Math.max(0.6, rig.presK) : rig.presK);
      const fillMat = rig.fill.material;
      const mark = v.mark != null ? this.markColor.setHex(v.mark) : null;
      fillMat.color.copy(color);
      /* طبقة التسجيل: منسوب القاعة يميل إلى البنفسجي فتُقرأ القاعة كلها، لا إطارها وحده. */
      if (mark) fillMat.color.lerp(mark, 0.78);
      fillMat.emissive.copy(fillMat.color);
      /* الحالة ضوء: القاعة تتوهّج بلون ملاءمتها (والتوهّج الحقيقي يلتقطه على الأجهزة القادرة). */
      fillMat.emissiveIntensity = (0.32 + (v.pulse || mark ? breathe : 0) * 0.5 + (sel ? 0.2 : 0) + (hov ? 0.1 : 0)) * (v.dim ? 0.5 : this.world.composer ? 1 : 1.7) * (1 + 0.4 * this.world.night);
      fillMat.opacity = (v.dim ? 0.35 : 0.95) * fade * fk * (level > 0.01 ? 1 : 0);
      rig.fill.scale.y = Math.max(0.001, level * HALL_H * 0.86);
      const shell = rig.shell.material;
      if (mark) shell.color.copy(v.occupied ? color : GLASS).lerp(mark, 0.78);
      else shell.color.copy(v.occupied ? color : (v.glow ? CALM : GLASS));
      shell.opacity = fade * fk * (v.ghost ? 0.5 : mark ? 0.34 + 0.22 * breathe : v.glow ? 0.16 + 0.22 * breathe : v.occupied ? (v.dim ? 0.06 : 0.12) : v.dim ? 0.03 : 0.07);
      /* لا أسلاك: الحافّة الذهبية تظهر للمختارة والمحوَّم عليها والمقترحة وحدها. */
      const ec = flash ? 0xffffff : sel ? BRASS.getHex() : mark ? v.mark! : v.glow ? CALM.getHex() : hov ? 0xf6e3b4 : EDGE.getHex();
      rig.edges.material.color.setHex(ec);
      rig.edges.material.opacity = fade * fk * (sel || flash ? 1 : mark ? 0.6 + 0.4 * breathe : v.glow ? 0.55 + 0.45 * breathe : hov ? 0.85 : 0);
      rig.edges.visible = rig.edges.material.opacity > 0.01;
      /* النافذة تضيء بلون ملاءمة القاعة نفسه، والوهج فوق المضغوطة والمختارة. */
      if (v.occupied) rig.win.material.color.copy(color).lerp(WINDOW_WARM, 0.1).multiplyScalar(v.dim ? 0.55 : (this.world.composer ? 0.95 : 1.25) + 0.15 * this.world.night);
      else rig.win.material.color.setHex(0x78bdb2);
      rig.win.material.opacity = winO;
      rig.halo.material.color.copy(mark && !sel ? mark : sel && !v.pulse ? BRASS : color);
      rig.halo.material.opacity = haloO;
      rig.halo.visible = haloO > 0.01;
    };
    const tick = (rig: RoomRig, fade: number, neighbour: boolean) => {
      const v = rig.target, held = (this.hold.get(rig.key) || 0) > now && !neighbour;
      const sel = rig.key === this.selected, hov = rig.key === this.hovered;
      const wantLevel = held ? rig.level : (v.occupied ? Math.min(1.12, Math.max(0.08, v.level)) : 0);
      const ck = reduced ? 1 : 1 - Math.exp(-dt * 6);
      if (!held) {
        /* القاعة التي تفرغ يهبط منسوبها بلونه الأخير، لا يبيضّ. */
        if (v.occupied) { this.tmp.setHex(v.color); rig.color.lerp(this.tmp, ck); }
        rig.level += (wantLevel - rig.level) * ck;
        if (Math.abs(wantLevel - rig.level) > 0.002) busy = true;
      }
      /* الطوابق المنفرجة: ترتفع وتشفّ بتخفيفٍ ناعم. */
      const ek = reduced ? 1 : 1 - Math.exp(-dt * 4.5);
      rig.liftY += (rig.liftWant - rig.liftY) * ek;
      rig.fadeK += (rig.fadeWant - rig.fadeK) * ek;
      /* آلة الزمن: القاعة التي لم تُستعمل في الفصل المعروض تذوي ببطء، والتي استُعملت تعود. */
      const presWant = v.absent && !neighbour ? 0.16 : 1;
      rig.presK += (presWant - rig.presK) * (reduced ? 1 : 1 - Math.exp(-dt * 2.6));
      if (Math.abs(rig.liftWant - rig.liftY) + Math.abs(rig.fadeWant - rig.fadeK) + Math.abs(presWant - rig.presK) > 0.002) busy = true;
      const flash = now - rig.flashAt < 700;
      /* زجاج القاعة الفارغة هادئٌ معتم، والمشغولة نافذتها ضوءٌ بلون حالتها — كنوافذ المستكشف. */
      rig.winO += (((v.occupied ? (v.dim ? 0.5 : 0.95) : 0.4) * fade * rig.fadeK * rig.presK) - rig.winO) * ck;
      /* الهاتف بلا توهّجٍ حقيقي: هالةٌ رخيصة بلون الحالة فوق كل قاعةٍ مشغولة. */
      const soft = !this.world.composer && v.occupied && !v.dim ? 0.5 + 0.2 * this.world.night : 0;
      rig.haloO += (((v.mark != null ? 0.5 + 0.4 * breathe : v.pulse ? 0.35 + 0.35 * breathe : sel ? 0.28 : soft) * fade * rig.fadeK) - rig.haloO) * ck;
      paint(rig, v, rig.level, rig.color, rig.winO, rig.haloO, fade, flash);
      /* «قبل وبعد»: الحالة الأخرى تتبع الساعة بتخفيفها هي. */
      const a = rig.alt;
      if (a && !neighbour) {
        const want = a.occupied ? Math.min(1.12, Math.max(0.08, a.level)) : 0;
        if (a.occupied) { this.tmp.setHex(a.color); rig.altColor.lerp(this.tmp, ck); }
        rig.altLevel += (want - rig.altLevel) * ck;
        rig.altWinO += (((a.occupied && !a.dim ? 0.7 : 0) * rig.fadeK) - rig.altWinO) * ck;
        rig.altHaloO += (((a.pulse ? 0.35 + 0.35 * breathe : sel ? 0.28 : 0) * rig.fadeK) - rig.altHaloO) * ck;
        if (Math.abs(want - rig.altLevel) > 0.002 || a.pulse || a.glow) busy = true;
      }
      /* «ماذا لو، باللمس»: لون القاعة للشعبة المحمولة فوق لونها، وقاعة الشعبة مرفوعةٌ تفرغ. */
      const carried = Boolean(this.carry && this.carry.key === rig.key);
      const tone = this.dropTones && !neighbour ? this.dropTones.get(rig.key) : undefined;
      if (this.dropTones && !neighbour) {
        const over = this.carry?.over === rig.key;
        if (carried) {
          rig.edges.material.color.copy(BRASS); rig.edges.material.opacity = 1;
          rig.fill.material.opacity *= 0.4;
        } else if (tone != null) {
          this.tmp.setHex(tone);
          const red = tone === DROP_RED;
          rig.edges.material.color.copy(this.tmp);
          rig.edges.material.opacity = (over ? 1 : red ? 0.32 : 0.55 + 0.35 * breathe) * fade * rig.fadeK;
          rig.shell.material.color.lerp(this.tmp, red ? 0.35 : 0.7);
          rig.shell.material.opacity = Math.max(rig.shell.material.opacity, (over ? 0.46 : red ? 0.08 : 0.2 + 0.1 * breathe) * fade * rig.fadeK);
          if (red && !over) rig.fill.material.opacity *= 0.5;
          if (over) { rig.halo.material.color.copy(this.tmp); rig.halo.material.opacity = 0.62; rig.halo.visible = true; }
        }
        busy = true;
      }
      /* الاختيار يرفع القاعة قليلاً، كمن يُخرج درجاً؛ والمحمولة ترتفع أكثر، والهدف الصالح تحت الإصبع يستعدّ. */
      const lift = (carried ? 0.42 : this.carry?.over === rig.key && tone != null && tone !== DROP_RED ? 0.18 : sel ? 0.22 : hov ? 0.08 : 0) + rig.liftY;
      const y = rig.base.y + lift;
      if (Math.abs(rig.group.position.y - y) > 0.001) { rig.group.position.y += (y - rig.group.position.y) * ck; busy = true; }
      const sh = this.shakes.get(rig.key);
      if (sh != null) {
        const u = (now - sh) / 520;
        if (u >= 1) { this.shakes.delete(rig.key); rig.group.position.x = rig.base.x; }
        else { rig.group.position.x = rig.base.x + Math.sin(u * Math.PI * 7) * 0.2 * (1 - u); busy = true; }
      }
      if (v.pulse || v.glow || v.mark != null || flash || held) busy = true;
    };
    for (const rig of this.rooms.values()) tick(rig, 1, false);
    {
      /* ختم الاعتماد: نوافذ قاعات القسم كلها معاً، فوق ما تقوله الساعة، ثم تعود إليه. */
      const glow = this.sealGlow(now);
      if (glow > 0 || now - this.sealAt < this.sealMs) {
        busy = true;
        for (const rig of this.rooms.values()) {
          const fk = rig.fadeK;
          rig.win.material.color.lerp(SEAL_GOLD, glow * 0.85);
          rig.win.material.opacity = Math.max(rig.win.material.opacity, 0.95 * glow * fk);
          rig.halo.material.color.lerp(SEAL_GOLD, glow);
          rig.halo.material.opacity = Math.max(rig.halo.material.opacity, 0.5 * glow * fk);
          rig.halo.visible = rig.halo.material.opacity > 0.01;
        }
      }
    }
    for (const rig of this.nbRooms.values()) tick(rig, this.nbAlpha, true);
    {
      const ek = reduced ? 1 : 1 - Math.exp(-dt * 4.5);
      for (const sl of this.slabs) {
        const ex = this.explodeOf;
        /* سقف الطابق المختار (أي أرضية الطابق الذي فوقه) يرتفع مع ما فوقه. */
        const above = ex && sl.building === ex.building && sl.floorIndex > ex.floor;
        const lw = above ? 1.9 + (sl.floorIndex - ex!.floor) * 0.9 : 0, fw = above ? 0.1 : 1;
        sl.liftY += (lw - sl.liftY) * ek; sl.fadeK += (fw - sl.fadeK) * ek;
        if (Math.abs(lw - sl.liftY) + Math.abs(fw - sl.fadeK) > 0.002) busy = true;
        sl.mesh.position.y = sl.baseY + sl.liftY;
        /* «ضمّ المساء»: يتوهّج الطابق الباقي ويتنفّس (ثابتٌ مع تقليل الحركة)، ويعتم المنطفئ. */
        sl.moodK += (sl.mood - sl.moodK) * ek;
        if (Math.abs(sl.mood - sl.moodK) > 0.002) busy = true;
        const mat = sl.mesh.material;
        if (sl.moodK >= 0) {
          mat.color.copy(SLAB).lerp(SLAB_KEEP, sl.moodK);
          mat.emissive.copy(CALM);
          mat.emissiveIntensity = sl.moodK * (0.22 + 0.2 * breathe);
          if (sl.mood > 0 && !reduced) busy = true;
        } else {
          mat.color.copy(SLAB).lerp(SLAB_OFF, -sl.moodK);
          mat.emissiveIntensity = 0;
        }
        mat.opacity = sl.fadeK * (1 + Math.min(0, sl.moodK) * 0.35);
        for (const x of sl.extras) x.m.opacity = x.base * sl.fadeK;
      }
    }

    /* مسار التنقّل: العلامة تمشي على الأنبوب، وتنبض عند المحطة. */
    if (this.pathMarker && this.pathHalo && this.pathStops.length) {
      const st = this.markerState;
      const want = new THREE.Vector3();
      let hasTarget = false;
      if (!st) {
        const first = this.pathStops.find((p): p is THREE.Vector3 => p !== null);
        if (first) { want.copy(first); hasTarget = true; }
      }
      else if (st.hop != null && this.pathCurves[st.hop]) {
        const p = THREE.MathUtils.clamp(st.progress, 0, 1);
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        want.copy(this.pathCurves[st.hop]!.getPoint(e)); hasTarget = true;
      } else {
        const index = Math.max(0, Math.min(this.pathStops.length - 1, st.stop));
        const stop = this.pathStops[index] || this.pathStops.find((p): p is THREE.Vector3 => p !== null) || null;
        if (stop) { want.copy(stop); hasTarget = true; }
      }
      if (hasTarget) {
        const bob = reduced ? 0 : Math.sin(now / 280) * 0.08;
        if (!this.markerHas) { this.markerPos.copy(want); this.markerHas = true; }
        this.markerPos.lerp(want, reduced ? 1 : 1 - Math.exp(-dt * 9));
        this.pathMarker.position.copy(this.markerPos); this.pathMarker.position.y += 0.25 + bob;
        this.pathHalo.position.copy(this.pathMarker.position);
        const pm = this.pathHalo.material as THREE.SpriteMaterial;
        pm.opacity = 0.65 + (reduced ? 0 : 0.3 * Math.sin(now / 220));
        if (!reduced) busy = true;
      }
    }

    /* الشبح: يتبع الإصبع بتخفيفٍ سريع، وقوسٌ من قاعة الشعبة إليه؛ ويعود إليها إن رُفض الإفلات. */
    if (this.ghost && this.ghost.visible && this.ghostHalo && this.arc) {
      busy = true;
      if (this.ghostBack) {
        const u = Math.min(1, (now - this.ghostBack.t0) / 380);
        this.ghostWant.copy(this.ghostFrom);
        this.ghostColor.lerp(BRASS, 0.2);
        if (u >= 1) this.hideGhost();
      } else if (this.carry) {
        const tone = this.carry.over && this.dropTones ? this.dropTones.get(this.carry.over) : undefined;
        this.tmp.setHex(tone != null && this.carry.over !== this.carry.key ? tone : BRASS.getHex());
        this.ghostColor.lerp(this.tmp, reduced ? 1 : 1 - Math.exp(-dt * 12));
      }
      this.ghostPos.lerp(this.ghostWant, reduced ? 1 : 1 - Math.exp(-dt * (this.ghostBack ? 10 : 16)));
      const bob = reduced ? 0 : Math.sin(now / 240) * 0.07;
      this.ghost.position.copy(this.ghostPos); this.ghost.position.y += bob;
      this.ghost.rotation.y = reduced ? 0 : Math.sin(now / 900) * 0.12;
      const gm = this.ghost.material;
      gm.color.copy(this.ghostColor); gm.emissive.copy(this.ghostColor);
      gm.emissiveIntensity = 0.75 + (reduced ? 0 : 0.25 * Math.sin(now / 200));
      this.ghostHalo.position.copy(this.ghost.position);
      (this.ghostHalo.material as THREE.SpriteMaterial).color.copy(this.ghostColor);
      const pos = this.arc.geometry.getAttribute("position") as THREE.BufferAttribute;
      const a = this.ghostFrom, b = this.ghost.position;
      const rise = 1.2 + a.distanceTo(b) * 0.18;
      const mx = (a.x + b.x) / 2, my = Math.max(a.y, b.y) + rise, mz = (a.z + b.z) / 2;
      for (let i = 0; i <= 32; i++) {
        const t = i / 32, mt = 1 - t;
        pos.setXYZ(i, mt * mt * a.x + 2 * mt * t * mx + t * t * b.x, mt * mt * a.y + 2 * mt * t * my + t * t * b.y, mt * mt * a.z + 2 * mt * t * mz + t * t * b.z);
      }
      pos.needsUpdate = true;
      this.arc.geometry.computeBoundingSphere();
      this.arc.material.color.copy(this.ghostColor);
    }

    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i], p = (now - f.start) / (f.end - f.start);
      busy = true;
      const lm = f.line.material as THREE.LineBasicMaterial, mm = f.mesh.material as THREE.MeshStandardMaterial;
      if (p < 0) { f.mesh.visible = false; lm.opacity = Math.max(0, 0.5 + p * 2) * 0.6; continue; }
      if (p <= 1) {
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        f.mesh.visible = true;
        f.mesh.position.copy(f.curve.getPoint(e));
        const sc = 0.72 + 0.28 * Math.sin(Math.PI * p);
        f.mesh.scale.setScalar(sc);
        this.tmp.copy(BRASS).lerp(f.color, e);
        mm.color.copy(this.tmp); mm.emissive.copy(this.tmp);
        lm.opacity = 0.85;
      } else {
        if (f.mesh.parent) {
          this.scene.remove(f.mesh); mm.dispose();
          const rig = this.rooms.get(f.to) || this.nbRooms.get(f.to);
          if (rig) rig.flashAt = now;
        }
        const fade = 1 - (p - 1) * 1.6;
        lm.opacity = Math.max(0, 0.85 * fade);
        if (fade <= 0) { this.scene.remove(f.line); f.line.geometry.dispose(); lm.dispose(); this.flights.splice(i, 1); }
      }
    }

    if (this.tickRivers(dt, now)) busy = true;

    /* اللافتات: إسقاطٌ من العالم إلى الشاشة. */
    const place = (el: HTMLElement, pos: THREE.Vector3, centred = false) => {
      this.v3.copy(pos).project(this.camera);
      const x = (this.v3.x * 0.5 + 0.5) * this.W, y = (-this.v3.y * 0.5 + 0.5) * this.H;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, ${centred ? "-50%" : "-100%"})`;
      return this.v3.z < 1;
    };
    const tagFor = (rig: RoomRig, fade: number) => {
      const sel = rig.key === this.selected, hov = rig.key === this.hovered;
      rig.group.getWorldPosition(this.v3);
      /* اللافتة على الواجهة الأمامية للقاعة لا فوق سقفها: فلا تغطّي لافتةُ الأرضي قاعةَ الطابق الذي فوقه. */
      this.v3.y -= HALL_H * 0.08;
      this.v3.z += HALL_D / 2 + 0.04;
      const at = this.v3.clone();
      /* «قبل وبعد»: اللافتة تقول حالة الجانب الذي تقع فيه من الفاصل. */
      let v = rig.target;
      if (rig.alt && this.split != null) {
        this.v3.project(this.camera);
        if ((this.v3.x * 0.5 + 0.5) > this.split) v = rig.alt;
      }
      /* على الشاشة الضيّقة: لافتة المختارة والمضغوطة والمضيئة وحدها. */
      const roomy = this.W >= 560;
      const scarred = Boolean(v.scar && v.scar > 1);
      const show = fade > 0.6 && rig.fadeK > 0.5 && (rig.presK > 0.5 || scarred || sel) && (sel || hov || (Boolean(v.showLabel) && (roomy || Boolean(v.pulse || v.glow || v.mark != null || scarred))));
      rig.tag.hidden = !show;
      if (!show) return;
      const tagKey = `${v.badge || ""}\u0000${v.label}\u0000${scarred ? v.scar : 0}`;
      if (rig.tag.dataset.k !== tagKey) {
        rig.tag.dataset.k = tagKey;
        rig.tag.textContent = v.label;
        if (v.badge) { const b = document.createElement("b"); b.className = "hp-tag-badge"; b.textContent = v.badge; rig.tag.prepend(b); }
        /* الندوب: خطٌّ لكل فصلٍ ضاقت فيه القاعة (حتى أربعة)، قبل اسمها. */
        if (scarred) {
          const mark = document.createElement("i");
          mark.className = "hp-tag-scar";
          for (let k = 0; k < Math.min(4, v.scar!); k += 1) mark.appendChild(document.createElement("i"));
          rig.tag.prepend(mark);
        }
      }
      rig.tag.classList.toggle("is-scar", scarred);
      rig.tag.classList.toggle("is-absent", rig.presK < 0.5);
      rig.tag.classList.toggle("is-selected", sel);
      rig.tag.classList.toggle("is-glow", Boolean(v.glow));
      rig.tag.classList.toggle("is-mark", v.mark != null);
      place(rig.tag, at, true);
    };
    this.rooms.forEach(rig => tagFor(rig, 1));
    this.nbRooms.forEach(rig => tagFor(rig, this.nbAlpha));
    this.buildingTags.forEach(t => place(t.el, t.pos, true));
    if (this.riverTag) {
      const focus = this.riverFocus ? this.rivers.find(r => r.river.id === this.riverFocus!.id) : null;
      this.riverTag.hidden = !focus || this.mode !== "campus";
      if (focus) {
        this.v3.copy(focus.curve.getPoint(0.5));
        this.v3.y += focus.radius + 0.3;
        this.v3.project(this.camera);
        if (this.v3.z >= 1) this.riverTag.hidden = true;
        else {
          /* اللافتة كاملةً داخل المسرح: لا تخرج من حافّته ولا تختفي تحت أزرار التقريب أو شريط العرض. */
          if (now - this.riverAvoidAt > 400) {
            this.riverAvoidAt = now;
            const host = this.opts.host.getBoundingClientRect();
            this.riverAvoid = [...this.opts.host.querySelectorAll<HTMLElement>(".hp-view-tools, .hp-hud, .hp-whatif, .hp-caption, .hp-evening-card")]
              .map(el => el.getBoundingClientRect()).filter(r => r.width && r.height)
              .map(r => ({ left: r.left - host.left, top: r.top - host.top, width: r.width, height: r.height }));
            this.riverTagSize = { w: this.riverTag.offsetWidth, h: this.riverTag.offsetHeight };
          }
          const box = clampTagBox({
            x: (this.v3.x * 0.5 + 0.5) * this.W, y: (-this.v3.y * 0.5 + 0.5) * this.H - 6,
            w: this.riverTagSize.w, h: this.riverTagSize.h, W: this.W, H: this.H, margin: 10, avoid: this.riverAvoid,
          });
          this.riverTag.style.transform = `translate3d(${box.left}px, ${box.top}px, 0)`;
        }
      }
    }
    this.floorTags.forEach(t => { t.el.hidden = this.mode !== "campus"; if (!t.el.hidden) place(t.el, t.pos, true); });
    this.nbBuildingTags.forEach(t => { t.el.hidden = this.nbAlpha < 0.6; if (!t.el.hidden) place(t.el, t.pos, true); });

    /* العبور إلى داخل القاعة: اقترابٌ ثم ستارٌ يعتم، ثم القاعة من الداخل تنكشف. */
    const smooth = (u: number) => { const t = THREE.MathUtils.clamp(u, 0, 1); return t * t * (3 - 2 * t); };
    let veil = 0;
    if (this.mode === "entering") {
      const u = (now - this.modeAt) / 720;
      veil = smooth((u - 0.38) / 0.62);
      busy = true;
      if (u >= 1) {
        veil = 1;
        if (!this.interior) this.openInterior();
        if (this.interiorReady) {
          this.veil.classList.remove("is-waiting");
          this.opts.labels.classList.add("is-inside");
          this.mode = "inside"; this.modeAt = this.opts.reduced ? -1e9 : now;
        } else {
          /* المظلّلات تُبنى بعد: الستار قائم ونصٌّ هادئ «يُجهَّز المشهد…»، والوعد يوقظ الإطار التالي. */
          this.veil.classList.add("is-waiting");
          busy = false;
        }
      }
    } else if (this.mode === "leaving") {
      const u = (now - this.modeAt) / 340;
      veil = smooth(u);
      busy = true;
      if (u >= 1) { this.closeInterior(); this.mode = "campus"; this.modeAt = now; veil = 1; }
    } else if (now - this.modeAt < 520) { veil = 1 - smooth((now - this.modeAt) / 500); busy = true; }
    this.veil.style.opacity = veil < 0.004 ? "0" : veil.toFixed(3);

    this.world.update(now);
    if (this.interior && (this.mode === "inside" || this.mode === "leaving")) {
      if (this.interior.tick(dt, now, this.W, this.H)) busy = true;
      /* EffectComposer/scissor views can leave a cropped viewport on the shared renderer.
         Restore the full canvas before painting the separate room scene. */
      this.renderer.setRenderTarget(null);
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, this.W, this.H);
      this.renderer.clear(true, true, true);
      this.renderer.render(this.interior.scene, this.interior.camera);
    } else if (this.split != null) {
      /* «قبل وبعد»: المشهد نفسه مرتين بالمقصّ — يسار الفاصل «بعد» (الحالة الأساسية)، ويمينه «قبل». */
      const x = Math.round(this.split * this.W);
      this.renderer.setScissorTest(true);
      if (x > 0) { this.renderer.setScissor(0, 0, x, this.H); this.renderer.render(this.scene, this.camera); }
      if (x < this.W) {
        for (const rig of this.rooms.values()) if (rig.alt) paint(rig, rig.alt, rig.altLevel, rig.altColor, rig.altWinO, rig.altHaloO, 1, false);
        /* جانب «الآن»: الطوابق كما هي، بلا توهّج المساء ولا عتمته. */
        if (this.moodOn) for (const sl of this.slabs) { sl.mesh.material.color.copy(SLAB); sl.mesh.material.emissiveIntensity = 0; sl.mesh.material.opacity = sl.fadeK; }
        this.renderer.setScissor(x, 0, this.W - x, this.H);
        this.renderer.render(this.scene, this.camera);
      }
      this.renderer.setScissorTest(false);
    } else if (this.world.composer) this.world.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
    if ((busy || this.drag || this.pinch || this.carry) && this.visible && !document.hidden) this.raf = requestAnimationFrame(this.frame);
  };

  dispose() {
    this.disposed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ro?.disconnect(); this.io?.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibility);
    const c = this.opts.canvas;
    c.removeEventListener("pointerdown", this.onDown);
    c.removeEventListener("pointermove", this.onMove);
    c.removeEventListener("pointerup", this.onUp);
    c.removeEventListener("pointercancel", this.onCancel);
    c.removeEventListener("pointerleave", this.onLeave);
    c.removeEventListener("wheel", this.onWheel);
    c.removeEventListener("dblclick", this.onDouble);
    this.cancelPress();
    if (this.ghost) { this.ghost.material.dispose(); (this.ghostHalo!.material as THREE.Material).dispose(); this.arc!.geometry.dispose(); this.arc!.material.dispose(); }
    for (const f of this.flights) { f.line.geometry.dispose(); (f.line.material as THREE.Material).dispose(); (f.mesh.material as THREE.Material).dispose(); }
    this.flights = [];
    this.clearNeighbour();
    this.interior?.dispose(); this.interior = null;
    this.warm?.dispose(); this.warm = null;
    this.opts.labels.classList.remove("is-inside");
    this.veil.remove();
    for (const rig of this.rooms.values()) { rig.shell.material.dispose(); rig.fill.material.dispose(); rig.edges.material.dispose(); rig.win.material.dispose(); rig.halo.material.dispose(); rig.tag.remove(); }
    this.clearPath();
    this.clearRivers();
    this.riverTag?.remove(); this.riverTag = null;
    this.rooms.clear();
    this.buildingTags.forEach(t => t.el.remove());
    this.floorTags.forEach(t => t.el.remove()); this.floorTags.clear();
    this.world.dispose();
    this.disposables.forEach(d => d.dispose());
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}

/** هل يرسم هذا الجهاز WebGL أصلاً؟ */
export interface FrameRect { x: number; y: number; w: number; h: number }

export function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}
