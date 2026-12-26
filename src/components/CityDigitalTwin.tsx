import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Layers, ChevronDown, ChevronUp, X, RotateCcw, Map as MapIcon, Box } from 'lucide-react';
import type {
  CrisisEvent,
  SafeLocation,
  RescueTeam,
  VirtualRobot,
  RoadSegment,
  SelectedLocation,
} from '../types/resqtrix.ts';
import CityTactical2D, { type TwinLayers, type TwinSelection } from './CityTactical2D.tsx';
import { formatRelativeTime, isStaleVerification, locationStatusClass, robotStatusLabel } from '../lib/formatters.ts';

interface Props {
  crisisEvents: CrisisEvent[];
  safeLocations: SafeLocation[];
  rescueTeams: RescueTeam[];
  virtualRobots: VirtualRobot[];
  roadSegments: RoadSegment[];
  onToggleRoad?: (id: number, status: 'open' | 'congested' | 'blocked') => Promise<void>;
  compact?: boolean;
  selectedLocation?: SelectedLocation;
}

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();
const _dummy = new THREE.Object3D();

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

function createWindowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#EAE6E0';
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 10; y < 248; y += 14) {
    for (let x = 8; x < 120; x += 14) {
      const lit = Math.sin(x * 12.7 + y * 31.3) > 0.15;
      ctx.fillStyle = lit
        ? Math.sin(x * 3.1 + y) > 0.65
          ? 'rgba(139,111,92, 0.45)'
          : 'rgba(180,154,134, 0.35)'
        : 'rgba(205,200,194, 0.72)';
      ctx.fillRect(x, y, 8, 7);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCityGroundTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F5F2EE';
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(139,111,92, 0.1)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Warm stone roads mapped to world coordinates [-48..48]
  const toPx = (w: number) => ((w + 48) / 96) * size;
  ctx.strokeStyle = '#DDD8D2';
  ctx.lineWidth = 42;
  const roads = [
    [-46, -18, 46, -18],
    [-46, 0, 46, 0],
    [-46, 14, 46, 14],
    [-20, -46, -20, 46],
    [0, -46, 0, 46],
    [20, -46, 20, 46],
  ];
  for (const [x1, z1, x2, z2] of roads) {
    ctx.beginPath();
    ctx.moveTo(toPx(x1), toPx(z1));
    ctx.lineTo(toPx(x2), toPx(z2));
    ctx.stroke();
  }

  // Dashed lane dividers
  ctx.strokeStyle = 'rgba(139,111,92, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 14]);
  for (const [x1, z1, x2, z2] of roads) {
    ctx.beginPath();
    ctx.moveTo(toPx(x1), toPx(z1));
    ctx.lineTo(toPx(x2), toPx(z2));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Sector boundary ring
  ctx.strokeStyle = 'rgba(139,111,92, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.41, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHelipadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#E5E4E2';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#8B6F5C';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#292522';
  ctx.fillRect(38, 32, 12, 64);
  ctx.fillRect(78, 32, 12, 64);
  ctx.fillRect(46, 58, 36, 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const CAMERA_PRESETS: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  Overview: { pos: [46, 40, 52], target: [0, 0, 2] },
  'East Flood': { pos: [48, 22, 34], target: [22, 2, 16] },
  'North Medical': { pos: [14, 24, -46], target: [0, 2, -20] },
  'South Grid': { pos: [-46, 22, 42], target: [-20, 2, 18] },
};

export default function CityDigitalTwin({
  crisisEvents,
  safeLocations,
  rescueTeams,
  virtualRobots,
  roadSegments,
  onToggleRoad,
  compact = false,
  selectedLocation,
}: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [use2D, setUse2D] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [dockOpen, setDockOpen] = useState(!compact);
  const [selected, setSelected] = useState<TwinSelection | null>(null);
  const [activePreset, setActivePreset] = useState<string>('Overview');
  const [layers, setLayers] = useState<TwinLayers>({
    buildings: true,
    crisis: true,
    safeZones: true,
    roads: true,
    teams: true,
    robots: true,
  });

  const dataRef = useRef({ crisisEvents, safeLocations, rescueTeams, virtualRobots, roadSegments, layers });
  dataRef.current = { crisisEvents, safeLocations, rescueTeams, virtualRobots, roadSegments, layers };
  const onSelectRef = useRef(setSelected);
  onSelectRef.current = setSelected;

  const camGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const rebuildMarkersRef = useRef<(() => void) | null>(null);

  // Trigger marker group sync when DB data or layer toggles change
  useEffect(() => {
    rebuildMarkersRef.current?.();
  }, [crisisEvents, safeLocations, rescueTeams, virtualRobots, roadSegments, layers]);

  const selectPreset = (name: string) => {
    setActivePreset(name);
    const preset = CAMERA_PRESETS[name];
    if (preset) {
      camGoalRef.current = {
        pos: new THREE.Vector3(...preset.pos),
        target: new THREE.Vector3(...preset.target),
      };
    }
  };

  useEffect(() => {
    if (use2D) return;
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    const isSoftwareGl = detectSoftwareGl();
    let disposed = false;
    let frameId = 0;
    let cleanupFn: (() => void) | null = null;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL unavailable; switched to 2D tactical map.');
      setUse2D(true);
      return;
    }

    try {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(container.clientWidth || 800, container.clientHeight || 500);
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setWebglError('3D context interrupted; showing 2D tactical fallback.');
        setUse2D(true);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#EFECE7');
      scene.fog = new THREE.FogExp2('#EFECE7', 0.0055);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 500),
      0.5,
      360,
    );
    camera.position.set(46, 40, 52);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 2);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.minDistance = 14;
    controls.maxDistance = 115;
    controls.addEventListener('start', () => {
      camGoalRef.current = null;
    });

    // Balanced warm daylight lighting rig
    const hemi = new THREE.HemisphereLight('#FFFFFF', '#E5E4E2', 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFFBF5', 1.35);
    keyLight.position.set(38, 62, 30);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 160;
    const d = 54;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#E6E0F0', 0.7);
    rimLight.position.set(-45, 28, -40);
    scene.add(rimLight);

    // Horizon terrain base extending far beyond city
    const horizonGeo = new THREE.PlaneGeometry(420, 420);
    const horizonMat = new THREE.MeshStandardMaterial({
      color: '#EAE6E0',
      roughness: 0.95,
      metalness: 0.02,
    });
    const horizon = new THREE.Mesh(horizonGeo, horizonMat);
    horizon.rotation.x = -Math.PI / 2;
    horizon.position.y = -0.08;
    scene.add(horizon);

    // City ground plate with procedural road grid texture
    const groundTex = createCityGroundTexture();
    groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const groundGeo = new THREE.PlaneGeometry(96, 96);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.88,
      metalness: 0.15,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Canal waterway along East Harbour
    const canalGeo = new THREE.BoxGeometry(24, 0.18, 60);
    const canalMat = new THREE.MeshPhysicalMaterial({
      color: '#B8C4D4',
      roughness: 0.25,
      metalness: 0.15,
      clearcoat: 0.6,
      transparent: true,
      opacity: 0.82,
    });
    const canal = new THREE.Mesh(canalGeo, canalMat);
    canal.position.set(39, -0.02, 22);
    scene.add(canal);

    // Instanced procedural city buildings
    const windowTex = createWindowTexture();
    windowTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);

    const bSlots: Array<[number, number, number, number, number]> = [];
    const blocks: Array<[number, number, number, number]> = [
      [-34, -30, -24, -22],
      [-14, -14, -5, -4],
      [6, -14, 16, -4],
      [26, -12, 34, -4],
      [-34, -12, -24, -4],
      [-14, 4, -5, 10],
      [5, 4, 16, 10],
      [-34, 4, -24, 10],
      [-14, 18, -4, 30],
      [4, 18, 16, 30],
      [24, 18, 30, 30],
      [-36, 18, -28, 30],
    ];
    let seed = 17;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (const [x0, z0, x1, z1] of blocks) {
      for (let x = x0; x <= x1; x += 3.8) {
        for (let z = z0; z <= z1; z += 3.8) {
          if (rand() < 0.22) continue;
          const w = 1.9 + rand() * 1.4;
          const dLen = 1.9 + rand() * 1.4;
          const centerBoost = Math.max(0.6, 1.5 - Math.hypot(x, z) / 40);
          const h = (2.6 + rand() * 10.5) * centerBoost;
          bSlots.push([x, z, w, h, dLen]);
        }
      }
    }

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerMat = new THREE.MeshStandardMaterial({
      color: '#E8E4DF',
      map: windowTex,
      roughness: 0.62,
      metalness: 0.08,
    });
    const towersMesh = new THREE.InstancedMesh(boxGeo, towerMat, bSlots.length);
    towersMesh.castShadow = !isSoftwareGl;
    towersMesh.receiveShadow = true;

    const roofMat = new THREE.MeshStandardMaterial({
      color: '#CFCAC3',
      roughness: 0.82,
      metalness: 0.05,
    });
    const roofMesh = new THREE.InstancedMesh(boxGeo, roofMat, bSlots.length);

    bSlots.forEach(([x, z, w, h, dLen], idx) => {
      _dummy.position.set(x, h / 2, z);
      _dummy.scale.set(w, h, dLen);
      _dummy.updateMatrix();
      towersMesh.setMatrixAt(idx, _dummy.matrix);
      _color.setHSL(0.08 + rand() * 0.03, 0.14, 0.84 + rand() * 0.1);
      towersMesh.setColorAt(idx, _color);

      _dummy.position.set(x, h + 0.14, z);
      _dummy.scale.set(w * 0.72, 0.28, dLen * 0.72);
      _dummy.updateMatrix();
      roofMesh.setMatrixAt(idx, _dummy.matrix);
    });
    towersMesh.instanceMatrix.needsUpdate = true;
    if (towersMesh.instanceColor) towersMesh.instanceColor.needsUpdate = true;
    towersMesh.computeBoundingSphere();
    roofMesh.instanceMatrix.needsUpdate = true;
    roofMesh.computeBoundingSphere();
    buildingGroup.add(towersMesh, roofMesh);

    // Dynamic marker groups
    const crisisGroup = new THREE.Group();
    const safeGroup = new THREE.Group();
    const roadGroup = new THREE.Group();
    const teamGroup = new THREE.Group();
    const robotGroup = new THREE.Group();
    scene.add(crisisGroup, safeGroup, roadGroup, teamGroup, robotGroup);

    const clickableMeshes: THREE.Object3D[] = [];
    const helipadTex = createHelipadTexture();

    const animatedRobots: Array<{
      group: THREE.Group;
      rotor: THREE.Object3D;
      startX: number;
      startZ: number;
      targetX: number;
      targetZ: number;
      status: string;
      phase: number;
    }> = [];
    const animatedRings: THREE.Mesh[] = [];

    const clearGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const ch = grp.children[0];
        grp.remove(ch);
      }
    };

    const tagClickable = (obj: THREE.Object3D, selection: TwinSelection) => {
      obj.traverse((child) => {
        child.userData['selection'] = selection;
        if ((child as THREE.Mesh).isMesh) {
          clickableMeshes.push(child);
        }
      });
    };

    const rebuildMarkers = () => {
      clickableMeshes.length = 0;
      animatedRobots.length = 0;
      animatedRings.length = 0;
      clearGroup(crisisGroup);
      clearGroup(safeGroup);
      clearGroup(roadGroup);
      clearGroup(teamGroup);
      clearGroup(robotGroup);

      const { crisisEvents: evs, safeLocations: locs, rescueTeams: teams, virtualRobots: bots, roadSegments: roads, layers: ly } = dataRef.current;

      buildingGroup.visible = ly.buildings;
      crisisGroup.visible = ly.crisis;
      safeGroup.visible = ly.safeZones;
      roadGroup.visible = ly.roads;
      teamGroup.visible = ly.teams;
      robotGroup.visible = ly.robots;

      // Crisis zones (multi-part dome + ring + beacon spire)
      for (const ev of evs) {
        const grp = new THREE.Group();
        grp.position.set(ev.xCoord, 0, ev.zCoord);
        const col = ev.severity === 'critical' ? 0xd9534f : ev.severity === 'high' ? 0xd69a42 : 0x8b6f5c;
        const r = Math.max(5.5, ev.radius * 0.45);

        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(r, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
          new THREE.MeshPhysicalMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.22,
            roughness: 0.3,
            depthWrite: false,
          }),
        );
        dome.renderOrder = 2;

        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(r, 0.22, 10, 48),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 1.4,
            roughness: 0.25,
            metalness: 0.6,
          }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.22;
        animatedRings.push(ring);

        const coreBase = new THREE.Mesh(
          new THREE.CylinderGeometry(1.1, 1.5, 0.9, 6),
          new THREE.MeshStandardMaterial({ color: 0x8b6f5c, roughness: 0.55, metalness: 0.25 }),
        );
        coreBase.position.y = 0.45;

        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.45, 7.5, 8),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 1.6,
            roughness: 0.2,
          }),
        );
        spire.position.y = 4.2;

        grp.add(dome, ring, coreBase, spire);
        tagClickable(grp, { kind: 'crisis', data: ev });
        crisisGroup.add(grp);
      }

      // Safe locations (multi-part composite Hospital / Shelter / Assembly)
      for (const loc of locs) {
        const grp = new THREE.Group();
        grp.position.set(loc.xCoord, 0, loc.zCoord);
        if (loc.locationType === 'hospital') {
          const base = new THREE.Mesh(
            new THREE.BoxGeometry(5.6, 1.4, 5.6),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.15 }),
          );
          base.position.y = 0.7;
          const wingA = new THREE.Mesh(
            new THREE.BoxGeometry(2.2, 5.4, 5.2),
            new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.25 }),
          );
          wingA.position.y = 3.2;
          const wingB = new THREE.Mesh(
            new THREE.BoxGeometry(5.2, 5.4, 2.2),
            new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.25 }),
          );
          wingB.position.y = 3.2;
          const pad = new THREE.Mesh(
            new THREE.CylinderGeometry(1.7, 1.7, 0.24, 24),
            new THREE.MeshStandardMaterial({ map: helipadTex, roughness: 0.6, metalness: 0.2 }),
          );
          pad.position.y = 6.0;
          const halo = new THREE.Mesh(
            new THREE.TorusGeometry(3.7, 0.14, 8, 36),
            new THREE.MeshStandardMaterial({ color: 0x8b6f5c, emissive: 0x8b6f5c, emissiveIntensity: 0.45 }),
          );
          halo.rotation.x = Math.PI / 2;
          halo.position.y = 0.15;
          grp.add(base, wingA, wingB, pad, halo);
        } else if (loc.locationType === 'shelter') {
          const col = loc.status === 'unverified' ? 0xd69a42 : 0x36856a;
          const plinth = new THREE.Mesh(
            new THREE.CylinderGeometry(3.4, 3.8, 0.65, 8),
            new THREE.MeshStandardMaterial({ color: 0xd9d5ce, roughness: 0.7, metalness: 0.1 }),
          );
          plinth.position.y = 0.325;
          const dome = new THREE.Mesh(
            new THREE.SphereGeometry(2.9, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
            new THREE.MeshStandardMaterial({
              color: 0x0f766e,
              roughness: 0.35,
              metalness: 0.55,
              emissive: col,
              emissiveIntensity: 0.28,
            }),
          );
          dome.position.y = 0.6;
          const entry = new THREE.Mesh(
            new THREE.BoxGeometry(1.6, 1.2, 1.2),
            new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.5, metalness: 0.5 }),
          );
          entry.position.set(0, 0.65, 2.7);
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(3.9, 0.14, 8, 32),
            new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.2 }),
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.y = 0.16;
          grp.add(plinth, dome, entry, ring);
        } else {
          const col = loc.status === 'unverified' ? 0xf59e0b : 0x10b981;
          const plaza = new THREE.Mesh(
            new THREE.CylinderGeometry(3.2, 3.5, 0.35, 24),
            new THREE.MeshStandardMaterial({ color: 0x134e4a, roughness: 0.65, metalness: 0.25 }),
          );
          plaza.position.y = 0.175;
          const marker = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.95),
            new THREE.MeshStandardMaterial({
              color: col,
              emissive: col,
              emissiveIntensity: 1.1,
              roughness: 0.25,
              metalness: 0.7,
            }),
          );
          marker.position.y = 2.6;
          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.14, 2.2, 8),
            new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.8 }),
          );
          pole.position.y = 1.2;
          grp.add(plaza, pole, marker);
        }
        tagClickable(grp, { kind: 'location', data: loc });
        safeGroup.add(grp);
      }

      // Road segments (blocked/congested/open indicators)
      for (const road of roads) {
        const grp = new THREE.Group();
        const dx = road.endX - road.startX;
        const dz = road.endZ - road.startZ;
        const len = Math.max(2, Math.hypot(dx, dz));
        const col = road.status === 'blocked' ? 0xef4444 : road.status === 'congested' ? 0xf59e0b : 0x10b981;

        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(len, 0.26, 1.5),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: road.status === 'blocked' ? 1.1 : 0.45,
            roughness: 0.35,
            metalness: 0.3,
          }),
        );
        strip.position.set((road.startX + road.endX) / 2, 0.16, (road.startZ + road.endZ) / 2);
        strip.rotation.y = -Math.atan2(dz, dx);
        grp.add(strip);

        if (road.status === 'blocked') {
          for (const t of [0.25, 0.5, 0.75]) {
            const bx = road.startX + dx * t;
            const bz = road.startZ + dz * t;
            const barrier = new THREE.Mesh(
              new THREE.BoxGeometry(0.55, 1.1, 2.4),
              new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45, metalness: 0.2 }),
            );
            barrier.position.set(bx, 0.58, bz);
            barrier.rotation.y = -Math.atan2(dz, dx);
            grp.add(barrier);
          }
        }
        tagClickable(grp, { kind: 'road', data: road });
        roadGroup.add(grp);
      }

      // Rescue teams (composite armored responder vehicle + roof beacon)
      for (const team of teams) {
        const grp = new THREE.Group();
        grp.position.set(team.xCoord, 0, team.zCoord);
        const col = team.status === 'deployed' ? 0x8b6f5c : team.status === 'available' ? 0x36856a : 0xd69a42;

        const body = new THREE.Mesh(
          new THREE.BoxGeometry(1.7, 0.9, 2.6),
          new THREE.MeshStandardMaterial({ color: 0xe5e4e2, roughness: 0.45, metalness: 0.15 }),
        );
        body.position.y = 0.75;
        const cab = new THREE.Mesh(
          new THREE.BoxGeometry(1.45, 0.65, 1.4),
          new THREE.MeshStandardMaterial({ color: 0x8b6f5c, roughness: 0.38, metalness: 0.2 }),
        );
        cab.position.set(0, 1.42, -0.1);
        const beacon = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.22, 0.35),
          new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.75 }),
        );
        beacon.position.set(0, 1.85, -0.1);
        const padRing = new THREE.Mesh(
          new THREE.TorusGeometry(2.1, 0.1, 8, 24),
          new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45 }),
        );
        padRing.rotation.x = Math.PI / 2;
        padRing.position.y = 0.12;
        grp.add(body, cab, beacon, padRing);
        tagClickable(grp, { kind: 'team', data: team });
        teamGroup.add(grp);
      }

      // Virtual robots (composite autonomous aerial drone / rover)
      bots.forEach((bot, idx) => {
        const grp = new THREE.Group();
        const hoverY = bot.modelType.includes('Drone') ? 6.8 : 1.05;
        grp.position.set(bot.xCoord, hoverY, bot.zCoord);

        const chassis = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 1.15, 0.55, 6),
          new THREE.MeshStandardMaterial({ color: 0x8b6f5c, roughness: 0.38, metalness: 0.25 }),
        );
        const sensor = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 12, 12),
          new THREE.MeshStandardMaterial({
            color: 0x6e5c93,
            emissive: 0x6e5c93,
            emissiveIntensity: 0.5,
            roughness: 0.25,
          }),
        );
        sensor.position.y = 0.35;

        const rotor = new THREE.Group();
        const ringHalo = new THREE.Mesh(
          new THREE.TorusGeometry(1.35, 0.08, 8, 24),
          new THREE.MeshStandardMaterial({ color: 0xb49a86, emissive: 0x8b6f5c, emissiveIntensity: 0.35 }),
        );
        ringHalo.rotation.x = Math.PI / 2;
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.08, 0.18),
          new THREE.MeshStandardMaterial({ color: 0x77716c, roughness: 0.45, metalness: 0.35 }),
        );
        rotor.add(ringHalo, arm);
        rotor.position.y = 0.15;

        grp.add(chassis, sensor, rotor);
        tagClickable(grp, { kind: 'robot', data: bot });
        robotGroup.add(grp);

        animatedRobots.push({
          group: grp,
          rotor,
          startX: bot.xCoord,
          startZ: bot.zCoord,
          targetX: bot.targetX,
          targetZ: bot.targetZ,
          status: bot.status,
          phase: idx * 1.15,
        });
      });
    };

    rebuildMarkersRef.current = rebuildMarkers;
    rebuildMarkers();

    // Pointer raycasting for clicking objects
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const sel = hits[0].object.userData['selection'] as TwinSelection | undefined;
        if (sel) onSelectRef.current(sel);
      } else {
        onSelectRef.current(null);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 800;
      const h = Math.max(1, container.clientHeight || 500);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation loop paced properly for software WebGL
    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function' || typeof gl.getSyncParameter !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (camGoalRef.current) {
        camera.position.lerp(camGoalRef.current.pos, 1 - Math.exp(-4.5 * dt));
        controls.target.lerp(camGoalRef.current.target, 1 - Math.exp(-4.5 * dt));
        if (camera.position.distanceTo(camGoalRef.current.pos) < 0.25) {
          camGoalRef.current = null;
        }
      }

      controls.update();

      // Smooth simulated robot kinematics
      for (const r of animatedRobots) {
        r.rotor.rotation.y += dt * 3.8;
        if (r.status === 'en_route' || r.status === 'working') {
          const t = (Math.sin(elapsed * 0.45 + r.phase) + 1) / 2;
          _vec3.set(
            THREE.MathUtils.lerp(r.startX, r.targetX, t),
            r.group.position.y,
            THREE.MathUtils.lerp(r.startZ, r.targetZ, t),
          );
          r.group.position.x = _vec3.x;
          r.group.position.z = _vec3.z;
        }
        if (r.group.position.y > 3) {
          r.group.position.y = 6.8 + Math.sin(elapsed * 2 + r.phase) * 0.35;
        }
      }

      // Subtle crisis ring rotation
      for (const ring of animatedRings) {
        ring.rotation.z += dt * 0.35;
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    // Suppress unused helper lint
    void _mat4;

      cleanupFn = () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        controls.dispose();
        groundTex.dispose();
        windowTex.dispose();
        helipadTex.dispose();
        envTex.dispose();
        boxGeo.dispose();
        towerMat.dispose();
        roofMat.dispose();
        horizonGeo.dispose();
        horizonMat.dispose();
        groundGeo.dispose();
        groundMat.dispose();
        canalGeo.dispose();
        canalMat.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    } catch {
      try {
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      } catch {
        // ignore cleanup error
      }
      setWebglError('3D renderer unavailable in this browser; switched to 2D tactical map.');
      setUse2D(true);
      return;
    }

    return () => {
      cleanupFn?.();
    };
  }, [use2D]);

  const toggleLayer = (key: keyof TwinLayers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-[#E5E4E2] bg-[#F5F2EE] shadow-xs ${
        compact ? 'h-[360px]' : 'h-[calc(100vh-148px)] min-h-[540px]'
      }`}
    >
      {/* Isolated WebGL mount container or 2D fallback */}
      {use2D ? (
        <CityTactical2D
          crisisEvents={crisisEvents}
          safeLocations={safeLocations}
          rescueTeams={rescueTeams}
          virtualRobots={virtualRobots}
          roadSegments={roadSegments}
          layers={layers}
          selected={selected}
          onSelect={setSelected}
          selectedCity={selectedLocation?.city}
        />
      ) : (
        <div ref={mountRef} className="h-full w-full" />
      )}

      {/* Top-left title overlay */}
      <div className="pointer-events-none absolute left-4 top-4 rounded-lg border border-[#E5E4E2] bg-white/94 px-3.5 py-2 shadow-sm">
        <div className="font-display text-sm font-semibold tracking-tight text-[#292522]">
          {selectedLocation?.city
            ? `${selectedLocation.city}, ${selectedLocation.district}`
            : '3D Digital Twin City'}
        </div>
        <div className="text-[11px] font-medium text-[#B87A1E]">
          {selectedLocation?.state ? `${selectedLocation.state} · ` : ''}
          Sample / Simulated Map Data (Not Live GPS)
        </div>
      </div>

      {/* Mode toggle top-right */}
      <div className="absolute right-4 top-4 flex items-center gap-2">
        {webglError && (
          <span className="rounded-md border border-[#D69A42]/45 bg-[#FDF7EC] px-2.5 py-1.5 text-[11px] text-[#7D5311]">
            {webglError}
          </span>
        )}
        <button
          type="button"
          onClick={() => setUse2D((v) => !v)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5E4E2] bg-white/95 px-3 py-1.5 text-xs font-medium text-[#292522] shadow-xs transition-colors hover:border-[#B49A86] hover:bg-[#F2EFF7]"
        >
          {use2D ? <Box className="h-3.5 w-3.5 text-[#8B6F5C]" /> : <MapIcon className="h-3.5 w-3.5 text-[#8B6F5C]" />}
          {use2D ? '3D View' : '2D Map'}
        </button>
      </div>

      {/* Compact color legend on left side */}
      {!compact && (
        <div className="pointer-events-none absolute left-4 top-20 hidden rounded-lg border border-[#E5E4E2] bg-white/94 p-3 text-[11px] text-[#292522] shadow-sm sm:block">
          <div className="mb-1.5 font-semibold text-[#8B6F5C]">Map Legend (Simulated)</div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#8B6F5C]" />
              <span>Hospitals</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#36856A]" />
              <span>Shelters &amp; Safe Zones</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#D9534F]" />
              <span>Emergency Zones (Critical)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#D69A42]" />
              <span>Emergency / Congested</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#6E5C93]" />
              <span>Virtual Robots</span>
            </div>
          </div>
        </div>
      )}

      {/* Right inspector drawer */}
      {selected && (
        <div className="absolute right-4 top-16 z-20 w-80 max-w-[calc(100%-2rem)] rounded-xl border border-[#8B6F5C]/35 bg-white/96 p-4 shadow-lg">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <div className="font-mono text-[11px] font-semibold text-[#8B6F5C]">
                {selected.kind === 'crisis' && `${selected.data.code} · Crisis Zone`}
                {selected.kind === 'location' && `${selected.data.code} · ${selected.data.locationType.replace('_', ' ')}`}
                {selected.kind === 'team' && `${selected.data.code} · Rescue Team`}
                {selected.kind === 'robot' && `${selected.data.robotCode} · Simulated Robot`}
                {selected.kind === 'road' && `${selected.data.roadCode} · Road Segment`}
              </div>
              <h4 className="font-display text-base font-semibold text-[#292522]">
                {selected.kind === 'crisis' && selected.data.title}
                {selected.kind === 'location' && selected.data.name}
                {selected.kind === 'team' && selected.data.name}
                {selected.kind === 'robot' && selected.data.name}
                {selected.kind === 'road' && selected.data.name}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="rounded-md p-1 text-[#77716C] hover:bg-[#F2EFF7] hover:text-[#292522]"
              aria-label="Close inspector"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {selected.kind === 'crisis' && (
            <div className="space-y-2.5 text-xs text-[#77716C]">
              <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
                <span>Severity / Priority</span>
                <span className="font-mono font-semibold text-[#B87A1E] tabular-nums">
                  {selected.data.severity.toUpperCase()} · {selected.data.priorityScore}/100
                </span>
              </div>
              <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
                <span>Affected Population</span>
                <span className="font-mono text-[#292522] tabular-nums">
                  {selected.data.affectedPopulation.toLocaleString()} (demo)
                </span>
              </div>
              <p className="leading-relaxed text-[#77716C]">{selected.data.description}</p>
              <div className="pt-1 text-[11px] text-[#77716C]">
                Source: {selected.data.analysisSource === 'gemini_ai' ? 'Gemini AI Advisory' : 'Simulated Rule Engine'}
              </div>
            </div>
          )}

          {selected.kind === 'location' && (
            <div className="space-y-2.5 text-xs text-[#77716C]">
              <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
                <span>Status</span>
                <span className={`font-medium capitalize ${locationStatusClass(selected.data.status)}`}>
                  {selected.data.status}
                </span>
              </div>
              <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
                <span>Available Capacity</span>
                <span className="font-mono text-[#292522] tabular-nums">
                  {selected.data.availableCapacity} / {selected.data.totalCapacity}
                </span>
              </div>
              <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
                <span>Last Verified</span>
                <span className="font-mono text-[#77716C]">{formatRelativeTime(selected.data.lastVerifiedAt)}</span>
              </div>
              {isStaleVerification(selected.data.lastVerifiedAt) && (
                <div className="rounded-lg border border-[#D69A42]/45 bg-[#FDF7EC] p-2 text-[11px] text-[#7D5311]">
                  Verification outdated. Do not assume this site is currently open or safe.
                </div>
              )}
              <div className="text-[11px] text-[#77716C]">{selected.data.address}</div>
            </div>
          )}

          {selected.kind === 'team' && (
            <div className="space-y-2.5 text-xs text-[#77716C]">
              <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
                <span>Status</span>
                <span className="font-medium capitalize text-[#8B6F5C]">{selected.data.status}</span>
              </div>
              <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
                <span>Specialty</span>
                <span className="text-[#292522]">{selected.data.specialty}</span>
              </div>
              <div className="flex justify-between">
                <span>Crew / Vehicles</span>
                <span className="font-mono text-[#292522] tabular-nums">
                  {selected.data.memberCount} · {selected.data.vehicleCount}
                </span>
              </div>
            </div>
          )}

          {selected.kind === 'robot' && (
            <div className="space-y-2.5 text-xs text-[#77716C]">
              <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
                <span>Status</span>
                <span className="font-medium text-[#8B6F5C]">{robotStatusLabel(selected.data.status)}</span>
              </div>
              <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
                <span>Task</span>
                <span className="text-[#292522]">{selected.data.assignedTask}</span>
              </div>
              <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
                <span>Battery / Progress</span>
                <span className="font-mono text-[#292522] tabular-nums">
                  {selected.data.batteryLevel}% · {selected.data.taskProgress}%
                </span>
              </div>
              <div className="text-[11px] text-[#77716C]">Virtual simulation only — no physical hardware.</div>
            </div>
          )}

          {selected.kind === 'road' && (
            <div className="space-y-2.5 text-xs text-[#77716C]">
              <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
                <span>Current Status</span>
                <span
                  className={
                    selected.data.status === 'blocked'
                      ? 'font-semibold text-[#D9534F]'
                      : selected.data.status === 'congested'
                        ? 'font-semibold text-[#B87A1E]'
                        : 'font-semibold text-[#36856A]'
                  }
                >
                  {selected.data.status.toUpperCase()}
                </span>
              </div>
              <p className="text-[#77716C]">{selected.data.reason || 'Standard arterial corridor.'}</p>
              {onToggleRoad && (
                <div className="flex gap-1.5 pt-1">
                  {(['open', 'congested', 'blocked'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={async () => {
                        await onToggleRoad(selected.data.id, st);
                        setSelected({ kind: 'road', data: { ...selected.data, status: st } });
                      }}
                      className={`flex-1 rounded-md border px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                        selected.data.status === st
                          ? 'border-[#8B6F5C] bg-[#E6E0F0] text-[#292522]'
                          : 'border-[#E5E4E2] bg-white text-[#77716C] hover:border-[#B49A86]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Collapsible unified bottom control dock */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-10 flex w-[min(900px,95%)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="mb-1 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-[#E5E4E2] bg-white/95 px-3 py-1 text-[11px] font-medium text-[#77716C] hover:text-[#8B6F5C]"
        >
          <Layers className="h-3 w-3" />
          {dockOpen ? 'Hide Controls' : 'Show Controls'}
          {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
        </button>

        {dockOpen && (
          <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E4E2] bg-white/96 px-3 py-2 shadow-md">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['buildings', 'City'],
                  ['crisis', 'Crisis'],
                  ['safeZones', 'Safe Zones'],
                  ['roads', 'Roads'],
                  ['teams', 'Teams'],
                  ['robots', 'Robots'],
                ] as Array<[keyof TwinLayers, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleLayer(key)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    layers[key]
                      ? 'border border-[#8B6F5C]/40 bg-[#E6E0F0] text-[#292522]'
                      : 'border border-[#E5E4E2] bg-[#FAF9F7] text-[#77716C] hover:text-[#292522]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {!use2D && (
              <div className="flex flex-wrap items-center gap-1">
                {Object.keys(CAMERA_PRESETS).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => selectPreset(preset)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      activePreset === preset
                        ? 'bg-[#8B6F5C] text-white'
                        : 'text-[#77716C] hover:bg-[#F2EFF7] hover:text-[#292522]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => selectPreset('Overview')}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[#77716C] hover:bg-[#F2EFF7] hover:text-[#292522]"
                  title="Reset camera"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
