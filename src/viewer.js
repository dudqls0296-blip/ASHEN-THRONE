// Reliquary — a single, studio-lit 3D case for the game's own models.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FILES = {
  wanderer:   'assets/models/wanderer.glb',
  greatsword: 'assets/models/sword-basic.glb',
  boss:       'assets/models/boss.glb',
  abyssSword: 'assets/models/sword-abyss.glb',
};

function emberSeams(mat, strength) {
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `
      #ifdef USE_EMISSIVEMAP
        vec4 emT = texture2D( emissiveMap, vEmissiveMapUv );
        float lum = dot( emT.rgb, vec3( .299, .587, .114 ) );
        float seam = smoothstep( .10, .0, lum );                 // only the darkest crevices burn
        float vein = smoothstep( .22, .06, lum ) * .35;
        totalEmissiveRadiance *= ( seam + vein ) * ${strength.toFixed(1)};
      #endif`);
  };
}
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

function loadGLB(loader, key) {
  return new Promise((resolve, reject) => {
    if (location.protocol === 'file:') {
      // opened from disk: fetch() is blocked, so each model also ships as a script payload
      window.__ashenGLB = window.__ashenGLB || {};
      const s = document.createElement('script');
      s.src = FILES[key] + '.js';
      s.onload = () => {
        const b64 = window.__ashenGLB[key]; delete window.__ashenGLB[key]; s.remove();
        if (!b64) return reject(new Error('empty ' + key));
        const bin = atob(b64), buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        loader.parse(buf.buffer, '', resolve, reject);
      };
      s.onerror = () => reject(new Error('missing ' + key));
      document.head.appendChild(s);
    } else loader.load(FILES[key], resolve, undefined, reject);
  });
}

export class Reliquary {
  constructor(canvas, { onStatus } = {}) {
    this.canvas = canvas;
    this.onStatus = onStatus || (() => {});
    this.items = {};
    this.pending = {};
    this.current = null;
    this.phase = 1; this.heat = 0;
    this.spin = 0; this.spinVel = 0; this.autoSpin = 0.12;
    this.active = false;
    this.clock = new THREE.Clock();
    this.loader = new GLTFLoader();

    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    const s = this.scene = new THREE.Scene();
    s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.28;
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.05, 50);
    this.target = new THREE.Vector3(0, 1, 0);
    this.camDist = 5; this.camDistGoal = 5;

    // studio lights: warm key from below-right (bonfire), cold rim behind, soft top
    const key = new THREE.SpotLight(0xffa267, 26, 12, 0.7, 0.8, 1.5); key.position.set(2.2, 1.0, 2.6);
    const rim = new THREE.SpotLight(0x8ea2ff, 46, 12, 0.6, 0.7, 1.5); rim.position.set(-2.4, 3.2, -2.6);
    const top = new THREE.SpotLight(0xfff0dc, 20, 12, 0.45, 0.9, 1.3); top.position.set(0.4, 5.5, 1.2);
    top.castShadow = true; top.shadow.mapSize.set(1024, 1024); top.shadow.bias = -0.0005; top.shadow.normalBias = 0.02;
    [key, rim, top].forEach(l => { l.target.position.set(0, 0.9, 0); s.add(l, l.target); });
    s.add(new THREE.HemisphereLight(0x6070a0, 0x120c08, 0.35));
    this.heatLight = new THREE.PointLight(0xff4a14, 0, 6, 1.6); this.heatLight.position.set(0.6, 0.6, 1.2); s.add(this.heatLight);
    this.lights = { key, rim };

    // shadow catcher only — no visible floor, the case background does that job
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShadowMaterial({ opacity: 0.5 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);

    this._ash();
    this._flame();
    this._drag();
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    new IntersectionObserver(([e]) => { this.active = e.isIntersecting; }, { rootMargin: '100px' }).observe(canvas);
    r.setAnimationLoop(() => this._tick());
  }

  _ash() {
    const n = 260, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * 4; p[i * 3 + 1] = Math.random() * 3.2; p[i * 3 + 2] = (Math.random() - .5) * 3; seed[i] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.ashMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, heat: { value: 0 }, px: { value: this.renderer.getPixelRatio() } },
      vertexShader: `attribute float seed; uniform float t, heat, px; varying float a; varying float s;
        void main(){ vec3 q = position; float sp = .08 + seed*.12 + heat*.35;
          q.y = mod(q.y + t*sp, 3.2); q.x += sin(t*.4 + seed*20.)*.15;
          vec4 mv = modelViewMatrix*vec4(q,1.); gl_Position = projectionMatrix*mv;
          a = smoothstep(0.,.4,q.y)*smoothstep(3.2,2.4,q.y)*(.35+.65*sin(t*2.+seed*40.)*.5+.5);
          s = seed; gl_PointSize = px*(1.5+seed*2.5+heat*2.)*(4./-mv.z); }`,
      fragmentShader: `uniform float heat; varying float a; varying float s;
        void main(){ float d = length(gl_PointCoord-.5); float m = smoothstep(.5,0.,d);
          vec3 ash = vec3(.75,.7,.64); vec3 emb = mix(vec3(1.,.42,.12), vec3(1.,.8,.5), s);
          vec3 c = mix(ash*.5, emb, clamp(heat + step(.86, s), 0., 1.));
          gl_FragColor = vec4(c, m*a*(.35+heat*.5)); }`,
    });
    this.scene.add(new THREE.Points(g, this.ashMat));
  }

  _flame() {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { t: { value: 0 }, reach: { value: 0 } },
      vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 v; uniform float t, reach;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
        float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}
        void main(){ float x=(v.x-.5)*2.; float f=fbm(vec2(x*2.4, v.y*6.-t*2.2));
          float body = 1.-abs(x)*(1.2+v.y*1.4); float sh = body-(1.-f)*.95+.18;
          float a = clamp(sh*1.7,0.,1.)*smoothstep(reach*1.05, reach*1.05-.22, v.y)*smoothstep(1.,.6,v.y);
          vec3 c = mix(vec3(1.,.28,.05), vec3(1.,.78,.42), clamp(sh*1.5,0.,1.));
          gl_FragColor = vec4(c*a*.9, a*.8); }`,
    });
    const geo = new THREE.PlaneGeometry(0.42, 1.9); geo.translate(0, 0.95, 0);
    const g = new THREE.Group(); const a = new THREE.Mesh(geo, mat), b = new THREE.Mesh(geo, mat); b.rotation.y = Math.PI / 2; g.add(a, b);
    g.visible = false; this.flame = { g, mat };
  }

  _drag() {
    let down = false, lx = 0;
    const c = this.canvas;
    c.addEventListener('pointerdown', e => { down = true; lx = e.clientX; c.setPointerCapture(e.pointerId); this.autoSpin = 0; });
    c.addEventListener('pointermove', e => { if (!down) return; this.spinVel += (e.clientX - lx) * 0.006; lx = e.clientX; });
    const up = () => { down = false; setTimeout(() => { if (!down) this.autoSpin = 0.12; }, 2500); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') this.spinVel -= .25; if (e.key === 'ArrowRight') this.spinVel += .25; });
    c.tabIndex = 0;
  }

  async _get(key) {
    if (this.items[key]) return this.items[key];
    if (!this.pending[key]) this.pending[key] = loadGLB(this.loader, key).then(gltf => (this.items[key] = this._prepare(key, gltf)));
    return this.pending[key];
  }

  _prepare(key, gltf) {
    const root = gltf.scene, holder = new THREE.Group(), pivot = new THREE.Group();
    holder.add(pivot); pivot.add(root);
    root.traverse(m => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
    const item = { key, holder, pivot, root, mixer: null, actions: {} };
    const box = () => new THREE.Box3().setFromObject(root);

    if (key === 'greatsword' || key === 'abyssSword') {
      root.rotation.z = Math.PI; // blade down, like a relic laid to rest
      root.updateMatrixWorld(true);
      const b = box(), c = b.getCenter(new THREE.Vector3());
      root.position.set(-c.x, -b.min.y + 0.02, -c.z);
      pivot.rotation.z = 0.0;
      if (key === 'abyssSword') {
        root.traverse(m => { if (m.isMesh) { const mt = m.material; mt.emissive = new THREE.Color(0xff5a1a); mt.emissiveMap = mt.map; mt.emissiveIntensity = 0; emberSeams(mt, 1.4); item.mat = mt; } });
        holder.add(this.flame.g); this.flame.g.position.y = 0.05; this.flame.g.scale.set(1, (b.max.y - b.min.y) / 1.9 * 0.78, 1);
      }
    } else {
      root.updateMatrixWorld(true);
      const b = box(); root.position.y -= b.min.y;
    }
    if (key === 'wanderer') {
      item.mixer = new THREE.AnimationMixer(root);
      gltf.animations.forEach(a => { item.actions[a.name] = item.mixer.clipAction(a); });
      this._play(item, 'Combat_Stance', 0);
    }
    if (key === 'boss') {
      root.traverse(m => { if (m.isMesh) { const mt = m.material; mt.color.setScalar(.6); mt.emissive = new THREE.Color(0xff4a12); mt.emissiveMap = mt.map; mt.emissiveIntensity = 0; emberSeams(mt, 4.0); item.mat = mt; } });
      const clip = gltf.animations.find(a => a.name === 'Sword_Judgment');
      if (clip) {
        item.mixer = new THREE.AnimationMixer(root);
        const a1 = item.mixer.clipAction(clip), a2 = item.mixer.clipAction(clip.clone());
        [a1, a2].forEach(a => { a.play(); a.paused = true; }); a1.time = 2.62; a2.time = 0.02;
        root.traverse(b => { if (b.isBone && b.name === 'Hips') item.hips = b; });
        item.pose = { a1, a2 };
      }
    }
    // frame: camera distance from the model's height
    root.updateMatrixWorld(true);
    const b = box(), h = b.max.y - b.min.y;
    item.frame = { y: h * 0.5, dist: h / (2 * Math.tan(THREE.MathUtils.degToRad(13))) * 1.32 };
    return item;
  }

  _play(item, name, fade = 0.4) {
    const next = item.actions[name]; if (!next) return;
    next.reset().setLoop(THREE.LoopRepeat, Infinity).play();
    if (item.playing && item.playing !== next) next.crossFadeFrom(item.playing, fade, true);
    item.playing = next;
  }
  motion(name) { const w = this.items.wanderer; if (w) this._play(w, name); }
  setPhase(n) { this.phase = n; }

  async show(key) {
    this.want = key;
    if (!this.items[key]) this.onStatus('loading');
    let item;
    try { item = await this._get(key); } catch (e) { console.warn(e); this.onStatus('error'); return; }
    if (this.want !== key) return;
    if (this.current) this.scene.remove(this.current.holder);
    this.scene.add(item.holder);
    this.current = item; this.spin = key.includes('word') ? 0.6 : -0.35; this.spinVel = 0;
    this.target.y = item.frame.y; this.camDistGoal = item.frame.dist; this.camDist = item.frame.dist * 1.08;
    this.onStatus('ready');
  }
  preload(keys) { keys.forEach(k => this._get(k).catch(() => {})); }

  resize() {
    const el = this.canvas.parentElement, w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  _tick() {
    const dt = Math.min(this.clock.getDelta(), 0.1), t = this.clock.elapsedTime;
    if (!this.active || !this.current) return;
    const it = this.current;
    const isBoss = it.key === 'boss' || it.key === 'abyssSword';
    this.heat = damp(this.heat, isBoss && this.phase === 2 ? 1 : 0, 2.4, dt);
    const flick = .85 + .15 * Math.sin(t * 13) * Math.sin(t * 7.3);

    this.spinVel *= Math.pow(0.03, dt);
    this.spin += this.spinVel + this.autoSpin * dt;
    it.pivot.rotation.y = this.spin;
    if (it.mixer && !it.pose) it.mixer.update(dt);
    if (it.pose) {
      it.pose.a1.setEffectiveWeight(1 - this.heat); it.pose.a2.setEffectiveWeight(this.heat);
      it.pose.a1.time = 2.62 + Math.sin(t * .7) * .012; it.pose.a2.time = .02 + Math.sin(t * 1.3) * .015;
      it.mixer.update(0);
      if (it.hips) { it.root.updateMatrixWorld(true); const v = it.hips.getWorldPosition(new THREE.Vector3()); it.pivot.worldToLocal(v); it.root.position.x -= v.x; it.root.position.z -= v.z; }
    }
    if (it.mat) { it.mat.emissiveIntensity = this.heat * (it.key === 'boss' ? 1.4 : 1.0) * flick; if (it.key === 'boss') it.mat.color.setScalar(.6 - this.heat * .38); }
    this.flame.g.visible = it.key === 'abyssSword' && this.heat > .02;
    this.flame.mat.uniforms.t.value = t; this.flame.mat.uniforms.reach.value = this.heat;
    this.heatLight.intensity = this.heat * 7 * flick;
    this.lights.rim.color.setRGB(.55 + this.heat * .35, .63 - this.heat * .2, 1 - this.heat * .6);
    this.ashMat.uniforms.t.value = t; this.ashMat.uniforms.heat.value = this.heat;

    this.camDist = damp(this.camDist, this.camDistGoal, 3, dt);
    const c = this.camera;
    c.position.set(Math.sin(.18) * this.camDist, this.target.y + this.camDist * .08, Math.cos(.18) * this.camDist);
    c.lookAt(0, this.target.y, 0);
    this.renderer.render(this.scene, c);
  }
}
