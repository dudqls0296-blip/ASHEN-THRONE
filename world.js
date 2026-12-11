/* ═══════════════════════════════════════════════════════════════
   ASHEN THRONE — WebGL world ("The Descent")
   One persistent scene: gothic nave → Wanderer's dais → Abyss arena.
   Camera is driven by the active section + its scroll progress.
   ═══════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const STAGE_W = new THREE.Vector3(0, 0, -92);   // Wanderer's dais
const STAGE_B = new THREE.Vector3(0, 0, -140);  // Abyss arena
const FOG = 0x060609;

const MODELS = {
  wanderer:   { url: 'assets/models/wanderer.glb',    bytes: 3381000 },
  greatsword: { url: 'assets/models/sword-basic.glb', bytes: 2778000 },
  boss:       { url: 'assets/models/boss.glb',        bytes: 3917000 },
  abyssSword: { url: 'assets/models/sword-abyss.glb', bytes: 3904000 },
};

const damp = (a, b, k, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-k * dt));

export class World {
  constructor(canvas, opts = {}) {
    this.mobile = !!opts.mobile;
    this.reduced = !!opts.reduced;
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.section = 'hero';
    this.progress = 0;
    this.phase = 1; this.phaseMix = 0;
    this.visible = false;
    this.focusModel = 'wanderer';
    this.spin = { wanderer: 0, boss: 0 }; this.spinVel = { wanderer: 0, boss: 0 };
    this.shake = 0;
    this.shift = 0; this.shiftTarget = 0;
    this.camPos = new THREE.Vector3(0, 2.2, 10);
    this.camLook = new THREE.Vector3(0, 2.6, 0);
    this.tmpPos = new THREE.Vector3(); this.tmpLook = new THREE.Vector3();
    this.models = {};
    this.mixers = [];

    this._initRenderer();
    this._initScene();
    this._buildNave();
    this._buildDais(STAGE_W, 1.5, 0xff8a3d);
    this._buildDais(STAGE_B, 2.3, 0x8fa6d8, true);
    this._buildLights();
    this._buildParticles();
    this._buildBladeFire();
    this._initPost();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(() => this._tick());
  }

  /* ───────── setup ───────── */
  _initRenderer() {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !this.mobile, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, this.mobile ? 1.25 : 1.6));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = !this.mobile;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.setClearColor(FOG, 1);
  }

  _initScene() {
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(FOG);
    s.fog = new THREE.FogExp2(FOG, 0.034);
    const pm = new THREE.PMREMGenerator(this.renderer);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.32;
    this.camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.05, 220);
    this.camera.position.copy(this.camPos);
    s.add(this.camera);
  }

  _buildNave() {
    const g = new THREE.Group(); this.nave = g; this.scene.add(g);
    const stone = new THREE.MeshStandardMaterial({ color: 0x15141a, roughness: 0.86, metalness: 0.08 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x24211f, roughness: 0.7, metalness: 0.25 });
    // floor — dark polished slate (picks up env reflections)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 260), new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.42, metalness: 0.35 }));
    floor.rotation.x = -Math.PI / 2; floor.position.z = -100; floor.receiveShadow = true; g.add(floor);

    // pillar rows (instanced)
    const shaft = new THREE.BoxGeometry(0.95, 13, 0.95); shaft.translate(0, 6.5, 0);
    const base = new THREE.BoxGeometry(1.5, 0.9, 1.5); base.translate(0, 0.45, 0);
    const cap = new THREE.BoxGeometry(1.35, 0.5, 1.35); cap.translate(0, 8.6, 0);
    const rows = []; for (let z = 8; z >= -66; z -= 7) rows.push(z);
    const n = rows.length * 2;
    const iS = new THREE.InstancedMesh(shaft, stone, n), iB = new THREE.InstancedMesh(base, trim, n), iC = new THREE.InstancedMesh(cap, trim, n);
    const m = new THREE.Matrix4(); let k = 0;
    for (const z of rows) for (const x of [-4.4, 4.4]) { m.makeTranslation(x, 0, z); iS.setMatrixAt(k, m); iB.setMatrixAt(k, m); iC.setMatrixAt(k, m); k++; }
    [iS, iB, iC].forEach(i => { i.receiveShadow = true; g.add(i); });

    // pointed (gothic) arches spanning the nave + ribs along the walls
    const archGeo = (() => {
      // lancet arch: two arcs meeting at a point, swept as a tube
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.4, 0, 0), new THREE.Vector3(-3.9, 2.6, 0), new THREE.Vector3(-2.6, 4.7, 0), new THREE.Vector3(-1.1, 5.9, 0), new THREE.Vector3(0, 6.4, 0),
        new THREE.Vector3(1.1, 5.9, 0), new THREE.Vector3(2.6, 4.7, 0), new THREE.Vector3(3.9, 2.6, 0), new THREE.Vector3(4.4, 0, 0)]);
      return new THREE.TubeGeometry(curve, 48, 0.26, 6, false);
    })();
    for (const z of rows) { const a = new THREE.Mesh(archGeo, trim); a.position.set(0, 8.8, z); g.add(a); }
    const ribGeo = new THREE.BoxGeometry(0.3, 0.3, 74); ribGeo.translate(0, 0, -29);
    for (const x of [-4.4, 4.4]) for (const y of [8.85, 13]) { const r = new THREE.Mesh(ribGeo, trim); r.position.set(x, y, 0); g.add(r); }

    // braziers — emissive bowls with flame sprites
    this.braziers = [];
    const bowl = new THREE.CylinderGeometry(0.42, 0.22, 0.32, 12, 1, true);
    const bowlMat = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide });
    const flameTex = this._glowTexture();
    rows.forEach((z, i) => {
      if (i % 2) return;
      for (const x of [-3.5, 3.5]) {
        const b = new THREE.Mesh(bowl, bowlMat); b.position.set(x, 3.2, z); g.add(b);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: 0xff8a3d, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9, fog: true }));
        sp.scale.set(1.6, 2.1, 1); sp.position.set(x, 3.75, z); g.add(sp);
        this.braziers.push({ sp, seed: Math.random() * 100, base: 0.9 });
      }
    });

    // the far doorway: a slit of molten light at the end of the nave
    const door = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 9), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float uTime;
        void main(){ vec2 p=vUv-.5; float ax = abs(p.x)*2.;               // 0 centre → 1 edge
          float top = .5 - (1. - sqrt(max(0., 1. - ax*ax))) * .22;          // lancet head
          float arch = smoothstep(.5, .44, ax*.5+.25) * smoothstep(top, top-.02, p.y);
          float core = (1. - ax) * smoothstep(-.5, .3, p.y);
          vec3 c = mix(vec3(.9,.32,.08), vec3(1.,.74,.45), core);
          float a = arch * (0.32 + 0.5*core) * (0.94 + 0.06*sin(uTime*2.3));
          gl_FragColor = vec4(c*a*1.15, a); }` }));
    door.scale.set(1.25, 1, 1); door.position.set(0, 4.5, -71.8); g.add(door); this.door = door;
    // volumetric shaft from the door
    const shaftMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0xff9a55) }, uStrength: { value: 0.16 } },
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform float uTime; uniform vec3 uColor; uniform float uStrength;
        float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
        void main(){ float edge = sin(vUv.x*3.14159); float fall = pow(1.-vUv.y, 1.4);
          float dust = .65 + .35*n(vec2(vUv.x*14., vUv.y*6. - uTime*.15));
          float a = edge*edge*fall*dust*uStrength; gl_FragColor=vec4(uColor*a, a); }` });
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 4.6, 44, 32, 1, true), shaftMat);
    cone.rotation.x = Math.PI / 2 - 0.06; cone.position.set(0, 3.2, -50); g.add(cone); this.shaftMat = shaftMat;
  }

  _buildDais(c, r, ringColor, big = false) {
    const g = new THREE.Group(); g.position.copy(c); this.scene.add(g);
    const stone = new THREE.MeshStandardMaterial({ color: 0x17161b, roughness: 0.7, metalness: 0.2 });
    const d1 = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.12, 0.16, 64), stone); d1.position.y = 0.08; d1.receiveShadow = true; d1.castShadow = true;
    const d2 = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.55, r + 0.7, 0.08, 64), stone); d2.position.y = 0.04; d2.receiveShadow = true;
    g.add(d1, d2);
    const ringMat = new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.9, fog: true });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.008, 6, 128), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.162; g.add(ring);
    // rune circle on floor (shader)
    const runeMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(ringColor) }, uHeat: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float uTime; uniform vec3 uColor; uniform float uHeat;
        void main(){ vec2 p=(vUv-.5)*2.; float d=length(p); float a=atan(p.y,p.x);
          float r1 = smoothstep(.012,.0,abs(d-.93)); float r2 = smoothstep(.008,.0,abs(d-.80));
          float ticks = step(.5, fract(a*24./6.2831 + uTime*.01)) * smoothstep(.02,.0,abs(d-.865)) ;
          float glyph = step(.82, fract(a*6./6.2831 - uTime*.02)) * smoothstep(.05,.0,abs(d-.865));
          float glow = smoothstep(1.,.0,d)*.06*(1.+uHeat*3.);
          float v = (r1*.7 + r2*.45 + ticks*.35 + glyph*.6) * (.75+.25*sin(uTime*1.3)) + glow;
          vec3 col = mix(uColor, vec3(1.,.38,.1), uHeat);
          gl_FragColor = vec4(col*v, v); }` });
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), runeMat); rune.rotation.x = -Math.PI / 2; rune.position.y = 0.012; rune.scale.setScalar((r + 1.6) * 2); g.add(rune);
    (this.runes ||= []).push(runeMat);
    if (big) { this.bossRing = ringMat; this.bossRune = runeMat; } else { this.wRune = runeMat; }
    return g;
  }

  _buildLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x5a6688, 0x0a0806, 0.35));
    // nave flicker lights
    this.naveLights = [];
    [[-3.4, -6], [3.4, -20], [-3.4, -34], [3.4, -48], [0, -66]].forEach(([x, z], i) => {
      const l = new THREE.PointLight(0xff7a33, i === 4 ? 40 : 14, i === 4 ? 26 : 14, 1.6); l.position.set(x, 3.8, z); s.add(l);
      this.naveLights.push({ l, base: l.intensity, seed: i * 7.3 });
    });

    // Wanderer stage — warm bonfire key, cold rim, top spot
    const W = STAGE_W;
    const key = new THREE.SpotLight(0xff9a52, 46, 14, 0.62, 0.7, 1.4); key.position.set(W.x + 2.4, 0.9, W.z + 2.6); key.target.position.set(W.x, 1.0, W.z); s.add(key, key.target);
    const rim = new THREE.SpotLight(0x7f99ff, 70, 14, 0.5, 0.6, 1.4); rim.position.set(W.x - 2.6, 3.8, W.z - 3.2); rim.target.position.set(W.x, 1.2, W.z); s.add(rim, rim.target);
    const top = new THREE.SpotLight(0xffe2b8, 34, 12, 0.36, 0.8, 1.2); top.position.set(W.x + 0.3, 6.5, W.z + 0.8); top.target.position.set(W.x, 0, W.z);
    top.castShadow = !this.mobile; top.shadow.mapSize.set(1024, 1024); top.shadow.bias = -0.0004; top.shadow.normalBias = 0.02; s.add(top, top.target);
    this.fire = new THREE.PointLight(0xff6a2b, 10, 6, 1.8); this.fire.position.set(W.x + 1.7, 0.35, W.z + 1.4); s.add(this.fire);
    this.wKey = key;

    // Abyss arena — moonlight key, frost rim, molten lights for phase II
    const B = STAGE_B;
    const moon = new THREE.SpotLight(0xa9bbff, 64, 16, 0.42, 0.75, 1.3); moon.position.set(B.x + 0.6, 8.5, B.z + 2.6); moon.target.position.set(B.x, 0.8, B.z);
    moon.castShadow = !this.mobile; moon.shadow.mapSize.set(1024, 1024); moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.02; s.add(moon, moon.target);
    const brim = new THREE.SpotLight(0x6d8cff, 90, 16, 0.5, 0.6, 1.4); brim.position.set(B.x - 3.2, 3.4, B.z - 3.4); brim.target.position.set(B.x, 1.4, B.z); s.add(brim, brim.target);
    const bfill = new THREE.SpotLight(0xd8c6a8, 22, 14, 0.6, 0.8, 1.4); bfill.position.set(B.x + 3.2, 1.6, B.z + 4.2); bfill.target.position.set(B.x, 1.1, B.z); s.add(bfill, bfill.target);
    const lava1 = new THREE.PointLight(0xff4a14, 0, 9, 1.5); lava1.position.set(B.x + 0.9, 0.9, B.z - 0.2);
    const lava2 = new THREE.PointLight(0xff7a2b, 0, 9, 1.5); lava2.position.set(B.x - 1.8, 2.2, B.z + 0.6);
    s.add(lava1, lava2);
    this.boss = { moon, brim, bfill, lava1, lava2 };
  }

  _glowTexture() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d');
    x.save(); x.translate(32, 70); x.scale(1, 1.9);
    const g = x.createRadialGradient(0, 4, 1, 0, 0, 30);
    g.addColorStop(0, 'rgba(255,240,210,1)'); g.addColorStop(.2, 'rgba(255,170,90,.8)'); g.addColorStop(.5, 'rgba(255,90,30,.22)'); g.addColorStop(1, 'rgba(255,60,10,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 30, 0, Math.PI * 2); x.fill(); x.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  /* camera-following particle fields (embers rise, ash falls) */
  _buildParticles() {
    const make = (count, rising, color, size, opacity) => {
      const geo = new THREE.BufferGeometry();
      const p = new Float32Array(count * 3), r = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random();
        r[i * 4] = Math.random(); r[i * 4 + 1] = Math.random(); r[i * 4 + 2] = Math.random(); r[i * 4 + 3] = i / count;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
      geo.setAttribute('aRnd', new THREE.BufferAttribute(r, 4));
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: rising ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(18, 12, 26) }, uSize: { value: size * this.renderer.getPixelRatio() },
          uColor: { value: new THREE.Color(color) }, uHot: { value: new THREE.Color(0xffd29a) }, uAmount: { value: 1 }, uOpacity: { value: opacity }, uRise: { value: rising ? 1 : -0.25 } },
        vertexShader: `
          attribute vec4 aRnd; uniform float uTime; uniform vec3 uCam; uniform vec3 uBox; uniform float uSize; uniform float uAmount; uniform float uRise;
          varying float vA; varying float vHot;
          void main(){
            vec3 p = position * uBox;
            float sp = (.35 + aRnd.x*.9) * uRise;
            p.y += uTime * sp;
            p.x += sin(uTime*(.3+aRnd.y*.6) + aRnd.z*6.28) * (.6+aRnd.x) + uTime*.12*(aRnd.y-.5);
            p.z += cos(uTime*(.25+aRnd.x*.4) + aRnd.y*6.28) * .5;
            vec3 o = uCam - uBox*.5; o.y = uCam.y - uBox.y*.35;
            p = mod(p - o, uBox) + o;
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            gl_Position = projectionMatrix * mv;
            float on = step(aRnd.w, uAmount);
            float fl = .55 + .45*sin(uTime*(3.+aRnd.z*6.) + aRnd.x*30.);
            float edge = smoothstep(0., .15, fract((p.y-o.y)/uBox.y)) * smoothstep(1., .75, fract((p.y-o.y)/uBox.y));
            vA = on * fl * edge;
            vHot = aRnd.y;
            gl_PointSize = uSize * (.35 + aRnd.z) * (12. / -mv.z);
          }`,
        fragmentShader: `
          uniform vec3 uColor; uniform vec3 uHot; uniform float uOpacity; varying float vA; varying float vHot;
          void main(){ vec2 c = gl_PointCoord - .5; float d = length(c); float a = smoothstep(.5, .0, d);
            a = pow(a, 1.6) * vA * uOpacity; if (a < .004) discard;
            vec3 col = mix(uColor, uHot, vHot*vHot); gl_FragColor = vec4(col * (1. + a), a); }`,
      });
      const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; this.scene.add(pts);
      return mat;
    };
    const k = this.mobile ? 0.35 : 1;
    this.embers = make(Math.round(1400 * k), true, 0xff5a1a, 2.4, 0.95);
    this.ash = make(Math.round(900 * k), false, 0x8a8478, 1.5, 0.35);
    this.embers.uniforms.uAmount.value = 0.45;
  }

  /* AshenBladeFire — shader flame that crawls up the planted blade in Phase II */
  _buildBladeFire() {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uIgnite: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float uTime; uniform float uIgnite;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
        float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p*=2.03;a*=.5;}return v;}
        void main(){
          vec2 uv = vUv; float x = (uv.x-.5)*2.;
          float t = uTime*1.6;
          float f = fbm(vec2(x*2.2, uv.y*5. - t*1.9)) ;
          float body = 1. - abs(x) * (1.15 + uv.y*1.6);
          float shape = body - (1.-f)*.9 + .15;
          float reach = smoothstep(uIgnite*1.08, uIgnite*1.08 - .25, uv.y);  // spreads from grip to tip
          float a = clamp(shape*1.8, 0., 1.) * reach * smoothstep(1., .55, uv.y);
          vec3 col = mix(vec3(1.,.25,.04), vec3(1.,.78,.4), clamp(shape*1.6,0.,1.));
          col = mix(col, vec3(1.,.95,.85), clamp(shape*3.-1.6,0.,1.));
          gl_FragColor = vec4(col*a*0.95, a*.85);
        }` });
    const g = new THREE.Group();
    const geo = new THREE.PlaneGeometry(0.46, 2.0, 1, 1); geo.translate(0, 1.0, 0);
    const a = new THREE.Mesh(geo, mat), b = new THREE.Mesh(geo, mat); b.rotation.y = Math.PI / 2;
    g.add(a, b); g.visible = false; this.scene.add(g);
    this.bladeFire = { g, mat };
  }

  _initPost() {
    if (this.mobile) return;
    const c = this.composer = new EffectComposer(this.renderer);
    c.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.62, 0.72, 0.82);
    c.addPass(this.bloom);
    c.addPass(new OutputPass());
  }

  /* ───────── loading ───────── */
  load(onProgress) {
    const loader = new GLTFLoader();
    const keys = Object.keys(MODELS);
    const total = keys.reduce((s, k) => s + MODELS[k].bytes, 0);
    const loaded = Object.fromEntries(keys.map(k => [k, 0]));
    const report = () => onProgress && onProgress(Math.min(1, Object.values(loaded).reduce((a, b) => a + b, 0) / total));
    const fileMode = location.protocol === 'file:';
    const one = k => new Promise(res => {
      if (fileMode) {
        // Opened by double-click (file://): browsers block fetch(), so the model ships as a <script> payload
        const done = () => { loaded[k] = MODELS[k].bytes; report(); res(); };
        window.__ashenGLB = window.__ashenGLB || {};
        const s = document.createElement('script');
        s.src = MODELS[k].url + '.js';
        s.onload = () => {
          const b64 = window.__ashenGLB[k]; delete window.__ashenGLB[k];
          if (!b64) { done(); return; }
          const bin = atob(b64), buf = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
          loader.parse(buf.buffer, '', gltf => { this._install(k, gltf); done(); }, err => { console.warn('[world] parse failed', k, err); done(); });
          s.remove();
        };
        s.onerror = () => { console.warn('[world] model script missing', k); done(); };
        document.head.appendChild(s);
        return;
      }
      loader.load(MODELS[k].url, gltf => { loaded[k] = MODELS[k].bytes; report(); this._install(k, gltf); res(); },
        e => { if (e.total) loaded[k] = MODELS[k].bytes * e.loaded / e.total; else loaded[k] = Math.min(e.loaded, MODELS[k].bytes); report(); },
        err => { console.warn('[world] model failed', k, err); loaded[k] = MODELS[k].bytes; report(); res(); });
    });
    // primary (Wanderer) first, then the Abyss in the background
    const primary = Promise.all([one('wanderer'), one('greatsword')]);
    const secondary = primary.then(() => Promise.all([one('boss'), one('abyssSword')]));
    return { primary, all: secondary };
  }

  _install(key, gltf) {
    const o = gltf.scene;
    o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; if (m.material) m.material.envMapIntensity = 1; } });
    const holder = new THREE.Group(); holder.add(o); this.scene.add(holder);
    const box = new THREE.Box3().setFromObject(o);
    const fitToFloor = (y0 = 0.16) => { o.position.y += y0 - box.min.y; };

    if (key === 'wanderer') {
      holder.position.copy(STAGE_W); fitToFloor();
      const mixer = new THREE.AnimationMixer(o); this.mixers.push(mixer);
      this.knight = { holder, mixer, clips: Object.fromEntries(gltf.animations.map(a => [a.name, a])), current: null };
      this.playAnim('Combat_Stance', 0);
    }
    if (key === 'greatsword') {
      // relic presentation: blade down, floating above the dais
      o.rotation.z = Math.PI; o.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(o); const c = b.getCenter(new THREE.Vector3());
      o.position.sub(c); holder.position.set(STAGE_W.x, 1.15, STAGE_W.z);
      holder.scale.setScalar(1.45); holder.visible = false;
      this.gsword = { holder };
    }
    if (key === 'boss') {
      holder.position.copy(STAGE_B); holder.scale.setScalar(1.16); fitToFloor(0.16 / 1.16);
      o.traverse(m => { if (m.isMesh) {
        const mat = m.material;
        mat.color.setScalar(0.62);
        mat.emissive = new THREE.Color(0xff4a12); mat.emissiveMap = mat.map; mat.emissiveIntensity = 0;
        mat.envMapIntensity = 1.35;
        this.bossMat = mat;
      } });
      const mixer = new THREE.AnimationMixer(o); this.mixers.push(mixer);
      const clip = gltf.animations.find(a => a.name === 'Sword_Judgment') || gltf.animations[0];
      if (clip) {
        const a1 = mixer.clipAction(clip), a2 = mixer.clipAction(clip.clone());
        [a1, a2].forEach(a => { a.play(); a.paused = true; });
        a1.time = 2.62; a2.time = 0.02;
        let hips = null; o.traverse(b => { if (b.isBone && b.name === 'Hips') hips = b; });
        this.bossPose = { mixer, a1, a2, hips, root: o };
      }
      this.bossModel = { holder };
    }
    if (key === 'abyssSword') {
      o.rotation.z = Math.PI; o.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(o); const c = b.getCenter(new THREE.Vector3());
      o.position.x -= c.x; o.position.z -= c.z; o.position.y -= b.min.y;
      holder.scale.setScalar(1.18);
      holder.position.set(STAGE_B.x + 1.0, -0.38, STAGE_B.z - 0.95);
      holder.rotation.set(0.04, -0.6, -0.11);
      o.traverse(m => { if (m.isMesh) { const mat = m.material; mat.emissive = new THREE.Color(0xff5a1a); mat.emissiveMap = mat.map; mat.emissiveIntensity = 0; mat.envMapIntensity = 1.4; this.swordMat = mat; } });
      this.abyssSword = { holder };
      // fire follows the blade
      const f = this.bladeFire.g; holder.add(f); f.position.set(0, 0.36, 0); f.scale.set(1 / 1.18, 1 / 1.18 * 0.85, 1 / 1.18);
    }
  }

  /* ───────── public API ───────── */
  setVisible(v) { this.visible = v; }
  setSection(name, p) { this.section = name; this.progress = p; }
  setFocus(model) {
    this.focusModel = model;
    if (this.knight) this.knight.holder.visible = model === 'wanderer';
    if (this.gsword) this.gsword.holder.visible = model === 'greatsword';
  }
  playAnim(name, fade = 0.45) {
    const k = this.knight; if (!k || !k.clips[name]) return;
    const next = k.mixer.clipAction(k.clips[name]);
    next.reset(); next.setLoop(THREE.LoopRepeat, Infinity); next.play();
    if (k.current && k.current !== next) next.crossFadeFrom(k.current, fade, true);
    k.current = next;
  }
  addSpin(target, dx) { this.spinVel[target] += dx * 0.0065; }
  setPhase(n) {
    if (n === this.phase) return;
    this.phase = n;
    if (n === 2 && !this.reduced) this.shake = 1;
      }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.fov = w / h < 0.8 ? 52 : w / h < 1.2 ? 42 : 34; this.camera.updateProjectionMatrix();
    if (this.composer) { this.composer.setSize(w, h); this.bloom.resolution.set(w / 2, h / 2); }
    this.narrow = w < 960;
  }

  /* camera shot for the active section */
  _shot(name, p, t) {
    const P = this.tmpPos, L = this.tmpLook;
    let shift = 0;
    switch (name) {
      case 'hero':
        P.set(0, 2.4, 12); L.set(0, 3.2, -10); break;
      case 'prologue': {
        const z = 10 - p * 74;
        P.set(Math.sin(p * 4.2) * 0.55, 1.75 + Math.sin(p * 3.1) * 0.25 + p * 0.4, z);
        L.set(Math.sin(p * 4.2 + 0.8) * 0.3, 3.0 - p * 0.6, z - 12); break;
      }
      case 'wanderer': {
        const sword = this.focusModel === 'greatsword';
        const a = -0.42 + p * 0.7, R = sword ? 2.9 : 3.8;
        const y = sword ? 1.2 : 0.96;
        P.set(STAGE_W.x + Math.sin(a) * R, y + 0.12 + (1 - p) * 0.25, STAGE_W.z + Math.cos(a) * R);
        L.set(STAGE_W.x, y, STAGE_W.z); shift = 0.2; break;
      }
      case 'abyss': {
        const a = 0.36 - p * 0.6, R = 4.5;
        P.set(STAGE_B.x + Math.sin(a) * R, 0.95 + (1 - p) * 0.45, STAGE_B.z + Math.cos(a) * R);
        L.set(STAGE_B.x + 0.45, 1.2, STAGE_B.z); shift = 0.19; break;
      }
      case 'codex':
        P.set(STAGE_B.x - 2.2 + p * 2.4, 3.6, STAGE_B.z + 8.5); L.set(STAGE_B.x, 1.3, STAGE_B.z); break;
      case 'combat':
        P.set(STAGE_B.x + 3.2 - p * 5, 0.55, STAGE_B.z + 6.4); L.set(STAGE_B.x, 1.7, STAGE_B.z); break;
      default: // chronicle / craft / play / credits — rise out of the nave
        P.set(-2.2, 7 + p * 3, -44 - p * 8); L.set(1.6, 2.4, -70); break;
    }
    if (this.narrow) shift = 0;
    return shift;
  }

  _tick() {
    const rawDt = this.clock.getDelta(); const dt = Math.min(rawDt, 0.05); const ddt = Math.min(rawDt, 0.25);
    const t = this.clock.elapsedTime;
    if (!this.visible) return;

    // phase blend
    this.phaseMix = damp(this.phaseMix, this.phase === 2 ? 1 : 0, 2.2, ddt);
    const pm = this.phaseMix;

    // camera
    const shiftTarget = this._shot(this.section, this.progress, t);
    const k = this.section === 'prologue' ? 5 : 2.4;
    this.camPos.x = damp(this.camPos.x, this.tmpPos.x, k, ddt); this.camPos.y = damp(this.camPos.y, this.tmpPos.y, k, ddt); this.camPos.z = damp(this.camPos.z, this.tmpPos.z, k, ddt);
    this.camLook.x = damp(this.camLook.x, this.tmpLook.x, k, ddt); this.camLook.y = damp(this.camLook.y, this.tmpLook.y, k, ddt); this.camLook.z = damp(this.camLook.z, this.tmpLook.z, k, ddt);
    this.shift = damp(this.shift, shiftTarget, 2.4, ddt);
    const cam = this.camera;
    cam.position.copy(this.camPos);
    // breathing handheld drift (very subtle) + phase-II shake
    cam.position.x += Math.sin(t * 0.6) * 0.02; cam.position.y += Math.sin(t * 0.8) * 0.015;
    if (this.shake > 0.001) {
      const s = this.shake * this.shake * 0.08;
      cam.position.x += (Math.random() - .5) * s; cam.position.y += (Math.random() - .5) * s;
      this.shake = Math.max(0, this.shake - dt * 1.9);
    }
    cam.lookAt(this.camLook);
    const w = innerWidth, h = innerHeight;
    if (Math.abs(this.shift) > 0.002) cam.setViewOffset(w, h, this.shift * w, 0, w, h); else cam.clearViewOffset();

    // model spin (drag + inertia)
    for (const key of ['wanderer', 'boss']) { this.spin[key] += this.spinVel[key]; this.spinVel[key] *= Math.pow(0.04, dt); }
    if (this.knight) this.knight.holder.rotation.y = this.spin.wanderer;
    if (this.gsword) { const g = this.gsword.holder; g.rotation.y = this.spin.wanderer + t * 0.35; g.position.y = 1.2 + Math.sin(t * 1.1) * 0.05; }
    if (this.bossModel) this.bossModel.holder.rotation.y = this.spin.boss;
    
    // animations
    for (const m of this.mixers) if (m !== this.bossPose?.mixer) m.update(dt);
    if (this.bossPose) {
      const bp = this.bossPose;
      bp.a1.setEffectiveWeight(1 - pm); bp.a2.setEffectiveWeight(pm);
      bp.a1.time = 2.62 + Math.sin(t * 0.7) * 0.012; bp.a2.time = 0.02 + Math.sin(t * 1.3) * 0.015;
      bp.mixer.update(0);
      if (bp.hips) { // cancel root drift so he stays planted on the dais
        bp.root.updateMatrixWorld(true);
        const v = bp.hips.getWorldPosition(this._v || (this._v = new THREE.Vector3()));
        this.bossModel.holder.worldToLocal(v);
        bp.root.position.x -= v.x; bp.root.position.z -= v.z;
      }
    }

    // lights flicker
    for (const n of this.naveLights) n.l.intensity = n.base * (0.82 + 0.18 * Math.sin(t * 7 + n.seed) * Math.sin(t * 3.3 + n.seed * 2));
    for (const b of this.braziers) { const f = 0.85 + 0.15 * Math.sin(t * 9 + b.seed) * Math.sin(t * 4.1 + b.seed); b.sp.material.opacity = 0.9 * f; b.sp.scale.y = 2.1 * (0.9 + 0.1 * f); }
    this.fire.intensity = 9 + Math.sin(t * 11) * 1.4 + Math.sin(t * 5.3) * 1.1;

    // boss phase look
    const flick = 0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.7);
    if (this.bossMat) { this.bossMat.emissiveIntensity = pm * 1.35 * flick; this.bossMat.color.setScalar(0.62 - pm * 0.32); }
    if (this.swordMat) this.swordMat.emissiveIntensity = pm * 0.9 * flick;
    const B = this.boss;
    B.lava1.intensity = pm * 34 * flick; B.lava2.intensity = pm * 22 * (1.7 - flick);
    B.moon.intensity = 64 * (1 - pm * 0.55); B.brim.intensity = 90 * (1 - pm * 0.8);
    B.brim.color.setRGB(0.43 + pm * 0.57, 0.55 - pm * 0.2, 1 - pm * 0.85);
    if (this.bossRing) this.bossRing.color.setRGB(0.56 + pm * 0.44, 0.65 - pm * 0.3, 0.85 - pm * 0.75);
    if (this.bossRune) this.bossRune.uniforms.uHeat.value = pm;
    this.bladeFire.g.visible = pm > 0.01;
    this.bladeFire.mat.uniforms.uIgnite.value = pm;
    this.bladeFire.mat.uniforms.uTime.value = t;
    const inBoss = ['abyss', 'codex', 'combat'].includes(this.section);
    this.embers.uniforms.uAmount.value = damp(this.embers.uniforms.uAmount.value, inBoss ? 0.35 + pm * 0.65 : this.section === 'wanderer' ? 0.5 : 0.42, 2, dt);
    this.embers.uniforms.uRise.value = 1 + pm * 0.8 * (inBoss ? 1 : 0);
    if (this.bloom) this.bloom.strength = 0.62 + (inBoss ? pm * 0.55 : 0);
    this.scene.fog.color.setRGB(0.024 + (inBoss ? pm * 0.03 : 0), 0.024, 0.035 - (inBoss ? pm * 0.015 : 0));
    this.scene.background.copy(this.scene.fog.color);

    // uniforms
    for (const u of [this.embers, this.ash]) { u.uniforms.uTime.value = t; u.uniforms.uCam.value.copy(cam.position); }
    for (const r of this.runes) r.uniforms.uTime.value = t;
    this.door.material.uniforms.uTime.value = t; this.shaftMat.uniforms.uTime.value = t;

    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, cam);
  }
}
