import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import {
  createDustTexture,
  createFlowerAtlasTexture,
  createLeafAtlasTexture,
  createLightRayTexture,
} from './textures';
import { createValleyPath, getTerrainHeight } from './terrain';
import {
  BOTANICAL_FRAGMENT_SHADER,
  BOTANICAL_VERTEX_SHADER,
  DUST_FRAGMENT_SHADER,
  DUST_VERTEX_SHADER,
  SplitRgbNoiseVignetteShader,
} from './shaders';

const _pos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class ValleyEngine {
  private container: HTMLElement;
  private onLoaded: () => void;
  private onIntroDone: () => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private postPass: ShaderPass | null = null;

  private isSoftwareGl = false;
  private isDisposed = false;
  private frameId = 0;
  private clock = new THREE.Clock();

  private curve!: THREE.CatmullRomCurve3;
  private pathSamples: THREE.Vector3[] = [];

  private flowerMaterial!: THREE.ShaderMaterial;
  private leafMaterial!: THREE.ShaderMaterial;
  private dustMaterial!: THREE.ShaderMaterial;
  private rayMeshes: { mesh: THREE.Mesh; baseOpacity: number; phase: number }[] = [];

  private textures: THREE.Texture[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  // Virtual scroller & flight state
  private targetProgress = 0.04;
  private currentProgress = 0.0;
  private idleSpeed = 0.0058;
  private velocity = 0;

  // Mouse & hover state
  private mouseTarget = new THREE.Vector2(0, 0);
  private mouseCurrent = new THREE.Vector2(0, 0);
  private hoverTarget = 0;
  private hoverCurrent = 0;
  private lastTouchY: number | null = null;

  private loadedReported = false;
  private introReported = false;
  private elapsedTotal = 0;
  private reducedMotion = false;

  constructor(
    container: HTMLElement,
    onLoaded: () => void,
    onIntroDone: () => void
  ) {
    this.container = container;
    this.onLoaded = onLoaded;
    this.onIntroDone = onIntroDone;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.init();
  }

  public startHoverTransition() {
    this.hoverTarget = 1;
  }

  public stopHoverTransition() {
    this.hoverTarget = 0;
  }

  private init() {
    const mount = this.container.querySelector('.js-canvas-container') as HTMLElement || this.container;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);

    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    const pixelRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0x03060a, 1);

    mount.innerHTML = '';
    mount.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const fogColor = new THREE.Color(0x03060a);
    this.scene.background = fogColor;
    this.scene.fog = new THREE.FogExp2(0x03060a, 0.0155);

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.1, 220);

    // Valley spline path
    const valleyPath = createValleyPath();
    this.curve = valleyPath.curve;
    this.pathSamples = valleyPath.samples;

    // Ambient night dome & moonlit terrain
    this.buildTerrainFloor();
    this.buildSkyGlow();
    this.buildBotanicalValley(pixelRatio, width / height);
    this.buildLightRays();
    this.buildDustParticles(pixelRatio, width / height);

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.72,
        0.52,
        0.36
      );
      this.composer.addPass(this.bloomPass);

      this.postPass = new ShaderPass(SplitRgbNoiseVignetteShader);
      this.composer.addPass(this.postPass);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.updateCamera(0.016);
    this.tick();
  }

  private buildTerrainFloor() {
    const segs = 128;
    const size = 340;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const { groundY, distToPath } = getTerrainHeight(x, z, this.pathSamples);
      pos.setY(i, groundY);

      // Subtle dark mossy earth gradient deeper in the hollow, darker on ridges
      const valleyBlend = Math.max(0, 1 - distToPath / 48);
      colors[i * 3] = 0.012 + valleyBlend * 0.016;
      colors[i * 3 + 1] = 0.024 + valleyBlend * 0.032;
      colors[i * 3 + 2] = 0.022 + valleyBlend * 0.018;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      fog: true,
    });

    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);
    this.geometries.push(geo);
    this.materials.push(mat);
  }

  private buildSkyGlow() {
    // Subtle deep indigo night-sky horizon dome
    const skyGeo = new THREE.SphereGeometry(195, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 zenith = vec3(0.008, 0.014, 0.026);
          vec3 horizon = vec3(0.024, 0.038, 0.056);
          vec3 col = mix(horizon, zenith, smoothstep(-0.05, 0.55, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(sky);
    this.geometries.push(skyGeo);
    this.materials.push(skyMat);
  }

  private buildBotanicalValley(pixelRatio: number, aspect: number) {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const flowerAtlas = createFlowerAtlasTexture(maxAniso);
    const leafAtlas = createLeafAtlasTexture(maxAniso);
    this.textures.push(flowerAtlas, leafAtlas);

    const rand = seededRandom(42071);

    // 1. Flowers (point-sprites scattered across valley floor and slopes)
    const flowerCount = 10500;
    const fPositions = new Float32Array(flowerCount * 3);
    const fSizes = new Float32Array(flowerCount);
    const fSeeds = new Float32Array(flowerCount);
    const fCells = new Float32Array(flowerCount);
    const fColors = new Float32Array(flowerCount * 3);
    const fDisperse = new Float32Array(flowerCount * 3);

    const palette = [
      new THREE.Color('#f7f0e2'), // warm cream
      new THREE.Color('#fce5b4'), // soft golden amber
      new THREE.Color('#dbe4fa'), // moonlit pale lavender
      new THREE.Color('#e8f0d8'), // misty sage-ivory
      new THREE.Color('#f6d7d0'), // faint blush petal
    ];

    for (let i = 0; i < flowerCount; i++) {
      // Sample along spline ring with natural lateral spread across the valley bowl
      const t = rand();
      const pt = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t);
      _right.crossVectors(tan, _up).normalize();

      // Bias density toward valley floor & lower slopes, tapering outward
      const sideSign = rand() < 0.5 ? -1 : 1;
      const spread = (1.6 + Math.pow(rand(), 1.35) * 46.0) * sideSign;
      const alongJitter = (rand() - 0.5) * 8.0;

      const x = pt.x + _right.x * spread + tan.x * alongJitter;
      const z = pt.z + _right.z * spread + tan.z * alongJitter;
      const { groundY } = getTerrainHeight(x, z, this.pathSamples);

      // Stem height varies organically
      const stemHeight = 0.28 + rand() * 1.45;
      fPositions[i * 3] = x;
      fPositions[i * 3 + 1] = groundY + stemHeight;
      fPositions[i * 3 + 2] = z;

      fSizes[i] = 1.45 + Math.pow(rand(), 1.4) * 2.15;
      fSeeds[i] = rand();
      fCells[i] = Math.floor(rand() * 8);

      const tint = palette[Math.floor(rand() * palette.length)];
      const brightness = 0.8 + rand() * 0.42;
      fColors[i * 3] = tint.r * brightness;
      fColors[i * 3 + 1] = tint.g * brightness;
      fColors[i * 3 + 2] = tint.b * brightness;

      // Dispersion vector for hover transition
      const angle = rand() * Math.PI * 2;
      const radial = 0.35 + rand() * 0.85;
      fDisperse[i * 3] = Math.cos(angle) * radial;
      fDisperse[i * 3 + 1] = 0.25 + rand() * 0.9;
      fDisperse[i * 3 + 2] = Math.sin(angle) * radial;
    }

    const flowerGeo = new THREE.BufferGeometry();
    flowerGeo.setAttribute('position', new THREE.BufferAttribute(fPositions, 3));
    flowerGeo.setAttribute('aSize', new THREE.BufferAttribute(fSizes, 1));
    flowerGeo.setAttribute('aSeed', new THREE.BufferAttribute(fSeeds, 1));
    flowerGeo.setAttribute('aCell', new THREE.BufferAttribute(fCells, 1));
    flowerGeo.setAttribute('aColor', new THREE.BufferAttribute(fColors, 3));
    flowerGeo.setAttribute('aDisperse', new THREE.BufferAttribute(fDisperse, 3));

    this.flowerMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uResolutionRatio: { value: aspect },
        uMouse: { value: new THREE.Vector2(0, 0) },
        uHover: { value: 0 },
        uIsLeaf: { value: 0 },
        uPointScale: { value: 14.5 },
        uAtlas: { value: flowerAtlas },
        uCols: { value: 4 },
        uRows: { value: 2 },
        uFogColor: { value: new THREE.Color(0x03060a) },
        uFogDensity: { value: 0.0155 },
      },
      vertexShader: BOTANICAL_VERTEX_SHADER,
      fragmentShader: BOTANICAL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const flowerPoints = new THREE.Points(flowerGeo, this.flowerMaterial);
    flowerPoints.frustumCulled = false;
    flowerPoints.renderOrder = 2;
    this.scene.add(flowerPoints);
    this.geometries.push(flowerGeo);
    this.materials.push(this.flowerMaterial);

    // 2. Leaves & Fern Fronds (growing in deeper/further back)
    const leafCount = 7200;
    const lPositions = new Float32Array(leafCount * 3);
    const lSizes = new Float32Array(leafCount);
    const lSeeds = new Float32Array(leafCount);
    const lCells = new Float32Array(leafCount);
    const lColors = new Float32Array(leafCount * 3);
    const lDisperse = new Float32Array(leafCount * 3);

    const leafPalette = [
      new THREE.Color('#2c513a'),
      new THREE.Color('#3b6749'),
      new THREE.Color('#537d5c'),
      new THREE.Color('#254233'),
    ];

    for (let i = 0; i < leafCount; i++) {
      const t = rand();
      const pt = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t);
      _right.crossVectors(tan, _up).normalize();

      const sideSign = rand() < 0.5 ? -1 : 1;
      const spread = (2.2 + Math.pow(rand(), 1.15) * 54.0) * sideSign;
      const alongJitter = (rand() - 0.5) * 9.0;

      const x = pt.x + _right.x * spread + tan.x * alongJitter;
      const z = pt.z + _right.z * spread + tan.z * alongJitter;
      const { groundY } = getTerrainHeight(x, z, this.pathSamples);

      lPositions[i * 3] = x;
      lPositions[i * 3 + 1] = groundY + 0.18 + rand() * 0.85;
      lPositions[i * 3 + 2] = z;

      lSizes[i] = 1.9 + rand() * 2.5;
      lSeeds[i] = rand();
      lCells[i] = Math.floor(rand() * 4);

      const tint = leafPalette[Math.floor(rand() * leafPalette.length)];
      const shade = 0.72 + rand() * 0.45;
      lColors[i * 3] = tint.r * shade;
      lColors[i * 3 + 1] = tint.g * shade;
      lColors[i * 3 + 2] = tint.b * shade;

      const angle = rand() * Math.PI * 2;
      lDisperse[i * 3] = Math.cos(angle) * 0.5;
      lDisperse[i * 3 + 1] = 0.1 + rand() * 0.4;
      lDisperse[i * 3 + 2] = Math.sin(angle) * 0.5;
    }

    const leafGeo = new THREE.BufferGeometry();
    leafGeo.setAttribute('position', new THREE.BufferAttribute(lPositions, 3));
    leafGeo.setAttribute('aSize', new THREE.BufferAttribute(lSizes, 1));
    leafGeo.setAttribute('aSeed', new THREE.BufferAttribute(lSeeds, 1));
    leafGeo.setAttribute('aCell', new THREE.BufferAttribute(lCells, 1));
    leafGeo.setAttribute('aColor', new THREE.BufferAttribute(lColors, 3));
    leafGeo.setAttribute('aDisperse', new THREE.BufferAttribute(lDisperse, 3));

    this.leafMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uResolutionRatio: { value: aspect },
        uMouse: { value: new THREE.Vector2(0, 0) },
        uHover: { value: 0 },
        uIsLeaf: { value: 1 },
        uPointScale: { value: 17.0 },
        uAtlas: { value: leafAtlas },
        uCols: { value: 2 },
        uRows: { value: 2 },
        uFogColor: { value: new THREE.Color(0x03060a) },
        uFogDensity: { value: 0.0155 },
      },
      vertexShader: BOTANICAL_VERTEX_SHADER,
      fragmentShader: BOTANICAL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const leafPoints = new THREE.Points(leafGeo, this.leafMaterial);
    leafPoints.frustumCulled = false;
    leafPoints.renderOrder = 1;
    this.scene.add(leafPoints);
    this.geometries.push(leafGeo);
    this.materials.push(this.leafMaterial);
  }

  private buildLightRays() {
    const rayTex = createLightRayTexture();
    this.textures.push(rayTex);
    const rand = seededRandom(8913);

    const rayCount = 26;
    const planeGeo = new THREE.PlaneGeometry(18, 44);
    this.geometries.push(planeGeo);

    for (let i = 0; i < rayCount; i++) {
      const t = i / rayCount;
      const pt = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t);
      _right.crossVectors(tan, _up).normalize();

      const side = (rand() < 0.5 ? -1 : 1) * (10 + rand() * 18);
      const baseOpacity = 0.055 + rand() * 0.055;

      const mat = new THREE.MeshBasicMaterial({
        map: rayTex,
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: true,
      });

      const mesh = new THREE.Mesh(planeGeo, mat);
      mesh.position.set(
        pt.x + _right.x * side,
        pt.y + 13.5,
        pt.z + _right.z * side
      );
      mesh.rotation.y = rand() * Math.PI;
      mesh.rotation.z = (rand() - 0.5) * 0.35 + 0.18;

      this.scene.add(mesh);
      this.materials.push(mat);
      this.rayMeshes.push({ mesh, baseOpacity, phase: rand() * Math.PI * 2 });
    }
  }

  private buildDustParticles(pixelRatio: number, aspect: number) {
    const dustTex = createDustTexture();
    this.textures.push(dustTex);
    const rand = seededRandom(31415);

    const count = 1600;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const t = rand();
      const pt = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t);
      _right.crossVectors(tan, _up).normalize();

      const spread = (rand() - 0.5) * 44;
      positions[i * 3] = pt.x + _right.x * spread;
      positions[i * 3 + 1] = pt.y - 1.5 + rand() * 12.5;
      positions[i * 3 + 2] = pt.z + _right.z * spread;

      sizes[i] = 26 + rand() * 44;
      seeds[i] = rand();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this.dustMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uHover: { value: 0 },
        uMouse: { value: new THREE.Vector2(0, 0) },
        uResolutionRatio: { value: aspect },
        uSprite: { value: dustTex },
      },
      vertexShader: DUST_VERTEX_SHADER,
      fragmentShader: DUST_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, this.dustMaterial);
    points.frustumCulled = false;
    points.renderOrder = 3;
    this.scene.add(points);
    this.geometries.push(geo);
    this.materials.push(this.dustMaterial);
  }

  private onPointerMove = (e: PointerEvent) => {
    const x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const y = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
    this.mouseTarget.set(x, y);
  };

  private onWheel = (e: WheelEvent) => {
    const delta = e.deltaY * 0.000085;
    this.targetProgress += delta;
  };

  private onTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 1) {
      this.lastTouchY = e.touches[0].clientY;
    }
  };

  private onTouchMove = (e: TouchEvent) => {
    if (e.touches.length === 1 && this.lastTouchY !== null) {
      const currentY = e.touches[0].clientY;
      const dy = this.lastTouchY - currentY;
      this.lastTouchY = currentY;
      // 20x touch multiplier matching original virtual scroller feel
      this.targetProgress += dy * 0.000085 * 20 * 0.08;
    }
  };

  private onTouchEnd = () => {
    this.lastTouchY = null;
  };

  private onResize = () => {
    if (this.isDisposed) return;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const pixelRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const aspect = width / height;

    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);

    if (this.composer) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }

    this.flowerMaterial.uniforms.uPixelRatio.value = pixelRatio;
    this.flowerMaterial.uniforms.uResolutionRatio.value = aspect;
    this.leafMaterial.uniforms.uPixelRatio.value = pixelRatio;
    this.leafMaterial.uniforms.uResolutionRatio.value = aspect;
    this.dustMaterial.uniforms.uPixelRatio.value = pixelRatio;
    this.dustMaterial.uniforms.uResolutionRatio.value = aspect;
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private onContextRestored = () => {
    if (!this.isDisposed) {
      this.tick();
    }
  };

  private bindEvents() {
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('touchstart', this.onTouchStart, { passive: true });
    window.addEventListener('touchmove', this.onTouchMove, { passive: true });
    window.addEventListener('touchend', this.onTouchEnd, { passive: true });
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private updateCamera(dt: number) {
    // Ease hover transition (0 -> 1 stops flight, 1 -> 0 resumes)
    this.hoverCurrent = THREE.MathUtils.damp(this.hoverCurrent, this.hoverTarget, 3.2, dt);

    // Idle forward drift slows smoothly to 0 during hover transition
    const driftFactor = 1.0 - this.hoverCurrent;
    const effectiveIdle = this.reducedMotion ? 0.0015 : this.idleSpeed;
    this.targetProgress += effectiveIdle * dt * driftFactor;

    const prevProgress = this.currentProgress;
    this.currentProgress = THREE.MathUtils.damp(this.currentProgress, this.targetProgress, 3.8, dt);

    // Instantaneous speed for dynamic vignette & RGB split
    const rawVel = Math.abs(this.currentProgress - prevProgress) / Math.max(dt, 0.001);
    this.velocity = THREE.MathUtils.damp(this.velocity, Math.min(rawVel * 24, 1.5), 4.5, dt);

    // Smooth mouse tilt
    this.mouseCurrent.x = THREE.MathUtils.damp(this.mouseCurrent.x, this.mouseTarget.x, 4.5, dt);
    this.mouseCurrent.y = THREE.MathUtils.damp(this.mouseCurrent.y, this.mouseTarget.y, 4.5, dt);

    const wrappedT = ((this.currentProgress % 1) + 1) % 1;
    const lookAheadT = ((this.currentProgress + 0.018) % 1 + 1) % 1;

    this.curve.getPointAt(wrappedT, _pos);
    this.curve.getPointAt(lookAheadT, _lookAt);
    _tangent.subVectors(_lookAt, _pos).normalize();
    _right.crossVectors(_tangent, _up).normalize();

    // Gentle camera tilt toward cursor
    _lookAt.addScaledVector(_right, this.mouseCurrent.x * 1.45);
    _lookAt.y += this.mouseCurrent.y * 0.85 - 0.15;

    this.camera.position.copy(_pos);
    this.camera.lookAt(_lookAt);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.isDisposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.08);
    this.elapsedTotal += dt;
    const time = this.reducedMotion ? this.elapsedTotal * 0.25 : this.elapsedTotal;

    this.updateCamera(dt);

    // Update botanical shaders
    this.flowerMaterial.uniforms.uTime.value = time;
    this.flowerMaterial.uniforms.uMouse.value.copy(this.mouseCurrent);
    this.flowerMaterial.uniforms.uHover.value = this.hoverCurrent;

    this.leafMaterial.uniforms.uTime.value = time;
    this.leafMaterial.uniforms.uMouse.value.copy(this.mouseCurrent);
    this.leafMaterial.uniforms.uHover.value = this.hoverCurrent;

    this.dustMaterial.uniforms.uTime.value = time;
    this.dustMaterial.uniforms.uMouse.value.copy(this.mouseCurrent);
    this.dustMaterial.uniforms.uHover.value = this.hoverCurrent;

    // Gentle breathing shimmer on moonlight shafts
    for (let i = 0; i < this.rayMeshes.length; i++) {
      const r = this.rayMeshes[i];
      const mat = r.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = r.baseOpacity * (0.7 + 0.3 * Math.sin(time * 0.45 + r.phase)) * (1 - this.hoverCurrent * 0.45);
    }

    if (this.postPass) {
      this.postPass.uniforms.uTime.value = time;
      this.postPass.uniforms.uVelocity.value = this.velocity;
      this.postPass.uniforms.uHover.value = this.hoverCurrent;
    }

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (!this.loadedReported) {
      this.loadedReported = true;
      this.onLoaded();
    }

    if (!this.introReported && this.elapsedTotal >= 0.75) {
      this.introReported = true;
      this.onIntroDone();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public destroy() {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('touchstart', this.onTouchStart);
    window.removeEventListener('touchmove', this.onTouchMove);
    window.removeEventListener('touchend', this.onTouchEnd);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
