import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { TowerAudioEngine } from './audio';
import {
  computeCylinderMetrics,
  createBeveledWedgeBrickGeometry,
  createDebrisChunkGeometry,
  createFoundationPlinthGeometry,
  type CylinderMetrics,
} from './brickGeometry';
import type { CylindricalTowerEngine } from './engine';
import { TOWER_THEMES } from './levels';
import {
  createBrickTextures,
  createSkyBackdropTexture,
  type ProceduralBrickTextures,
} from './textures';
import type {
  ActiveSpecialKind,
  ClearedRowEvent,
  GameModeState,
  LockImpactEvent,
  SpecialBrickKind,
  SpecialEffectEvent,
  TowerThemeId,
} from './types';

const SPECIAL_COLORS: Record<ActiveSpecialKind, number> = {
  bomb: 0xff542e,
  laser: 0x30dcff,
  prism: 0xc96bff,
  gold: 0xffd43b,
};

interface TransientVfx {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  kind: ActiveSpecialKind;
  startY: number;
  endY: number;
  startScaleXZ: number;
  endScaleXZ: number;
  startScaleY: number;
  endScaleY: number;
  baseOpacity: number;
}

interface DebrisParticle {
  active: boolean;
  delay: number;
  age: number;
  maxAge: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  baseScale: number;
  colorHex: number;
}

const MAX_TOWER_BRICKS = 1600;
const MAX_ACTIVE_BRICKS = 12;
const MAX_SPECIAL_MARKERS = 160;
const MAX_DEBRIS = 960;

// Pre-allocated scratch helpers (zero GC in render loop)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class TowerSceneController {
  private container: HTMLElement;
  private engine: CylindricalTowerEngine;
  private audio: TowerAudioEngine;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTexture: THREE.Texture | null = null;
  private skyTexture: THREE.CanvasTexture | null = null;
  private brickTextures: ProceduralBrickTextures;

  private towerGroup: THREE.Group;
  private metrics: CylinderMetrics;
  private brickGeo: THREE.BufferGeometry;
  private brickMat: THREE.MeshStandardMaterial;
  private activeBrickMat: THREE.MeshStandardMaterial;
  private ghostBrickMat: THREE.MeshStandardMaterial;
  private debrisGeo: THREE.BufferGeometry;
  private debrisMat: THREE.MeshStandardMaterial;

  private towerBrickMesh!: THREE.InstancedMesh;
  private activeBrickMesh!: THREE.InstancedMesh;
  private ghostBrickMesh!: THREE.InstancedMesh;
  private specialMarkerMesh!: THREE.InstancedMesh;
  private specialMarkerGeo: THREE.BufferGeometry;
  private specialMarkerMat: THREE.MeshBasicMaterial;
  private debrisMesh!: THREE.InstancedMesh;
  private activeVfx: TransientVfx[] = [];

  // Composite architectural sub-parts of the hollow cylinder tower
  private innerRibsGroup!: THREE.Group;
  private plinthMesh!: THREE.Mesh;
  private collarTrimMesh!: THREE.Mesh;
  private deathLineGroup!: THREE.Group;
  private deathOuterRingMat!: THREE.MeshBasicMaterial;
  private deathBandMat!: THREE.MeshBasicMaterial;

  private shadePalette: THREE.Color[] = [];
  private currentThemeId: TowerThemeId = 'terracotta';

  // Pooled debris particle ring buffer (zero GC)
  private debrisPool: DebrisParticle[] = [];
  private debrisCursor = 0;

  // Smooth camera & tower kinematics
  private currentTowerYaw = 0;
  private titleSpinAngle = 0;
  private currentTowerVerticalOffset = 0;
  private cameraTrauma = 0;
  private pieceSquash = 0;
  private elapsedTotal = 0;
  private mode: GameModeState = 'title';
  private externalPaused = false;
  private pointerHoverX = 0;
  private pointerHoverY = 0;

  // Animation loop management
  private frameId = 0;
  private lastTimestamp = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private onHudTick?: (dt: number) => void;

  constructor(
    container: HTMLElement,
    engine: CylindricalTowerEngine,
    audio: TowerAudioEngine,
    onHudTick?: (dt: number) => void,
  ) {
    this.container = container;
    this.engine = engine;
    this.audio = audio;
    this.onHudTick = onHudTick;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    // Camera framed to reveal ~13 full rows below the carved rim AND a comfortable falling corridor above the red ceiling
    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.2, 160);
    this.camera.position.set(0, 11.0, 21.8);
    this.camera.lookAt(0, 1.5, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    container.appendChild(this.renderer.domElement);

    // WebGL context loss guard
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    // Studio IBL reflections via RoomEnvironment on all devices
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    // Three-point warm/cool studio lighting rig (1 shadow caster)
    this.setupLighting();

    // Procedural clay PBR maps
    this.brickTextures = createBrickTextures(this.renderer);

    // Shared materials (tower brick uses vertexColors for sharp exterior vs dark interior contrast)
    this.brickMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.brickTextures.albedoMap,
      bumpMap: this.brickTextures.bumpMap,
      bumpScale: 0.035,
      roughnessMap: this.brickTextures.roughnessMap,
      roughness: 0.58,
      metalness: 0.06,
      envMapIntensity: 0.65,
    });

    // Active falling piece uses instanceColor so special cells glow in their signature color
    this.activeBrickMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x5c2c08,
      emissiveIntensity: 0.42,
      map: this.brickTextures.albedoMap,
      bumpMap: this.brickTextures.bumpMap,
      bumpScale: 0.025,
      roughness: 0.38,
      metalness: 0.1,
      envMapIntensity: 0.95,
    });

    this.specialMarkerGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.specialMarkerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });

    this.ghostBrickMat = new THREE.MeshStandardMaterial({
      color: 0xfff0c4,
      emissive: 0xffdc85,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      roughness: 0.3,
      metalness: 0.05,
    });

    this.debrisGeo = createDebrisChunkGeometry();
    this.debrisMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.brickTextures.albedoMap,
      roughness: 0.58,
      metalness: 0.08,
    });

    this.towerGroup = new THREE.Group();
    this.scene.add(this.towerGroup);

    // Pre-allocate pooled debris particle buffer
    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debrisPool.push({
        active: false,
        delay: 0,
        age: 0,
        maxAge: 1.4,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        baseScale: 1,
        colorHex: 0xd98436,
      });
    }

    this.debrisMesh = new THREE.InstancedMesh(this.debrisGeo, this.debrisMat, MAX_DEBRIS);
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.castShadow = !this.isSoftwareGl;
    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debrisMesh.setMatrixAt(i, _zeroMatrix);
      this.debrisMesh.setColorAt(i, _color.setHex(0xd98436));
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.debrisMesh);

    // Build tower meshes for initial level columns
    this.metrics = computeCylinderMetrics(engine.level.columns);
    this.brickGeo = createBeveledWedgeBrickGeometry(this.metrics);
    this.buildTowerMeshes();
    this.applyTheme(engine.level.theme);

    // Center initial vertical offset cleanly
    this.currentTowerVerticalOffset = this.computeTargetVerticalOffset();
    this.towerGroup.position.y = this.currentTowerVerticalOffset;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Observe container resize
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastTimestamp = performance.now();
    this.startLoop();
  }

  private setupLighting(): void {
    // Cool cobalt sky / deep warm burnt-sienna ground bounce (creates rich shaded interior recesses)
    const hemi = new THREE.HemisphereLight(0x6db0ff, 0x451e06, 0.85);
    hemi.position.set(0, 30, 0);
    this.scene.add(hemi);

    // Warm golden directional key light from upper right-front (casts crisp carved-channel shadows!)
    const key = new THREE.DirectionalLight(0xffe7c2, 2.15);
    key.position.set(11.0, 17.5, 11.5);
    key.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      key.shadow.mapSize.width = 1024;
      key.shadow.mapSize.height = 1024;
      key.shadow.camera.near = 2;
      key.shadow.camera.far = 48;
      const d = 12;
      key.shadow.camera.left = -d;
      key.shadow.camera.right = d;
      key.shadow.camera.top = d;
      key.shadow.camera.bottom = -d;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.025;
    }
    this.scene.add(key);

    // Warm rim light from upper left-back to highlight left silhouette and interior back rim
    const rim = new THREE.DirectionalLight(0xffbd6b, 0.78);
    rim.position.set(-10, 11, -7);
    this.scene.add(rim);

    // Subtle cool side fill on left exterior flank
    const fill = new THREE.DirectionalLight(0x669ee8, 0.36);
    fill.position.set(-9, 1, 8);
    this.scene.add(fill);
  }

  private disposeTowerMeshes(): void {
    if (this.towerBrickMesh) {
      this.towerGroup.remove(this.towerBrickMesh);
      this.towerBrickMesh.dispose();
    }
    if (this.activeBrickMesh) {
      this.towerGroup.remove(this.activeBrickMesh);
      this.activeBrickMesh.dispose();
    }
    if (this.ghostBrickMesh) {
      this.towerGroup.remove(this.ghostBrickMesh);
      this.ghostBrickMesh.dispose();
    }
    if (this.specialMarkerMesh) {
      this.towerGroup.remove(this.specialMarkerMesh);
      this.specialMarkerMesh.dispose();
    }
    this.clearActiveVfx();
    if (this.innerRibsGroup) {
      this.towerGroup.remove(this.innerRibsGroup);
      this.innerRibsGroup.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
    }
    if (this.plinthMesh) {
      this.towerGroup.remove(this.plinthMesh);
      this.plinthMesh.geometry.dispose();
      (this.plinthMesh.material as THREE.Material).dispose();
    }
    if (this.collarTrimMesh) {
      this.towerGroup.remove(this.collarTrimMesh);
      this.collarTrimMesh.geometry.dispose();
      (this.collarTrimMesh.material as THREE.Material).dispose();
    }
    if (this.deathLineGroup) {
      this.towerGroup.remove(this.deathLineGroup);
      this.deathLineGroup.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
    }
  }

  private buildTowerMeshes(): void {
    const theme = TOWER_THEMES[this.currentThemeId];

    // 1. Tower static & placed bricks (InstancedMesh)
    this.towerBrickMesh = new THREE.InstancedMesh(
      this.brickGeo,
      this.brickMat,
      MAX_TOWER_BRICKS,
    );
    this.towerBrickMesh.frustumCulled = false;
    this.towerBrickMesh.castShadow = !this.isSoftwareGl;
    this.towerBrickMesh.receiveShadow = !this.isSoftwareGl;
    for (let i = 0; i < MAX_TOWER_BRICKS; i++) {
      this.towerBrickMesh.setMatrixAt(i, _zeroMatrix);
      this.towerBrickMesh.setColorAt(i, _color.set(theme.brickBase));
    }
    this.towerBrickMesh.instanceMatrix.needsUpdate = true;
    if (this.towerBrickMesh.instanceColor) this.towerBrickMesh.instanceColor.needsUpdate = true;
    this.towerGroup.add(this.towerBrickMesh);

    // 2. Active falling piece bricks (supports per-cell instanceColor)
    this.activeBrickMesh = new THREE.InstancedMesh(
      this.brickGeo,
      this.activeBrickMat,
      MAX_ACTIVE_BRICKS,
    );
    this.activeBrickMesh.frustumCulled = false;
    this.activeBrickMesh.castShadow = !this.isSoftwareGl;
    for (let i = 0; i < MAX_ACTIVE_BRICKS; i++) {
      this.activeBrickMesh.setMatrixAt(i, _zeroMatrix);
      this.activeBrickMesh.setColorAt(i, _color.set(theme.activeBrick));
    }
    this.activeBrickMesh.instanceMatrix.needsUpdate = true;
    if (this.activeBrickMesh.instanceColor) this.activeBrickMesh.instanceColor.needsUpdate = true;
    this.towerGroup.add(this.activeBrickMesh);

    // 3. Translucent landing ghost preview
    this.ghostBrickMesh = new THREE.InstancedMesh(
      this.brickGeo,
      this.ghostBrickMat,
      MAX_ACTIVE_BRICKS,
    );
    this.ghostBrickMesh.frustumCulled = false;
    for (let i = 0; i < MAX_ACTIVE_BRICKS; i++) {
      this.ghostBrickMesh.setMatrixAt(i, _zeroMatrix);
    }
    this.ghostBrickMesh.instanceMatrix.needsUpdate = true;
    this.towerGroup.add(this.ghostBrickMesh);

    // 3b. Faceted glowing crystal studs mounted on the exterior face of special bricks
    this.specialMarkerMesh = new THREE.InstancedMesh(
      this.specialMarkerGeo,
      this.specialMarkerMat,
      MAX_SPECIAL_MARKERS,
    );
    this.specialMarkerMesh.frustumCulled = false;
    for (let i = 0; i < MAX_SPECIAL_MARKERS; i++) {
      this.specialMarkerMesh.setMatrixAt(i, _zeroMatrix);
      this.specialMarkerMesh.setColorAt(i, _color.setHex(SPECIAL_COLORS.bomb));
    }
    this.specialMarkerMesh.instanceMatrix.needsUpdate = true;
    if (this.specialMarkerMesh.instanceColor) {
      this.specialMarkerMesh.instanceColor.needsUpdate = true;
    }
    this.towerGroup.add(this.specialMarkerMesh);

    // 4. Recessed deep shadow floor cap inside the bottom of the hollow cylinder
    // (Leaves the entire curved inner brick wall genuinely visible through the carved front gap!)
    const coreRadius = this.metrics.innerRadius + 0.02;
    this.innerRibsGroup = new THREE.Group();
    const bottomCapGeo = new THREE.CircleGeometry(coreRadius, 36);
    bottomCapGeo.rotateX(-Math.PI / 2);
    const bottomCapMat = new THREE.MeshStandardMaterial({
      color: 0x3b1b06,
      roughness: 0.95,
      metalness: 0.0,
    });
    const bottomCap = new THREE.Mesh(bottomCapGeo, bottomCapMat);
    bottomCap.position.y = 0.1;
    this.innerRibsGroup.add(bottomCap);
    this.towerGroup.add(this.innerRibsGroup);

    // 6. Stepped architectural plinth base below row 0
    const plinthGeo = createFoundationPlinthGeometry(this.metrics);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: theme.brickDark,
      map: this.brickTextures.albedoMap,
      bumpMap: this.brickTextures.bumpMap,
      bumpScale: 0.03,
      roughness: 0.78,
      metalness: 0.06,
    });
    this.plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    this.plinthMesh.receiveShadow = !this.isSoftwareGl;
    this.towerGroup.add(this.plinthMesh);

    // 7. Decorative metallic/ceramic collar ring framing the foundation boundary
    const collarGeo = new THREE.TorusGeometry(
      this.metrics.outerRadius + 0.06,
      0.085,
      10,
      Math.max(32, this.metrics.columns * 2),
    );
    collarGeo.rotateX(Math.PI / 2);
    const collarMat = new THREE.MeshStandardMaterial({
      color: theme.rimHighlight,
      roughness: 0.3,
      metalness: 0.42,
    });
    this.collarTrimMesh = new THREE.Mesh(collarGeo, collarMat);
    this.collarTrimMesh.position.y = (this.engine.foundationRows - 0.5) * this.metrics.rowHeight;
    this.towerGroup.add(this.collarTrimMesh);

    // 7. Permanent, unmistakable Death Ceiling Ring assembly (visible during gameplay at exact deathLineRow)
    this.deathLineGroup = new THREE.Group();

    const outerDangerGeo = new THREE.TorusGeometry(
      this.metrics.outerRadius + 0.14,
      0.048,
      10,
      64,
    );
    outerDangerGeo.rotateX(Math.PI / 2);
    this.deathOuterRingMat = new THREE.MeshBasicMaterial({
      color: 0xff5247,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const outerDangerRing = new THREE.Mesh(outerDangerGeo, this.deathOuterRingMat);
    this.deathLineGroup.add(outerDangerRing);

    const innerDangerGeo = new THREE.TorusGeometry(
      this.metrics.innerRadius - 0.06,
      0.032,
      8,
      48,
    );
    innerDangerGeo.rotateX(Math.PI / 2);
    const innerDangerMat = new THREE.MeshBasicMaterial({
      color: 0xff7066,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const innerDangerRing = new THREE.Mesh(innerDangerGeo, innerDangerMat);
    this.deathLineGroup.add(innerDangerRing);

    // Subtle translucent crimson warning collar spanning the exact death plane
    const bandGeo = new THREE.CylinderGeometry(
      this.metrics.outerRadius + 0.11,
      this.metrics.outerRadius + 0.11,
      0.22,
      48,
      1,
      true,
    );
    this.deathBandMat = new THREE.MeshBasicMaterial({
      color: 0xff4036,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bandMesh = new THREE.Mesh(bandGeo, this.deathBandMat);
    bandMesh.position.y = 0.11;
    this.deathLineGroup.add(bandMesh);

    this.towerGroup.add(this.deathLineGroup);
  }

  public syncLevelConfiguration(): void {
    const cols = this.engine.level.columns;
    if (cols !== this.metrics.columns) {
      this.disposeTowerMeshes();
      this.brickGeo.dispose();
      this.metrics = computeCylinderMetrics(cols);
      this.brickGeo = createBeveledWedgeBrickGeometry(this.metrics);
      this.buildTowerMeshes();
    } else if (this.collarTrimMesh) {
      this.collarTrimMesh.position.y =
        (this.engine.foundationRows - 0.5) * this.metrics.rowHeight;
    }

    this.applyTheme(this.engine.level.theme);

    // Clear residual debris & VFX cleanly on level switch
    this.clearActiveVfx();
    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debrisPool[i].active = false;
      this.debrisMesh.setMatrixAt(i, _zeroMatrix);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;

    this.currentTowerYaw = -this.engine.viewCol * this.metrics.sectorAngle;
    this.currentTowerVerticalOffset = this.computeTargetVerticalOffset();
    this.towerGroup.position.y = this.currentTowerVerticalOffset;
    this.towerGroup.rotation.y = this.currentTowerYaw;
  }

  public setExternalPause(paused: boolean): void {
    this.externalPaused = paused;
  }

  private applyTheme(themeId: TowerThemeId): void {
    this.currentThemeId = themeId;
    const theme = TOWER_THEMES[themeId];

    // Sky backdrop texture & matching atmospheric fog
    if (this.skyTexture) this.skyTexture.dispose();
    this.skyTexture = createSkyBackdropTexture(theme);
    this.scene.background = this.skyTexture;
    this.scene.fog = new THREE.FogExp2(theme.fogColor, 0.011);

    // Cohesive subtle warm masonry tonal palette (tight ±6% variation, no harsh checkerboard)
    const base = new THREE.Color(theme.brickBase);
    const light = new THREE.Color(theme.brickLight);
    const dark = new THREE.Color(theme.brickDark);
    this.shadePalette = [
      base.clone(),
      base.clone().lerp(light, 0.35),
      base.clone().lerp(dark, 0.32),
      base.clone().lerp(light, 0.55),
    ];

    this.brickMat.roughness = theme.roughness;
    this.brickMat.metalness = theme.metalness;
    this.activeBrickMat.color.set(0xffffff);
    this.activeBrickMat.emissive.set(theme.activeEmissive);
    this.ghostBrickMat.color.set(theme.ghostColor);
    this.ghostBrickMat.emissive.set(theme.ghostColor);

    if (this.plinthMesh) {
      (this.plinthMesh.material as THREE.MeshStandardMaterial).color.set(theme.brickDark);
    }
    if (this.collarTrimMesh) {
      (this.collarTrimMesh.material as THREE.MeshStandardMaterial).color.set(
        theme.rimHighlight,
      );
    }
  }

  public setMode(mode: GameModeState): void {
    const prev = this.mode;
    this.mode = mode;
    this.fitView();
    if (prev === 'title' && mode === 'playing') {
      // Smoothly transition from turntable angle to active front column
      this.currentTowerYaw = this.towerGroup.rotation.y;
      // Wrap yaw to nearest equivalent angle to avoid big spin jump
      const target = -this.engine.viewCol * this.metrics.sectorAngle;
      const diff = Math.atan2(
        Math.sin(this.currentTowerYaw - target),
        Math.cos(this.currentTowerYaw - target),
      );
      this.currentTowerYaw = target + diff;
    }
  }

  public setPointerTilt(normX: number, normY: number): void {
    this.pointerHoverX = THREE.MathUtils.clamp(normX, -1, 1);
    this.pointerHoverY = THREE.MathUtils.clamp(normY, -1, 1);
  }

  /**
   * Spawns a dramatic 360-degree radial explosion wave of brick chunks
   * sweeping outward around the cylinder when a horizontal ring clears.
   */
  public spawnRowClearExplosion(event: ClearedRowEvent): void {
    const cols = this.metrics.columns;
    const rowY = event.row * this.metrics.rowHeight + this.towerGroup.position.y;
    const towerYaw = this.towerGroup.rotation.y;
    const chunksPerBrick = 4;

    // Camera impact trauma scales with combo
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.38 + Math.min(0.25, event.combo * 0.06));
    this.audio.playRingClear(event.combo);

    for (let c = 0; c < cols; c++) {
      // Shortest circular distance around the cylinder from originCol -> creates sweeping chain wave!
      let dist = Math.abs(c - event.originCol);
      dist = Math.min(dist, cols - dist);
      const waveDelay = (dist / (cols * 0.5)) * 0.22;

      const worldAngle = c * this.metrics.sectorAngle + towerYaw;
      const nx = Math.sin(worldAngle);
      const nz = Math.cos(worldAngle);
      const tx = Math.cos(worldAngle);
      const tz = -Math.sin(worldAngle);

      const shadeIdx = event.brickColors[c] ?? (c % 4);
      const colColor = this.shadePalette[shadeIdx % this.shadePalette.length];
      const colorHex = colColor ? colColor.getHex() : 0xd98436;

      for (let k = 0; k < chunksPerBrick; k++) {
        const p = this.debrisPool[this.debrisCursor];
        this.debrisCursor = (this.debrisCursor + 1) % MAX_DEBRIS;

        const rJitter = this.metrics.innerRadius + Math.random() * this.metrics.wallThickness * 1.15;
        const radialSpeed = 2.8 + Math.random() * 4.4;
        const tangentSpeed = (Math.random() - 0.5) * 2.8;

        p.active = true;
        p.delay = waveDelay + Math.random() * 0.035;
        p.age = 0;
        p.maxAge = 1.15 + Math.random() * 0.65;
        p.x = nx * rJitter + (Math.random() - 0.5) * 0.18;
        p.y = rowY + (Math.random() - 0.5) * this.metrics.rowHeight * 0.7;
        p.z = nz * rJitter + (Math.random() - 0.5) * 0.18;

        p.vx = nx * radialSpeed + tx * tangentSpeed;
        p.vy = 1.6 + Math.random() * 3.4;
        p.vz = nz * radialSpeed + tz * tangentSpeed;

        p.rx = Math.random() * Math.PI * 2;
        p.ry = Math.random() * Math.PI * 2;
        p.rz = Math.random() * Math.PI * 2;
        p.vrx = (Math.random() - 0.5) * 14;
        p.vry = (Math.random() - 0.5) * 14;
        p.vrz = (Math.random() - 0.5) * 14;
        p.baseScale = 0.65 + Math.random() * 0.75;
        p.colorHex = colorHex;
      }
    }
  }

  /**
   * Spawns crisp terracotta landing dust chunks and micro-thump on piece lock.
   */
  public spawnLockImpact(event: LockImpactEvent): void {
    this.audio.playLock(event.isHardDrop);
    this.pieceSquash = event.isHardDrop ? 1.0 : 0.45;
    if (event.isHardDrop) {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.18);
    }

    const towerYaw = this.towerGroup.rotation.y;
    const particlesPerCell = event.isHardDrop ? 3 : 1;

    for (const cell of event.cells) {
      const worldAngle = cell.col * this.metrics.sectorAngle + towerYaw;
      const nx = Math.sin(worldAngle);
      const nz = Math.cos(worldAngle);
      const y = cell.row * this.metrics.rowHeight + this.towerGroup.position.y;

      for (let k = 0; k < particlesPerCell; k++) {
        const p = this.debrisPool[this.debrisCursor];
        this.debrisCursor = (this.debrisCursor + 1) % MAX_DEBRIS;

        p.active = true;
        p.delay = 0;
        p.age = 0;
        p.maxAge = 0.55 + Math.random() * 0.35;
        p.x = nx * (this.metrics.outerRadius + 0.05) + (Math.random() - 0.5) * 0.2;
        p.y = y - this.metrics.rowHeight * 0.35;
        p.z = nz * (this.metrics.outerRadius + 0.05) + (Math.random() - 0.5) * 0.2;

        p.vx = nx * (1.2 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.4;
        p.vy = 0.8 + Math.random() * 1.6;
        p.vz = nz * (1.2 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.4;

        p.rx = Math.random() * 6;
        p.ry = Math.random() * 6;
        p.rz = Math.random() * 6;
        p.vrx = (Math.random() - 0.5) * 10;
        p.vry = (Math.random() - 0.5) * 10;
        p.vrz = (Math.random() - 0.5) * 10;
        p.baseScale = 0.42 + Math.random() * 0.38;
        p.colorHex =
          cell.specialKind !== 'normal'
            ? SPECIAL_COLORS[cell.specialKind]
            : (this.shadePalette[3]?.getHex() ?? 0xec9f4f);
      }
    }
  }

  /**
   * Spawns signature 3D burst debris and volumetric beam/halo VFX when a Special Brick triggers.
   */
  public spawnSpecialEffect(event: SpecialEffectEvent): void {
    this.audio.playSpecialEffect(event.kind);
    const hex = SPECIAL_COLORS[event.kind];
    const rowH = this.metrics.rowHeight;
    const towerYaw = this.towerGroup.rotation.y;

    if (event.kind === 'bomb') {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.36);
    } else if (event.kind === 'gold') {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.24);
    } else {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.18);
    }

    // Burst glowing chunks from every affected cell (or around origin)
    const cells =
      event.affectedCells.length > 0
        ? event.affectedCells
        : [{ col: event.originCol, row: event.originRow }];
    const perCell = Math.max(2, Math.min(6, Math.floor(48 / Math.max(1, cells.length))));

    for (const cell of cells) {
      const worldAngle = cell.col * this.metrics.sectorAngle + towerYaw;
      const nx = Math.sin(worldAngle);
      const nz = Math.cos(worldAngle);
      const y = cell.row * rowH + this.towerGroup.position.y;

      for (let k = 0; k < perCell; k++) {
        const p = this.debrisPool[this.debrisCursor];
        this.debrisCursor = (this.debrisCursor + 1) % MAX_DEBRIS;

        const r = this.metrics.outerRadius + 0.08;
        p.active = true;
        p.delay = 0;
        p.age = 0;
        p.maxAge = 0.72 + Math.random() * 0.45;
        p.x = nx * r + (Math.random() - 0.5) * 0.25;
        p.y = y + (Math.random() - 0.5) * 0.25;
        p.z = nz * r + (Math.random() - 0.5) * 0.25;

        const speedOut = event.kind === 'bomb' ? 3.5 + Math.random() * 5.0 : 2.0 + Math.random() * 3.0;
        p.vx = nx * speedOut + (Math.random() - 0.5) * 2.2;
        p.vy = (event.kind === 'gold' || event.kind === 'prism' ? 2.6 : 1.4) + Math.random() * 3.8;
        p.vz = nz * speedOut + (Math.random() - 0.5) * 2.2;

        p.rx = Math.random() * 6;
        p.ry = Math.random() * 6;
        p.rz = Math.random() * 6;
        p.vrx = (Math.random() - 0.5) * 16;
        p.vry = (Math.random() - 0.5) * 16;
        p.vrz = (Math.random() - 0.5) * 16;
        p.baseScale = 0.7 + Math.random() * 0.65;
        p.colorHex = hex;
      }
    }

    // Transient 3D geometry VFX attached to towerGroup so it rotates seamlessly with the cylinder
    if (this.activeVfx.length >= 16) {
      const oldest = this.activeVfx.shift()!;
      this.towerGroup.remove(oldest.mesh);
      oldest.mesh.geometry.dispose();
      (oldest.mesh.material as THREE.Material).dispose();
    }

    const originAngle = event.originCol * this.metrics.sectorAngle;
    const ox = Math.sin(originAngle) * (this.metrics.outerRadius + 0.14);
    const oz = Math.cos(originAngle) * (this.metrics.outerRadius + 0.14);
    const originY = event.originRow * rowH;

    if (event.kind === 'laser') {
      const beamHeight = Math.max(4.5, (this.engine.getHighestOccupiedRow() - event.originRow + 4) * rowH);
      const geo = new THREE.CylinderGeometry(0.16, 0.24, beamHeight, 12);
      const mat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(ox, originY + beamHeight * 0.5, oz);
      this.towerGroup.add(mesh);
      this.activeVfx.push({
        mesh,
        age: 0,
        maxAge: 0.44,
        kind: 'laser',
        startY: mesh.position.y,
        endY: mesh.position.y + 0.5,
        startScaleXZ: 1.2,
        endScaleXZ: 0.15,
        startScaleY: 1,
        endScaleY: 1.15,
        baseOpacity: 0.92,
      });
    } else if (event.kind === 'bomb') {
      const geo = new THREE.SphereGeometry(0.85, 16, 12);
      const mat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(ox, originY + 0.3, oz);
      this.towerGroup.add(mesh);
      this.activeVfx.push({
        mesh,
        age: 0,
        maxAge: 0.36,
        kind: 'bomb',
        startY: originY + 0.3,
        endY: originY + 1.1,
        startScaleXZ: 0.4,
        endScaleXZ: 2.35,
        startScaleY: 0.4,
        endScaleY: 2.0,
        baseOpacity: 0.75,
      });
    } else {
      // Prism / Gold expanding horizontal halo ring encircling the tower
      const targetRow =
        event.kind === 'prism' && event.affectedCells.length > 0
          ? event.affectedCells[0].row
          : event.originRow;
      const haloY = targetRow * rowH;
      const geo = new THREE.TorusGeometry(this.metrics.outerRadius + 0.18, 0.08, 10, 48);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, haloY, 0);
      this.towerGroup.add(mesh);
      this.activeVfx.push({
        mesh,
        age: 0,
        maxAge: 0.52,
        kind: event.kind,
        startY: haloY,
        endY: haloY + (event.kind === 'gold' ? 1.4 : 0.6),
        startScaleXZ: 0.98,
        endScaleXZ: 1.28,
        startScaleY: 1,
        endScaleY: 1.8,
        baseOpacity: 0.88,
      });
    }
  }

  private clearActiveVfx(): void {
    for (const vfx of this.activeVfx) {
      this.towerGroup.remove(vfx.mesh);
      vfx.mesh.geometry.dispose();
      (vfx.mesh.material as THREE.Material).dispose();
    }
    this.activeVfx = [];
  }

  private updateTransientVfx(dt: number): void {
    for (let i = this.activeVfx.length - 1; i >= 0; i--) {
      const vfx = this.activeVfx[i];
      vfx.age += dt;
      if (vfx.age >= vfx.maxAge) {
        this.towerGroup.remove(vfx.mesh);
        vfx.mesh.geometry.dispose();
        (vfx.mesh.material as THREE.Material).dispose();
        this.activeVfx.splice(i, 1);
        continue;
      }
      const t = vfx.age / vfx.maxAge;
      const ease = 1 - (1 - t) * (1 - t);
      const sxz = THREE.MathUtils.lerp(vfx.startScaleXZ, vfx.endScaleXZ, ease);
      const sy = THREE.MathUtils.lerp(vfx.startScaleY, vfx.endScaleY, ease);
      vfx.mesh.scale.set(sxz, sy, sxz);
      vfx.mesh.position.y = THREE.MathUtils.lerp(vfx.startY, vfx.endY, ease);
      (vfx.mesh.material as THREE.MeshBasicMaterial).opacity = vfx.baseOpacity * (1 - t);
    }
  }

  /**
   * Computes vertical tower translation so the carved rim sits near screen center
   * (showing ~13 full rows below the rim + generous falling corridor above the red ceiling).
   * If a custom level ever has a deeper landing ghost (> 7 rows below rim), smoothly lifts
   * the tower framing so the landing spot NEVER disappears below the bottom edge of the viewport!
   */
  private computeTargetVerticalOffset(): number {
    const rimRow = this.engine.getCarvedRimRow();
    let targetRimWorldY = 2.55;
    if (this.mode === 'playing' && this.engine.activePiece) {
      const ghostDepth = Math.max(0, rimRow - this.engine.getGhostRow());
      if (ghostDepth > 7) {
        targetRimWorldY += Math.min(1.65, (ghostDepth - 7) * this.metrics.rowHeight * 0.72);
      }
    }
    return targetRimWorldY - rimRow * this.metrics.rowHeight;
  }

  private updateTowerInstances(): void {
    const cols = this.metrics.columns;
    const rowH = this.metrics.rowHeight;
    const grid = this.engine.grid;
    const shades = this.engine.shadeGrid;

    const specialGrid = this.engine.specialGrid;
    const maxVisibleRow = Math.min(grid.length - 1, this.engine.getSpawnRow() + 4);
    const minVisibleRow = Math.max(0, this.engine.getCarvedRimRow() - 28);
    let markerIdx = 0;
    const markerRadius = this.metrics.outerRadius + 0.045;
    const studSpin = this.elapsedTotal * 2.2;

    let instanceIdx = 0;
    for (let r = minVisibleRow; r <= maxVisibleRow; r++) {
      const rowArr = grid[r];
      if (!rowArr) continue;
      const shadeArr = shades[r];
      const specArr = specialGrid[r];
      const y = r * rowH;

      // Subtle darker shading for foundation base rows below carved shaft
      const isFoundation = r < this.engine.foundationRows;

      for (let c = 0; c < cols; c++) {
        const val = rowArr[c];
        if (val === 0) continue;
        if (instanceIdx >= MAX_TOWER_BRICKS) break;

        const angle = c * this.metrics.sectorAngle;
        _dummy.position.set(0, y, 0);
        _dummy.rotation.set(0, angle, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        this.towerBrickMesh.setMatrixAt(instanceIdx, _dummy.matrix);

        const specKind: SpecialBrickKind = specArr ? specArr[c] : 'normal';
        if (specKind !== 'normal') {
          _color.setHex(SPECIAL_COLORS[specKind]);
          if (markerIdx < MAX_SPECIAL_MARKERS) {
            const pulseScale = 0.92 + 0.16 * Math.sin(this.elapsedTotal * 4.5 + r + c);
            _dummy.position.set(
              Math.sin(angle) * markerRadius,
              y,
              Math.cos(angle) * markerRadius,
            );
            _dummy.rotation.set(0, angle + studSpin, Math.PI * 0.25);
            _dummy.scale.setScalar(pulseScale);
            _dummy.updateMatrix();
            this.specialMarkerMesh.setMatrixAt(markerIdx, _dummy.matrix);
            this.specialMarkerMesh.setColorAt(markerIdx, _color);
            markerIdx++;
          }
        } else {
          const sIdx = shadeArr ? shadeArr[c] : (r + c) % 4;
          const baseCol = this.shadePalette[sIdx % this.shadePalette.length];
          _color.copy(baseCol);
          if (isFoundation) {
            _color.multiplyScalar(0.86);
          } else if (val === 2) {
            // Player-placed bricks subtly warmer so you can admire your repairs
            _color.lerp(this.shadePalette[3], 0.22);
          }
        }
        this.towerBrickMesh.setColorAt(instanceIdx, _color);
        instanceIdx++;
      }
    }

    this.towerBrickMesh.count = instanceIdx;
    this.towerBrickMesh.instanceMatrix.needsUpdate = true;
    if (this.towerBrickMesh.instanceColor) {
      this.towerBrickMesh.instanceColor.needsUpdate = true;
    }

    // Update permanent Death Ceiling Ring position & urgency styling
    if (this.deathLineGroup) {
      const showDeathLine = this.mode !== 'title';
      this.deathLineGroup.visible = showDeathLine;
      if (showDeathLine) {
        const deathRow = this.engine.getDeathLineRow();
        // Exact bottom boundary of deathRow: crossing this ring means touching deathLineRow!
        this.deathLineGroup.position.y = (deathRow - 0.5) * rowH;

        const danger = this.engine.getDangerRatio();
        const isDefeat =
          this.engine.outcome === 'defeat' || this.engine.pendingOutcome === 'defeat';
        const pulse = isDefeat
          ? 1
          : danger > 0.5
            ? 0.5 + 0.5 * Math.sin(this.elapsedTotal * 9)
            : 0;

        this.deathOuterRingMat.color.setHex(isDefeat || danger >= 0.66 ? 0xff3b30 : 0xff6b57);
        this.deathOuterRingMat.opacity = isDefeat ? 1.0 : 0.72 + danger * 0.25 + pulse * 0.12;
        this.deathBandMat.opacity = isDefeat ? 0.42 : 0.1 + danger * 0.18 + pulse * 0.08;
      }
    }

    // Active falling piece & ghost landing silhouette
    let activeCount = 0;
    let ghostCount = 0;
    const theme = TOWER_THEMES[this.currentThemeId];

    if (this.mode !== 'title' && this.engine.activePiece) {
      const active = this.engine.activePiece;
      const worldCells = this.engine.getActivePieceWorldCells();
      const ghostRow = this.engine.getGhostRow();
      const rowDelta = this.engine.getDisplayRow(ghostRow) - active.row;

      // Subtle squash/stretch settling when resting on surface
      const squashY = 1 - this.pieceSquash * 0.08;
      const squashXZ = 1 + this.pieceSquash * 0.04;

      for (const cell of worldCells) {
        if (activeCount >= MAX_ACTIVE_BRICKS) break;
        const angle = cell.col * this.metrics.sectorAngle;
        const cy = (cell.row + rowDelta) * rowH;
        _dummy.position.set(0, cy, 0);
        _dummy.rotation.set(0, angle, 0);
        _dummy.scale.set(squashXZ, squashY, squashXZ);
        _dummy.updateMatrix();
        this.activeBrickMesh.setMatrixAt(activeCount, _dummy.matrix);

        if (cell.specialKind !== 'normal') {
          _color.setHex(SPECIAL_COLORS[cell.specialKind]);
          this.activeBrickMesh.setColorAt(activeCount, _color);
          if (markerIdx < MAX_SPECIAL_MARKERS) {
            const pulseScale = 1.0 + 0.18 * Math.sin(this.elapsedTotal * 6.0);
            _dummy.position.set(
              Math.sin(angle) * markerRadius,
              cy,
              Math.cos(angle) * markerRadius,
            );
            _dummy.rotation.set(0, angle + studSpin, Math.PI * 0.25);
            _dummy.scale.setScalar(pulseScale);
            _dummy.updateMatrix();
            this.specialMarkerMesh.setMatrixAt(markerIdx, _dummy.matrix);
            this.specialMarkerMesh.setColorAt(markerIdx, _color);
            markerIdx++;
          }
        } else {
          this.activeBrickMesh.setColorAt(activeCount, _color.set(theme.activeBrick));
        }

        activeCount++;
      }

      // Ghost preview only shown if above landing spot
      if (ghostRow < active.row) {
        const ghostCells = this.engine.getGhostWorldCells();
        for (const cell of ghostCells) {
          if (ghostCount >= MAX_ACTIVE_BRICKS) break;
          _dummy.position.set(0, cell.row * rowH, 0);
          _dummy.rotation.set(0, cell.col * this.metrics.sectorAngle, 0);
          _dummy.scale.set(0.985, 0.96, 0.985);
          _dummy.updateMatrix();
          this.ghostBrickMesh.setMatrixAt(ghostCount, _dummy.matrix);
          ghostCount++;
        }
      }
    }

    this.activeBrickMesh.count = activeCount;
    this.activeBrickMesh.instanceMatrix.needsUpdate = true;
    if (this.activeBrickMesh.instanceColor) {
      this.activeBrickMesh.instanceColor.needsUpdate = true;
    }
    this.ghostBrickMesh.count = ghostCount;
    this.ghostBrickMesh.instanceMatrix.needsUpdate = true;
    this.specialMarkerMesh.count = markerIdx;
    this.specialMarkerMesh.instanceMatrix.needsUpdate = true;
    if (this.specialMarkerMesh.instanceColor) {
      this.specialMarkerMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateDebris(dt: number): void {
    let visibleCount = 0;
    const gravity = 15.5;

    for (let i = 0; i < MAX_DEBRIS; i++) {
      const p = this.debrisPool[i];
      if (!p.active) continue;

      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }

      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        continue;
      }

      p.vy -= gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      const lifeT = p.age / p.maxAge;
      const scale = p.baseScale * (lifeT > 0.65 ? 1 - (lifeT - 0.65) / 0.35 : 1);

      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, p.rz);
      _dummy.scale.setScalar(Math.max(0.01, scale));
      _dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(visibleCount, _dummy.matrix);
      this.debrisMesh.setColorAt(visibleCount, _color.setHex(p.colorHex));
      visibleCount++;
    }

    this.debrisMesh.count = visibleCount;
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    if (this.debrisMesh.instanceColor) {
      this.debrisMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateCameraAndKinematics(dt: number): void {
    this.elapsedTotal += dt;
    this.pieceSquash = THREE.MathUtils.damp(this.pieceSquash, 0, 14, dt);
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);

    // Smooth vertical framing of tower rim
    const targetOffset = this.computeTargetVerticalOffset();
    this.currentTowerVerticalOffset = THREE.MathUtils.damp(
      this.currentTowerVerticalOffset,
      targetOffset,
      6.5,
      dt,
    );
    this.towerGroup.position.y = this.currentTowerVerticalOffset;

    // Smooth cylinder rotation
    if (this.mode === 'title') {
      // Gentle showcase turntable with subtle mouse parallax responsiveness
      this.titleSpinAngle += dt * 0.22;
      const targetYaw = this.titleSpinAngle + this.pointerHoverX * 0.22;
      this.currentTowerYaw = THREE.MathUtils.damp(this.currentTowerYaw, targetYaw, 4.5, dt);
    } else {
      const targetYaw = -this.engine.viewCol * this.metrics.sectorAngle;
      this.currentTowerYaw = THREE.MathUtils.damp(this.currentTowerYaw, targetYaw, 13.5, dt);
    }
    this.towerGroup.rotation.y = this.currentTowerYaw;

    // Camera positioning:
    // On desktop title screen, frame tower cleanly right-of-center leaving calm left sky for Title Lockup.
    // During playing, lower tower placement with tall open falling zone above the red death ceiling!
    const aspect = this.camera.aspect;
    const isNarrow = aspect < 0.78;
    const baseDist = isNarrow ? 25.0 : 21.8;
    const baseCamY = isNarrow ? 11.8 : 11.0;
    const baseLookY = isNarrow ? 1.8 : 1.5;

    let desiredCamX = 0;
    let desiredCamY = baseCamY;
    let desiredCamZ = baseDist;
    let desiredLookX = 0;

    if (this.mode === 'title') {
      desiredCamX = isNarrow ? this.pointerHoverX * 0.4 : -2.2 + this.pointerHoverX * 0.55;
      desiredLookX = isNarrow ? 0 : -1.75;
      desiredCamY = baseCamY - 0.4 + this.pointerHoverY * 0.3;
      desiredCamZ = baseDist - 0.6;
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredCamX, 5.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredCamY, 5.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredCamZ, 5.5, dt);

    // Trauma^2 impact shake
    const shake = this.cameraTrauma * this.cameraTrauma;
    const shakeX = shake * Math.sin(this.elapsedTotal * 47.3) * 0.24;
    const shakeY = shake * Math.cos(this.elapsedTotal * 53.7) * 0.2;

    this.camera.lookAt(desiredLookX + shakeX, baseLookY + shakeY, 0);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      if (this.mode === 'playing' && !this.externalPaused) {
        this.engine.step(dt);
      }

      this.updateCameraAndKinematics(dt);
      this.updateTowerInstances();
      this.updateDebris(dt);
      this.updateTransientVfx(dt);

      this.onHudTick?.(dt);

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = window.requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = window.requestAnimationFrame(tick);
    }
  }

  // 在完整天空背景上平移投影，让出生点和落点避开手机上下两排按钮。
  private fitView(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    const style = getComputedStyle(this.container);
    const title = this.mode === 'title';
    // --hud-top 是 HUD 自身高度；--hud-inset-top 是刘海/状态栏安全区（全屏铺底时内容会延伸到状态栏后面）
    const top = title
      ? 0
      : (parseFloat(style.getPropertyValue('--hud-top')) || 0) +
        (parseFloat(style.getPropertyValue('--hud-inset-top')) || 0);
    const bottom = title ? 0 : parseFloat(style.getPropertyValue('--hud-bottom')) || 0;
    const available = Math.max(height * 0.4, height - top - bottom);
    const narrow = width / height < 0.78;
    const scale = title ? 1 : narrow ? 1.02 : 0.84;
    this.camera.zoom = Math.min(scale * available / height, 2.1 * width / height);
    const moveDown = title ? 0 : (top - bottom) / 2 + available * (narrow ? 0.05 : 0.095);
    this.camera.setViewOffset(width, height, 0, -moveDown, width, height);
  }

  public handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.fitView();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    this.clearActiveVfx();
    this.disposeTowerMeshes();
    this.brickGeo.dispose();
    this.brickMat.dispose();
    this.activeBrickMat.dispose();
    this.ghostBrickMat.dispose();
    this.specialMarkerGeo.dispose();
    this.specialMarkerMat.dispose();
    this.debrisGeo.dispose();
    this.debrisMat.dispose();
    this.debrisMesh.dispose();

    this.brickTextures.dispose();
    this.skyTexture?.dispose();
    this.envTexture?.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
