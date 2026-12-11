// Studio — turntable viewer that opens on the same composition as the studio renders
// (dark gradient plate, model centred), then lets the visitor spin it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const FILES = {
  greatsword: 'assets/models/sword-basic.glb',
  boss: 'assets/models/boss.glb',
  abyssSword: 'assets/models/sword-abyss.glb',
  wanderer: 'assets/models/wanderer.glb',
};
// framing that matches the renders: swords tilted tip-up-left, knights front-on in T-pose
const FRAME = {
  greatsword: { kind: 'blade', tilt: 0.46, fill: 0.72, look: { env: 1.4, normal: 1.3 } },
  abyssSword: { kind: 'blade', tilt: 0.46, fill: 0.72, look: { tint: 0.85, env: 1.5, normal: 1.5 } },
  boss:       { kind: 'body', fill: 0.78, arms: 0.62, look: { tint: 0.74, rough: 0.8, env: 1.8, normal: 1.6 } },
  wanderer:   { kind: 'body', fill: 0.72, arms: 0.0, look: { tint: 0.92, rough: 0.9, env: 1.4, normal: 1.4 } },
};

function loadGLB(loader, key) {
  return new Promise((resolve, reject) => {
    if (location.protocol === 'file:') {
      window.__ashenGLB = window.__ashenGLB || {};
      const map = { greatsword: 'greatsword', boss: 'boss', abyssSword: 'abyssSword', wanderer: 'wanderer' };
      const s = document.createElement('script');
      s.src = FILES[key] + '.js';
      s.onload = () => {
        const b64 = window.__ashenGLB[map[key]]; delete window.__ashenGLB[map[key]]; s.remove();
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

// a black studio with a few softboxes: metal reads dark with crisp highlight strips
function studioEnv() {
  const env = new THREE.Scene(); env.background = new THREE.Color(0x000000);
  const box = (w, h, x, y, z, ry, rx, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m);
  };
  box(6, 2.2, 0, 6, 1, 0, Math.PI / 2, 3.2);      // big top softbox
  box(1.0, 6, -5.5, 2, 1.5, Math.PI / 2.4, 0, 2.2); // left strip
  box(1.0, 6, 5.5, 2, -1.0, -Math.PI / 2.2, 0, 1.6); // right-back strip
  box(4, 1.2, 0, 1, 6, Math.PI, 0, 0.5);           // faint front fill
  box(14, 14, 0, -3, 0, 0, -Math.PI / 2, 0.035);   // floor bounce
  return env;
}

// lower a T-posed rig into a relaxed A-pose (arms ~35° down), like the reference renders
function relaxArms(root, angle) {
  const q = new THREE.Quaternion(), pq = new THREE.Quaternion();
  root.updateMatrixWorld(true);
  root.traverse(b => {
    if (!b.isBone) return;
    const n = b.name.toLowerCase().replace(/[^a-z]/g, '');
    const left = /^(mixamorig)?left(upper)?arm$/.test(n), right = /^(mixamorig)?right(upper)?arm$/.test(n);
    if (!left && !right) return;
    b.parent.getWorldQuaternion(pq);
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), left ? -angle : angle);
    b.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq));
    b.updateMatrixWorld(true);
  });
}

export class Studio {
  constructor(canvas) {
    this.canvas = canvas;
    this.items = {}; this.pending = {};
    this.current = null; this.active = false;
    this.spin = 0; this.vel = 0; this.auto = 0;
    this.clock = new THREE.Clock();
    this.loader = new GLTFLoader();

    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;

    const s = this.scene = new THREE.Scene();
    s.environment = new THREE.PMREMGenerator(r).fromScene(studioEnv(), 0.02).texture;
    s.environmentIntensity = 1.0;
    this.camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.05, 60);

    // neutral studio light, like the reference renders: soft white key from above, gentle fill, faint rim
    const key = new THREE.DirectionalLight(0xfff6ea, 2.6); key.position.set(1.4, 5.5, 3.0);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -0.0004;
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1, near: 0.5, far: 12 });
    const fill = new THREE.DirectionalLight(0xdfe6ff, 0.35); fill.position.set(-3, 2, 2);
    const rim = new THREE.DirectionalLight(0xffffff, 1.8); rim.position.set(-1.5, 3, -3.5);
    const rim2 = new THREE.DirectionalLight(0xffffff, 1.2); rim2.position.set(2, 2.5, -3);
    s.add(key, fill, rim, rim2, new THREE.HemisphereLight(0x9aa0aa, 0x050505, 0.08));

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.55 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor); this.floor = floor;

    this._input();
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    new IntersectionObserver(([e]) => { this.active = e.isIntersecting; }, { rootMargin: '200px' }).observe(canvas);
    r.setAnimationLoop(() => this._tick());
  }

  _input() {
    const c = this.canvas; let down = false, lx = 0, moved = 0;
    c.addEventListener('pointerdown', e => { down = true; moved = 0; lx = e.clientX; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - lx; moved += Math.abs(dx); this.vel += dx * 0.006; lx = e.clientX; if (moved > 4) this.auto = 0; });
    const up = () => { down = false; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('dblclick', () => this.reset());
    c.tabIndex = 0;
    c.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') this.vel -= .2; if (e.key === 'ArrowRight') this.vel += .2; if (e.key === ' ') { e.preventDefault(); this.toggleAuto(); } });
  }

  toggleAuto() { this.auto = this.auto ? 0 : 0.45; return !!this.auto; }
  play() { this.auto = 0.45; }
  reset() { this.spin = 0; this.vel = 0; this.swing = 0; this.lean = 0; this.t = 0; }

  _prepare(key, gltf) {
    const root = gltf.scene, f = FRAME[key];
    root.traverse(m => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; if (m.material) m.material.envMapIntensity = 1.1; } });
    // show the knights in their modelling (bind) pose, like the reference renders
    root.traverse(m => { if (m.isSkinnedMesh && m.skeleton) m.skeleton.pose(); });
    if (f.arms) relaxArms(root, f.arms);
    if (f.look) root.traverse(m => { if (m.isMesh && m.material) {
      const mt = m.material; if (f.look.tint != null) mt.color.multiplyScalar(f.look.tint);
      if (f.look.rough != null) mt.roughness = f.look.rough; if (f.look.env != null) mt.envMapIntensity = f.look.env;
      if (mt.normalScale && f.look.normal) mt.normalScale.setScalar(f.look.normal);
    } });
    const tilt = new THREE.Group(), spin = new THREE.Group();
    tilt.add(spin); spin.add(root);
    root.updateMatrixWorld(true);
    let b = new THREE.Box3().setFromObject(root), c = b.getCenter(new THREE.Vector3());
    if (f.kind === 'blade') {
      root.position.sub(c);                       // spin around the blade's own axis
      tilt.rotation.z = f.tilt;                   // tip leans up-left, as in the render
      tilt.position.y = 1.0;
    } else {
      root.position.x -= c.x; root.position.z -= c.z; root.position.y -= b.min.y;
    }
    tilt.updateMatrixWorld(true);
    b = new THREE.Box3().setFromObject(tilt);
    const h = b.max.y - b.min.y, mid = (b.max.y + b.min.y) / 2;
    return { key, f, tilt, spin, mid, h, blade: f.kind === 'blade' };
  }

  async load(key) {
    if (this.items[key]) return this.items[key];
    if (!this.pending[key]) this.pending[key] = loadGLB(this.loader, key).then(g => (this.items[key] = this._prepare(key, g)));
    return this.pending[key];
  }

  async show(key) {
    this.want = key;
    const it = await this.load(key);
    if (this.want !== key) return null;
    if (this.current) this.scene.remove(this.current.tilt);
    this.scene.add(it.tilt); this.current = it; this.reset();
    // blades float (no floor shadow); knights stand on the floor
    this.floor.visible = !it.blade;
    this.frame();
    return it;
  }

  frame() {
    const it = this.current; if (!it) return;
    const cam = this.camera;
    const dist = (it.h / it.f.fill) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    cam.position.set(0, it.mid + (it.blade ? 0 : dist * 0.04), dist);
    cam.lookAt(0, it.mid, 0);
  }

  resize() {
    const el = this.canvas.parentElement, w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // keep the same vertical framing on narrow screens by widening the lens
    this.camera.fov = w / h < 1 ? 40 : 28;
    this.camera.updateProjectionMatrix();
    this.frame();
  }

  _tick() {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if (!this.active || !this.current) return;
    this.vel *= Math.pow(0.05, dt);
    this.spin += this.vel;
    const it = this.current;
    if (this.auto) {
      this.t = (this.t || 0) + dt;
      if (it.blade) { this.swing = Math.sin(this.t * 0.9) * 1.15; this.lean = Math.sin(this.t * 0.45) * 0.12; }  // sway, show both faces
      else { this.swing = (this.swing || 0) + this.auto * dt; this.lean = 0; }
    } else { this.swing = (this.swing || 0) * Math.pow(0.2, dt); this.lean = (this.lean || 0) * Math.pow(0.2, dt); if (!it.blade) this.swing = 0; }
    it.spin.rotation.y = this.spin + (this.swing || 0);
    it.spin.rotation.x = this.lean || 0;
    this.renderer.render(this.scene, this.camera);
  }
}
