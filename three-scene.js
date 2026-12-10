/**
 * ASHEN THRONE — Procedural 3D Gothic Cathedral Corridor & Bloom Engine
 * Renders a deep stone gothic nave along the Z-axis with pointed arches,
 * ribbed pillars, drifting masonry shards, rising glowing embers,
 * dynamic spotlights, scroll-driven camera flight, and UnrealBloomPass.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const COLOR_VOID = new THREE.Color('#040406');
const COLOR_FOG_ABYSS = new THREE.Color('#130403');
const COLOR_GOLD = new THREE.Color('#C8A96E');
const COLOR_GOLD_DIM = new THREE.Color('#8E7448');
const COLOR_FLAME_DEEP = new THREE.Color('#B83214');
const COLOR_FLAME_HOT = new THREE.Color('#FF5722');
const COLOR_ASH = new THREE.Color('#7A766E');

function createGlowSpriteTexture(core, mid) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, core);
  grad.addColorStop(0.28, mid);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class AshenCathedralScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;
    this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.rafId = null;
    this.isPaused = false;
    this.clock = new THREE.Clock();

    this.pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };

    // Scroll & phase driven interpolation state
    this.state = {
      scrollProgress: 0,
      smoothScroll: 0,
      bossPhase: 1,
      tone: 'hero', // 'hero' | 'world' | 'protagonist' | 'boss' | 'combat' | 'credits'
      emberSpeed: 1.0,
      targetEmberSpeed: 1.0,
      bloomStrength: 0.68,
      targetBloomStrength: 0.68,
      lightColor: COLOR_GOLD.clone(),
      targetLightColor: COLOR_GOLD.clone(),
      emberColor: COLOR_GOLD.clone(),
      targetEmberColor: COLOR_GOLD.clone(),
      fogColor: COLOR_VOID.clone(),
      targetFogColor: COLOR_VOID.clone(),
      lightIntensity: 18,
      targetLightIntensity: 18,
      camRollTarget: 0,
      camRoll: 0,
      shakeTime: 0,
      shakeDuration: 0.35,
      shakeMagnitude: 0.42,
    };

    this._init();
  }

  _init() {
    if (!this.canvas) return;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: !this.isTouchDevice,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      this.canvas.style.display = 'none';
      return;
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.renderer.setClearColor(COLOR_VOID, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = COLOR_VOID.clone();
    this.scene.fog = new THREE.FogExp2(COLOR_VOID.getHex(), 0.045);

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.2, 140);
    this.camera.position.set(0, 3.2, 10);

    this._setupPostProcessing(width, height, dpr);
    this._setupLights();
    this._buildGothicCorridor();
    this._buildFloatingShards();
    this._buildEmbersAndAsh();
    this._bindEvents();
    this._animate();
  }

  _setupPostProcessing(width, height, dpr) {
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
      this.state.bloomStrength,
      0.72, // radius
      0.24  // threshold
    );
    this.composer.addPass(this.bloomPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);
  }

  _setupLights() {
    this.ambientLight = new THREE.AmbientLight(0x161418, 0.9);
    this.scene.add(this.ambientLight);

    // Sweeping cathedral spotlight travelling ahead of camera
    this.corridorSpot = new THREE.SpotLight(0xc8a96e, 22, 68, Math.PI * 0.34, 0.72, 1.35);
    this.corridorSpot.position.set(0, 11, 8);
    this.spotTarget = new THREE.Object3D();
    this.spotTarget.position.set(0, 2.2, -16);
    this.scene.add(this.spotTarget);
    this.corridorSpot.target = this.spotTarget;
    this.scene.add(this.corridorSpot);

    // Low altar hearth glow riding along the corridor floor
    this.hearthPoint = new THREE.PointLight(0xc8a96e, 14, 42, 1.6);
    this.hearthPoint.position.set(0, 1.2, -6);
    this.scene.add(this.hearthPoint);

    // Subtle secondary rim light chasing the pointer (desktop only)
    this.torchPoint = new THREE.PointLight(0xc8a96e, this.isTouchDevice ? 0 : 9, 28, 1.5);
    this.torchPoint.position.set(0, 3.2, 4);
    this.scene.add(this.torchPoint);
  }

  /**
   * Procedurally builds a monumental Gothic cathedral nave extending deep along -Z:
   * ribbed columns, pointed ogive arch ribs, clerestory beams, and dark obsidian floor.
   */
  _buildGothicCorridor() {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x15151a,
      roughness: 0.92,
      metalness: 0.12,
      flatShading: true,
    });

    const trimStoneMat = new THREE.MeshStandardMaterial({
      color: 0x1e1d22,
      roughness: 0.85,
      metalness: 0.22,
    });

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x070709,
      roughness: 0.34,
      metalness: 0.55,
    });

    this.corridorGroup = new THREE.Group();

    // Long obsidian cathedral nave floor
    const floorGeom = new THREE.PlaneGeometry(34, 175);
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -68);
    this.corridorGroup.add(floor);

    // Shared geometries for high-efficiency batching
    const pillarCoreGeom = new THREE.BoxGeometry(1.45, 16, 1.45);
    const pillarRibGeom = new THREE.BoxGeometry(0.45, 16.4, 0.45);
    const plinthGeom = new THREE.BoxGeometry(2.35, 1.6, 2.35);
    const capitalGeom = new THREE.BoxGeometry(2.15, 0.85, 2.15);
    const archRibSegGeom = new THREE.BoxGeometry(0.62, 4.9, 0.82);
    const keystoneGeom = new THREE.OctahedronGeometry(0.62, 0);
    const sconceGeom = new THREE.BoxGeometry(0.18, 0.55, 0.18);
    const emberCoreMat = new THREE.MeshBasicMaterial({ color: 0xc8a96e });
    this.sconceEmberMat = emberCoreMat;

    const archCount = 13;
    const spacing = 11.5;
    const halfWidth = 7.4;

    for (let i = 0; i < archCount; i++) {
      const z = 4 - i * spacing;
      const bay = new THREE.Group();
      bay.position.z = z;

      for (const side of [-1, 1]) {
        const x = side * halfWidth;

        // Main gothic pier
        const pillar = new THREE.Mesh(pillarCoreGeom, stoneMat);
        pillar.position.set(x, 8, 0);
        bay.add(pillar);

        // Attached Gothic shaft rib facing inward
        const rib = new THREE.Mesh(pillarRibGeom, trimStoneMat);
        rib.position.set(x - side * 0.72, 8, 0);
        bay.add(rib);

        // Heavy stone plinth & capital
        const plinth = new THREE.Mesh(plinthGeom, stoneMat);
        plinth.position.set(x, 0.8, 0);
        bay.add(plinth);

        const capital = new THREE.Mesh(capitalGeom, trimStoneMat);
        capital.position.set(x, 12.6, 0);
        bay.add(capital);

        // Pointed Gothic Ogive Arch Ribs rising from left & right capitals to apex
        const lowerArch = new THREE.Mesh(archRibSegGeom, stoneMat);
        lowerArch.position.set(side * 5.2, 14.3, 0);
        lowerArch.rotation.z = side * 0.46;
        bay.add(lowerArch);

        const upperArch = new THREE.Mesh(archRibSegGeom, trimStoneMat);
        upperArch.position.set(side * 2.15, 17.2, 0);
        upperArch.rotation.z = side * 0.92;
        bay.add(upperArch);

        // Subtle glowing pillar brazier ember (blooms via UnrealBloomPass)
        if (i % 2 === 1) {
          const brazier = new THREE.Mesh(sconceGeom, emberCoreMat);
          brazier.position.set(x - side * 1.05, 4.4, 0);
          bay.add(brazier);
        }
      }

      // Vault apex keystone
      const keystone = new THREE.Mesh(keystoneGeom, trimStoneMat);
      keystone.position.set(0, 18.6, 0);
      bay.add(keystone);

      this.corridorGroup.add(bay);
    }

    // Distant Throne Monolith silhouette at the end of the corridor
    const throneMat = new THREE.MeshStandardMaterial({
      color: 0x121116,
      roughness: 0.86,
      metalness: 0.2,
    });
    const monolith = new THREE.Mesh(new THREE.BoxGeometry(4.6, 15, 2.4), throneMat);
    monolith.position.set(0, 7.5, -142);
    this.corridorGroup.add(monolith);

    const altarGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 6.2),
      this.sconceEmberMat
    );
    altarGlow.position.set(0, 5.2, -140.7);
    this.corridorGroup.add(altarGlow);

    this.scene.add(this.corridorGroup);
  }

  /**
   * Fractured dark gothic stone shards suspended in mid-air throughout the nave.
   */
  _buildFloatingShards() {
    const count = this.isTouchDevice ? 22 : 48;
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x19181f,
      roughness: 0.88,
      metalness: 0.16,
      flatShading: true,
    });

    const geometries = [
      new THREE.DodecahedronGeometry(0.55, 0),
      new THREE.OctahedronGeometry(0.48, 0),
      new THREE.TetrahedronGeometry(0.62, 0),
    ];

    this.shards = [];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geometries[i % geometries.length], shardMat);
      const side = i % 2 === 0 ? -1 : 1;
      const spreadX = side * (2.6 + Math.random() * 5.8);
      const baseY = 1.6 + Math.random() * 9.5;
      const z = 4 - Math.random() * 140;

      mesh.position.set(spreadX, baseY, z);
      const sx = 0.45 + Math.random() * 1.1;
      const sy = 0.7 + Math.random() * 2.1;
      const sz = 0.45 + Math.random() * 1.1;
      mesh.scale.set(sx, sy, sz);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);

      mesh.userData = {
        baseY,
        amp: 0.25 + Math.random() * 0.45,
        freq: 0.35 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        rotX: (Math.random() - 0.5) * 0.22,
        rotY: (Math.random() - 0.5) * 0.28,
      };
      this.shards.push(mesh);
      this.scene.add(mesh);
    }
  }

  _buildEmbersAndAsh() {
    // 1) Luminous rising embers (picked up by UnrealBloomPass)
    const emberCount = this.isTouchDevice ? 140 : 320;
    this.emberCount = emberCount;

    const ePos = new Float32Array(emberCount * 3);
    const eVel = new Float32Array(emberCount * 3);
    const ePhase = new Float32Array(emberCount);

    for (let i = 0; i < emberCount; i++) {
      const i3 = i * 3;
      ePos[i3] = (Math.random() - 0.5) * 18;
      ePos[i3 + 1] = Math.random() * 16;
      ePos[i3 + 2] = 10 - Math.random() * 145;

      eVel[i3] = (Math.random() - 0.5) * 0.35;
      eVel[i3 + 1] = 0.65 + Math.random() * 1.65;
      eVel[i3 + 2] = (Math.random() - 0.5) * 0.3;
      ePhase[i] = Math.random() * Math.PI * 2;
    }

    const eGeom = new THREE.BufferGeometry();
    eGeom.setAttribute('position', new THREE.BufferAttribute(ePos, 3));

    const emberTex = createGlowSpriteTexture('rgba(255,248,230,1)', 'rgba(255,140,66,0.72)');
    this.emberMat = new THREE.PointsMaterial({
      size: this.isTouchDevice ? 0.38 : 0.32,
      map: emberTex,
      color: COLOR_GOLD.clone(),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.emberVel = eVel;
    this.emberPhase = ePhase;
    this.embers = new THREE.Points(eGeom, this.emberMat);
    this.scene.add(this.embers);

    // 2) Slow drifting gothic ash
    const ashCount = this.isTouchDevice ? 120 : 280;
    this.ashCount = ashCount;
    const aPos = new Float32Array(ashCount * 3);
    const aDrift = new Float32Array(ashCount * 3);
    const aPhase = new Float32Array(ashCount);

    for (let i = 0; i < ashCount; i++) {
      const i3 = i * 3;
      aPos[i3] = (Math.random() - 0.5) * 22;
      aPos[i3 + 1] = Math.random() * 16;
      aPos[i3 + 2] = 10 - Math.random() * 145;

      aDrift[i3] = (Math.random() - 0.5) * 0.25;
      aDrift[i3 + 1] = -(0.14 + Math.random() * 0.28);
      aDrift[i3 + 2] = (Math.random() - 0.5) * 0.18;
      aPhase[i] = Math.random() * Math.PI * 2;
    }

    const aGeom = new THREE.BufferGeometry();
    aGeom.setAttribute('position', new THREE.BufferAttribute(aPos, 3));

    const ashTex = createGlowSpriteTexture('rgba(200,196,188,0.65)', 'rgba(122,118,110,0.22)');
    this.ashMat = new THREE.PointsMaterial({
      size: 0.22,
      map: ashTex,
      color: COLOR_ASH.clone(),
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.ashDrift = aDrift;
    this.ashPhase = aPhase;
    this.ash = new THREE.Points(aGeom, this.ashMat);
    this.scene.add(this.ash);
  }

  _bindEvents() {
    this._onResize = () => {
      if (!this.renderer || !this.camera || !this.composer) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
      this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    };
    window.addEventListener('resize', this._onResize, { passive: true });

    if (!this.isTouchDevice) {
      this._onPointerMove = (e) => {
        this.pointer.targetX = (e.clientX / window.innerWidth) * 2 - 1;
        this.pointer.targetY = -(e.clientY / window.innerHeight) * 2 + 1;
      };
      window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    }

    this._onVisibility = () => {
      this.isPaused = document.hidden;
      if (!this.isPaused) this.clock.getDelta();
    };
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  /**
   * Updated continuously by Lenis / GSAP ScrollTrigger (0.0 -> 1.0).
   */
  setScrollProgress(progress) {
    this.state.scrollProgress = Math.max(0, Math.min(1, progress));
  }

  setSectionTone(tone) {
    this.state.tone = tone;
    this._recomputeTargets();
  }

  /**
   * Phase II Boss Awakening:
   * - 3x rising ember speed
   * - Intense UnrealBloomPass surge
   * - Crimson #B83214 / #FF5722 lighting & abyssal fog shift
   * - 0.35s heavy 3D camera shake
   */
  setBossPhase(phase) {
    const next = phase === 2 ? 2 : 1;
    const awakening = next === 2 && this.state.bossPhase !== 2;
    this.state.bossPhase = next;
    if (awakening) {
      this.state.shakeTime = this.state.shakeDuration;
    }
    this._recomputeTargets();
  }

  _recomputeTargets() {
    const { tone, bossPhase } = this.state;

    if (bossPhase === 2) {
      this.state.targetEmberSpeed = 3.0;
      this.state.targetBloomStrength = 1.65;
      this.state.targetLightColor.copy(COLOR_FLAME_DEEP);
      this.state.targetEmberColor.copy(COLOR_FLAME_HOT);
      this.state.targetFogColor.copy(COLOR_FOG_ABYSS);
      this.state.targetLightIntensity = 48;
      this.state.camRollTarget = 0.018;
      return;
    }

    this.state.camRollTarget = 0;

    switch (tone) {
      case 'world':
        this.state.targetEmberSpeed = 0.85;
        this.state.targetBloomStrength = 0.62;
        this.state.targetLightColor.copy(COLOR_GOLD_DIM);
        this.state.targetEmberColor.copy(COLOR_GOLD);
        this.state.targetFogColor.copy(COLOR_VOID);
        this.state.targetLightIntensity = 16;
        break;
      case 'protagonist':
        this.state.targetEmberSpeed = 1.05;
        this.state.targetBloomStrength = 0.72;
        this.state.targetLightColor.copy(COLOR_GOLD);
        this.state.targetEmberColor.copy(COLOR_GOLD);
        this.state.targetFogColor.set('#060609');
        this.state.targetLightIntensity = 22;
        break;
      case 'boss':
        this.state.targetEmberSpeed = 1.35;
        this.state.targetBloomStrength = 0.88;
        this.state.targetLightColor.set('#9E4A2C');
        this.state.targetEmberColor.set('#D67442');
        this.state.targetFogColor.set('#0A0505');
        this.state.targetLightIntensity = 26;
        break;
      case 'combat':
        this.state.targetEmberSpeed = 0.9;
        this.state.targetBloomStrength = 0.58;
        this.state.targetLightColor.copy(COLOR_GOLD_DIM);
        this.state.targetEmberColor.copy(COLOR_GOLD);
        this.state.targetFogColor.copy(COLOR_VOID);
        this.state.targetLightIntensity = 15;
        break;
      default:
        this.state.targetEmberSpeed = 1.0;
        this.state.targetBloomStrength = 0.68;
        this.state.targetLightColor.copy(COLOR_GOLD);
        this.state.targetEmberColor.copy(COLOR_GOLD);
        this.state.targetFogColor.copy(COLOR_VOID);
        this.state.targetLightIntensity = 20;
        break;
    }
  }

  _animate() {
    this.rafId = requestAnimationFrame(() => this._animate());
    if (this.isPaused || !this.composer) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    const motion = this.prefersReducedMotion ? 0.25 : 1.0;
    const lerp = Math.min(1, dt * 3.0);

    // Smoothly interpolate scene parameters
    this.state.smoothScroll += (this.state.scrollProgress - this.state.smoothScroll) * Math.min(1, dt * 5.2);
    this.state.emberSpeed += (this.state.targetEmberSpeed - this.state.emberSpeed) * lerp;
    this.state.bloomStrength += (this.state.targetBloomStrength - this.state.bloomStrength) * lerp;
    this.state.lightIntensity += (this.state.targetLightIntensity - this.state.lightIntensity) * lerp;
    this.state.lightColor.lerp(this.state.targetLightColor, lerp);
    this.state.emberColor.lerp(this.state.targetEmberColor, lerp);
    this.state.fogColor.lerp(this.state.targetFogColor, lerp);
    this.state.camRoll += (this.state.camRollTarget - this.state.camRoll) * lerp;

    // Apply Bloom & Lighting
    const phasePulse = this.state.bossPhase === 2 ? Math.sin(elapsed * 6.5) * 0.14 : 0;
    this.bloomPass.strength = this.state.bloomStrength + phasePulse;

    this.scene.fog.color.copy(this.state.fogColor);
    this.scene.background.copy(this.state.fogColor);
    this.emberMat.color.copy(this.state.emberColor);
    if (this.sconceEmberMat) this.sconceEmberMat.color.copy(this.state.emberColor);

    // Pointer smoothing
    if (!this.isTouchDevice) {
      this.pointer.x += (this.pointer.targetX - this.pointer.x) * Math.min(1, dt * 4.5);
      this.pointer.y += (this.pointer.targetY - this.pointer.y) * Math.min(1, dt * 4.5);
    }

    // Z-axis Camera Flight down the Gothic Corridor (z: +10 -> -108)
    const camZ = 10 - this.state.smoothScroll * 118;
    const swayX = Math.sin(elapsed * 0.35) * 0.22 * motion + this.pointer.x * 0.85;
    const swayY = 3.25 + Math.cos(elapsed * 0.28) * 0.16 * motion + this.pointer.y * 0.45;

    // Heavy 0.35s 3D Camera Shake on Boss Phase II Awakening
    let shakeX = 0;
    let shakeY = 0;
    if (this.state.shakeTime > 0) {
      this.state.shakeTime = Math.max(0, this.state.shakeTime - dt);
      const decay = this.state.shakeTime / this.state.shakeDuration;
      const amp = this.state.shakeMagnitude * decay * decay;
      shakeX = (Math.random() - 0.5) * 2 * amp;
      shakeY = (Math.random() - 0.5) * 2 * amp;
    }

    this.camera.position.set(swayX + shakeX, swayY + shakeY, camZ);
    this.camera.lookAt(
      this.pointer.x * 1.1,
      3.0 + this.pointer.y * 0.35,
      camZ - 26
    );
    this.camera.rotation.z += this.state.camRoll;

    // Move corridor spotlights with camera flight
    this.corridorSpot.position.set(this.pointer.x * 2.5, 11.5, camZ - 3);
    this.spotTarget.position.set(0, 2.2, camZ - 24);
    this.corridorSpot.color.copy(this.state.lightColor);
    this.corridorSpot.intensity = this.state.lightIntensity + Math.sin(elapsed * 4.2) * 1.6;

    this.hearthPoint.position.set(0, 1.35, camZ - 14);
    this.hearthPoint.color.copy(this.state.emberColor);
    this.hearthPoint.intensity = this.state.lightIntensity * 0.72 + Math.cos(elapsed * 5.6) * 1.2;

    if (!this.isTouchDevice) {
      this.torchPoint.position.set(this.pointer.x * 6, 3.4 + this.pointer.y * 2.5, camZ - 6);
      this.torchPoint.color.copy(this.state.emberColor);
      this.torchPoint.intensity = this.state.bossPhase === 2 ? 18 : 9;
    }

    // Drift suspended Gothic stone shards
    for (const shard of this.shards) {
      const u = shard.userData;
      shard.position.y = u.baseY + Math.sin(elapsed * u.freq + u.phase) * u.amp * motion;
      shard.rotation.x += u.rotX * dt * motion;
      shard.rotation.y += u.rotY * dt * motion;
    }

    // Update rising luminous embers
    const ePos = this.embers.geometry.attributes.position.array;
    const speed = this.state.emberSpeed * motion;
    const turb = this.state.bossPhase === 2 ? 2.4 : 1.0;

    for (let i = 0; i < this.emberCount; i++) {
      const i3 = i * 3;
      const ph = this.emberPhase[i];
      ePos[i3] += (this.emberVel[i3] + Math.sin(elapsed * 1.3 + ph) * 0.42 * turb) * dt;
      ePos[i3 + 1] += this.emberVel[i3 + 1] * speed * dt;
      ePos[i3 + 2] += Math.cos(elapsed * 0.8 + ph) * 0.25 * dt;

      if (ePos[i3 + 1] > 16.5) {
        ePos[i3 + 1] = 0.05;
        ePos[i3] = (Math.random() - 0.5) * 17;
      }
    }
    this.embers.geometry.attributes.position.needsUpdate = true;

    // Update drifting ash
    const aPos = this.ash.geometry.attributes.position.array;
    for (let i = 0; i < this.ashCount; i++) {
      const i3 = i * 3;
      const ph = this.ashPhase[i];
      aPos[i3] += (this.ashDrift[i3] + Math.sin(elapsed * 0.45 + ph) * 0.22) * dt * motion;
      aPos[i3 + 1] += this.ashDrift[i3 + 1] * dt * motion;
      if (aPos[i3 + 1] < 0) {
        aPos[i3 + 1] = 16.5;
        aPos[i3] = (Math.random() - 0.5) * 21;
      }
    }
    this.ash.geometry.attributes.position.needsUpdate = true;

    this.composer.render();
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    if (this._onPointerMove) window.removeEventListener('pointermove', this._onPointerMove);
    document.removeEventListener('visibilitychange', this._onVisibility);
    if (this.composer) this.composer.dispose();
    if (this.renderer) this.renderer.dispose();
  }
}
