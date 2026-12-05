/**
 * ── عالم الحرم المشترك (three.js) ───────────────────────────────────────────
 *
 * لغةٌ بصرية واحدة لمستكشف المباني ولنبض القاعات: قبّة سماءٍ تتبع ساعة العرض
 * (فجرٌ، نهار، غسقٌ برقوقيّ، ليلٌ بنجومٍ وهلال)، وضباب أفق، وساحةٌ مصقولة تعكس
 * السماء بشبكةٍ ذهبية خافتة، ومدينةٌ بعيدة، وضوءٌ دافئ من الأمام وحافّةٌ باردة
 * من الخلف، وخريطة بيئةٍ من القبّة نفسها تنعكس على زجاج المباني.
 *
 * المستكشف يستورد منه اللوحة والمظلّلات والقوام؛ ونبض القاعات يبني منه العالم
 * كاملاً (CampusWorld) بمقياس مجسّمه، فيقف المشهدان في المكان نفسه.
 */
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { explorerSky, type Rgb } from "../../utils/buildingExplorer";

/* لوحة الافتتاحية (day-opening.css): جدارٌ أخضر داكن، ذهبٌ هادئ، كهرمانٌ دافئ. */
export const WALL = 0x1b3a33, STONE = 0x0d1f1b, GOLD = 0xd9ab58, LIT = 0xf6cf7a, AMBER = 0xf2b450, GLASS = 0x2c5a58, SOON = 0xe9a75a;

export function radialTexture(stops: Array<[number, string]>, size = 128): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function moonTexture(): THREE.CanvasTexture {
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

export const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const SKY_FRAG = /* glsl */`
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

export const GROUND_VERT = /* glsl */`
uniform mat4 textureMatrix;
varying vec4 vUv; varying vec3 vWorld;
void main() {
  vUv = textureMatrix * vec4(position, 1.0);
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
/* center وscale: مركز الساحة ومقياسها (المستكشف 0 و1؛ والنبض بمقياس مجسّمه). */
export const GROUND_FRAG = /* glsl */`
uniform vec3 color; uniform vec3 haze; uniform vec3 gridColor; uniform sampler2D tDiffuse; uniform float mirror; uniform float sheen;
uniform vec2 center; uniform float scale;
varying vec4 vUv; varying vec3 vWorld;
void main() {
  vec2 q = (vWorld.xz - center) / scale;
  float r = length(q);
  vec3 col = color;
  /* ساحةٌ مصقولة: انعكاسٌ ناعم يشتدّ بعيداً عن العين (فرينل مبسّط). */
  vec3 view = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - clamp(view.y, 0.0, 1.0), 2.2);
  if (mirror > 0.0) col = mix(col, texture2DProj(tDiffuse, vUv).rgb, mirror * (0.35 + 0.65 * fres));
  else col = mix(col, haze, sheen * fres);
  /* شبكةٌ ذهبية خافتة تذوب مع البعد. */
  vec2 p = q / 1.2;
  vec2 g = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(1e-4));
  float line = 1.0 - min(min(g.x, g.y), 1.0);
  col += gridColor * line * 0.11 * smoothstep(20.0, 3.0, r);
  col = mix(col, haze, smoothstep(13.0, 58.0, r));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export const groundUniforms = () => ({
  color: { value: null as THREE.Color | null }, tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() }, haze: { value: new THREE.Color() },
  gridColor: { value: new THREE.Color(GOLD) }, mirror: { value: 0 }, sheen: { value: 0.5 }, center: { value: new THREE.Vector2() }, scale: { value: 1 },
});

type Disposable = { dispose(): void };

export interface CampusWorldOptions {
  /** مركز الساحة على الأرض (y = منسوب الأرض). */
  center: THREE.Vector3;
  /** مقياس العالم: 1 = المستكشف. */
  scale: number;
  /** الهاتف والأجهزة الضعيفة: لا مرآة ولا توهّج، وهالاتٌ بدلهما. */
  lowPower: boolean;
  /** زاوية الكاميرا الأصلية حول المجسّم: الشمس والهلال خلف المباني منها. */
  azimuth: number;
  fov: number;
  /** قوّة انعكاس الساحة (المستكشف 0.42). */
  mirror?: number;
}

/**
 * العالم نفسه بمقياسٍ ومركز: السماء والنجوم والشمس والهلال والساحة المصقولة والمدينة البعيدة
 * والضوء وخريطة البيئة والتوهّج. يُضاف إلى مشهدٍ قائم ويُفرغ ما أنشأه في dispose.
 */
export class CampusWorld {
  readonly group = new THREE.Group();
  readonly hemi: THREE.HemisphereLight;
  readonly key: THREE.DirectionalLight;
  readonly rim: THREE.DirectionalLight;
  readonly fog: THREE.Fog;
  readonly glowTex: THREE.CanvasTexture;
  readonly shadowTex: THREE.CanvasTexture;
  composer: EffectComposer | null = null;
  bloom: UnrealBloomPass | null = null;
  /** مضاعف سطوع النوافذ المتوهّجة: أعلى مع التوهّج الحقيقي. */
  hdr = 1;
  night = 0;
  warm = 0;
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private stars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private sun: THREE.Sprite; private moon: THREE.Sprite;
  private groundU: Record<string, THREE.IUniform>;
  private cityMat: THREE.MeshBasicMaterial;
  private ring: THREE.MeshBasicMaterial;
  private pmrem: THREE.PMREMGenerator; private envTarget: THREE.WebGLRenderTarget | null = null; private envScene = new THREE.Scene(); private envDirtyAt = 0;
  private disposables = new Set<Disposable>();
  private minute = -1; private aspect = 1;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, camera: THREE.Camera, private o: CampusWorldOptions) {
    const s = o.scale;
    this.group.position.copy(o.center);
    scene.add(this.group);
    this.fog = new THREE.Fog(0x234040, 22 * s, 96 * s);
    scene.fog = this.fog;
    this.hemi = new THREE.HemisphereLight(0x9fc4c0, 0x0b1512, 0.9); scene.add(this.hemi);
    /* مفتاحٌ دافئ من الأمام يلمس الواجهات، وحافّةٌ باردة من الخلف ترسم الأطراف. */
    const fwd = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), o.azimuth - 0.42).multiplyScalar(s).add(o.center);
    this.key = new THREE.DirectionalLight(0xffd9a8, 1.5); this.key.position.copy(fwd(-5, 6.5, 8)); this.key.target.position.copy(o.center); scene.add(this.key, this.key.target);
    this.rim = new THREE.DirectionalLight(0x86a8dc, 0.9); this.rim.position.copy(fwd(8, 4.5, -5)); this.rim.target.position.copy(o.center); scene.add(this.rim, this.rim.target);

    this.glowTex = this.track(radialTexture([[0, "rgba(255,232,176,1)"], [0.3, "rgba(246,200,112,0.5)"], [0.65, "rgba(242,180,80,0.12)"], [1, "rgba(242,180,80,0)"]]));
    this.shadowTex = this.track(radialTexture([[0, "rgba(0,0,0,0.78)"], [0.45, "rgba(0,0,0,0.5)"], [1, "rgba(0,0,0,0)"]]));

    /* ── قبّة السماء ── */
    const skyUniforms = {
      top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, ground: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 0.2, -1) }, sunColor: { value: new THREE.Color() }, glow: { value: 1 },
    };
    const skyMat = this.track(new THREE.ShaderMaterial({ uniforms: skyUniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false }));
    const skyGeo = this.track(new THREE.SphereGeometry(180 * s, 48, 24));
    this.sky = new THREE.Mesh(skyGeo, skyMat); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.group.add(this.sky);
    this.envScene.add(new THREE.Mesh(this.track(new THREE.SphereGeometry(180, 48, 24)), skyMat));
    this.pmrem = new THREE.PMREMGenerator(renderer);

    const starCount = o.lowPower ? 220 : 420;
    const pos = new Float32Array(starCount * 3);
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < starCount; i++) {
      const a = rnd() * Math.PI * 2, e = 0.03 + rnd() * rnd() * 1.3;
      pos[i * 3] = Math.cos(e) * Math.sin(a) * 170 * s; pos[i * 3 + 1] = Math.sin(e) * 170 * s; pos[i * 3 + 2] = Math.cos(e) * Math.cos(a) * 170 * s;
    }
    const starGeo = this.track(new THREE.BufferGeometry()); starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(starGeo, this.track(new THREE.PointsMaterial({ color: 0xfff4dc, size: 3.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false, map: this.glowTex, blending: THREE.AdditiveBlending })));
    this.stars.renderOrder = -9; this.stars.frustumCulled = false; this.group.add(this.stars);

    const sunTex = this.track(radialTexture([[0, "rgba(255,236,190,1)"], [0.13, "rgba(255,224,160,1)"], [0.19, "rgba(246,196,104,0.6)"], [0.5, "rgba(242,180,90,0.14)"], [1, "rgba(242,180,90,0)"]], 256));
    this.sun = new THREE.Sprite(this.track(new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })));
    this.sun.renderOrder = -8; this.group.add(this.sun);
    this.moon = new THREE.Sprite(this.track(new THREE.SpriteMaterial({ map: this.track(moonTexture()), transparent: true, depthWrite: false, fog: false, opacity: 0 })));
    this.moon.renderOrder = -8; this.group.add(this.moon);

    /* ── الساحة ── */
    const groundGeo = this.track(new THREE.CircleGeometry(150 * s, 72));
    const shader = { name: "CampusGround", uniforms: groundUniforms(), vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG };
    let ground: THREE.Mesh;
    if (o.lowPower) {
      const mat = this.track(new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(shader.uniforms), vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG }));
      mat.uniforms.color.value = new THREE.Color(STONE);
      ground = new THREE.Mesh(groundGeo, mat); this.groundU = mat.uniforms;
    } else {
      const mirror = new Reflector(groundGeo, { color: STONE, textureWidth: 1024, textureHeight: 1024, multisample: 4, shader, clipBias: 0.003 });
      this.track(mirror);
      this.groundU = (mirror.material as THREE.ShaderMaterial).uniforms;
      this.groundU.mirror.value = o.mirror ?? 0.42;
      const reflect = mirror.onBeforeRender;
      mirror.onBeforeRender = (...args) => {
        const sun = this.sun.visible, moon = this.moon.visible;
        this.sun.visible = false; this.moon.visible = false;
        reflect.apply(mirror, args);
        this.sun.visible = sun; this.moon.visible = moon;
      };
      ground = mirror;
    }
    (this.groundU.center.value as THREE.Vector2).set(o.center.x, o.center.z);
    this.groundU.scale.value = s;
    ground.rotation.x = -Math.PI / 2; this.group.add(ground);
    this.ring = this.track(new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.32, depthWrite: false }));
    for (const [r, width] of [[10.4, 0.05], [10.9, 0.018]] as const) {
      const ring = new THREE.Mesh(this.track(new THREE.RingGeometry(r * s, (r + width) * s, 128)), this.ring);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.006 * s; this.group.add(ring);
    }
    this.cityMat = this.track(new THREE.MeshBasicMaterial({ color: 0x12292a, fog: false }));
    this.group.add(this.cityBackdrop());

    if (!o.lowPower) {
      try {
        const rt = this.track(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
        this.composer = new EffectComposer(renderer, rt);
        this.composer.addPass(new RenderPass(scene, camera));
        this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.45, 0.62, 0.86);
        this.composer.addPass(this.bloom);
        this.composer.addPass(new OutputPass());
        this.hdr = 1.22;
      } catch { this.composer = null; this.bloom = null; this.hdr = 1; }
    }
  }

  private track<T extends Disposable>(thing: T): T { this.disposables.add(thing); return thing; }

  private cityBackdrop(): THREE.Object3D {
    const s = this.o.scale;
    const geo = this.track(new THREE.BoxGeometry(1, 1, 1));
    const count = 96;
    const mesh = new THREE.InstancedMesh(geo, this.cityMat, count);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    let k = 7;
    for (let i = 0; i < count; i++) {
      k = (k * 37 + 11) % 97;
      const a = (i / count) * Math.PI * 2 + (k % 5) * 0.012, r = (46 + (k % 13) * 2.1) * s;
      const h = (1.2 + ((k * 13) % 41) / 11) * s, w = (1.8 + (k % 4) * 0.7) * s;
      m.compose(new THREE.Vector3(Math.sin(a) * r, h / 2, Math.cos(a) * r), q.setFromAxisAngle(up, a), new THREE.Vector3(w, h, w));
      mesh.setMatrixAt(i, m);
    }
    mesh.frustumCulled = false;
    return mesh;
  }

  setSize(w: number, h: number) {
    this.aspect = w / Math.max(1, h);
    if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); }
    const m = this.minute; this.minute = -1; if (m >= 0) this.setTime(m);
  }

  /** السماء والضوء يتبعان ساعة العرض — كما في المستكشف تماماً. */
  setTime(minute: number) {
    if (minute === this.minute) return;
    this.minute = minute;
    const sky = explorerSky(minute);
    this.night = sky.night; this.warm = sky.warm;
    const day = 1 - sky.night;
    const u = this.sky.material.uniforms;
    const set = (c: THREE.Color, rgb: Rgb, gain = 1) => c.setRGB(Math.min(1, (rgb[0] / 255) * gain), Math.min(1, (rgb[1] / 255) * gain), Math.min(1, (rgb[2] / 255) * gain), THREE.SRGBColorSpace);
    set(u.top.value, sky.top, 1.08 + 0.3 * Math.max(sky.night, sky.warm));
    set(u.horizon.value, sky.horizon, 0.62 + 0.2 * sky.warm);
    u.mid.value.copy(u.top.value).lerp(u.horizon.value, 0.5);
    const haze = new THREE.Color(); set(haze, sky.horizon, 0.46 + 0.1 * sky.warm - 0.1 * sky.night); haze.lerp(u.top.value, 0.3 * sky.warm);
    u.ground.value.copy(haze).multiplyScalar(0.55);
    this.fog.color.copy(haze);
    (this.groundU.haze.value as THREE.Color).copy(haze);
    this.cityMat.color.copy(u.horizon.value).lerp(u.top.value, 0.55).multiplyScalar(0.72);
    const spread = 0.62 * Math.atan(Math.tan((this.o.fov * Math.PI) / 360) * this.aspect);
    const portrait = this.aspect < 0.82, low = portrait ? 0.5 : 1;
    const s = this.o.scale;
    const place = (sprite: THREE.Sprite, offset: number, elevation: number, size: number) => {
      const a = this.o.azimuth + Math.PI + offset;
      sprite.position.set(Math.sin(a) * Math.cos(elevation), Math.sin(elevation), Math.cos(a) * Math.cos(elevation)).multiplyScalar(160 * s);
      sprite.scale.setScalar(size * s);
    };
    const sunElev = ((2.6 + 4.4 * Math.sin(Math.PI * sky.arc)) * low - 7 * sky.night) * Math.PI / 180;
    place(this.sun, (sky.arc - 0.5) * 2 * spread, sunElev, (26 + 8 * sky.warm) * (portrait ? 0.62 : 1));
    place(this.moon, spread * 0.7, (8.5 * (portrait ? 0.62 : 1) - 8 * day) * Math.PI / 180, 20);
    this.sun.material.opacity = day; this.sun.visible = day > 0.01;
    this.sun.material.color.setRGB(1, 0.9 - 0.2 * sky.warm, 0.72 - 0.3 * sky.warm).multiplyScalar(this.hdr > 1 ? 1.05 : 0.92);
    this.moon.material.opacity = sky.night; this.moon.visible = sky.night > 0.01;
    this.stars.material.opacity = sky.night;
    this.stars.visible = sky.night > 0.01;
    u.sunDir.value.copy(sky.night > 0.6 ? this.moon.position : this.sun.position).normalize();
    u.sunColor.value.setRGB(0.5, 0.8, 0.7).lerp(new THREE.Color(1, 0.55, 0.28), sky.warm).lerp(new THREE.Color(0.35, 0.45, 0.7), sky.night);
    u.glow.value = (0.14 + 0.5 * sky.warm) * day + 0.08 * sky.night;
    this.hemi.intensity = 0.95 * day + 0.66 * sky.night;
    this.hemi.color.setRGB(0.62, 0.78, 0.76).lerp(new THREE.Color(0.36, 0.46, 0.68), sky.night);
    this.key.intensity = (1.5 + 0.3 * sky.warm) * day + 0.34 * sky.night;
    this.key.color.setRGB(1, 0.86 - 0.16 * sky.warm, 0.68 - 0.26 * sky.warm).lerp(new THREE.Color(0.56, 0.68, 0.95), sky.night);
    this.rim.intensity = 0.9 * day + 0.75 * sky.night;
    this.ring.opacity = 0.28 + 0.14 * sky.night;
    this.renderer.toneMappingExposure = 1.18 - 0.06 * sky.night;
    if (this.bloom) this.bloom.strength = 0.4 + 0.24 * sky.night + 0.06 * sky.warm;
    this.envDirtyAt = performance.now() + (this.envTarget ? 140 : 0);
  }

  /** لونا السماء الآن (للنوافذ من داخل القاعة): أعلاها وأفقها، وقدر الليل. */
  skyColors(): { top: number; horizon: number; night: number } {
    const u = this.sky.material.uniforms;
    return { top: (u.top.value as THREE.Color).getHex(), horizon: (u.horizon.value as THREE.Color).getHex(), night: this.night };
  }

  /** يُستدعى قبل الرسم: يجدّد انعكاس السماء على الزجاج حين تتغيّر الساعة. */
  update(now: number) {
    if (!this.envDirtyAt || now < this.envDirtyAt) return;
    this.envDirtyAt = 0;
    const next = this.pmrem.fromScene(this.envScene, 0, 1, 400);
    this.scene.environment = next.texture;
    this.scene.environmentIntensity = 1.25;
    this.envTarget?.dispose();
    this.envTarget = next;
  }

  dispose() {
    this.scene.environment = null;
    this.scene.fog = null;
    this.envTarget?.dispose(); this.envTarget = null;
    this.pmrem.dispose();
    this.bloom?.dispose();
    this.composer?.dispose();
    this.disposables.forEach(d => d.dispose());
    this.disposables.clear();
    this.scene.remove(this.group, this.hemi, this.key, this.key.target, this.rim, this.rim.target);
  }
}
