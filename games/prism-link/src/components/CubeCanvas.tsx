import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { dragThreshold, pickAnchor } from '../game/touch';
import { isPairLinked } from '../game/rules';
import type { Hint } from '../game/hints';
import { makeRelay, makeTrack } from '../game/specialTiles';
import { getCubeTopology } from '../game/cubeTopology';
import {
  createBlockerTexture,
  createContactShadowTexture,
  createNodeTexture,
} from '../game/textures';
import {
  buildSeamlessPathData,
  pipeSections,
  createBeveledPuckGeometry,
  createJunctionFilletGeometry,
  createParallelTransportTube,
  createPuckCollarGeometry,
  getSurfaceMetrics,
} from '../game/tubeGeometry';
import {
  CourseDefinition,
  GameSnapshot,
  InteractionTool,
  PAIR_COLORS,
  PAIR_COLOR_IDS,
  PairColorId,
  TileGeometryInfo,
  TileId,
} from '../game/types';

export interface CubeCanvasProps {
  hint: Hint | null;
  course: CourseDefinition;
  paths: GameSnapshot['paths'];
  activeColor: PairColorId | null;
  tool: InteractionTool;
  autoRotate: boolean;
  centerSignal: number;
  onTilePointerDown: (tileId: TileId) => boolean;
  onTilePointerMove: (tileId: TileId) => void;
  onStrokeEnd: (tap: boolean) => void;
}

// Reusable scratch math objects (zero GC in render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _upZ = new THREE.Vector3(0, 0, 1);
const _upY = new THREE.Vector3(0, 1, 0);

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createRoundedSquareShape(size: number, radius: number): THREE.Shape {
  const half = size / 2;
  const r = Math.min(radius, half * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);
  return shape;
}

function orientMatrixForTile(tile: TileGeometryInfo, offsetAlongNormal: number): THREE.Matrix4 {
  const right = new THREE.Vector3(tile.right.x, tile.right.y, tile.right.z);
  const up = new THREE.Vector3(-tile.down.x, -tile.down.y, -tile.down.z);
  const normal = new THREE.Vector3(tile.normal.x, tile.normal.y, tile.normal.z);
  const basis = new THREE.Matrix4().makeBasis(right, up, normal);
  const pos = new THREE.Vector3(
    tile.center.x + tile.normal.x * offsetAlongNormal,
    tile.center.y + tile.normal.y * offsetAlongNormal,
    tile.center.z + tile.normal.z * offsetAlongNormal,
  );
  basis.setPosition(pos);
  return basis;
}

export function CubeCanvas({
  hint,
  course,
  paths,
  activeColor,
  tool,
  autoRotate,
  centerSignal,
  onTilePointerDown,
  onTilePointerMove,
  onStrokeEnd,
}: CubeCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Store latest React callbacks/props in refs so WebGL mount never resets
  const callbacksRef = useRef({
    onTilePointerDown,
    onTilePointerMove,
    onStrokeEnd,
  });
  callbacksRef.current = { onTilePointerDown, onTilePointerMove, onStrokeEnd };

  const stateRef = useRef({
    course,
    paths,
    activeColor,
    tool,
    autoRotate,
  });
  stateRef.current = { course, paths, activeColor, tool, autoRotate };

  const sceneApiRef = useRef<{
    rebuildBoard: (course: CourseDefinition) => void;
    rebuildPaths: (
      course: CourseDefinition,
      paths: GameSnapshot['paths'],
      activeColor: PairColorId | null,
    ) => void;
    triggerCenter: () => void;
    showHint: (hint: Hint | null) => void;
    setAutoRotate: (enabled: boolean) => void;
  } | null>(null);

  // Mount Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    const scene = new THREE.Scene();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    const camera = new THREE.PerspectiveCamera(34, aspect, 0.1, 100);
    const defaultCameraPos = new THREE.Vector3(4.35, 3.65, 4.35);
    camera.position.copy(defaultCameraPos);
    // 按画布短边取景，给魔方旋转到对角线时留出余量。改变投影不会重置玩家的视角和缩放。
    const fitCamera = (ratio: number) => {
      camera.aspect = ratio;
      camera.zoom = 1.18 * Math.min(1, ratio);
      camera.updateProjectionMatrix();
    };
    fitCamera(aspect);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // Studio environment map for subtle ceramic and glossy tube reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.65;
    pmremGenerator.dispose();

    // Balanced warm/cool studio 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0x26314f, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6ea, 1.35);
    keyLight.position.set(5.5, 8.0, 4.5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -3;
      keyLight.shadow.camera.right = 3;
      keyLight.shadow.camera.top = 3;
      keyLight.shadow.camera.bottom = -3;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xc2d8ff, 0.72);
    fillLight.position.set(-5.0, 2.5, 4.5);
    scene.add(fillLight);

    // Balanced back & underside studio fill so all 6 cube faces remain crisp when orbiting 360 deg
    const rimLight = new THREE.DirectionalLight(0xd8e5ff, 0.92);
    rimLight.position.set(-4.5, -5.2, -5.5);
    scene.add(rimLight);

    // Subtle grounded contact shadow beneath the cube
    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 4.2),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.92;
    scene.add(shadowPlane);

    // OrbitControls handles pinch and wheel zoom only. Rotate the model in screen space.
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 4.6;
    controls.maxDistance = 12.0;
    controls.enableRotate = false;
    controls.target.set(0, -0.04, 0);

    // Scene groups
    const cubeRoot = new THREE.Group();
    scene.add(cubeRoot);

    const boardGroup = new THREE.Group();
    const pathsGroup = new THREE.Group();
    const hitGroup = new THREE.Group();
    cubeRoot.add(boardGroup);
    cubeRoot.add(pathsGroup);
    cubeRoot.add(hitGroup);

    // Shared procedural textures & materials
    const blockerTex = createBlockerTexture(maxAnisotropy);
    const nodeTextures = {} as Record<PairColorId, THREE.CanvasTexture>;
    for (const cid of PAIR_COLOR_IDS) {
      nodeTextures[cid] = createNodeTexture(cid, maxAnisotropy);
    }

    const coreMaterial = new THREE.MeshStandardMaterial({
      color: 0x222836,
      roughness: 0.68,
      metalness: 0.14,
    });

    const ivoryTileMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1f0ea,
      roughness: 0.36,
      metalness: 0.02,
      clearcoat: 0.18,
      clearcoatRoughness: 0.35,
    });

    const blockedTileMat = new THREE.MeshStandardMaterial({
      color: 0x2b3242,
      roughness: 0.7,
      metalness: 0.12,
    });

    const blockerDecalMat = new THREE.MeshStandardMaterial({
      map: blockerTex,
      roughness: 0.55,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const collarMat = new THREE.MeshStandardMaterial({
      color: 0xd9dce3,
      roughness: 0.35,
      metalness: 0.25,
    });

    const pairTubeMaterials: Record<PairColorId, THREE.MeshPhysicalMaterial> = {} as Record<
      PairColorId,
      THREE.MeshPhysicalMaterial
    >;
    const pairCapMaterials: Record<PairColorId, THREE.MeshStandardMaterial> = {} as Record<
      PairColorId,
      THREE.MeshStandardMaterial
    >;
    const pairHaloMaterials: Record<PairColorId, THREE.MeshBasicMaterial> = {} as Record<
      PairColorId,
      THREE.MeshBasicMaterial
    >;

    (Object.keys(PAIR_COLORS) as PairColorId[]).forEach((cid) => {
      const spec = PAIR_COLORS[cid];
      pairTubeMaterials[cid] = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(spec.hex),
        roughness: 0.26,
        metalness: 0.05,
        clearcoat: 0.45,
        clearcoatRoughness: 0.22,
      });
      pairCapMaterials[cid] = new THREE.MeshStandardMaterial({
        map: nodeTextures[cid],
        roughness: 0.28,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      pairHaloMaterials[cid] = new THREE.MeshBasicMaterial({
        color: new THREE.Color(spec.lightHex),
        transparent: true,
        opacity: 0.72,
      });
    });

    const rail = new THREE.MeshStandardMaterial({ color: 0x739ab8, metalness: 0.46, roughness: 0.29 });
    const groove = new THREE.MeshStandardMaterial({ color: 0x14213d, roughness: 0.48 });
    const previewMat = new THREE.MeshBasicMaterial({ toneMapped: false });
    const preview = new THREE.Group();
    cubeRoot.add(preview);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    // Dynamic disposables tracking
    const boardDisposables: THREE.BufferGeometry[] = [];
    const boardMaterials: THREE.Material[] = [];
    const pathDisposables: THREE.BufferGeometry[] = [];
    let hitMeshes: THREE.Mesh[] = [];
    let tileMeshMap = new Map<TileId, THREE.Mesh>();
    let endpointHalos = new Map<PairColorId, THREE.Mesh[]>();

    const clearGroupAndGeos = (
      group: THREE.Group,
      geos: THREE.BufferGeometry[],
      mats?: THREE.Material[],
    ) => {
      while (group.children.length > 0) {
        group.remove(group.children[0]);
      }
      for (const g of geos) g.dispose();
      geos.length = 0;
      if (mats) {
        for (const m of mats) m.dispose();
        mats.length = 0;
      }
    };

    const rebuildBoard = (nextCourse: CourseDefinition) => {
      clearGroupAndGeos(boardGroup, boardDisposables, boardMaterials);
      while (hitGroup.children.length > 0) {
        const ch = hitGroup.children[0] as THREE.Mesh;
        ch.geometry.dispose();
        hitGroup.remove(ch);
      }
      hitMeshes = [];
      tileMeshMap = new Map();
      endpointHalos = new Map();

      const topo = getCubeTopology(nextCourse.gridSize);
      const metrics = getSurfaceMetrics(nextCourse.gridSize);
      const { step, surfaceH, puckRadius, puckHeight, coreHalf } = metrics;
      const blockedSet = new Set(nextCourse.blocked);

      // 1. Structural dark charcoal cube core visible in recessed tile seams across all 6 faces
      const coreGeo = new THREE.BoxGeometry(coreHalf * 2, coreHalf * 2, coreHalf * 2);
      boardDisposables.push(coreGeo);
      const coreMesh = new THREE.Mesh(coreGeo, coreMaterial);
      coreMesh.receiveShadow = !isSoftwareGl;
      boardGroup.add(coreMesh);

      // 2. Beveled ceramic tile geometry (ExtrudeGeometry) flush with coreHalf -> exact top at surfaceH
      const tileGap = step * 0.085;
      const tileSize = step - tileGap;
      const tileShape = createRoundedSquareShape(tileSize * 0.92, tileSize * 0.14);
      const tileDepth = 0.02;
      const tileBevel = 0.012;
      const tileGeo = new THREE.ExtrudeGeometry(tileShape, {
        depth: tileDepth,
        bevelEnabled: true,
        bevelThickness: tileBevel,
        bevelSize: tileSize * 0.04,
        bevelSegments: 3,
      });
      // Shift so front bevel top sits at z = 0 (we offset slab by surfaceH)
      tileGeo.translate(0, 0, -(tileDepth + tileBevel));
      boardDisposables.push(tileGeo);

      const blockerDecalGeo = new THREE.PlaneGeometry(tileSize * 0.88, tileSize * 0.88);
      boardDisposables.push(blockerDecalGeo);

      const hitPlaneGeo = new THREE.PlaneGeometry(step * 0.98, step * 0.98);
      boardDisposables.push(hitPlaneGeo);

      for (const tile of topo.tileList) {
        const isBlocked = blockedSet.has(tile.id);

        let slabMat: THREE.Material;
        if (isBlocked) {
          slabMat = blockedTileMat;
        } else {
          slabMat = ivoryTileMat.clone();
          boardMaterials.push(slabMat);
        }
        const slab = new THREE.Mesh(tileGeo, slabMat);
        const mat4 = orientMatrixForTile(tile, isBlocked ? surfaceH - 0.006 : surfaceH);
        slab.applyMatrix4(mat4);
        slab.castShadow = !isSoftwareGl;
        slab.receiveShadow = !isSoftwareGl;
        boardGroup.add(slab);
        tileMeshMap.set(tile.id, slab);

        if (isBlocked) {
          const decal = new THREE.Mesh(blockerDecalGeo, blockerDecalMat);
          const dMat = orientMatrixForTile(tile, surfaceH - 0.005);
          decal.applyMatrix4(dMat);
          boardGroup.add(decal);
        }

        const track = nextCourse.tracks[tile.id];
        const relay = nextCourse.pairs.find(p => p.relay === tile.id);
        const detail = track ? makeTrack(track, step, rail, groove, ivoryTileMat) :
          relay ? makeRelay(step, pairTubeMaterials[relay.color], pairCapMaterials[relay.color], collarMat) : null;
        if (detail) {
          detail.traverse(child => {
            if (!(child instanceof THREE.Mesh)) return;
            boardDisposables.push(child.geometry);
            if (relay || track === 'bridge') {
              child.userData.tileId = tile.id;
              hitMeshes.push(child);
            }
          });
          detail.applyMatrix4(mat4);
          boardGroup.add(detail);
        }
        const hitMesh = new THREE.Mesh(hitPlaneGeo, hitMat);
        const hMat = orientMatrixForTile(tile, surfaceH + 0.028);
        hitMesh.applyMatrix4(hMat);
        hitMesh.userData.tileId = tile.id;
        hitGroup.add(hitMesh);
        hitMeshes.push(hitMesh);
      }

      // 3. Sculpted LatheGeometry Endpoint Medallions standing proudly above tubes
      const collarGeo = createPuckCollarGeometry(puckRadius);
      const bodyGeo = createBeveledPuckGeometry(puckRadius, puckHeight);
      const bevel = Math.min(puckHeight * 0.26, puckRadius * 0.16);
      const capGeo = new THREE.CircleGeometry(puckRadius - bevel + 0.002, 36);
      const haloGeo = new THREE.RingGeometry(puckRadius * 1.15, puckRadius * 1.29, 36);
      boardDisposables.push(collarGeo, bodyGeo, capGeo, haloGeo);

      for (const pair of nextCourse.pairs) {
        const halos: THREE.Mesh[] = [];
        for (const endId of [pair.start, pair.end]) {
          const tile = topo.tiles.get(endId);
          if (!tile) continue;

          const puckGroup = new THREE.Group();
          // Seated flush on ceramic tile top surfaceH
          const m = orientMatrixForTile(tile, surfaceH);
          puckGroup.applyMatrix4(m);

          const collar = new THREE.Mesh(collarGeo, collarMat);
          puckGroup.add(collar);

          const body = new THREE.Mesh(bodyGeo, pairTubeMaterials[pair.color]);
          body.castShadow = !isSoftwareGl;
          body.receiveShadow = !isSoftwareGl;
          puckGroup.add(body);
          // The raised puck extends past the touch plane at shallow angles.
          body.userData.tileId = endId;
          hitMeshes.push(body);

          const cap = new THREE.Mesh(capGeo, pairCapMaterials[pair.color]);
          cap.position.z = puckHeight + 0.0012;
          puckGroup.add(cap);

          const halo = new THREE.Mesh(haloGeo, pairHaloMaterials[pair.color]);
          halo.position.z = 0.002;
          halo.visible = false;
          puckGroup.add(halo);
          halos.push(halo);

          boardGroup.add(puckGroup);
        }
        endpointHalos.set(pair.color, halos);
      }
    };

    const rebuildPaths = (
      currentCourse: CourseDefinition,
      currentPaths: GameSnapshot['paths'],
      currentActive: PairColorId | null,
    ) => {
      clearGroupAndGeos(pathsGroup, pathDisposables);

      const topo = getCubeTopology(currentCourse.gridSize);
      const metrics = getSurfaceMetrics(currentCourse.gridSize);
      const { step, tubeRadius } = metrics;
      const blockedSet = new Set(currentCourse.blocked);

      // Reset ivory tile subtle tint first
      for (const [tileId, mesh] of tileMeshMap.entries()) {
        if (blockedSet.has(tileId)) continue;
        const mat = mesh.material as THREE.MeshPhysicalMaterial;
        mat.color.setHex(0xf1f0ea);
      }

      // Reusable sculpted junction fillet geometry for this grid size
      const filletLength = step * 0.085;
      const filletGeo = createJunctionFilletGeometry(tubeRadius, filletLength);
      pathDisposables.push(filletGeo);

      for (const pair of currentCourse.pairs) {
        const parts = currentPaths[pair.color] ?? [];
        const isLinked = isPairLinked(pair, parts[0]);

        // Update endpoint completion halo
        const halos = endpointHalos.get(pair.color);
        if (halos) {
          for (const h of halos) {
            h.visible = isLinked || currentActive === pair.color;
          }
        }

        for (const path of parts) {

          // Subtle warm pastel tint on occupied tiles
          const pairTint = new THREE.Color(PAIR_COLORS[pair.color].lightHex);
          const baseIvory = new THREE.Color(0xf1f0ea);
          const tinted = baseIvory.clone().lerp(pairTint, isLinked ? 0.14 : 0.1);
          for (const tid of path) {
            const mesh = tileMeshMap.get(tid);
            if (mesh && !blockedSet.has(tid)) {
              (mesh.material as THREE.MeshPhysicalMaterial).color.copy(tinted);
            }
          }

          const socket = (id: TileId) => id === pair.start || id === pair.end || id === pair.relay;
          for (const section of pipeSections(path, pair.relay)) {
            if (section.length < 2) continue;
            const startIsPuck = socket(section[0]);
            const endIsPuck = socket(section.at(-1)!);
            const built = buildSeamlessPathData(
              section,
              topo.tiles,
              currentCourse.gridSize,
              startIsPuck,
              endIsPuck,
              currentCourse.tracks,
            );
            if (built) {
              // Twist-free parallel-transport tube with rounded hemispherical cap on open drawing heads
              const tubeGeo = createParallelTransportTube(
                built.points,
                tubeRadius,
                18,
                !startIsPuck,
                !endIsPuck,
              );
              pathDisposables.push(tubeGeo);
              const tubeMesh = new THREE.Mesh(tubeGeo, pairTubeMaterials[pair.color]);
              tubeMesh.castShadow = !isSoftwareGl;
              tubeMesh.receiveShadow = !isSoftwareGl;
              pathsGroup.add(tubeMesh);

              // Smooth flared socket fillets where the tube exits each endpoint puck's side wall
              for (const junc of built.junctions) {
                const filletMesh = new THREE.Mesh(filletGeo, pairTubeMaterials[pair.color]);
                filletMesh.position.copy(junc.position);
                filletMesh.quaternion.setFromUnitVectors(_upZ, junc.direction);
                filletMesh.castShadow = !isSoftwareGl;
                pathsGroup.add(filletMesh);
              }
            }
          }
        }
      }
    };

    // Raycasting & pointer stroke state
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const drag = new THREE.Vector2();
    const rotationAxis = new THREE.Vector3();
    const activePointers = new Set<number>();
    let threshold = 0;
    let allowTap = false;
    let pinching = false;
    let isDrawingStroke = false;
    let activeDrawPointerId: number | null = null;
    let lastHitTile: TileId | null = null;

    const raycastTile = (clientX: number, clientY: number): TileId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length === 0) return null;
      return (hits[0].object.userData.tileId as TileId) ?? null;
    };

    const endActiveStroke = (tap: boolean) => {
      if (!isDrawingStroke) return;
      isDrawingStroke = false;
      activeDrawPointerId = null;
      lastHitTile = null;
      callbacksRef.current.onStrokeEnd(tap);
    };

    const onPointerDown = (e: PointerEvent) => {
      recenterActive = false;
      activePointers.add(e.pointerId);
      renderer.domElement.setPointerCapture(e.pointerId);
      // OrbitControls always receives both fingers for zoom. Wait for all
      // fingers to lift before arming another stroke or rotation.
      if (activePointers.size > 1 || pinching) {
        pinching = true;
        endActiveStroke(false);
        return;
      }

      drag.set(e.clientX, e.clientY);
      const { tool, course, paths } = stateRef.current;
      const touch = e.pointerType !== 'mouse';
      const direct = tool === 'draw' && e.button === 0 ? raycastTile(e.clientX, e.clientY) : null;
      let overBoard = !!direct;
      const anchor = touch && tool === 'draw' && e.button === 0
        ? pickAnchor(course, paths, direct, (x, y) => {
          const nearby = raycastTile(e.clientX + x, e.clientY + y);
          overBoard ||= !!nearby;
          return nearby;
        })
        : direct;
      if (anchor && callbacksRef.current.onTilePointerDown(anchor)) {
        isDrawingStroke = true;
        activeDrawPointerId = e.pointerId;
        lastHitTile = anchor;
      }
      allowTap = anchor === direct;
      threshold = dragThreshold(isDrawingStroke, overBoard, touch, anchor !== direct);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (pinching || !activePointers.has(e.pointerId)) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= threshold) return;
      // Once committed, a stroke never switches to rotation even over a gap.
      // Subtract the dead zone from the first rotation to avoid a visible jump.
      const travel = distance - threshold;
      threshold = 0;
      allowTap = false;
      drag.set(e.clientX, e.clientY);
      if (!isDrawingStroke) {
        rotationAxis.set(dy, dx, 0).normalize().applyQuaternion(camera.quaternion);
        const span = Math.min(container.clientWidth, container.clientHeight);
        cubeRoot.rotateOnWorldAxis(rotationAxis, travel * Math.PI / Math.max(1, span * 0.86));
        cubeRoot.quaternion.normalize();
        return;
      }
      if (e.pointerId !== activeDrawPointerId) return;
      const tileId = raycastTile(e.clientX, e.clientY);
      if (tileId && tileId !== lastHitTile) {
        lastHitTile = tileId;
        callbacksRef.current.onTilePointerMove(tileId);
      }
    };

    const finishStroke = (e: PointerEvent) => {
      if (!activePointers.delete(e.pointerId)) return;
      if (!activePointers.size) pinching = false;
      if (isDrawingStroke && e.pointerId === activeDrawPointerId) {
        endActiveStroke(allowTap && e.type === 'pointerup');
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', finishStroke);
    renderer.domElement.addEventListener('pointercancel', finishStroke);
    renderer.domElement.addEventListener('lostpointercapture', finishStroke);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    // Smooth recenter animation state
    let recenterActive = false;
    const cameraGoal = defaultCameraPos.clone();
    let resetRotation = false;
    const identity = new THREE.Quaternion();
    const previewGeos: THREE.BufferGeometry[] = [];
    const showHint = (hint: Hint | null) => {
      clearGroupAndGeos(preview, previewGeos);
      if (!hint) return;
      const board = stateRef.current.course;
      const { tiles } = getCubeTopology(board.gridSize);
      const { step } = getSurfaceMetrics(board.gridSize);
      const pair = board.pairs.find(p => p.color === hint.color)!;
      const socket = (id: TileId) => id === pair.start || id === pair.end || id === pair.relay;
      previewMat.color.set(PAIR_COLORS[hint.color].hex);
      const dot = new THREE.SphereGeometry(step * 0.076, 12, 8);
      previewGeos.push(dot);
      for (const section of pipeSections(hint.tiles, pair.relay)) {
        const built = buildSeamlessPathData(section, tiles, board.gridSize,
          socket(section[0]), socket(section.at(-1)!), board.tracks);
        if (!built) continue;
        const curve = new THREE.CurvePath<THREE.Vector3>();
        for (let i = 1; i < built.points.length; i++) {
          curve.add(new THREE.LineCurve3(built.points[i - 1], built.points[i]));
        }
        const points = curve.getSpacedPoints(Math.ceil(curve.getLength() / (step * 0.23)));
        points.forEach((pt, i) => {
          const bead = new THREE.Mesh(dot, previewMat);
          bead.position.copy(pt);
          bead.scale.setScalar(0.73 + i / points.length * 0.55);
          preview.add(bead);
        });
      }
      // Reveal hidden segments without disturbing an already useful view.
      const normals = hint.tiles.map(t => new THREE.Vector3().copy(tiles.get(t)!.normal).applyQuaternion(cubeRoot.quaternion));
      if (normals.some(n => n.dot(camera.position) < 2)) {
        resetRotation = false;
        cameraGoal.set(0, 0, 0);
        for (const n of normals) cameraGoal.add(n);
        cameraGoal.addScaledVector(defaultCameraPos, 0.055).setLength(camera.position.length());
        recenterActive = true;
      }
    };
    let autoRotateEnabled = stateRef.current.autoRotate;

    controls.addEventListener('start', () => {
      recenterActive = false;
    });

    // Resize handling
    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      fitCamera(w / Math.max(1, h));
      renderer.setSize(w, h, false);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // WebGL context loss resilience
    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // Build initial board & paths
    rebuildBoard(stateRef.current.course);
    rebuildPaths(stateRef.current.course, stateRef.current.paths, stateRef.current.activeColor);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Expose imperative update bridge to React effects
    sceneApiRef.current = {
      rebuildBoard,
      rebuildPaths,
      showHint,
      triggerCenter: () => {
        resetRotation = true;
        cameraGoal.copy(defaultCameraPos);
        recenterActive = true;
      },
      setAutoRotate: (enabled: boolean) => {
        autoRotateEnabled = enabled;
      },
    };

    // Frame loop with software-WebGL pacing discipline
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();

      // Gentle breathing levitation for tactile life
      cubeRoot.position.y = Math.sin(elapsed * 1.35) * 0.032;

      if (autoRotateEnabled && !isDrawingStroke) {
        // Slowly orbit camera around Y axis on title/victory
        _vecA.copy(camera.position).sub(controls.target);
        _quat.setFromAxisAngle(_upY, dt * 0.32);
        _vecA.applyQuaternion(_quat);
        camera.position.copy(controls.target).add(_vecA);
      }

      if (recenterActive) {
        const targetPos = cameraGoal;
        const lambda = 7.5;
        // Interpolate on a sphere so a hint on the opposite face never
        // sends the camera through the cube.
        const distance = THREE.MathUtils.damp(camera.position.length(), targetPos.length(), lambda, dt);
        _quat.setFromUnitVectors(_vecA.copy(camera.position).normalize(), _vecB.copy(targetPos).normalize());
        _quat.slerp(identity, Math.exp(-lambda * dt));
        camera.position.applyQuaternion(_quat).setLength(distance);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, 0, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, -0.04, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, 0, lambda, dt);

        if (resetRotation) cubeRoot.quaternion.slerp(identity, 1 - Math.exp(-lambda * dt));
        if (camera.position.distanceTo(targetPos) < 0.025 &&
            (!resetRotation || cubeRoot.quaternion.angleTo(identity) < 0.005)) {
          if (resetRotation) cubeRoot.quaternion.identity();
          camera.position.copy(targetPos);
          controls.target.set(0, -0.04, 0);
          recenterActive = false;
        }
      }

      // Subtle camera-facing halo pulse on active/linked nodes
      _vecB.set(0, 0, 0);
      _vecC.copy(_upZ);

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', finishStroke);
      renderer.domElement.removeEventListener('pointercancel', finishStroke);
      renderer.domElement.removeEventListener('lostpointercapture', finishStroke);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      clearGroupAndGeos(boardGroup, boardDisposables, boardMaterials);
      clearGroupAndGeos(pathsGroup, pathDisposables);
      controls.dispose();

      blockerTex.dispose();
      shadowTex.dispose();
      Object.values(nodeTextures).forEach((t) => t.dispose());
      Object.values(pairTubeMaterials).forEach((m) => m.dispose());
      Object.values(pairCapMaterials).forEach((m) => m.dispose());
      Object.values(pairHaloMaterials).forEach((m) => m.dispose());
      coreMaterial.dispose();
      ivoryTileMat.dispose();
      blockedTileMat.dispose();
      blockerDecalMat.dispose();
      collarMat.dispose();
      clearGroupAndGeos(preview, previewGeos);
      previewMat.dispose();
      rail.dispose();
      groove.dispose();
      hitMat.dispose();
      envRT.dispose();

      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  // Rebuild board geometry whenever course changes
  useEffect(() => {
    sceneApiRef.current?.rebuildBoard(course);
    sceneApiRef.current?.rebuildPaths(course, paths, activeColor);
    sceneApiRef.current?.triggerCenter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course]);

  // Rebuild 3D path tubes whenever paths or active stroke change
  useEffect(() => {
    sceneApiRef.current?.rebuildPaths(course, paths, activeColor);
  }, [course, paths, activeColor]);

  useEffect(() => {
    sceneApiRef.current?.showHint(hint);
  }, [hint, course]);

  // Trigger smooth camera recenter
  useEffect(() => {
    if (centerSignal > 0) {
      sceneApiRef.current?.triggerCenter();
    }
  }, [centerSignal]);

  // Update autoRotate flag
  useEffect(() => {
    sceneApiRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  return (
    <div
      ref={mountRef}
      className="cube-stage relative min-w-0 min-h-0 overflow-hidden touch-none"
      aria-label="可旋转的立体魔方"
    />
  );
}
