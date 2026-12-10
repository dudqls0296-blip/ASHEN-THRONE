/**
 * ASHEN THRONE — 3D Studio Showcase Viewer (GLB + GLSL Studio Rim-Light Stage)
 * Loads Unity-exported .glb models via GLTFLoader + DRACOLoader + OrbitControls
 * with 3-point studio rim lighting. When .glb is absent (checked via manifest.json
 * to prevent HTTP 404 console errors), mounts the studio .png inside a real Three.js
 * 3D stage with a custom GLSL grazing spotlight/rim-light shader, obsidian floor
 * reflection, contact shadow, and floating atmospheric studio fog/embers.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const DRACO_DECODER_URL = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

export const STUDIO_ASSETS = {
  wanderer: {
    key: 'wanderer',
    glb: 'assets/models/wanderer.glb',
    png: 'assets/wanderer.png',
    label: 'THE WANDERER',
    sublabel: '재를 짊어진 방랑 기사',
    planeScale: [5.4, 3.04],
    yOffset: 0.08,
    floorY: -1.24,
  },
  'sword-basic': {
    key: 'sword-basic',
    glb: 'assets/models/sword-basic.glb',
    png: 'assets/sword-basic.png',
    label: 'IRON GREATSWORD',
    sublabel: '발덴무어 제식 철제 대검',
    planeScale: [5.2, 2.92],
    yOffset: 0.06,
    floorY: -1.26,
  },
  boss: {
    key: 'boss',
    glb: 'assets/models/boss.glb',
    png: 'assets/boss-phase1.png',
    label: 'THE KNIGHT OF THE ABYSS',
    sublabel: '심연의 기사 — 침묵의 수호자',
    planeScale: [5.5, 3.1],
    yOffset: 0.06,
    floorY: -1.26,
  },
  'sword-abyss': {
    key: 'sword-abyss',
    glb: 'assets/models/sword-abyss.glb',
    png: 'assets/sword-abyss.png',
    label: 'ABYSSAL GREATSWORD',
    sublabel: '고딕 부조 문양 대검',
    planeScale: [5.2, 2.92],
    yOffset: 0.06,
    floorY: -1.26,
  },
};

let manifestPromise = null;

function loadModelManifest() {
  if (!manifestPromise) {
    const forceProbe = new URLSearchParams(window.location.search).get('probeGlb') === '1';
    manifestPromise = fetch('assets/models/manifest.json', { cache: 'no-cache' })
      .then((res) => (res.ok ? res.json() : { models: {} }))
      .then((data) => ({ ...data, forceProbe }))
      .catch(() => ({ models: {}, forceProbe }));
  }
  return manifestPromise;
}

/* ── Custom GLSL Studio Rim-Light & Matte-Keying Shader ── */
const STUDIO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STUDIO_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uLightPos;
  uniform float uTime;
  uniform float uFlame;
  uniform float uOpacity;
  uniform float uIsReflection;

  varying vec2 vUv;

  float getLuma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  void main() {
    vec2 uv = vUv;

    // Subtle rising heat shimmer distortion during Boss Phase II
    if (uFlame > 0.02) {
      float wave = sin(uv.y * 28.0 - uTime * 5.2 + uv.x * 8.0) * 0.0022 * uFlame;
      uv.x += wave * (1.0 - uv.y * 0.4);
    }

    vec4 tex = texture2D(uMap, uv);
    vec3 col = tex.rgb;
    float luma = getLuma(col);

    // Cleanly extract studio render from pure black studio backdrop (zero box edges)
    float radialFade = 1.0 - smoothstep(0.32, 0.50, distance(vUv, vec2(0.5, 0.48)));
    float subjectMask = smoothstep(0.018, 0.11, luma) * radialFade;

    if (subjectMask < 0.01) discard;

    // 4-tap luminance gradient -> metallic pseudo-normal for real grazing rim-light
    vec2 texel = vec2(0.0022, 0.0038);
    float lL = getLuma(texture2D(uMap, uv - vec2(texel.x, 0.0)).rgb);
    float lR = getLuma(texture2D(uMap, uv + vec2(texel.x, 0.0)).rgb);
    float lD = getLuma(texture2D(uMap, uv - vec2(0.0, texel.y)).rgb);
    float lU = getLuma(texture2D(uMap, uv + vec2(0.0, texel.y)).rgb);

    vec3 normal = normalize(vec3((lL - lR) * 4.8, (lD - lU) * 4.8, 0.55));
    float edgeHighlight = clamp(length(vec2(lL - lR, lD - lU)) * 3.4, 0.0, 1.0);

    // Real-time mouse-driven 3D studio spotlight vector
    vec3 lightDir = normalize(vec3(uLightPos.x - (vUv.x - 0.5) * 2.0, uLightPos.y - (vUv.y - 0.5) * 2.0, 0.65));
    float ndotl = max(dot(normal, lightDir), 0.0);

    // Grazing spotlight falloff across armor surface
    float spotDist = length((vUv - vec2(0.5)) * vec2(1.8, 1.2) - uLightPos * 0.52);
    float spotFalloff = exp(-spotDist * spotDist * 2.4);

    // Rim & specular colors (Antique Gold in Phase I -> Crimson Abyss Flame in Phase II)
    vec3 goldTint = vec3(0.784, 0.663, 0.431);       // #C8A96E
    vec3 flameDeep = vec3(0.722, 0.196, 0.078);      // #B83214
    vec3 flameHot = vec3(1.0, 0.341, 0.133);         // #FF5722
    vec3 rimColor = mix(goldTint, flameHot, uFlame);

    // Apply grazing specular sheen across armor plates & gothic relief engravings
    float specular = pow(ndotl, 3.0) * spotFalloff * (0.42 + luma * 0.9);
    float rim = edgeHighlight * (0.35 + spotFalloff * 0.85) * (0.55 + uFlame * 1.15);

    vec3 lit = col * (0.94 + spotFalloff * 0.24);
    lit += rimColor * specular * (0.72 + uFlame * 0.55);
    lit += mix(goldTint, flameDeep, uFlame) * rim * (0.48 + uFlame * 0.88);

    // Phase II deep crimson under-glow rising from below
    if (uFlame > 0.01) {
      float underGlow = (1.0 - smoothstep(0.05, 0.82, vUv.y)) * (0.35 + edgeHighlight * 0.9);
      float flicker = 0.88 + 0.12 * sin(uTime * 8.5 + vUv.x * 12.0);
      lit += mix(flameDeep, flameHot, luma) * underGlow * uFlame * 0.72 * flicker;
    }

    // Subtle lower mist veil grounding the figure into the studio floor
    float mist = (1.0 - smoothstep(0.0, 0.28, vUv.y)) * 0.35;
    vec3 mistColor = mix(vec3(0.03, 0.03, 0.04), vec3(0.18, 0.04, 0.02), uFlame);
    lit = mix(lit, mistColor, mist);

    float finalAlpha = subjectMask * uOpacity;

    if (uIsReflection > 0.5) {
      // Attenuated obsidian floor reflection fading quickly with depth
      float reflFade = pow(clamp(vUv.y, 0.0, 1.0), 2.8);
      lit *= 0.42;
      finalAlpha *= reflFade * 0.34;
    }

    gl_FragColor = vec4(lit, finalAlpha);
  }
`;

function createSoftDiscTexture(inner, outer) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

export class StudioModelViewer {
  /**
   * @param {HTMLElement} container
   * @param {{ initialAsset: string, phase?: 1|2 }} options
   */
  constructor(container, options = {}) {
    this.container = container;
    this.assetKey = options.initialAsset || 'wanderer';
    this.phase = options.phase === 2 ? 2 : 1;

    this.isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;

    this.mode = 'studio'; // 'glb' | 'studio'
    this.disposed = false;
    this.isVisible = false;
    this.initialized = false;
    this.rafId = null;
    this.clock = new THREE.Clock();

    this.pointer = { x: 0.25, y: 0.2, targetX: 0.25, targetY: 0.2 };
    this.flameState = { current: this.phase === 2 ? 1 : 0, target: this.phase === 2 ? 1 : 0 };
    this._colorGold = new THREE.Color('#C8A96E');
    this._colorCrimson = new THREE.Color('#FF5722');
    this._activeColor = new THREE.Color('#C8A96E');

    this.textureCache = new Map();
    this.textureLoader = new THREE.TextureLoader();

    this._buildShell();
    this._setupObserver();
  }

  _setupObserver() {
    const asset = STUDIO_ASSETS[this.assetKey];
    if (asset) {
      this.titleEl.textContent = asset.label;
      this.subEl.textContent = asset.sublabel;
    }

    const activateIfReady = () => {
      if (this.initialized || this.disposed) return;
      this.initialized = true;
      this._initThree();
      this._bindEvents();
      this.loadAsset(this.assetKey);
      this._startLoop();
    };

    if ('IntersectionObserver' in window) {
      this._io = new IntersectionObserver(
        (entries) => {
          const visible = entries[0]?.isIntersecting ?? false;
          this.isVisible = visible;
          if (visible) {
            activateIfReady();
            this.clock.getDelta();
          }
        },
        { rootMargin: '280px 0px' }
      );
      this._io.observe(this.container);
    } else {
      this.isVisible = true;
      activateIfReady();
    }
  }

  _buildShell() {
    this.container.classList.add('studio-viewer');
    this.container.dataset.phase = String(this.phase);

    this.container.innerHTML = `
      <div class="studio-stage">
        <canvas class="studio-canvas" aria-label="3D Studio Stage"></canvas>
        <div class="studio-hud-top">
          <span class="studio-mode-tag">
            <i class="studio-dot" aria-hidden="true"></i>
            <span class="studio-mode-text">3D STUDIO STAGE</span>
          </span>
        </div>
        <div class="studio-hud-bottom">
          <div class="studio-label-group">
            <span class="studio-title"></span>
            <span class="studio-sub"></span>
          </div>
          <span class="studio-cue"></span>
        </div>
      </div>
    `;

    this.stageEl = this.container.querySelector('.studio-stage');
    this.canvasEl = this.container.querySelector('.studio-canvas');
    this.modeTextEl = this.container.querySelector('.studio-mode-text');
    this.titleEl = this.container.querySelector('.studio-title');
    this.subEl = this.container.querySelector('.studio-sub');
    this.cueEl = this.container.querySelector('.studio-cue');
  }

  _initThree() {
    const w = this.stageEl.clientWidth || 520;
    const h = this.stageEl.clientHeight || 560;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvasEl,
        antialias: !this.isTouchDevice,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x040406, 0.085);

    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 40);
    this.camera.position.set(0, 0.18, 5.1);

    // 3-Point Studio Rim Lighting (for .glb models & floor highlights)
    this.ambient = new THREE.AmbientLight(0x2c2824, 0.85);
    this.scene.add(this.ambient);

    this.keyLight = new THREE.SpotLight(0xffe7c2, 16, 18, Math.PI * 0.28, 0.75, 1.4);
    this.keyLight.position.set(2.8, 3.4, 4.2);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xc8a96e, 2.2);
    this.rimLight.position.set(-3.4, 2.0, -2.5);
    this.scene.add(this.rimLight);

    this.backRim = new THREE.PointLight(0xc8a96e, 5.5, 12, 1.6);
    this.backRim.position.set(0, 0.6, -1.6);
    this.scene.add(this.backRim);

    // Dark Reflective Studio Pedestal / Floor Shadow Disc
    const shadowTex = createSoftDiscTexture('rgba(0,0,0,0.88)', 'rgba(0,0,0,0)');
    const floorShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.6),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.set(0, -1.27, 0);
    this.scene.add(floorShadow);

    // Subtle glowing floor pool under the subject (Gold -> Crimson Flame in Phase II)
    const poolTex = createSoftDiscTexture('rgba(200,169,110,0.34)', 'rgba(0,0,0,0)');
    this.floorPoolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      color: new THREE.Color('#C8A96E'),
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.floorPool = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.2), this.floorPoolMat);
    this.floorPool.rotation.x = -Math.PI / 2;
    this.floorPool.position.set(0, -1.26, -0.1);
    this.scene.add(this.floorPool);

    // Studio Atmospheric Mist & Rising Ember Motes
    this._createStudioEmbers();

    // GLSL Studio Plane Group (used when .glb is absent)
    this.studioPlaneGroup = new THREE.Group();
    this.scene.add(this.studioPlaneGroup);

    this.studioUniforms = {
      uMap: { value: null },
      uLightPos: { value: new THREE.Vector2(0.25, 0.2) },
      uTime: { value: 0 },
      uFlame: { value: this.flameState.current },
      uOpacity: { value: 1.0 },
      uIsReflection: { value: 0.0 },
    };

    const mainMat = new THREE.ShaderMaterial({
      vertexShader: STUDIO_VERTEX_SHADER,
      fragmentShader: STUDIO_FRAGMENT_SHADER,
      uniforms: this.studioUniforms,
      transparent: true,
      depthWrite: false,
    });

    this.reflectionUniforms = {
      ...this.studioUniforms,
      uIsReflection: { value: 1.0 },
    };

    const reflMat = new THREE.ShaderMaterial({
      vertexShader: STUDIO_VERTEX_SHADER,
      fragmentShader: STUDIO_FRAGMENT_SHADER,
      uniforms: this.reflectionUniforms,
      transparent: true,
      depthWrite: false,
    });

    this.subjectPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mainMat);
    this.reflectionPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), reflMat);
    this.reflectionPlane.rotation.x = -Math.PI / 2;
    this.reflectionPlane.scale.y = -1;

    this.studioPlaneGroup.add(this.subjectPlane);
    this.studioPlaneGroup.add(this.reflectionPlane);

    // Group for real .glb models
    this.glbGroup = new THREE.Group();
    this.scene.add(this.glbGroup);
  }

  _createStudioEmbers() {
    const count = this.isTouchDevice ? 22 : 44;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 4.2;
      pos[i * 3 + 1] = -1.2 + Math.random() * 3.0;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 2.4;
      vel[i] = 0.16 + Math.random() * 0.35;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const tex = createSoftDiscTexture('rgba(255,244,218,1)', 'rgba(255,100,40,0)');
    this.studioEmberMat = new THREE.PointsMaterial({
      size: 0.085,
      map: tex,
      color: new THREE.Color('#C8A96E'),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.studioEmberVel = vel;
    this.studioEmbers = new THREE.Points(geom, this.studioEmberMat);
    this.scene.add(this.studioEmbers);
  }

  _bindEvents() {
    if (!this.isTouchDevice) {
      this._onPointerMove = (e) => {
        const rect = this.stageEl.getBoundingClientRect();
        this.pointer.targetX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.targetY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      };
      this._onPointerLeave = () => {
        this.pointer.targetX = 0.22;
        this.pointer.targetY = 0.18;
      };
      this.stageEl.addEventListener('pointermove', this._onPointerMove, { passive: true });
      this.stageEl.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
    }

    this._resizeObserver = new ResizeObserver(() => {
      if (!this.renderer || !this.stageEl) return;
      const w = this.stageEl.clientWidth;
      const h = this.stageEl.clientHeight;
      if (w > 0 && h > 0) {
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(w, h, false);
      }
    });
    this._resizeObserver.observe(this.stageEl);
  }

  async loadAsset(assetKey) {
    const asset = STUDIO_ASSETS[assetKey];
    if (!asset) return;

    this.assetKey = assetKey;
    this.titleEl.textContent = asset.label;
    this.subEl.textContent = asset.sublabel;

    if (!this.renderer) return;

    const manifest = await loadModelManifest();
    const shouldLoadGlb =
      Boolean(manifest.models && manifest.models[assetKey]) || Boolean(manifest.forceProbe);

    if (shouldLoadGlb) {
      const glbPath = (manifest.paths && manifest.paths[assetKey]) || asset.glb;
      const ok = await this._tryLoadGlb(glbPath);
      if (ok) return;
    }

    this._loadStudioPng(asset);
  }

  async _tryLoadGlb(glbPath) {
    try {
      const loader = new GLTFLoader();
      const draco = new DRACOLoader();
      draco.setDecoderPath(DRACO_DECODER_URL);
      loader.setDRACOLoader(draco);

      const gltf = await new Promise((resolve, reject) => {
        loader.load(glbPath, resolve, undefined, reject);
      });
      draco.dispose();

      if (this.disposed) return false;

      this.glbGroup.clear();
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const scale = 2.55 / (Math.max(size.x, size.y, size.z) || 1);
      model.scale.setScalar(scale);
      model.position.sub(center.multiplyScalar(scale));
      this.glbGroup.add(model);

      this.studioPlaneGroup.visible = false;
      this.glbGroup.visible = true;

      if (!this.controls) {
        this.controls = new OrbitControls(this.camera, this.canvasEl);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.055;
        this.controls.enablePan = false;
        this.controls.minDistance = 2.6;
        this.controls.maxDistance = 7.2;
        this.controls.minPolarAngle = Math.PI * 0.24;
        this.controls.maxPolarAngle = Math.PI * 0.56;
        this.controls.autoRotate = true;
        this.controls.autoRotateSpeed = 0.7;
      }
      this.controls.enabled = true;
      this.controls.reset();

      this.mode = 'glb';
      this.container.dataset.mode = 'glb';
      this.modeTextEl.textContent = '360° REALTIME 3D';
      this.cueEl.textContent = this.isTouchDevice ? 'DRAG · PINCH ZOOM' : 'DRAG TO ORBIT · SCROLL TO ZOOM';
      return true;
    } catch {
      return false;
    }
  }

  _loadStudioPng(asset) {
    this.mode = 'studio';
    this.container.dataset.mode = 'studio';
    this.glbGroup.visible = false;
    this.studioPlaneGroup.visible = true;
    if (this.controls) this.controls.enabled = false;

    this.modeTextEl.textContent = 'REALTIME RIM-LIGHT STAGE';
    this.cueEl.textContent = this.isTouchDevice ? 'STUDIO LIGHTING' : 'MOVE CURSOR — SWEEP STUDIO LIGHT';

    const applyTexture = (tex) => {
      if (this.disposed) return;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      this.studioUniforms.uMap.value = tex;

      const [pw, ph] = asset.planeScale;
      this.subjectPlane.scale.set(pw, ph, 1);
      this.subjectPlane.position.set(0, asset.yOffset, 0);

      this.reflectionPlane.scale.set(pw * 0.96, -ph * 0.62, 1);
      this.reflectionPlane.position.set(0, asset.floorY, 0.68);
    };

    if (this.textureCache.has(asset.png)) {
      applyTexture(this.textureCache.get(asset.png));
      return;
    }

    this.textureLoader.load(asset.png, (tex) => {
      this.textureCache.set(asset.png, tex);
      applyTexture(tex);
    });
  }

  setPhase(phase) {
    this.phase = phase === 2 ? 2 : 1;
    this.container.dataset.phase = String(this.phase);
    this.flameState.target = this.phase === 2 ? 1.0 : 0.0;
  }

  _startLoop() {
    const tick = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      if (!this.isVisible || !this.renderer) return;

      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;
      const lerp = Math.min(1, dt * 4.0);

      this.flameState.current += (this.flameState.target - this.flameState.current) * lerp;
      const f = this.flameState.current;

      // Smooth pointer spotlight sweep
      if (!this.isTouchDevice) {
        this.pointer.x += (this.pointer.targetX - this.pointer.x) * Math.min(1, dt * 6.0);
        this.pointer.y += (this.pointer.targetY - this.pointer.y) * Math.min(1, dt * 6.0);
      } else {
        // Autonomous gentle grazing studio sweep on touch devices
        this.pointer.x = Math.sin(elapsed * 0.65) * 0.45;
        this.pointer.y = 0.15 + Math.cos(elapsed * 0.5) * 0.18;
      }

      // Update GLSL shader uniforms
      this.studioUniforms.uTime.value = elapsed;
      this.studioUniforms.uFlame.value = f;
      this.studioUniforms.uLightPos.value.set(this.pointer.x, this.pointer.y);

      // Update studio lights & floor pool tint (zero per-frame allocations)
      this._activeColor.copy(this._colorGold).lerp(this._colorCrimson, f);

      this.floorPoolMat.color.copy(this._activeColor);
      this.floorPoolMat.opacity = 0.36 + f * 0.42 + Math.sin(elapsed * 3.8) * 0.05 * f;
      this.studioEmberMat.color.copy(this._activeColor);
      this.rimLight.color.copy(this._activeColor);
      this.rimLight.intensity = 2.2 + f * 3.2;
      this.backRim.color.copy(this._activeColor);
      this.backRim.intensity = 5.5 + f * 12.0;

      // Subtle 3D studio camera arc around the subject (no cheap 2D tilt!)
      if (this.mode === 'studio') {
        const targetCamX = this.pointer.x * 0.38;
        const targetCamY = 0.18 + this.pointer.y * 0.16;
        this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, dt * 4.5);
        this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, dt * 4.5);
        this.camera.position.z = 5.1;
        this.camera.lookAt(0, 0.05, 0);
      } else if (this.controls) {
        this.controls.autoRotateSpeed = 0.7 + f * 0.9;
        this.controls.update();
      }

      // Rise studio ember motes
      const eArr = this.studioEmbers.geometry.attributes.position.array;
      const eMult = 1 + f * 2.2;
      for (let i = 0; i < this.studioEmberVel.length; i++) {
        const i3 = i * 3;
        eArr[i3 + 1] += this.studioEmberVel[i] * eMult * dt;
        eArr[i3] += Math.sin(elapsed * 1.4 + i) * 0.08 * dt;
        if (eArr[i3 + 1] > 1.85) {
          eArr[i3 + 1] = -1.25;
          eArr[i3] = (Math.random() - 0.5) * 4.2;
        }
      }
      this.studioEmbers.geometry.attributes.position.needsUpdate = true;

      this.renderer.render(this.scene, this.camera);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this._resizeObserver) this._resizeObserver.disconnect();
    if (this._io) this._io.disconnect();
    if (this._onPointerMove) this.stageEl.removeEventListener('pointermove', this._onPointerMove);
    if (this._onPointerLeave) this.stageEl.removeEventListener('pointerleave', this._onPointerLeave);
    if (this.renderer) this.renderer.dispose();
  }
}
