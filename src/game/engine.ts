import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ANIMALS,
  CROPS,
  FARMHAND_COST,
  FERTILIZER_COST,
  FUEL_REFILL_COST,
  GRID_SIZE,
  MAX_ANIMALS_BASE,
  QUADRANTS,
  SAVE_STORAGE_KEY,
  SEASON_META,
  STRUCTURES,
  TileKind,
  ToolId,
  TREES,
  Weather,
  type AnimalId,
  type BuildSelection,
  type CropId,
  type FarmAnimal,
  type FarmSaveState,
  type FarmTile,
  type HudSnapshot,
  type StructureId,
  type TreeId,
} from './types';
import {
  addInventoryItem,
  advanceQuests,
  clampPointToTile,
  createInitialFarmState,
  deserializeFarmState,
  generateQuest,
  getActionFootprint,
  getInventoryTotalCount,
  getItemLabel,
  getNextSeason,
  getSellPriceMultiplier,
  grantXp,
  gridToWorld,
  inBounds,
  isTileUnlocked,
  pickRandomFish,
  rollWeather,
  serializeFarmState,
  stepFarmSimulation,
  tileIndex,
  worldToGrid,
  xpForNextLevel,
} from './rules';
import { createVoxelTextures, type VoxelTextureSet } from './textures';
import {
  createAnimalMesh,
  createAnimalTilePadMesh,
  createCropMesh,
  createFarmerMesh,
  createFarmhouseMesh,
  createFruitTreeMesh,
  createLunarCrystalMesh,
  createLunarDishMesh,
  createLunarFlagMesh,
  createStructureMesh,
  createTractorMesh,
  createVoxelFishMesh,
  createWindmillMesh,
} from './meshes';
import { farmAudio } from './audio';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onToast: (message: string, tone?: 'info' | 'success' | 'warn') => void;
}

interface Particle {
  active: boolean;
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
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
  gravity: number;
  drag: number;
}

interface WeatherDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
}

const MAX_PARTICLES = 440;
const MAX_SPARKLES = 320;
const MAX_WEATHER_DROPS = 160;
const AMBIENT_MOTE_COUNT = 140;
const FARMER_SCALE = 0.58;
const TRACTOR_SCALE = 0.78;
const _tmpVec = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _tmpColor2 = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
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

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

export class VoxelFarmEngine {
  private container: HTMLElement;
  private cb: EngineCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: VoxelTextureSet;
  private pmremGenerator: THREE.PMREMGenerator;

  // Lights & Cosmic Moon Sky
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private sunOrbGroup = new THREE.Group();
  private earthGroup = new THREE.Group();
  private earthSphere!: THREE.Mesh;
  private starField!: THREE.Points;
  private skyMat!: THREE.ShaderMaterial;
  private sunMotes!: THREE.InstancedMesh;
  private sunMoteData: Array<{ x: number; y: number; z: number; phase: number; spd: number }> = [];

  // World groups
  private farmGroup = new THREE.Group();
  private tileMeshGroup = new THREE.Group();
  private overlayGroup = new THREE.Group();
  private actorGroup = new THREE.Group();
  private decorGroup = new THREE.Group();
  private cloudGroup = new THREE.Group();
  private windmillBlades: THREE.Group | null = null;
  private lockedBoundaryGroup = new THREE.Group();

  // Instanced ground tiles
  private grassMesh!: THREE.InstancedMesh;
  private outerGroundMat!: THREE.MeshStandardMaterial;
  private outerDecorFoliageMats: THREE.MeshStandardMaterial[] = [];

  // Tile surface caches (with pop-in bounce scale!)
  private tileVisuals = new Map<
    number,
    { base?: THREE.Mesh; content?: THREE.Group; contentKey: string; ripeBadge?: THREE.Mesh; popAnim: number }
  >();
  private animalMeshes = new Map<
    number,
    {
      group: THREE.Group;
      pad: THREE.Group;
      badge: THREE.Mesh;
      shadow: THREE.Mesh;
      happyAnim: number;
      walkCycle: number;
      prevX: number;
      prevZ: number;
      homeGx: number;
      homeGz: number;
    }
  >();
  private fishMeshes = new Map<
    number,
    { group: THREE.Group; gx: number; gz: number; phase: number; speed: number; radius: number; dir: number }
  >();

  // Highlight frames strictly under player's feet (or 3x3 under tractor!)
  private cursorGroup = new THREE.Group();
  private cursorFrames: THREE.Mesh[] = [];

  // Player & Tractor & Farmhand
  private playerX = -0.5;
  private playerZ = 0.5;
  private playerYaw = Math.PI; // Facing NORTH toward farmhouse, crops & windmill!
  private playerWalkCycle = 0;
  private playerActionAnim = 0; // 1 -> 0 crisp tool swing + squash
  private playerSwitchHop = 0;
  private exhaustTimer = 0;
  private stepDustTimer = 0;
  private wheelDustTimer = 0;
  private ambientEmitTimer = 0;
  private chimneyTimer = 0;
  private fishingRippleTimer = 0;
  private animalChatterTimer = 8.5;
  private playerMesh: THREE.Group;
  private playerShadow: THREE.Mesh;
  private tractorMesh: THREE.Group;
  private farmhandMesh: THREE.Group;
  private farmhandShadow: THREE.Mesh;
  private farmhandWalkCycle = 0;

  // Pooled tumbling voxel particles + bright glowing diamond sparkles!
  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private particleHead = 0;
  private sparkleMesh: THREE.InstancedMesh;
  private sparkles: Particle[] = [];
  private sparkleHead = 0;

  // Weather particles
  private weatherMesh: THREE.InstancedMesh;
  private weatherDrops: WeatherDrop[] = [];

  // Materials cache for tile overlays
  private tilledDryMat: THREE.MeshStandardMaterial;
  private tilledWetMat: THREE.MeshStandardMaterial;
  private pathMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshStandardMaterial;
  private reservedMat: THREE.MeshStandardMaterial;

  // Simulation state
  private state: FarmSaveState;
  private mode: 'title' | 'playing' | 'paused' = 'title';
  private activeTool: ToolId = ToolId.Harvest;
  private selectedSeed: CropId = 'wheat';
  private selectedBuild: BuildSelection = { kind: 'structure', id: 'sprinkler' };
  private tractorActive = false;
  private speedMultiplier: 1 | 2 = 1;

  // Continuous hold-Space / hold-Mouse farming under feet (classic Farm Together!)
  private actionHeld = false;
  private actionCooldown = 0;

  // Fishing mini-state
  private fishingActive = false;
  private fishingTimer = 0;
  private fishingBite = false;
  private fishingBiteWindow = 0;

  // True 3rd-person chase camera rig (behind & slightly above farmer!)
  private cameraYaw = 0; // 0 = camera sits at +Z looking toward -Z (NORTH, behind farmer's back!)
  private cameraTargetYaw = 0;
  private cameraPitch = 0.34; // cozy Farm Together 3rd-person elevation showing lunar sky + Earth!
  private cameraTargetPitch = 0.34;
  private cameraDistance = 6.6;
  private cameraTargetDistance = 6.6;
  private cameraLookAt = new THREE.Vector3(-0.5, 0.92, 0);
  private cameraTrauma = 0;
  private titleOrbitAngle = 0.42;

  // Camera drag orbit state
  private isDraggingOrbit = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;

  // Input state
  private keys = new Set<string>();
  private lastHudMs = 0;
  private autoSaveTimer = 0;
  private totalTime = 0;

  // Loop management
  private disposed = false;
  private frameId = 0;
  private lastTimeMs = 0;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, autoStart = false) {
    this.container = container;
    this.cb = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const saved = typeof window !== 'undefined' ? deserializeFarmState(localStorage.getItem(SAVE_STORAGE_KEY)) : null;
    this.state = saved ?? createInitialFarmState();

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth || 1280;
    const height = container.clientHeight || window.innerHeight || 720;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'farm-canvas');
    container.appendChild(this.renderer.domElement);

    // Scene & Camera (deep cosmic Moon sky with crisp horizon contrast!)
    this.scene = new THREE.Scene();
    const sm = SEASON_META[this.state.season];
    this.scene.background = new THREE.Color(sm.sky);
    this.scene.fog = new THREE.Fog(sm.fog, 30, 88);

    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.2, 220);
    this.camera.position.set(-0.5, 3.8, 7.2);
    this.camera.lookAt(-0.5, 0.7, 0);

    // Subtle RoomEnvironment reflections (kept low so matte grass/trees never look plastic!)
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.24;

    // Procedural voxel textures
    this.textures = createVoxelTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Tile overlay materials (high matte roughness + low envMapIntensity)
    this.tilledDryMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.tilledDry,
      bumpMap: this.textures.soilBump,
      bumpScale: 0.08,
      roughness: 0.96,
      metalness: 0,
      envMapIntensity: 0.06,
    });
    this.tilledWetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.tilledWet,
      bumpMap: this.textures.soilBump,
      bumpScale: 0.06,
      roughness: 0.62,
      metalness: 0,
      envMapIntensity: 0.14,
    });
    this.pathMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.stonePath,
      roughness: 0.9,
      metalness: 0,
      envMapIntensity: 0.1,
    });
    this.waterMat = new THREE.MeshStandardMaterial({
      color: '#bfe8ff',
      map: this.textures.water,
      roughness: 0.14,
      metalness: 0.08,
      envMapIntensity: 0.55,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.reservedMat = new THREE.MeshStandardMaterial({
      color: '#a8a092',
      map: this.textures.stonePath,
      roughness: 0.92,
      metalness: 0,
      envMapIntensity: 0.08,
    });

    // Crisp silver-white lunar sunlight key vs cool indigo cosmic ambient fill!
    this.hemiLight = new THREE.HemisphereLight(sm.hemiSky, sm.hemiGround, 0.58);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#f4f7ff', 2.85);
    this.sunLight.position.set(20, 18, 12);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const d = 18;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 70;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight('#6faeff', 0.68);
    this.rimLight.position.set(-16, 12, -26);
    this.scene.add(this.rimLight);

    // Deep cosmic starry Lunar Sky Dome!
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color('#03060f') },
        horizonColor: { value: new THREE.Color('#131d33') },
        sunDir: { value: new THREE.Vector3(24, 22, -32).normalize() },
        sunColor: { value: new THREE.Color('#d8e6ff') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 1.65, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(sunDot, 16.0) * 0.22;
          col += vec3(0.95, 0.98, 1.0) * pow(sunDot, 128.0) * 0.65;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(125, 24, 16), this.skyMat);
    this.scene.add(skyDome);

    // Twinkling starfield across the lunar sky!
    const starCount = 480;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(0.06 + v * 0.94); // upper hemisphere above lunar horizon
      const rad = 96 + Math.random() * 18;
      starPositions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = rad * Math.cos(phi);
      starPositions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
      const tint = Math.random();
      if (tint < 0.2) {
        starColors[i * 3] = 0.72;
        starColors[i * 3 + 1] = 0.85;
        starColors[i * 3 + 2] = 1.0;
      } else if (tint < 0.35) {
        starColors[i * 3] = 1.0;
        starColors[i * 3 + 1] = 0.94;
        starColors[i * 3 + 2] = 0.78;
      } else {
        starColors[i * 3] = 0.94;
        starColors[i * 3 + 1] = 0.96;
        starColors[i * 3 + 2] = 1.0;
      }
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 2.35,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      fog: false,
      depthWrite: false,
    });
    this.starField = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starField);

    // Giant glowing Earth (Trái Đất) rising dramatically on the northern lunar horizon!
    const earthGeo = new THREE.SphereGeometry(8.6, 28, 22);
    const earthMat = new THREE.MeshBasicMaterial({
      map: this.textures.earthMap,
      fog: false,
    });
    this.earthSphere = new THREE.Mesh(earthGeo, earthMat);
    this.earthSphere.rotation.z = 0.28;
    const earthHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.sunGlow,
        color: '#4ea8ff',
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    earthHalo.scale.set(29, 29, 1);
    this.earthGroup.add(earthHalo, this.earthSphere);
    this.earthGroup.position.set(-10.5, 11.2, -52);
    this.scene.add(this.earthGroup);

    // Crisp silver-white blocky Lunar Sun disc high to the east
    const sunCore = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 4.6, 4.6),
      new THREE.MeshBasicMaterial({ color: '#f7fbff', fog: false }),
    );
    const sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.sunGlow,
        color: '#c9e0ff',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    sunHalo.scale.set(20, 20, 1);
    this.sunOrbGroup.add(sunCore, sunHalo);
    this.sunOrbGroup.position.set(28, 24, -40);
    this.scene.add(this.sunOrbGroup);

    // Abundant floating silver-cyan & warm-gold lunar dust motes drifting across the crater farm!
    const moteGeo = new THREE.OctahedronGeometry(0.065, 0);
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.sunMotes = new THREE.InstancedMesh(moteGeo, moteMat, AMBIENT_MOTE_COUNT);
    this.sunMotes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sunMotes.frustumCulled = false;
    const motePalette = ['#d4e8ff', '#9eeaff', '#fff2b8', '#c6b5ff', '#b8ffe6'];
    for (let i = 0; i < AMBIENT_MOTE_COUNT; i++) {
      this.sunMoteData.push({
        x: (Math.random() - 0.5) * 32,
        y: 0.35 + Math.random() * 6.8,
        z: (Math.random() - 0.5) * 32,
        phase: Math.random() * Math.PI * 2,
        spd: 0.32 + Math.random() * 0.55,
      });
      this.sunMotes.setColorAt(i, _tmpColor.set(motePalette[i % motePalette.length]));
    }
    if (this.sunMotes.instanceColor) this.sunMotes.instanceColor.needsUpdate = true;
    this.scene.add(this.sunMotes);

    // Scene groups
    this.scene.add(this.farmGroup);
    this.farmGroup.add(this.tileMeshGroup, this.overlayGroup, this.actorGroup, this.lockedBoundaryGroup);
    this.scene.add(this.decorGroup, this.cloudGroup, this.cursorGroup);

    // Build static + dynamic world
    this.buildTerrainAndDecor();
    this.buildLandmarks();
    this.buildCursorFrames();
    this.buildLockedBoundaries();

    // Player, Tractor & Farmhand (compact Minecraft-like proportions so 1×1 soil blocks feel BIG & chunky!)
    this.playerMesh = createFarmerMesh('#2d8a5e', '#dfb45c');
    this.playerMesh.scale.setScalar(FARMER_SCALE);
    this.playerMesh.userData.setTool(this.activeTool);
    this.playerShadow = this.makeContactShadow(0.38);
    this.tractorMesh = createTractorMesh();
    this.tractorMesh.scale.setScalar(TRACTOR_SCALE);
    this.tractorMesh.visible = false;
    this.actorGroup.add(this.playerShadow, this.playerMesh, this.tractorMesh);

    this.farmhandMesh = createFarmerMesh('#3f6bb0', '#c46238');
    this.farmhandMesh.scale.setScalar(FARMER_SCALE);
    this.farmhandShadow = this.makeContactShadow(0.36);
    this.farmhandMesh.visible = this.state.farmhand.hired;
    this.farmhandShadow.visible = this.state.farmhand.hired;
    this.actorGroup.add(this.farmhandShadow, this.farmhandMesh);

    // Pooled tumbling voxel particle ring buffer
    const pGeo = new THREE.BoxGeometry(1, 1, 1);
    const pMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68, metalness: 0.06 });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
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
        life: 0,
        maxLife: 1,
        size: 0.12,
        color: new THREE.Color('#ffffff'),
        gravity: 9.8,
        drag: 0.985,
      });
      _tmpMat.makeTranslation(0, -50, 0);
      this.particleMesh.setMatrixAt(i, _tmpMat);
      this.particleMesh.setColorAt(i, _tmpColor.set('#ffffff'));
    }
    this.scene.add(this.particleMesh);

    // Pooled glowing unlit diamond sparkle/magic particle layer!
    const spGeo = new THREE.OctahedronGeometry(0.65, 0);
    const spMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sparkleMesh = new THREE.InstancedMesh(spGeo, spMat, MAX_SPARKLES);
    this.sparkleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_SPARKLES; i++) {
      this.sparkles.push({
        active: false,
        x: 0,
        y: -50,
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
        life: 0,
        maxLife: 1,
        size: 0.12,
        color: new THREE.Color('#ffffff'),
        gravity: 0,
        drag: 0.98,
      });
      _tmpMat.makeTranslation(0, -50, 0);
      this.sparkleMesh.setMatrixAt(i, _tmpMat);
      this.sparkleMesh.setColorAt(i, _tmpColor.set('#ffffff'));
    }
    this.scene.add(this.sparkleMesh);

    // Weather drops (rain / snow)
    const wGeo = new THREE.BoxGeometry(0.06, 0.38, 0.06);
    const wMat = new THREE.MeshBasicMaterial({ color: '#cce8ff', transparent: true, opacity: 0.72 });
    this.weatherMesh = new THREE.InstancedMesh(wGeo, wMat, MAX_WEATHER_DROPS);
    this.weatherMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.weatherMesh.frustumCulled = false;
    for (let i = 0; i < MAX_WEATHER_DROPS; i++) {
      this.weatherDrops.push({
        x: (Math.random() - 0.5) * 34,
        y: Math.random() * 16,
        z: (Math.random() - 0.5) * 34,
        speed: 9 + Math.random() * 5,
      });
      _tmpMat.makeTranslation(0, -40, 0);
      this.weatherMesh.setMatrixAt(i, _tmpMat);
    }
    this.scene.add(this.weatherMesh);

    // Initial sync
    this.syncAllTiles(false);
    this.syncAnimals();
    this.applySeasonTheme(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (autoStart) {
      this.mode = 'playing';
      document.body.dataset.state = 'playing';
      this.snapCameraBehindPlayer();
    } else {
      document.body.dataset.state = 'title';
    }

    this.emitHud(true);
    this.lastTimeMs = performance.now();
    this.tick();
  }

  private snapCameraBehindPlayer(): void {
    this.cameraYaw = 0;
    this.cameraTargetYaw = 0;
    this.cameraPitch = 0.34;
    this.cameraTargetPitch = 0.34;
    this.cameraDistance = 6.6;
    this.cameraTargetDistance = 6.6;
    this.cameraLookAt.set(this.playerX, 0.92, this.playerZ - 1.1);
    this.updateCamera(0.016);
  }

  private makeContactShadow(radius: number): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * 2, radius * 2),
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.03;
    return mesh;
  }

  private buildTerrainAndDecor(): void {
    // Cratered silver-gray lunar regolith surrounding the bio-farm!
    const lunarTex = this.textures.lunarGround.clone();
    lunarTex.needsUpdate = true;
    lunarTex.repeat.set(22, 22);
    this.outerGroundMat = new THREE.MeshStandardMaterial({
      color: '#cfd6e6',
      map: lunarTex,
      roughness: 0.98,
      metalness: 0,
      envMapIntensity: 0.04,
    });

    const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), this.outerGroundMat);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.18;
    outerGround.receiveShadow = true;
    this.decorGroup.add(outerGround);

    const blockGeo = new THREE.BoxGeometry(0.996, 0.4, 0.996);
    const blockMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.textures.grassTop,
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.08,
    });
    this.grassMesh = new THREE.InstancedMesh(blockGeo, blockMat, GRID_SIZE * GRID_SIZE);
    this.grassMesh.receiveShadow = true;

    let idx = 0;
    for (let z = 0; z < GRID_SIZE; z++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const { wx, wz } = gridToWorld(x, z);
        _tmpMat.makeTranslation(wx, -0.2, wz);
        this.grassMesh.setMatrixAt(idx, _tmpMat);
        idx++;
      }
    }
    this.grassMesh.instanceMatrix.needsUpdate = true;
    this.grassMesh.computeBoundingSphere();
    this.tileMeshGroup.add(this.grassMesh);

    // Metallic lunar basalt bio-farm platform curb + glowing cyan corner pylons!
    const curbMat = new THREE.MeshStandardMaterial({
      color: '#464e61',
      roughness: 0.72,
      metalness: 0.35,
    });
    const curb = new THREE.Mesh(new THREE.BoxGeometry(GRID_SIZE + 0.75, 0.38, GRID_SIZE + 0.75), curbMat);
    curb.position.y = -0.25;
    curb.receiveShadow = true;
    this.tileMeshGroup.add(curb);

    const rimGlowMat = new THREE.MeshBasicMaterial({ color: '#6ee7ff' });
    const pylonMetal = new THREE.MeshStandardMaterial({ color: '#c4cede', roughness: 0.38, metalness: 0.6 });
    const halfEdge = GRID_SIZE / 2 + 0.25;
    [
      [-halfEdge, -halfEdge],
      [halfEdge, -halfEdge],
      [-halfEdge, halfEdge],
      [halfEdge, halfEdge],
      [0, -halfEdge],
      [0, halfEdge],
      [-halfEdge, 0],
      [halfEdge, 0],
    ].forEach(([px, pz]) => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.35, 0.46), pylonMetal);
      pylon.position.set(px, 0.48, pz);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.54), rimGlowMat);
      cap.position.set(px, 1.24, pz);
      this.decorGroup.add(pylon, cap);
    });

    const rockMat = new THREE.MeshStandardMaterial({ color: '#697182', roughness: 0.96, metalness: 0.02, envMapIntensity: 0.05 });
    const craterMat = new THREE.MeshStandardMaterial({ color: '#555d6e', roughness: 0.97, metalness: 0, envMapIntensity: 0.04 });
    const hillMat = new THREE.MeshStandardMaterial({
      color: '#a8b1c4',
      map: lunarTex,
      roughness: 0.97,
      metalness: 0,
      envMapIntensity: 0.04,
    });

    // Stepped lunar basalt crater ridges around the perimeter
    const hillSpecs = [
      [-26, -21, 12, 2.5, 9],
      [-8, -28, 14, 3.0, 9],
      [19, -24, 13, 2.6, 9],
      [28, -2, 9, 2.2, 13],
      [-28, 10, 10, 2.1, 12],
      [25, 22, 11, 2.0, 9],
      [-19, 25, 12, 2.1, 8],
    ];
    for (const [hx, hz, hw, hh, hd] of hillSpecs) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(hw, hh * 0.6, hd), hillMat);
      base.position.set(hx, hh * 0.3 - 0.2, hz);
      base.receiveShadow = true;
      const tier2 = new THREE.Mesh(new THREE.BoxGeometry(hw * 0.72, hh * 0.5, hd * 0.7), hillMat);
      tier2.position.set(hx, hh * 0.8 - 0.2, hz);
      tier2.receiveShadow = true;
      const tier3 = new THREE.Mesh(new THREE.BoxGeometry(hw * 0.42, hh * 0.42, hd * 0.42), hillMat);
      tier3.position.set(hx + 0.6, hh * 1.2 - 0.2, hz - 0.4);
      tier3.receiveShadow = true;
      this.decorGroup.add(base, tier2, tier3);
    }

    // Ring craters scattered across the lunar surface
    const craterSpots = [
      [-16.5, -14.5, 2.6],
      [17.5, -15.5, 3.0],
      [-19, 4.5, 2.8],
      [18.5, 8.5, 2.4],
      [-10, 19.5, 2.7],
      [11, 18.5, 2.2],
      [22, -5.5, 3.2],
    ];
    for (const [cx, cz, rad] of craterSpots) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.38, 6, 12), craterMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(cx, -0.1, cz);
      rim.scale.set(1, 1, 0.45);
      this.decorGroup.add(rim);
    }

    // Outer lunar boulders & glowing alien crystal clusters (replacing Earth trees!)
    const crystalColors = ['#5ce0ff', '#a87dff', '#5ef2c8', '#73c6ff'];
    for (let i = 0; i < 28; i++) {
      const angle = (i / 28) * Math.PI * 2 + (i % 2) * 0.1;
      const dist = 15.8 + (i % 3) * 3.1;
      const tx = Math.cos(angle) * dist;
      const tz = Math.sin(angle) * dist;
      if (i % 2 === 0) {
        const crystal = createLunarCrystalMesh(crystalColors[i % crystalColors.length]);
        const scale = 0.85 + ((i * 29) % 38) / 100;
        crystal.scale.setScalar(scale);
        crystal.position.set(tx, -0.18, tz);
        crystal.rotation.y = (i * 1.3) % (Math.PI * 2);
        this.decorGroup.add(crystal);
      } else {
        const rock = new THREE.Mesh(
          new THREE.BoxGeometry(1.1 + (i % 3) * 0.5, 0.65 + (i % 3) * 0.35, 1.0 + (i % 2) * 0.45),
          rockMat,
        );
        rock.position.set(tx, 0.12 + (i % 2) * 0.08, tz);
        rock.rotation.y = i * 0.7;
        rock.castShadow = !this.isSoftwareGl;
        rock.receiveShadow = true;
        this.decorGroup.add(rock);
      }
    }

    // Lunar communications dishes & outpost flag framing the farm!
    const dish1 = createLunarDishMesh();
    dish1.position.set(-15.5, -0.16, -12.5);
    dish1.rotation.y = 0.65;
    const dish2 = createLunarDishMesh();
    dish2.position.set(16.2, -0.16, -9.8);
    dish2.rotation.y = -0.8;
    const flag = createLunarFlagMesh();
    flag.position.set(14.5, -0.16, 13.8);
    flag.rotation.y = -0.5;
    this.decorGroup.add(dish1, dish2, flag);

    // No Earth clouds on the Moon!
    this.cloudGroup.visible = false;
  }

  private buildLandmarks(): void {
    const house = createFarmhouseMesh(this.textures);
    house.position.set(-2.0, 0, -9.0);
    this.decorGroup.add(house);

    // Golden hay bales
    const hayMat = new THREE.MeshStandardMaterial({ color: '#dfb143', roughness: 0.92 });
    const strapMat = new THREE.MeshStandardMaterial({ color: '#a8442a', roughness: 0.85 });
    const makeHay = (x: number, y: number, z: number) => {
      const hg = new THREE.Group();
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.56, 0.65), hayMat);
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.77, 0.08, 0.67), strapMat);
      hg.add(b, s);
      hg.position.set(x, y + 0.28, z);
      hg.castShadow = !this.isSoftwareGl;
      hg.receiveShadow = true;
      this.decorGroup.add(hg);
    };
    makeHay(0.75, 0, -8.7);
    makeHay(1.55, 0, -8.8);
    makeHay(1.12, 0.56, -8.75);

    const wm = createWindmillMesh(this.textures);
    wm.group.position.set(3.45, 0, -9.3);
    this.windmillBlades = wm.blades;
    this.decorGroup.add(wm.group);

    // Fishing pier beside pond (kept cleanly on the northern bank so pond fish never clip the deck!)
    const pier = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.16, 1.05),
      new THREE.MeshStandardMaterial({ map: this.textures.woodPlanks, roughness: 0.84 }),
    );
    deck.position.set(1.5, 0.12, 1.62);
    deck.receiveShadow = true;
    deck.castShadow = !this.isSoftwareGl;
    const postGeo = new THREE.BoxGeometry(0.14, 0.72, 0.14);
    const postMat = new THREE.MeshStandardMaterial({ map: this.textures.oakBark, roughness: 0.9 });
    const p1 = new THREE.Mesh(postGeo, postMat);
    p1.position.set(1.02, 0.36, 1.24);
    const p2 = p1.clone();
    p2.position.set(1.98, 0.36, 1.24);
    pier.add(deck, p1, p2);
    this.decorGroup.add(pier);
  }

  private buildCursorFrames(): void {
    // Crisp hollow voxel border frame sitting flush over the active tile under farmer's feet!
    const thickness = 0.08;
    const edgeH = 0.06;
    for (let i = 0; i < 9; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffe066',
        transparent: true,
        opacity: i === 0 ? 0.92 : 0.55,
        depthWrite: false,
      });
      const fg = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.0, edgeH, thickness), mat);
      top.position.set(0, 0, -0.46);
      const bot = new THREE.Mesh(new THREE.BoxGeometry(1.0, edgeH, thickness), mat);
      bot.position.set(0, 0, 0.46);
      const left = new THREE.Mesh(new THREE.BoxGeometry(thickness, edgeH, 0.84), mat);
      left.position.set(-0.46, 0, 0);
      const right = new THREE.Mesh(new THREE.BoxGeometry(thickness, edgeH, 0.84), mat);
      right.position.set(0.46, 0, 0);
      fg.add(top, bot, left, right);

      const wrapper = new THREE.Mesh(
        new THREE.PlaneGeometry(0.92, 0.92),
        new THREE.MeshBasicMaterial({
          color: '#ffe066',
          transparent: true,
          opacity: i === 0 ? 0.16 : 0.09,
          depthWrite: false,
        }),
      );
      wrapper.rotation.x = -Math.PI / 2;
      wrapper.position.y = -0.01;
      fg.add(wrapper);

      fg.position.y = 0.07;
      fg.visible = false;
      // Store group as Mesh-compatible entry
      this.cursorFrames.push(fg as unknown as THREE.Mesh);
      this.cursorGroup.add(fg);
    }
  }

  private buildLockedBoundaries(): void {
    while (this.lockedBoundaryGroup.children.length > 0) {
      this.lockedBoundaryGroup.remove(this.lockedBoundaryGroup.children[0]);
    }
    const signMat = new THREE.MeshStandardMaterial({ color: '#7c5330', roughness: 0.9 });
    const lockMat = new THREE.MeshStandardMaterial({ color: '#e5b94c', roughness: 0.4, metalness: 0.5 });
    for (const q of QUADRANTS) {
      if (this.state.unlockedQuadrants.includes(q.id)) continue;
      const cx = (q.minX + q.maxX) / 2;
      const cz = (q.minZ + q.maxZ) / 2;
      const { wx, wz } = gridToWorld(cx, cz);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 0.18), signMat);
      post.position.set(wx, 0.55, wz);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.12), signMat);
      board.position.set(wx, 1.12, wz);
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.18), lockMat);
      badge.position.set(wx, 1.12, wz + 0.02);
      this.lockedBoundaryGroup.add(post, board, badge);
    }
  }

  private refreshGrassColors(): void {
    const sm = SEASON_META[this.state.season];
    const unlockedColor = _tmpColor.set(sm.grassTint);
    const lockedColor = _tmpColor2.set(sm.grassTint).multiplyScalar(0.68);
    let idx = 0;
    for (let z = 0; z < GRID_SIZE; z++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const unlocked = isTileUnlocked(x, z, this.state.unlockedQuadrants);
        const checker = (x + z) % 2 === 0 ? 1.0 : 0.93;
        const c = unlocked ? unlockedColor.clone().multiplyScalar(checker) : lockedColor.clone().multiplyScalar(checker);
        this.grassMesh.setColorAt(idx, c);
        idx++;
      }
    }
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;
  }

  private applySeasonTheme(instant = false): void {
    const sm = SEASON_META[this.state.season];
    if (instant) {
      (this.scene.background as THREE.Color).set(sm.sky);
      (this.scene.fog as THREE.Fog).color.set(sm.fog);
      this.sunLight.color.set(sm.sunColor);
      this.sunLight.intensity = sm.sunIntensity * 1.65;
      this.hemiLight.color.set(sm.hemiSky);
      this.hemiLight.groundColor.set(sm.hemiGround);
      this.outerDecorFoliageMats.forEach((m) => m.color.set(sm.grassTint).multiplyScalar(0.9));
    }
    this.refreshGrassColors();
  }

  private updateDayNightAndSeason(dt: number): void {
    const sm = SEASON_META[this.state.season];
    const phase = this.state.dayTime;
    const daylight = THREE.MathUtils.clamp(Math.sin(phase * Math.PI) * 1.15, 0.48, 1.0);

    // Keep cosmic Moon sky deep starry dark navy across day & night!
    const targetBg = _tmpColor.set(sm.sky);
    (this.scene.background as THREE.Color).lerp(targetBg, Math.min(1, dt * 1.4));
    (this.scene.fog as THREE.Fog).color.lerp(_tmpColor2.set(sm.fog), Math.min(1, dt * 1.4));

    // Gently rotate Earth above the lunar horizon!
    if (this.earthSphere) {
      this.earthSphere.rotation.y += dt * 0.045;
    }

    // Crisp silver-white lunar sunlight sweeping across the crater horizon
    const sunAngle = phase * Math.PI;
    const sx = 14 + Math.cos(sunAngle) * 14;
    const sy = Math.max(12, Math.sin(sunAngle) * 19);
    const sz = -8 + Math.cos(sunAngle * 0.6) * 16;
    this.sunLight.position.set(sx, sy, sz);
    this.sunLight.intensity = THREE.MathUtils.lerp(
      this.sunLight.intensity,
      sm.sunIntensity * 1.65 * (this.state.weather === Weather.Sunny ? 1.15 : 0.85) * (0.8 + daylight * 0.25),
      Math.min(1, dt * 2),
    );
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      this.hemiLight.intensity,
      this.state.weather === Weather.Sunny ? 0.56 + daylight * 0.12 : 0.68,
      Math.min(1, dt * 2),
    );

    // Keep visible lunar sun orb & deep cosmic sky dome synced
    const sunNorm = _tmpVec.set(28, 24, -40).normalize();
    this.sunOrbGroup.visible = true;
    if (this.skyMat) {
      this.skyMat.uniforms.sunDir.value.copy(sunNorm);
      this.skyMat.uniforms.topColor.value.lerp(_tmpColor.set(sm.sky), Math.min(1, dt * 1.5));
      this.skyMat.uniforms.horizonColor.value.lerp(_tmpColor.set(sm.fog), Math.min(1, dt * 1.5));
    }

    // Drift pale lunar dust specks in low gravity
    this.sunMotes.visible = true;
    for (let i = 0; i < this.sunMoteData.length; i++) {
      const m = this.sunMoteData[i];
      m.phase += dt * m.spd;
      _tmpVec.set(
        m.x + Math.sin(m.phase) * 0.45,
        m.y + Math.sin(m.phase * 0.65) * 0.36,
        m.z + Math.cos(m.phase * 0.75) * 0.38,
      );
      const s = 0.7 + Math.sin(m.phase * 2.0) * 0.32;
      _tmpScale.set(s, s, s);
      _tmpMat.compose(_tmpVec, _tmpQuat.identity(), _tmpScale);
      this.sunMotes.setMatrixAt(i, _tmpMat);
    }
    this.sunMotes.instanceMatrix.needsUpdate = true;
  }

  private makeRipeBadge(colorHex: string): THREE.Mesh {
    const badge = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.115, 0),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.62,
        roughness: 0.25,
        metalness: 0.15,
      }),
    );
    return badge;
  }

  private syncTileVisual(tile: FarmTile, animatePop = true): void {
    const idx = tileIndex(tile.x, tile.z);
    let entry = this.tileVisuals.get(idx);
    if (!entry) {
      entry = { contentKey: '', popAnim: 0 };
      this.tileVisuals.set(idx, entry);
    }

    const { wx, wz } = gridToWorld(tile.x, tile.z);
    const desiredBaseKind =
      tile.kind === TileKind.Tilled
        ? tile.watered
          ? 'tilled_wet'
          : 'tilled_dry'
        : tile.kind === TileKind.Path
          ? 'path'
          : tile.kind === TileKind.Water
            ? 'water'
            : tile.kind === TileKind.Reserved
              ? 'reserved'
              : 'none';

    if (desiredBaseKind === 'none') {
      if (entry.base) {
        this.overlayGroup.remove(entry.base);
        entry.base = undefined;
      }
    } else {
      const mat =
        desiredBaseKind === 'tilled_wet'
          ? this.tilledWetMat
          : desiredBaseKind === 'tilled_dry'
            ? this.tilledDryMat
            : desiredBaseKind === 'path'
              ? this.pathMat
              : desiredBaseKind === 'water'
                ? this.waterMat
                : this.reservedMat;

      if (!entry.base) {
        const yOff = desiredBaseKind === 'water' ? -0.04 : 0.02;
        const h = desiredBaseKind === 'water' ? 0.14 : 0.06;
        entry.base = new THREE.Mesh(new THREE.BoxGeometry(0.96, h, 0.96), mat);
        entry.base.position.set(wx, yOff, wz);
        entry.base.receiveShadow = true;
        this.overlayGroup.add(entry.base);
      } else {
        entry.base.material = mat;
        entry.base.position.y = desiredBaseKind === 'water' ? -0.04 : 0.02;
      }
    }

    const cropStage = tile.cropId ? (tile.cropProgress >= 1 ? 3 : tile.cropProgress >= 0.66 ? 2 : tile.cropProgress >= 0.33 ? 1 : 0) : -1;
    const treeStage = tile.treeId ? (tile.treeProgress >= 1 ? 1 : 0) : -1;
    const contentKey = tile.structureId
      ? `s:${tile.structureId}`
      : tile.treeId
        ? `t:${tile.treeId}:${treeStage}`
        : tile.cropId
          ? `c:${tile.cropId}:${cropStage}`
          : '';

    if (entry.contentKey !== contentKey) {
      if (entry.content) {
        this.overlayGroup.remove(entry.content);
        entry.content = undefined;
      }
      if (entry.ripeBadge) {
        this.overlayGroup.remove(entry.ripeBadge);
        entry.ripeBadge = undefined;
      }
      entry.contentKey = contentKey;
      entry.popAnim = animatePop ? 1.0 : 0;

      if (tile.structureId) {
        const m = createStructureMesh(tile.structureId, this.textures);
        m.position.set(wx, 0.01, wz);
        if (tile.structureId === 'fence') {
          const hasN = inBounds(tile.x, tile.z - 1) && this.state.tiles[tileIndex(tile.x, tile.z - 1)].structureId === 'fence';
          const hasS = inBounds(tile.x, tile.z + 1) && this.state.tiles[tileIndex(tile.x, tile.z + 1)].structureId === 'fence';
          const hasE = inBounds(tile.x + 1, tile.z) && this.state.tiles[tileIndex(tile.x + 1, tile.z)].structureId === 'fence';
          const hasW = inBounds(tile.x - 1, tile.z) && this.state.tiles[tileIndex(tile.x - 1, tile.z)].structureId === 'fence';
          if ((hasN || hasS) && !(hasE && hasW)) {
            m.rotation.y = Math.PI / 2;
          }
        }
        entry.content = m;
        this.overlayGroup.add(m);
      } else if (tile.treeId) {
        const m = createFruitTreeMesh(tile.treeId, tile.treeProgress, this.textures);
        const tShadow = this.makeContactShadow(1.05);
        tShadow.position.set(-0.42, 0.025, -0.18);
        m.add(tShadow);
        m.position.set(wx, 0.01, wz);
        entry.content = m;
        this.overlayGroup.add(m);
        if (tile.treeProgress >= 1) {
          const b = this.makeRipeBadge('#ffd147');
          b.position.set(wx, 2.85, wz);
          entry.ripeBadge = b;
          this.overlayGroup.add(b);
        }
      } else if (tile.cropId) {
        const m = createCropMesh(tile.cropId, tile.cropProgress);
        m.position.set(wx, 0.03, wz);
        entry.content = m;
        this.overlayGroup.add(m);
        if (tile.cropProgress >= 1) {
          const b = this.makeRipeBadge('#ffd147');
          b.position.set(wx, 0.94, wz);
          entry.ripeBadge = b;
          this.overlayGroup.add(b);
        }
      }
    }
  }

  private syncAllTiles(animatePop = true): void {
    for (const tile of this.state.tiles) {
      this.syncTileVisual(tile, animatePop);
    }
    this.syncPondFish();
  }

  private syncPondFish(): void {
    const fishPalette = ['#ff8b4a', '#ffd147', '#4fe3f5', '#ff6e7f'];
    const lunarCycle: Array<'regular' | 'moon_koi' | 'star_jelly' | 'nebula_ray'> = [
      'moon_koi',
      'regular',
      'star_jelly',
      'regular',
      'nebula_ray',
      'regular',
    ];
    const activeWater = new Set<number>();
    let waterCounter = 0;
    for (const tile of this.state.tiles) {
      if (tile.kind !== TileKind.Water) continue;
      const idx = tileIndex(tile.x, tile.z);
      activeWater.add(idx);
      const variant = lunarCycle[waterCounter % lunarCycle.length];
      waterCounter += 1;
      if (!this.fishMeshes.has(idx)) {
        const colorHex = fishPalette[(tile.x * 3 + tile.z) % fishPalette.length];
        const group = createVoxelFishMesh(colorHex, variant);
        const { wx, wz } = gridToWorld(tile.x, tile.z);
        group.position.set(wx, -0.01, wz);
        this.actorGroup.add(group);
        this.fishMeshes.set(idx, {
          group,
          gx: tile.x,
          gz: tile.z,
          phase: (tile.x * 1.7 + tile.z * 2.3) % (Math.PI * 2),
          speed: variant === 'star_jelly' ? 0.95 : 1.45 + ((tile.x + tile.z) % 3) * 0.28,
          radius: 0.16 + ((tile.x * 7 + tile.z) % 3) * 0.03,
          dir: (tile.x + tile.z) % 2 === 0 ? 1 : -1,
        });
      }
    }
    for (const [idx, fish] of this.fishMeshes) {
      if (!activeWater.has(idx)) {
        this.actorGroup.remove(fish.group);
        this.fishMeshes.delete(idx);
      }
    }
  }

  private updatePondFish(dt: number): void {
    for (const fish of this.fishMeshes.values()) {
      fish.phase += dt * fish.speed * fish.dir;
      const { wx: cx, wz: cz } = gridToWorld(fish.gx, fish.gz);
      const rawX = cx + Math.cos(fish.phase) * fish.radius;
      const rawZ = cz + Math.sin(fish.phase * 2) * (fish.radius * 0.72);
      const clamped = clampPointToTile(rawX, rawZ, fish.gx, fish.gz, 0.28);

      const vx = -Math.sin(fish.phase) * fish.radius * fish.dir;
      const vz = Math.cos(fish.phase * 2) * 2 * (fish.radius * 0.72) * fish.dir;
      const bob = Math.sin(this.totalTime * 3.8 + fish.gx + fish.gz) * 0.014;

      fish.group.position.set(clamped.x, -0.01 + bob, clamped.z);
      fish.group.rotation.y = Math.atan2(vx, vz);
      const tailPivot = fish.group.userData?.tailPivot as THREE.Object3D | undefined;
      if (tailPivot) {
        tailPivot.rotation.y = Math.sin(this.totalTime * 10 + fish.phase) * 0.42;
      }
    }
  }

  private syncAnimals(): void {
    const aliveUids = new Set(this.state.animals.map((a) => a.uid));
    for (const [uid, obj] of this.animalMeshes) {
      if (!aliveUids.has(uid)) {
        this.actorGroup.remove(obj.group, obj.pad, obj.badge, obj.shadow);
        this.animalMeshes.delete(uid);
      }
    }

    for (const a of this.state.animals) {
      const home =
        a.homeGx !== undefined && a.homeGz !== undefined
          ? { gx: a.homeGx, gz: a.homeGz }
          : worldToGrid(a.x, a.z);
      a.homeGx = home.gx;
      a.homeGz = home.gz;
      const clamped = clampPointToTile(a.x, a.z, home.gx, home.gz, 0.26);
      a.x = clamped.x;
      a.z = clamped.z;

      if (!this.animalMeshes.has(a.uid)) {
        const group = createAnimalMesh(a.id);
        const pad = createAnimalTilePadMesh();
        const { wx: hwx, wz: hwz } = gridToWorld(home.gx, home.gz);
        pad.position.set(hwx, 0.015, hwz);
        const badge = this.makeRipeBadge('#ffe066');
        const shadow = this.makeContactShadow(a.id === 'chicken' ? 0.32 : 0.46);
        this.actorGroup.add(pad, shadow, group, badge);
        this.animalMeshes.set(a.uid, {
          group,
          pad,
          badge,
          shadow,
          happyAnim: 0,
          walkCycle: Math.random() * 6.28,
          prevX: a.x,
          prevZ: a.z,
          homeGx: home.gx,
          homeGz: home.gz,
        });
      }
    }
  }

  private spawnParticles(
    wx: number,
    wy: number,
    wz: number,
    colorHex: string,
    count = 12,
    speed = 2.8,
    gravity = 9.0,
    rise = 2.2,
    sizeBase = 0.11,
    maxLifeScale = 1.0,
  ): void {
    const c = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleHead];
      this.particleHead = (this.particleHead + 1) % MAX_PARTICLES;
      p.active = true;
      p.x = wx + (Math.random() - 0.5) * 0.48;
      p.y = wy + Math.random() * 0.28;
      p.z = wz + (Math.random() - 0.5) * 0.48;
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.8) * speed;
      p.vx = Math.cos(angle) * spd;
      p.vy = rise + Math.random() * 2.4;
      p.vz = Math.sin(angle) * spd;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.rz = Math.random() * Math.PI;
      p.vrx = (Math.random() - 0.5) * 11;
      p.vry = (Math.random() - 0.5) * 11;
      p.vrz = (Math.random() - 0.5) * 11;
      p.life = 0;
      p.maxLife = (0.48 + Math.random() * 0.42) * maxLifeScale;
      p.size = sizeBase * (0.72 + Math.random() * 0.68);
      const jitter = 0.88 + Math.random() * 0.24;
      p.color.setRGB(
        Math.min(1, c.r * jitter),
        Math.min(1, c.g * jitter),
        Math.min(1, c.b * jitter),
      );
      p.gravity = gravity;
      p.drag = 0.985;
    }
  }

  private spawnSparkles(
    wx: number,
    wy: number,
    wz: number,
    colorHex: string,
    count = 10,
    speed = 2.0,
    rise = 1.6,
    gravity = -0.6,
    sizeBase = 0.14,
  ): void {
    const c = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.sparkles[this.sparkleHead];
      this.sparkleHead = (this.sparkleHead + 1) % MAX_SPARKLES;
      p.active = true;
      p.x = wx + (Math.random() - 0.5) * 0.56;
      p.y = wy + Math.random() * 0.36;
      p.z = wz + (Math.random() - 0.5) * 0.56;
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.25 + Math.random() * 0.85) * speed;
      p.vx = Math.cos(angle) * spd;
      p.vy = rise + Math.random() * 1.4;
      p.vz = Math.sin(angle) * spd;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.rz = Math.random() * Math.PI;
      p.vrx = (Math.random() - 0.5) * 8;
      p.vry = 3.5 + Math.random() * 5;
      p.vrz = (Math.random() - 0.5) * 8;
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.55;
      p.size = sizeBase * (0.68 + Math.random() * 0.72);
      p.color.copy(c);
      p.gravity = gravity;
      p.drag = 0.965;
    }
  }

  private updateAmbientEffects(dt: number): void {
    // Cozy rising smoke puffs drifting from the farmhouse chimney into starry space!
    this.chimneyTimer -= dt;
    if (this.chimneyTimer <= 0) {
      this.chimneyTimer = 0.24;
      this.spawnParticles(-0.75, 4.95, -9.5, '#e8eef8', 1, 0.28, -0.45, 0.72, 0.13, 2.5);
      if (Math.random() < 0.5) {
        this.spawnSparkles(-0.75, 5.15, -9.5, '#ffe8a8', 1, 0.35, 0.85, -0.45, 0.085);
      }
    }

    // Continuous lively world sparkles: sprinklers, ripe crops/fruits, pond water, lunar pylons & crystals!
    this.ambientEmitTimer -= dt;
    if (this.ambientEmitTimer <= 0) {
      this.ambientEmitTimer = 0.11;

      // Rotating water spray arcs from sprinklers + glowing sparkles from ripe crops & fruit trees
      for (const tile of this.state.tiles) {
        if (tile.structureId === 'sprinkler') {
          const { wx, wz } = gridToWorld(tile.x, tile.z);
          const a = this.totalTime * 3.0;
          for (const side of [0, Math.PI]) {
            const px = wx + Math.cos(a + side) * 0.32;
            const pz = wz + Math.sin(a + side) * 0.32;
            this.spawnParticles(px, 0.72, pz, '#63d2ff', 1, 1.85, 8.5, 1.1, 0.075);
          }
          this.spawnSparkles(wx, 0.74, wz, '#a8efff', 1, 1.6, 0.9, 1.8, 0.09);
        } else if (tile.cropId && tile.cropProgress >= 1 && Math.random() < 0.28) {
          const { wx, wz } = gridToWorld(tile.x, tile.z);
          const def = CROPS[tile.cropId];
          this.spawnSparkles(wx, 0.58, wz, def.lunar ? def.color : '#ffe066', def.lunar ? 2 : 1, 0.65, 0.9, -0.5, def.lunar ? 0.115 : 0.1);
        } else if (tile.treeId && tile.treeProgress >= 1 && Math.random() < 0.24) {
          const { wx, wz } = gridToWorld(tile.x, tile.z);
          const tdef = TREES[tile.treeId];
          this.spawnSparkles(wx, 1.85, wz, tdef.lunar ? '#9eeaff' : '#ffe27a', tdef.lunar ? 2 : 1, 0.85, 0.72, -0.35, tdef.lunar ? 0.125 : 0.11);
          if (Math.random() < 0.5) {
            const petalColor = tile.treeId === 'moon_blossom' ? '#bceeff' : tile.treeId === 'cherry' ? '#ffbfd4' : '#9be06e';
            this.spawnParticles(wx, 1.9, wz, petalColor, 1, 0.65, 1.1, -0.15, 0.085, 1.4);
          }
        } else if (tile.kind === TileKind.Water && Math.random() < 0.16) {
          const { wx, wz } = gridToWorld(tile.x, tile.z);
          const isLunarTile = this.fishMeshes.get(tileIndex(tile.x, tile.z))?.group.userData?.isLunar;
          this.spawnSparkles(wx, 0.06, wz, isLunarTile ? '#d8a6ff' : '#9beeff', 1, 0.35, 0.55, -0.25, isLunarTile ? 0.1 : 0.085);
        }
      }

      // Soft energy motes rising from the 8 glowing bio-dome corner pylons
      const halfEdge = GRID_SIZE / 2 + 0.25;
      const pylonPts: Array<[number, number]> = [
        [-halfEdge, -halfEdge],
        [halfEdge, -halfEdge],
        [-halfEdge, halfEdge],
        [halfEdge, halfEdge],
        [0, -halfEdge],
        [0, halfEdge],
        [-halfEdge, 0],
        [halfEdge, 0],
      ];
      const pick = pylonPts[Math.floor(Math.random() * pylonPts.length)];
      this.spawnSparkles(pick[0], 1.4, pick[1], '#66eeff', 2, 0.75, 1.2, -0.65, 0.11);

      // Gentle glowing spores drifting around outer lunar crystals
      const angle = Math.random() * Math.PI * 2;
      const dist = 16.5 + Math.random() * 4.5;
      this.spawnSparkles(
        Math.cos(angle) * dist,
        0.9 + Math.random() * 0.8,
        Math.sin(angle) * dist,
        Math.random() < 0.5 ? '#5ce0ff' : '#c09bff',
        2,
        0.65,
        0.8,
        -0.4,
        0.13,
      );
    }

    // Subtle charming ambient animal chatter every ~8-13 seconds while playing!
    if (this.mode === 'playing' && this.state.animals.length > 0) {
      this.animalChatterTimer -= dt;
      if (this.animalChatterTimer <= 0) {
        this.animalChatterTimer = 8.5 + Math.random() * 5.5;
        const a = this.state.animals[Math.floor(Math.random() * this.state.animals.length)];
        farmAudio.animal(a.id);
        this.spawnSparkles(a.x, 0.9, a.z, '#fff099', 4, 0.85, 1.1, -0.5, 0.09);
      }
    }
  }

  private updateParticles(dt: number): void {
    const euler = new THREE.Euler();
    let anyV = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyV = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _tmpMat.makeTranslation(0, -50, 0);
        this.particleMesh.setMatrixAt(i, _tmpMat);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.vx *= p.drag;
      p.vz *= p.drag;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;
      const t = p.life / p.maxLife;
      const s = p.size * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
      _tmpVec.set(p.x, p.y, p.z);
      euler.set(p.rx, p.ry, p.rz);
      _tmpQuat.setFromEuler(euler);
      _tmpScale.set(s, s, s);
      _tmpMat.compose(_tmpVec, _tmpQuat, _tmpScale);
      this.particleMesh.setMatrixAt(i, _tmpMat);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyV) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    let anyS = false;
    for (let i = 0; i < MAX_SPARKLES; i++) {
      const p = this.sparkles[i];
      if (!p.active) continue;
      anyS = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _tmpMat.makeTranslation(0, -50, 0);
        this.sparkleMesh.setMatrixAt(i, _tmpMat);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.vx *= p.drag;
      p.vz *= p.drag;
      p.x += p.vx * dt;
      p.y = Math.max(0.08, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;
      const t = p.life / p.maxLife;
      const pulse = 0.78 + Math.sin(t * Math.PI * 5) * 0.25;
      const s = p.size * (t < 0.18 ? t / 0.18 : 1 - (t - 0.18) / 0.82) * pulse;
      _tmpVec.set(p.x, p.y, p.z);
      euler.set(p.rx, p.ry, p.rz);
      _tmpQuat.setFromEuler(euler);
      _tmpScale.set(s, s, s);
      _tmpMat.compose(_tmpVec, _tmpQuat, _tmpScale);
      this.sparkleMesh.setMatrixAt(i, _tmpMat);
      this.sparkleMesh.setColorAt(i, p.color);
    }
    if (anyS) {
      this.sparkleMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkleMesh.instanceColor) this.sparkleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateWeather(dt: number): void {
    const isRain = this.state.weather === Weather.Rain;
    const isSnow = this.state.weather === Weather.Snow;
    if (!isRain && !isSnow) {
      this.weatherMesh.visible = false;
      return;
    }
    this.weatherMesh.visible = true;
    const mat = this.weatherMesh.material as THREE.MeshBasicMaterial;
    mat.color.set(isSnow ? '#ffffff' : '#b7dcff');

    for (let i = 0; i < MAX_WEATHER_DROPS; i++) {
      const d = this.weatherDrops[i];
      d.y -= d.speed * (isSnow ? 0.28 : 1.0) * dt;
      if (isSnow) d.x += Math.sin(this.totalTime * 1.4 + i) * 0.6 * dt;
      if (d.y < 0) {
        d.y = 14 + Math.random() * 4;
        d.x = (Math.random() - 0.5) * 32;
        d.z = (Math.random() - 0.5) * 32;
      }
      _tmpVec.set(d.x, d.y, d.z);
      _tmpScale.set(isSnow ? 2.1 : 1, isSnow ? 0.35 : 1, isSnow ? 2.1 : 1);
      _tmpMat.compose(_tmpVec, _tmpQuat.identity(), _tmpScale);
      this.weatherMesh.setMatrixAt(i, _tmpMat);
    }
    this.weatherMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * The exact tile directly beneath the farmer's feet!
   * Strictly Farm Together style: every action happens right where you stand.
   */
  private getFootTile(): { gx: number; gz: number } {
    const g = worldToGrid(this.playerX, this.playerZ);
    return {
      gx: THREE.MathUtils.clamp(g.gx, 0, GRID_SIZE - 1),
      gz: THREE.MathUtils.clamp(g.gz, 0, GRID_SIZE - 1),
    };
  }

  private getNearestAnimalAtFeet(): FarmAnimal | null {
    let best: FarmAnimal | null = null;
    let bestDist = 1.45;
    for (const a of this.state.animals) {
      const d = Math.hypot(a.x - this.playerX, a.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = a;
      }
    }
    return best;
  }

  private isNearPond(): boolean {
    const { gx, gz } = this.getFootTile();
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (inBounds(nx, nz) && this.state.tiles[tileIndex(nx, nz)].kind === TileKind.Water) {
          return true;
        }
      }
    }
    return false;
  }

  private computeFootActionLabel(): string | null {
    if (this.fishingBite) return 'Space · Kéo cá lên ngay!';
    if (this.fishingActive) return 'Đang chờ cá cắn câu...';

    const animal = this.getNearestAnimalAtFeet();
    if (animal && !this.tractorActive) {
      const def = ANIMALS[animal.id];
      if (animal.ready) return `Space · Thu ${def.productName}`;
      if (!animal.fed) return `Space · Cho ${def.name} ăn (${def.feedCost} Xu)`;
    }

    if (this.isNearPond() && !this.tractorActive) {
      return 'Space · Thả cần câu cá';
    }

    const { gx, gz } = this.getFootTile();
    if (!isTileUnlocked(gx, gz, this.state.unlockedQuadrants)) return 'Đất chưa mở khóa';
    const tile = this.state.tiles[tileIndex(gx, gz)];
    const areaSuffix = this.tractorActive ? ' (3×3)' : '';

    if (this.activeTool === ToolId.Build) {
      if (this.selectedBuild.kind === 'remove') return 'Space · Dọn ô đất';
      return `Space · Đặt công trình`;
    }

    if (tile.cropId && tile.cropProgress >= 1) return `Space · Thu hoạch ${CROPS[tile.cropId].name}${areaSuffix}`;
    if (tile.treeId && tile.treeProgress >= 1) return `Space · Hái ${TREES[tile.treeId].productName}`;

    if (this.activeTool === ToolId.Hoe && tile.kind === TileKind.Grass) return `Space · Cuốc đất${areaSuffix}`;
    if (this.activeTool === ToolId.Water && tile.kind === TileKind.Tilled && !tile.watered) return `Space · Tưới nước${areaSuffix}`;
    if (this.activeTool === ToolId.Seed && (tile.kind === TileKind.Grass || (tile.kind === TileKind.Tilled && !tile.cropId))) {
      return `Space · Gieo ${CROPS[this.selectedSeed].name}${areaSuffix}`;
    }
    if (this.activeTool === ToolId.Fertilize && tile.cropId && tile.cropProgress < 1) {
      return `Space · Bón phân${areaSuffix}`;
    }

    if (tile.cropId && tile.cropProgress < 1) {
      return `${CROPS[tile.cropId].name} · ${Math.round(tile.cropProgress * 100)}%${tile.watered ? '' : ' (Khô)'}`;
    }
    if (tile.treeId && tile.treeProgress < 1) {
      return `${TREES[tile.treeId].name} · ${Math.round(tile.treeProgress * 100)}%`;
    }
    return null;
  }

  private performFootAction(isContinuousHold = false): void {
    if (this.mode !== 'playing') return;
    farmAudio.unlock();

    // Fishing check if holding/tapping right next to pond
    if (this.fishingActive && !isContinuousHold) {
      this.handleFishingAction();
      return;
    }

    // Animal right next to player's feet takes smart priority when not driving tractor
    if (!this.tractorActive) {
      const animal = this.getNearestAnimalAtFeet();
      if (animal && (animal.ready || !animal.fed || !isContinuousHold)) {
        if (animal.ready || !animal.fed) {
          this.interactAnimal(animal);
          return;
        }
      }
    }

    const { gx: footGx, gz: footGz } = this.getFootTile();

    // Build tool operates strictly on the tile beneath feet
    if (this.activeTool === ToolId.Build) {
      if (!isContinuousHold) this.handleBuildAt(footGx, footGz);
      return;
    }

    // Pond fishing shortcut when pressing Space beside water and tile under feet has no crop
    if (this.isNearPond() && !isContinuousHold) {
      const under = this.state.tiles[tileIndex(footGx, footGz)];
      if (!under.cropId && under.kind !== TileKind.Tilled) {
        this.handleFishingAction();
        return;
      }
    }

    const canTractorWork = this.tractorActive && this.state.tractorFuel >= 1.5;
    if (this.tractorActive && !canTractorWork) {
      if (!isContinuousHold) {
        this.cb.onToast('Hết xăng máy cày! Hãy nạp thêm trong Cửa hàng.', 'warn');
        farmAudio.error();
      }
      return;
    }

    const footprint = getActionFootprint(footGx, footGz, canTractorWork);
    let didSomething = false;
    let firstSound: 'plow' | 'plant' | 'water' | 'harvest' | 'harvestTree' | 'fertilize' | null = null;
    let harvestedCount = 0;

    for (const { gx, gz } of footprint) {
      if (!isTileUnlocked(gx, gz, this.state.unlockedQuadrants)) continue;
      const tile = this.state.tiles[tileIndex(gx, gz)];
      if (tile.kind === TileKind.Reserved || tile.kind === TileKind.Water) continue;
      const { wx, wz } = gridToWorld(gx, gz);

      // Farm Together UX: Smart harvest works even with Hoe/Seed/Water when a ripe crop is right under your feet!
      if ((this.activeTool === ToolId.Harvest || !isContinuousHold) && tile.cropId && tile.cropProgress >= 1) {
        const def = CROPS[tile.cropId];
        const seasonBonus = def.favoredSeasons.includes(this.state.season) ? 1 : 0;
        const qty = def.yieldQty + seasonBonus;
        addInventoryItem(this.state.inventory, `crop:${tile.cropId}`, qty);
        this.state.stats.totalHarvests += qty;
        this.recordQuestAndXp('harvest_crop', tile.cropId, qty, def.xp);
        tile.cropId = undefined;
        tile.cropProgress = 0;
        tile.fertilized = false;
        this.spawnParticles(wx, 0.45, wz, def.color, def.lunar ? 24 : 20, 3.4, 9.2, 3.3, 0.12);
        this.spawnSparkles(wx, 0.6, wz, def.lunar ? def.color : '#ffe066', def.lunar ? 20 : 14, 2.5, 2.3, -0.5, 0.14);
        if (def.lunar) {
          this.spawnSparkles(wx, 0.72, wz, '#e8f4ff', 10, 2.2, 2.8, -0.7, 0.12);
        }
        this.syncTileVisual(tile, true);
        didSomething = true;
        harvestedCount += qty;
        firstSound = 'harvest';
        continue;
      }
      if ((this.activeTool === ToolId.Harvest || !isContinuousHold) && tile.treeId && tile.treeProgress >= 1) {
        const def = TREES[tile.treeId];
        addInventoryItem(this.state.inventory, `tree:${tile.treeId}`, 1);
        this.state.stats.totalHarvests += 1;
        this.recordQuestAndXp('harvest_tree', tile.treeId, 1, def.xp);
        tile.treeProgress = 0;
        this.spawnParticles(wx, 1.55, wz, def.fruitColor, 18, 3.1, 8.8, 2.6, 0.13);
        this.spawnParticles(wx, 1.85, wz, def.leafColor, 12, 2.4, 3.6, 1.2, 0.11);
        this.spawnSparkles(wx, 1.75, wz, def.lunar ? '#9eeaff' : '#ffe87a', def.lunar ? 24 : 16, 2.6, 1.8, -0.5, 0.15);
        this.syncTileVisual(tile, true);
        didSomething = true;
        harvestedCount += 1;
        firstSound = 'harvestTree';
        continue;
      }

      if (this.activeTool === ToolId.Hoe) {
        if (tile.kind === TileKind.Grass && !tile.structureId && !tile.treeId) {
          tile.kind = TileKind.Tilled;
          tile.watered = this.state.weather === Weather.Rain;
          this.spawnParticles(wx, 0.22, wz, '#8d6238', 16, 2.7, 9.8, 2.4, 0.11);
          this.spawnParticles(wx, 0.18, wz, '#b8a890', 6, 2.2, 10.2, 1.6, 0.08);
          this.spawnSparkles(wx, 0.3, wz, '#e6d3b3', 6, 1.5, 1.0, 0.8, 0.09);
          this.syncTileVisual(tile, true);
          didSomething = true;
          firstSound = 'plow';
        }
        continue;
      }

      if (this.activeTool === ToolId.Seed) {
        const def = CROPS[this.selectedSeed];
        if (tile.kind === TileKind.Grass && !tile.structureId && !tile.treeId && this.state.coins >= def.cost) {
          tile.kind = TileKind.Tilled;
          tile.watered = this.state.weather === Weather.Rain;
        }
        if (tile.kind === TileKind.Tilled && !tile.cropId && !tile.structureId && !tile.treeId) {
          if (this.state.coins < def.cost) {
            if (!didSomething && !isContinuousHold) {
              this.cb.onToast(`Không đủ Xu để mua hạt ${def.name} (${def.cost} Xu)`, 'warn');
            }
            break;
          }
          this.state.coins -= def.cost;
          tile.cropId = def.id;
          tile.cropProgress = 0;
          this.state.stats.totalPlanted += 1;
          this.recordQuestAndXp('plant_any', def.id, 1, 3);
          this.spawnParticles(wx, 0.25, wz, '#6fd15e', 14, 2.3, 8.2, 2.2, 0.1);
          this.spawnSparkles(wx, 0.35, wz, '#d9ff8f', 10, 1.8, 1.6, -0.4, 0.11);
          this.syncTileVisual(tile, true);
          didSomething = true;
          firstSound = 'plant';
        }
        continue;
      }

      if (this.activeTool === ToolId.Water) {
        if (tile.kind === TileKind.Tilled && !tile.watered) {
          tile.watered = true;
          this.spawnParticles(wx, 0.32, wz, '#5cc3ff', 18, 2.5, 8.8, 2.5, 0.1);
          this.spawnSparkles(wx, 0.38, wz, '#c9f3ff', 14, 2.0, 1.6, 0.4, 0.12);
          this.syncTileVisual(tile, true);
          didSomething = true;
          firstSound = 'water';
        }
        continue;
      }

      if (this.activeTool === ToolId.Fertilize) {
        if (tile.cropId && tile.cropProgress < 1) {
          if (this.state.coins < FERTILIZER_COST) {
            if (!didSomething && !isContinuousHold) {
              this.cb.onToast(`Cần ${FERTILIZER_COST} Xu để bón phân`, 'warn');
            }
            break;
          }
          this.state.coins -= FERTILIZER_COST;
          tile.cropProgress = Math.min(1, tile.cropProgress + 0.5);
          tile.fertilized = true;
          this.spawnParticles(wx, 0.42, wz, '#8ef56b', 14, 2.4, 5.2, 2.5, 0.11);
          this.spawnSparkles(wx, 0.5, wz, '#ffe066', 20, 2.6, 2.6, -0.8, 0.14);
          this.syncTileVisual(tile, true);
          didSomething = true;
          firstSound = 'fertilize';
        }
      }
    }

    if (didSomething) {
      this.playerActionAnim = 1.0;
      if (canTractorWork) {
        this.state.tractorFuel = Math.max(0, this.state.tractorFuel - 2.0);
        this.cameraTrauma = Math.min(0.35, this.cameraTrauma + 0.14);
        farmAudio.tractorPlowBurst();
        this.spawnParticles(this.playerX, 0.25, this.playerZ, '#9c7850', 14, 4.0, 9.0, 2.0, 0.12);
      }
      if (firstSound) farmAudio[firstSound]();
      if (harvestedCount > 0) {
        this.cb.onToast(`Thu hoạch +${harvestedCount} nông sản vào Kho!`, 'success');
      }
      this.saveState();
      this.emitHud(true);
    }
  }

  private interactAnimal(a: FarmAnimal): void {
    const def = ANIMALS[a.id];
    const vis = this.animalMeshes.get(a.uid);
    if (a.ready) {
      a.ready = false;
      a.produceProgress = 0;
      a.fed = false;
      addInventoryItem(this.state.inventory, `animal:${a.id}`, 1);
      this.state.stats.totalHarvests += 1;
      this.recordQuestAndXp('collect_animal', a.id, 1, def.xp);
      this.spawnParticles(a.x, 0.9, a.z, def.accentColor, 18, 2.8, 7.6, 3.0, 0.12);
      this.spawnSparkles(a.x, 1.0, a.z, '#ffe87a', 18, 2.6, 2.4, -0.6, 0.15);
      if (vis) vis.happyAnim = 1.0;
      this.playerActionAnim = 1.0;
      farmAudio.animalCollect(a.id);
      this.cb.onToast(`Đã thu 1 ${def.productName} từ ${def.name}!`, 'success');
      this.saveState();
      this.emitHud(true);
      return;
    }
    if (!a.fed) {
      if (this.state.coins < def.feedCost) {
        this.cb.onToast(`Cần ${def.feedCost} Xu để cho ${def.name} ăn`, 'warn');
        farmAudio.error();
        return;
      }
      this.state.coins -= def.feedCost;
      a.fed = true;
      a.produceProgress = 0;
      this.spawnParticles(a.x, 0.75, a.z, '#8ce063', 16, 2.3, 6.2, 2.6, 0.11);
      this.spawnSparkles(a.x, 0.85, a.z, '#ff9ec4', 12, 2.0, 2.0, -0.6, 0.13);
      if (vis) vis.happyAnim = 1.0;
      this.playerActionAnim = 1.0;
      farmAudio.animal(a.id);
      this.cb.onToast(`Đã cho ${def.name} ăn (-${def.feedCost} Xu)`, 'info');
      this.saveState();
      this.emitHud(true);
    }
  }

  private handleBuildAt(gx: number, gz: number): void {
    if (!isTileUnlocked(gx, gz, this.state.unlockedQuadrants)) {
      this.cb.onToast('Khu đất này chưa mở khóa!', 'warn');
      return;
    }
    const tile = this.state.tiles[tileIndex(gx, gz)];
    if (tile.kind === TileKind.Reserved || tile.kind === TileKind.Water) {
      this.cb.onToast('Không thể xây trên vị trí này', 'warn');
      return;
    }
    const { wx, wz } = gridToWorld(gx, gz);
    const { kind, id } = this.selectedBuild;

    if (kind === 'remove') {
      if (tile.structureId || tile.treeId || tile.cropId || tile.kind === TileKind.Path) {
        tile.structureId = undefined;
        tile.treeId = undefined;
        tile.treeProgress = 0;
        tile.cropId = undefined;
        tile.cropProgress = 0;
        tile.kind = TileKind.Grass;
        tile.watered = false;
        this.spawnParticles(wx, 0.4, wz, '#c99f72', 8);
        this.syncTileVisual(tile, true);
        this.playerActionAnim = 1.0;
        farmAudio.plow();
        this.saveState();
        this.emitHud(true);
      }
      return;
    }

    if (kind === 'structure') {
      const sId = id as StructureId;
      const def = STRUCTURES[sId];
      if (!def) return;
      if (this.state.coins < def.cost) {
        this.cb.onToast(`Không đủ Xu! Cần ${def.cost} Xu để đặt ${def.name}`, 'warn');
        farmAudio.error();
        return;
      }
      if (sId === 'path') {
        tile.kind = TileKind.Path;
        tile.cropId = undefined;
        tile.treeId = undefined;
        tile.structureId = undefined;
      } else {
        tile.kind = TileKind.Grass;
        tile.cropId = undefined;
        tile.treeId = undefined;
        tile.structureId = sId;
      }
      this.state.coins -= def.cost;
      this.spawnParticles(wx, 0.4, wz, def.color, 10);
      this.syncTileVisual(tile, true);
      this.playerActionAnim = 1.0;
      farmAudio.build();
      this.cb.onToast(`Đã đặt ${def.name}!`, 'success');
      this.saveState();
      this.emitHud(true);
      return;
    }

    if (kind === 'tree') {
      const tId = id as TreeId;
      const def = TREES[tId];
      if (!def) return;
      if (this.state.coins < def.cost) {
        this.cb.onToast(`Không đủ Xu! Cần ${def.cost} Xu`, 'warn');
        farmAudio.error();
        return;
      }
      this.state.coins -= def.cost;
      tile.kind = TileKind.Grass;
      tile.cropId = undefined;
      tile.structureId = undefined;
      tile.treeId = tId;
      tile.treeProgress = 0.2;
      this.spawnParticles(wx, 0.8, wz, def.leafColor, 11);
      this.syncTileVisual(tile, true);
      this.playerActionAnim = 1.0;
      farmAudio.build();
      this.cb.onToast(`Đã trồng ${def.name}!`, 'success');
      this.saveState();
      this.emitHud(true);
      return;
    }

    if (kind === 'animal') {
      const aId = id as AnimalId;
      const def = ANIMALS[aId];
      if (!def) return;
      const maxAnimals = MAX_ANIMALS_BASE + this.state.unlockedQuadrants.length * 4;
      if (this.state.animals.length >= maxAnimals) {
        this.cb.onToast(`Đã đạt tối đa ${maxAnimals} vật nuôi!`, 'warn');
        return;
      }
      if (this.state.coins < def.cost) {
        this.cb.onToast(`Không đủ Xu! Cần ${def.cost} Xu để mua ${def.name}`, 'warn');
        farmAudio.error();
        return;
      }
      const occupied = this.state.animals.some((item) => item.homeGx === gx && item.homeGz === gz);
      if (occupied) {
        this.cb.onToast('Ô này đã có vật nuôi khác! Hãy sang ô trống bên cạnh.', 'warn');
        farmAudio.error();
        return;
      }
      this.state.coins -= def.cost;
      this.state.animals.push({
        uid: this.state.nextAnimalUid++,
        id: aId,
        x: wx,
        z: wz,
        homeGx: gx,
        homeGz: gz,
        targetX: wx + 0.12,
        targetZ: wz + 0.08,
        yaw: 0,
        fed: true,
        produceProgress: 0.15,
        ready: false,
        moveTimer: 2,
      });
      this.syncAnimals();
      this.spawnParticles(wx, 0.6, wz, def.bodyColor, 18, 2.6, 7.6, 2.8, 0.12);
      this.spawnSparkles(wx, 0.8, wz, '#ffe88a', 14, 2.2, 2.2, -0.5, 0.14);
      this.playerActionAnim = 1.0;
      farmAudio.animal(aId);
      this.cb.onToast(`Đã đặt ${def.name} vào ô chuồng riêng!`, 'success');
      this.saveState();
      this.emitHud(true);
    }
  }

  public handleFishingAction(): void {
    if (this.mode !== 'playing') return;
    farmAudio.unlock();
    if (!this.isNearPond()) {
      this.cb.onToast('Hãy đi đến sát bờ Ao Cá để câu cá!', 'info');
      return;
    }
    if (!this.fishingActive) {
      this.fishingActive = true;
      this.fishingBite = false;
      this.fishingTimer = 1.5 + Math.random() * 1.9;
      this.fishingBiteWindow = 0;
      this.fishingRippleTimer = 0.2;
      this.playerActionAnim = 1.0;
      farmAudio.castRod();
      this.spawnParticles(2.8, 0.22, 3.8, '#8be0ff', 20, 2.6, 8.8, 2.8, 0.11);
      this.spawnSparkles(2.8, 0.28, 3.8, '#d4f7ff', 14, 2.2, 1.8, -0.2, 0.13);
      this.cb.onToast('Đã thả câu! Chờ cá cắn câu...', 'info');
      this.emitHud(true);
      return;
    }
    if (this.fishingBite) {
      const fish = pickRandomFish();
      addInventoryItem(this.state.inventory, `fish:${fish.id}`, 1);
      this.state.stats.totalFish += 1;
      this.recordQuestAndXp('catch_fish', fish.id, 1, fish.xp);
      this.spawnParticles(2.8, 0.55, 3.8, fish.color, 28, 3.6, 8.8, 3.8, 0.13);
      this.spawnParticles(2.8, 0.35, 3.8, '#90e8ff', 18, 3.2, 9.0, 3.1, 0.11);
      this.spawnSparkles(2.8, 0.75, 3.8, fish.lunar ? '#9eeaff' : '#ffe87a', fish.lunar ? 32 : 26, 3.4, 3.1, -0.6, 0.16);
      if (fish.lunar) {
        this.spawnSparkles(2.8, 0.9, 3.8, '#d49eff', 18, 2.8, 3.6, -0.7, 0.14);
      }
      this.playerActionAnim = 1.0;
      farmAudio.catchFish(fish.rarity, Boolean(fish.lunar));
      this.cb.onToast(
        fish.lunar
          ? `Tuyệt vời! Câu được cá hiếm ${fish.name}! (+${fish.xp} XP)`
          : `Câu được ${fish.name}! (+${fish.xp} XP)`,
        'success',
      );
    } else {
      farmAudio.fishMiss();
      this.spawnParticles(2.8, 0.2, 3.8, '#b5e8ff', 10, 1.8, 7.5, 1.8, 0.09);
      this.cb.onToast('Hụt rồi! Kéo cần quá sớm.', 'warn');
    }
    this.fishingActive = false;
    this.fishingBite = false;
    this.saveState();
    this.emitHud(true);
  }

  private recordQuestAndXp(
    kind: 'harvest_crop' | 'harvest_tree' | 'collect_animal' | 'catch_fish' | 'plant_any',
    targetId: string,
    qty: number,
    xp: number,
  ): void {
    const newLevels = grantXp(this.state, xp);
    if (newLevels > 0) {
      farmAudio.levelUp();
      this.spawnParticles(this.playerX, 1.0, this.playerZ, '#ffe066', 28, 4.2, 7.2, 4.4, 0.14);
      this.spawnSparkles(this.playerX, 1.2, this.playerZ, '#72f0ff', 28, 3.6, 3.8, -0.8, 0.17);
      this.cb.onToast(`Lên cấp ${this.state.level}! Nhận +${newLevels * 2} Kim cương & +${newLevels * 120 * this.state.level} Xu`, 'success');
    }
    const completed = advanceQuests(this.state.quests, kind, targetId, qty);
    if (completed > 0) {
      farmAudio.levelUp();
      this.spawnSparkles(this.playerX, 1.1, this.playerZ, '#ffe87a', 24, 3.2, 3.0, -0.7, 0.15);
      this.cb.onToast('Hoàn thành nhiệm vụ! Mở mục Nhiệm vụ để nhận thưởng.', 'success');
    }
  }

  private updateAnimals(dt: number): void {
    for (const a of this.state.animals) {
      const homeGx = a.homeGx ?? worldToGrid(a.x, a.z).gx;
      const homeGz = a.homeGz ?? worldToGrid(a.x, a.z).gz;
      a.homeGx = homeGx;
      a.homeGz = homeGz;
      const { wx: homeCx, wz: homeCz } = gridToWorld(homeGx, homeGz);

      a.moveTimer -= dt;
      if (a.moveTimer <= 0) {
        a.moveTimer = 2.0 + Math.random() * 2.8;
        // Strictly wander only inside the animal's own 1×1 pen block!
        const target = clampPointToTile(
          homeCx + (Math.random() - 0.5) * 0.42,
          homeCz + (Math.random() - 0.5) * 0.42,
          homeGx,
          homeGz,
          0.28,
        );
        a.targetX = target.x;
        a.targetZ = target.z;
      }

      const dx = a.targetX - a.x;
      const dz = a.targetZ - a.z;
      const dist = Math.hypot(dx, dz);
      let moving = false;
      if (dist > 0.04) {
        const speed = a.id === 'chicken' ? 0.42 : a.id === 'cow' ? 0.28 : 0.34;
        a.x += (dx / dist) * speed * dt;
        a.z += (dz / dist) * speed * dt;
        a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), 6.5, dt);
        moving = true;
      }

      // Hard clamp strictly inside home tile every frame
      const clamped = clampPointToTile(a.x, a.z, homeGx, homeGz, 0.26);
      a.x = clamped.x;
      a.z = clamped.z;

      const vis = this.animalMeshes.get(a.uid);
      if (!vis) continue;
      vis.pad.position.set(homeCx, 0.015, homeCz);

      const movedDist = Math.hypot(a.x - vis.prevX, a.z - vis.prevZ);
      vis.prevX = a.x;
      vis.prevZ = a.z;
      if (moving) vis.walkCycle += movedDist * 14;

      if (vis.happyAnim > 0) {
        vis.happyAnim = Math.max(0, vis.happyAnim - dt * 1.9); // floatier lunar gravity hop!
      }
      const happyHop = Math.sin(vis.happyAnim * Math.PI) * 0.62;
      const stride = moving ? Math.sin(vis.walkCycle) : 0;
      const bob = moving ? Math.abs(stride) * 0.045 : Math.sin(this.totalTime * 2.4 + a.uid) * 0.012;

      const animalScale = a.id === 'cow' ? 0.86 : 0.92;
      vis.group.position.set(a.x, 0.035 + bob + happyHop, a.z);
      vis.group.rotation.y = a.yaw;
      const squash = Math.sin(vis.happyAnim * Math.PI) * 0.14;
      vis.group.scale.set(
        animalScale * (1 - squash * 0.4),
        animalScale * (1 + squash),
        animalScale * (1 - squash * 0.4),
      );
      vis.shadow.position.set(a.x, 0.042, a.z);
      vis.shadow.scale.setScalar(Math.max(0.6, 0.92 - happyHop * 0.5));

      const ud = vis.group.userData;
      // Articulated leg swings (diagonal quadruped gait / biped chicken)
      if (Array.isArray(ud.legs)) {
        if (ud.legs.length === 2) {
          ud.legs[0].rotation.x = stride * 0.68;
          ud.legs[1].rotation.x = -stride * 0.68;
        } else if (ud.legs.length === 4) {
          ud.legs[0].rotation.x = stride * 0.52;
          ud.legs[3].rotation.x = stride * 0.52;
          ud.legs[1].rotation.x = -stride * 0.52;
          ud.legs[2].rotation.x = -stride * 0.52;
        }
      }
      // Chicken wing flutter
      if (ud.wingL && ud.wingR) {
        const flap = moving || vis.happyAnim > 0 ? Math.abs(Math.sin(this.totalTime * 16 + a.uid)) * 0.85 : 0.08 + Math.sin(this.totalTime * 2 + a.uid) * 0.05;
        ud.wingL.rotation.z = flap;
        ud.wingR.rotation.z = -flap;
      }
      // Head peck / graze nod
      if (ud.headPivot) {
        const idleNod = moving ? stride * 0.1 : Math.sin(this.totalTime * 2.2 + a.uid * 1.7) * 0.14;
        ud.headPivot.rotation.x = idleNod + (a.id === 'chicken' && !moving ? Math.max(0, Math.sin(this.totalTime * 1.4 + a.uid)) * 0.35 : 0);
      }
      // Tail wag
      if (ud.tailPivot) {
        ud.tailPivot.rotation.z = Math.sin(this.totalTime * 5.2 + a.uid) * 0.25;
      }

      if (a.ready || !a.fed) {
        vis.badge.visible = true;
        const bMat = vis.badge.material as THREE.MeshStandardMaterial;
        const color = a.ready ? '#ffe066' : '#f26a5a';
        bMat.color.set(color);
        bMat.emissive.set(color);
        const hOff = a.id === 'chicken' ? 1.15 : a.id === 'cow' ? 1.62 : 1.38;
        vis.badge.position.set(a.x, hOff + Math.sin(this.totalTime * 4 + a.uid) * 0.09, a.z);
        vis.badge.rotation.y = this.totalTime * 2.1;
      } else {
        vis.badge.visible = false;
      }
    }
  }

  private updateFarmhand(dt: number): void {
    const fh = this.state.farmhand;
    if (!fh.hired) return;
    this.farmhandMesh.visible = true;
    this.farmhandShadow.visible = true;

    fh.actionCooldown -= dt;
    let bestTile: FarmTile | null = null;
    let bestDist = Infinity;
    for (const t of this.state.tiles) {
      if (!isTileUnlocked(t.x, t.z, this.state.unlockedQuadrants)) continue;
      const needsWork =
        (t.cropId && t.cropProgress >= 1) ||
        (t.treeId && t.treeProgress >= 1) ||
        (t.kind === TileKind.Tilled && !t.watered);
      if (!needsWork) continue;
      const { wx, wz } = gridToWorld(t.x, t.z);
      const d = Math.hypot(wx - fh.x, wz - fh.z);
      if (d < bestDist) {
        bestDist = d;
        bestTile = t;
      }
    }

    let moving = false;
    if (bestTile) {
      const { wx, wz } = gridToWorld(bestTile.x, bestTile.z);
      const dx = wx - fh.x;
      const dz = wz - fh.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.5) {
        const spd = 2.6;
        fh.x += (dx / dist) * spd * dt;
        fh.z += (dz / dist) * spd * dt;
        fh.yaw = dampAngle(fh.yaw, Math.atan2(dx, dz), 9, dt);
        moving = true;
      } else if (fh.actionCooldown <= 0) {
        fh.actionCooldown = 1.05;
        if (bestTile.cropId && bestTile.cropProgress >= 1) {
          const def = CROPS[bestTile.cropId];
          addInventoryItem(this.state.inventory, `crop:${bestTile.cropId}`, def.yieldQty);
          this.state.stats.totalHarvests += def.yieldQty;
          this.recordQuestAndXp('harvest_crop', bestTile.cropId, def.yieldQty, Math.round(def.xp * 0.7));
          bestTile.cropId = undefined;
          bestTile.cropProgress = 0;
          this.spawnParticles(wx, 0.45, wz, def.color, 7);
          this.syncTileVisual(bestTile, true);
        } else if (bestTile.treeId && bestTile.treeProgress >= 1) {
          const def = TREES[bestTile.treeId];
          addInventoryItem(this.state.inventory, `tree:${bestTile.treeId}`, 1);
          this.recordQuestAndXp('harvest_tree', bestTile.treeId, 1, Math.round(def.xp * 0.7));
          bestTile.treeProgress = 0;
          this.spawnParticles(wx, 1.4, wz, def.fruitColor, 7);
          this.syncTileVisual(bestTile, true);
        } else if (bestTile.kind === TileKind.Tilled && !bestTile.watered) {
          bestTile.watered = true;
          this.spawnParticles(wx, 0.3, wz, '#5cc3ff', 6);
          this.syncTileVisual(bestTile, true);
        }
      }
    }

    const ud = this.farmhandMesh.userData;
    if (moving) {
      this.farmhandWalkCycle += dt * 10;
      const s = Math.sin(this.farmhandWalkCycle) * 0.55;
      ud.leftLeg.rotation.x = s;
      ud.rightLeg.rotation.x = -s;
      ud.leftArm.rotation.x = -s * 0.6;
      ud.rightArm.rotation.x = s * 0.6;
      this.farmhandMesh.position.set(fh.x, Math.abs(Math.sin(this.farmhandWalkCycle)) * 0.06, fh.z);
    } else {
      ud.leftLeg.rotation.x *= 0.85;
      ud.rightLeg.rotation.x *= 0.85;
      ud.leftArm.rotation.x *= 0.85;
      ud.rightArm.rotation.x *= 0.85;
      this.farmhandMesh.position.set(fh.x, 0, fh.z);
    }
    this.farmhandMesh.rotation.y = fh.yaw;
    this.farmhandShadow.position.set(fh.x, 0.03, fh.z);
  }

  private updatePlayer(dt: number): void {
    let ix = 0;
    let iz = 0;
    if (this.mode === 'playing') {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

      // Smooth keyboard camera rotation (Q / R)
      if (this.keys.has('KeyQ')) this.cameraTargetYaw += dt * 1.9;
      if (this.keys.has('KeyR')) this.cameraTargetYaw -= dt * 1.9;
    }

    const pg = worldToGrid(this.playerX, this.playerZ);
    const onPath = inBounds(pg.gx, pg.gz) && this.state.tiles[tileIndex(pg.gx, pg.gz)].kind === TileKind.Path;
    const baseSpeed = this.tractorActive ? 7.2 : onPath ? 6.2 : 5.0;

    let moving = false;
    if (ix !== 0 || iz !== 0) {
      const len = Math.hypot(ix, iz);
      ix /= len;
      iz /= len;
      const sinY = Math.sin(this.cameraYaw);
      const cosY = Math.cos(this.cameraYaw);
      const moveX = ix * cosY + iz * sinY;
      const moveZ = -ix * sinY + iz * cosY;

      this.playerX += moveX * baseSpeed * dt;
      this.playerZ += moveZ * baseSpeed * dt;
      this.playerYaw = dampAngle(this.playerYaw, Math.atan2(moveX, moveZ), 13, dt);
      moving = true;
    }

    // Clamp to playable bounds
    const halfLimit = GRID_SIZE / 2 - 0.6;
    this.playerX = THREE.MathUtils.clamp(this.playerX, -halfLimit, halfLimit);
    this.playerZ = THREE.MathUtils.clamp(this.playerZ, -7.2, halfLimit);

    // Continuous hold-Space / hold-Mouse Farm Together farming right under feet!
    if (this.actionCooldown > 0) this.actionCooldown -= dt;
    if (this.mode === 'playing' && this.actionHeld && this.actionCooldown <= 0) {
      this.actionCooldown = this.tractorActive ? 0.22 : 0.16;
      this.performFootAction(true);
    }

    // Action & switch hop curves
    if (this.playerActionAnim > 0) {
      this.playerActionAnim = Math.max(0, this.playerActionAnim - dt * 4.4);
    }
    if (this.playerSwitchHop > 0) {
      this.playerSwitchHop = Math.max(0, this.playerSwitchHop - dt * 4.0);
    }
    const hopY = Math.sin(this.playerSwitchHop * Math.PI) * 0.42;
    const swingArc = Math.sin(this.playerActionAnim * Math.PI);
    const sq = swingArc * 0.12;

    if (this.tractorActive) {
      this.playerMesh.visible = false;
      this.tractorMesh.visible = true;
      const ud = this.tractorMesh.userData;
      const chug = moving
        ? Math.abs(Math.sin(this.totalTime * 19)) * 0.048
        : Math.sin(this.totalTime * 14) * 0.014;
      this.tractorMesh.position.set(this.playerX, chug + hopY, this.playerZ);
      this.tractorMesh.rotation.y = this.playerYaw;
      this.tractorMesh.scale.set(
        TRACTOR_SCALE * (1 + sq * 0.5),
        TRACTOR_SCALE * (1 - sq * 0.6),
        TRACTOR_SCALE * (1 + sq * 0.5),
      );
      if (ud.bodyPivot) {
        ud.bodyPivot.rotation.z = moving ? Math.sin(this.totalTime * 12) * 0.025 : 0;
      }
      if (ud.plowBar) {
        ud.plowBar.position.y = 0.24 - swingArc * 0.12;
      }
      this.playerShadow.scale.setScalar(2.45);

      const wheels = ud.wheels as THREE.Object3D[] | undefined;
      if (wheels && moving) {
        for (const w of wheels) w.rotation.x += dt * 11;
      }

      // Live diesel tractor engine sound loop!
      farmAudio.updateTractorEngine(this.mode === 'playing', moving);

      // Rich exhaust smoke puffs + dual rear-wheel rooster-tail dust plumes while driving!
      this.exhaustTimer -= dt;
      if (this.exhaustTimer <= 0) {
        this.exhaustTimer = moving ? 0.1 : 0.32;
        const exX = this.playerX + Math.sin(this.playerYaw) * 0.36 + Math.cos(this.playerYaw) * 0.22;
        const exZ = this.playerZ + Math.cos(this.playerYaw) * 0.36 - Math.sin(this.playerYaw) * 0.22;
        this.spawnParticles(exX, 1.32 + chug, exZ, '#eef2f7', moving ? 2 : 1, 0.42, -1.8, 1.5, 0.085, 1.45);
      }
      if (moving) {
        this.wheelDustTimer -= dt;
        if (this.wheelDustTimer <= 0) {
          this.wheelDustTimer = 0.06;
          const backX = this.playerX - Math.sin(this.playerYaw) * 0.52;
          const backZ = this.playerZ - Math.cos(this.playerYaw) * 0.52;
          const sideX = Math.cos(this.playerYaw) * 0.54;
          const sideZ = -Math.sin(this.playerYaw) * 0.54;
          this.spawnParticles(backX + sideX, 0.11, backZ + sideZ, '#d7deec', 1, 0.9, 2.4, 0.55, 0.072);
          this.spawnParticles(backX - sideX, 0.11, backZ - sideZ, '#d7deec', 1, 0.9, 2.4, 0.55, 0.072);
        }
      }
    } else {
      farmAudio.updateTractorEngine(false, false);
      this.playerMesh.visible = true;
      this.tractorMesh.visible = false;
      this.playerShadow.scale.setScalar(Math.max(0.65, 1.0 - hopY * 0.5));
      const ud = this.playerMesh.userData;

      if (moving) {
        this.playerWalkCycle += dt * 12.5;
        const s = Math.sin(this.playerWalkCycle);
        const legSwing = s * 0.72;
        ud.leftLeg.rotation.x = legSwing;
        ud.rightLeg.rotation.x = -legSwing;
        ud.leftArm.rotation.x = -legSwing * 0.65;
        ud.rightArm.rotation.x = legSwing * 0.42 - swingArc * 1.45;
        ud.bodyPivot.position.y = Math.abs(s) * 0.095;
        ud.bodyPivot.rotation.x = 0.08 + swingArc * 0.14;
        ud.headPivot.rotation.x = -0.04;

        // Soft footstep audio + tiny dust puffs beneath farmer's boots!
        this.stepDustTimer -= dt;
        if (this.stepDustTimer <= 0) {
          this.stepDustTimer = onPath ? 0.22 : 0.28;
          farmAudio.footstep(onPath);
          this.spawnParticles(
            this.playerX,
            0.08,
            this.playerZ,
            onPath ? '#cfd4df' : '#8ed973',
            3,
            0.85,
            2.6,
            0.75,
            0.075,
          );
        }
      } else {
        ud.leftLeg.rotation.x *= 0.82;
        ud.rightLeg.rotation.x *= 0.82;
        ud.leftArm.rotation.x *= 0.82;
        ud.rightArm.rotation.x = THREE.MathUtils.lerp(ud.rightArm.rotation.x, -swingArc * 1.55 - 0.15, 0.25);
        ud.bodyPivot.position.y = Math.sin(this.totalTime * 2.8) * 0.024;
        ud.bodyPivot.rotation.x = THREE.MathUtils.lerp(ud.bodyPivot.rotation.x, swingArc * 0.18, 0.22);
        ud.headPivot.rotation.x = Math.sin(this.totalTime * 2.0) * 0.04;
      }

      this.playerMesh.position.set(this.playerX, hopY, this.playerZ);
      this.playerMesh.rotation.y = this.playerYaw;
      this.playerMesh.scale.set(
        FARMER_SCALE * (1 + sq),
        FARMER_SCALE * (1 - sq * 0.85),
        FARMER_SCALE * (1 + sq),
      );
    }

    // Offset ground contact shadow opposite sun direction so sunlight feels real!
    this.playerShadow.position.set(this.playerX - 0.16, 0.035, this.playerZ - 0.08);
  }

  private updateCursorHighlight(): void {
    if (this.mode !== 'playing') {
      for (const f of this.cursorFrames) f.visible = false;
      return;
    }

    // ALWAYS highlight strictly under the farmer's feet (or 3x3 centered under tractor)!
    const foot = this.getFootTile();
    const footprint = getActionFootprint(foot.gx, foot.gz, this.tractorActive && this.activeTool !== ToolId.Build);

    const color =
      this.activeTool === ToolId.Harvest
        ? '#ffe066'
        : this.activeTool === ToolId.Water
          ? '#4fc3f7'
          : this.activeTool === ToolId.Build
            ? this.selectedBuild.kind === 'remove'
              ? '#ef5350'
              : '#6ee7b7'
            : '#f7d574';

    const pulse = 0.068 + Math.sin(this.totalTime * 5.0) * 0.008;

    for (let i = 0; i < this.cursorFrames.length; i++) {
      const frame = this.cursorFrames[i];
      if (i < footprint.length) {
        const { wx, wz } = gridToWorld(footprint[i].gx, footprint[i].gz);
        frame.position.set(wx, pulse, wz);
        frame.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial) {
            child.material.color.set(color);
          }
        });
        frame.visible = true;
      } else {
        frame.visible = false;
      }
    }
  }

  private updateCamera(dt: number): void {
    if (this.mode === 'title') {
      this.titleOrbitAngle += dt * 0.12;
      const dist = 20.5;
      const tx = Math.sin(this.titleOrbitAngle) * dist;
      const tz = Math.cos(this.titleOrbitAngle) * dist - 1.5;
      this.camera.position.set(tx, 9.2, tz);
      this.camera.lookAt(-0.5, 2.1, -3.5);
      return;
    }

    // Smooth true 3rd-person chase camera behind farmer!
    this.cameraYaw = THREE.MathUtils.damp(this.cameraYaw, this.cameraTargetYaw, 8, dt);
    this.cameraPitch = THREE.MathUtils.damp(this.cameraPitch, this.cameraTargetPitch, 8, dt);
    this.cameraDistance = THREE.MathUtils.damp(this.cameraDistance, this.cameraTargetDistance, 8, dt);

    // Look slightly ahead & up so player sees cosmic lunar horizon + glowing Earth + huge soil blocks underfoot!
    const aheadX = this.playerX - Math.sin(this.cameraYaw) * 0.85;
    const aheadZ = this.playerZ - Math.cos(this.cameraYaw) * 0.85;
    const desiredLook = _tmpVec.set(aheadX, 0.92, aheadZ);
    this.cameraLookAt.lerp(desiredLook, 1 - Math.exp(-9 * dt));

    const horiz = Math.cos(this.cameraPitch) * this.cameraDistance;
    const vert = Math.sin(this.cameraPitch) * this.cameraDistance;

    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraTrauma > 0) {
      const s = this.cameraTrauma * this.cameraTrauma * 0.35;
      shakeX = (Math.random() - 0.5) * s;
      shakeY = (Math.random() - 0.5) * s;
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 2.1);
    }

    this.camera.position.set(
      this.cameraLookAt.x + Math.sin(this.cameraYaw) * horiz + shakeX,
      Math.max(2.2, this.cameraLookAt.y + vert + shakeY),
      this.cameraLookAt.z + Math.cos(this.cameraYaw) * horiz,
    );
    this.camera.lookAt(this.cameraLookAt);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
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

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0, (now - this.lastTimeMs) / 1000);
    this.lastTimeMs = now;
    const dt = Math.min(rawDt, 0.05);
    this.totalTime += dt;

    // Gentle scrolling water ripples
    this.textures.water.offset.x = (this.totalTime * 0.08) % 1;
    this.textures.water.offset.y = (this.totalTime * 0.05) % 1;

    // Spin windmill sails & drift clouds
    if (this.windmillBlades) {
      this.windmillBlades.rotation.z -= dt * 0.9;
    }
    this.cloudGroup.children.forEach((c, idx) => {
      c.position.x += dt * (0.28 + idx * 0.05);
      if (c.position.x > 26) c.position.x = -26;
    });

    // Wind sway on crops/trees, pop-in bounce scale, spinning sprinklers & bobbing ripe badges
    for (const [idx, entry] of this.tileVisuals) {
      const tile = this.state.tiles[idx];
      if (entry.content) {
        if (entry.popAnim > 0) {
          entry.popAnim = Math.max(0, entry.popAnim - dt * 4.5);
          const s = 1 + Math.sin(entry.popAnim * Math.PI) * 0.26;
          entry.content.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
        } else {
          entry.content.scale.set(1, 1, 1);
        }

        if (tile.structureId === 'sprinkler' && entry.content.userData?.nozzle) {
          entry.content.userData.nozzle.rotation.y += dt * 3.0;
        } else if (tile.cropId) {
          const swayAmt = tile.cropProgress >= 1 ? 0.075 : 0.035;
          entry.content.rotation.z = Math.sin(this.totalTime * 2.4 + tile.x * 0.7 + tile.z * 0.5) * swayAmt;
        } else if (tile.treeId && entry.content.userData?.canopy) {
          entry.content.userData.canopy.rotation.z = Math.sin(this.totalTime * 1.4 + idx * 0.8) * 0.035;
        }
      }
      if (entry.ripeBadge) {
        entry.ripeBadge.rotation.y = this.totalTime * 2.4;
        const baseY = tile.treeId ? 2.85 : 0.94;
        entry.ripeBadge.position.y = baseY + Math.sin(this.totalTime * 3.8 + idx) * 0.07;
      }
    }

    if (this.mode === 'playing') {
      const simDt = dt * this.speedMultiplier;
      const { seasonChanged, weatherChanged } = stepFarmSimulation(this.state, simDt);
      if (seasonChanged) {
        this.applySeasonTheme(false);
        this.cb.onToast(`Chuyển sang Mùa ${SEASON_META[this.state.season].name}!`, 'info');
      } else if (weatherChanged && this.state.weather === Weather.Rain) {
        this.cb.onToast('Trời đổ mưa! Toàn bộ cây trồng được tự động tưới nước.', 'info');
      } else if (weatherChanged && this.state.weather === Weather.Snow) {
        this.cb.onToast('Tuyết bắt đầu rơi trên nông trại!', 'info');
      }

      if (this.fishingActive) {
        if (!this.fishingBite) {
          this.fishingTimer -= dt;
          this.fishingRippleTimer -= dt;
          if (this.fishingRippleTimer <= 0) {
            this.fishingRippleTimer = 0.42;
            this.spawnSparkles(2.8, 0.08, 3.8, '#8ceeff', 3, 1.0, 0.7, 0.8, 0.09);
          }
          if (this.fishingTimer <= 0) {
            this.fishingBite = true;
            this.fishingBiteWindow = 2.6;
            farmAudio.bite();
            this.spawnParticles(2.8, 0.28, 3.8, '#ffffff', 22, 3.1, 8.8, 3.0, 0.12);
            this.spawnSparkles(2.8, 0.45, 3.8, '#ffe066', 18, 2.8, 2.8, -0.5, 0.15);
            this.cb.onToast('Cá cắn câu! Bấm Space hoặc F ngay!', 'success');
            this.emitHud(true);
          }
        } else {
          this.fishingBiteWindow -= dt;
          if (Math.random() < 0.35) {
            this.spawnParticles(2.8, 0.22, 3.8, '#a0f0ff', 2, 1.8, 7.5, 2.0, 0.09);
          }
          if (this.fishingBiteWindow <= 0) {
            this.fishingActive = false;
            this.fishingBite = false;
            farmAudio.fishMiss();
            this.cb.onToast('Cá thoát mất rồi!', 'warn');
            this.emitHud(true);
          }
        }
      }

      this.syncAllTiles(true);
      this.updateFarmhand(dt);
      this.updatePlayer(dt);

      this.autoSaveTimer += dt;
      if (this.autoSaveTimer >= 6) {
        this.autoSaveTimer = 0;
        this.saveState();
      }
    } else if (this.mode === 'title') {
      // Gentle living idle on title screen!
      this.playerMesh.visible = true;
      this.playerMesh.position.set(this.playerX, Math.sin(this.totalTime * 2.5) * 0.02, this.playerZ);
      this.playerMesh.rotation.y = Math.PI * 0.85;
      this.playerShadow.position.set(this.playerX, 0.03, this.playerZ);
    }

    this.updateAnimals(this.mode === 'paused' ? 0 : dt);
    this.updatePondFish(this.mode === 'paused' ? 0 : dt);
    if (this.mode !== 'paused') {
      this.updateAmbientEffects(dt);
    }
    this.updateDayNightAndSeason(dt);
    this.updateParticles(dt);
    this.updateWeather(dt);
    this.updateCursorHighlight();
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastHudMs > 160) {
      this.lastHudMs = now;
      this.emitHud(false);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private emitHud(force: boolean): void {
    if (!force && this.mode === 'title') return;
    const footLabel = this.mode === 'playing' ? this.computeFootActionLabel() : null;
    this.cb.onHudUpdate({
      mode: this.mode,
      coins: Math.floor(this.state.coins),
      gems: Math.floor(this.state.gems),
      medals: Math.floor(this.state.medals),
      level: this.state.level,
      xp: Math.floor(this.state.xp),
      xpNext: xpForNextLevel(this.state.level),
      day: this.state.day,
      season: this.state.season,
      weather: this.state.weather,
      dayTime: this.state.dayTime,
      activeTool: this.activeTool,
      selectedSeed: this.selectedSeed,
      selectedBuild: this.selectedBuild,
      tractorActive: this.tractorActive,
      tractorFuel: Math.floor(this.state.tractorFuel),
      maxTractorFuel: this.state.maxTractorFuel,
      inventoryCount: getInventoryTotalCount(this.state.inventory),
      inventory: { ...this.state.inventory },
      readyQuestsCount: this.state.quests.filter((q) => !q.claimed && q.progress >= q.required).length,
      quests: this.state.quests.map((q) => ({ ...q })),
      unlockedQuadrants: [...this.state.unlockedQuadrants],
      farmhandHired: this.state.farmhand.hired,
      animalCount: this.state.animals.length,
      maxAnimals: MAX_ANIMALS_BASE + this.state.unlockedQuadrants.length * 4,
      speedMultiplier: this.speedMultiplier,
      muted: farmAudio.isMuted(),
      nearPond: this.isNearPond(),
      fishingActive: this.fishingActive,
      fishingBite: this.fishingBite,
      footActionLabel: footLabel,
      hoveredInfo: footLabel,
      stats: { ...this.state.stats },
    });
  }

  // --- Public API ---
  public startGame(): void {
    farmAudio.unlock();
    this.mode = 'playing';
    document.body.dataset.state = 'playing';
    this.keys.clear();
    this.actionHeld = false;
    this.snapCameraBehindPlayer();
    this.emitHud(true);
  }

  public setPaused(paused: boolean): void {
    if (this.mode === 'title') return;
    this.mode = paused ? 'paused' : 'playing';
    document.body.dataset.state = this.mode;
    this.keys.clear();
    this.actionHeld = false;
    if (paused) farmAudio.stopTractorEngine();
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.saveState();
    this.mode = 'title';
    document.body.dataset.state = 'title';
    this.keys.clear();
    this.actionHeld = false;
    farmAudio.stopTractorEngine();
    this.emitHud(true);
  }

  public resetFarm(): void {
    this.state = createInitialFarmState();
    this.playerX = -0.5;
    this.playerZ = 0.5;
    this.playerYaw = Math.PI;
    this.tractorActive = false;
    this.fishingActive = false;
    this.fishingBite = false;
    this.buildLockedBoundaries();
    this.syncAllTiles(false);
    this.syncAnimals();
    this.applySeasonTheme(true);
    this.farmhandMesh.visible = false;
    this.farmhandShadow.visible = false;
    this.saveState();
    this.cb.onToast('Đã khởi tạo nông trại mới!', 'info');
    this.mode = 'playing';
    document.body.dataset.state = 'playing';
    this.snapCameraBehindPlayer();
    this.emitHud(true);
  }

  public saveState(): void {
    try {
      localStorage.setItem(SAVE_STORAGE_KEY, serializeFarmState(this.state));
    } catch {
      // Ignore quota errors
    }
  }

  public hasSavedGame(): boolean {
    try {
      return Boolean(localStorage.getItem(SAVE_STORAGE_KEY));
    } catch {
      return false;
    }
  }

  public setTool(tool: ToolId): void {
    this.activeTool = tool;
    if (this.playerMesh.userData.setTool) {
      this.playerMesh.userData.setTool(tool);
    }
    this.emitHud(true);
  }

  public selectSeed(seed: CropId): void {
    this.selectedSeed = seed;
    this.setTool(ToolId.Seed);
  }

  public selectBuild(selection: BuildSelection): void {
    this.selectedBuild = selection;
    this.setTool(ToolId.Build);
  }

  public toggleTractor(): void {
    farmAudio.unlock();
    this.tractorActive = !this.tractorActive;
    this.playerSwitchHop = 1.0;
    farmAudio.tractorToggle(this.tractorActive);
    this.spawnParticles(this.playerX, 0.18, this.playerZ, '#e5ebf5', 14, 2.3, 4.8, 1.15, 0.085);
    this.spawnSparkles(this.playerX, 0.5, this.playerZ, '#ffe066', 18, 2.6, 2.2, -0.5, 0.125);
    this.cb.onToast(this.tractorActive ? 'Đã lên Máy cày (Thao tác 3×3 dưới bánh xe)!' : 'Đã xuống đi bộ', 'info');
    this.emitHud(true);
  }

  public triggerFootAction(): void {
    this.performFootAction(false);
  }

  public refillFuel(): void {
    if (this.state.tractorFuel >= this.state.maxTractorFuel - 1) {
      this.cb.onToast('Bình xăng đã đầy!', 'info');
      return;
    }
    if (this.state.coins < FUEL_REFILL_COST) {
      this.cb.onToast(`Cần ${FUEL_REFILL_COST} Xu để đổ xăng`, 'warn');
      return;
    }
    this.state.coins -= FUEL_REFILL_COST;
    this.state.tractorFuel = this.state.maxTractorFuel;
    farmAudio.coin();
    this.cb.onToast('Đã đổ đầy xăng máy cày!', 'success');
    this.saveState();
    this.emitHud(true);
  }

  public hireFarmhand(): void {
    if (this.state.farmhand.hired) return;
    if (this.state.coins < FARMHAND_COST) {
      this.cb.onToast(`Cần ${FARMHAND_COST} Xu để thuê Trợ lý nông dân`, 'warn');
      farmAudio.error();
      return;
    }
    this.state.coins -= FARMHAND_COST;
    this.state.farmhand.hired = true;
    this.farmhandMesh.visible = true;
    this.farmhandShadow.visible = true;
    farmAudio.levelUp();
    this.cb.onToast('Đã thuê Trợ lý nông dân tự động tưới và thu hoạch!', 'success');
    this.saveState();
    this.emitHud(true);
  }

  public unlockQuadrant(qId: 'nw' | 'ne' | 'sw' | 'se'): void {
    if (this.state.unlockedQuadrants.includes(qId)) return;
    const q = QUADRANTS.find((item) => item.id === qId);
    if (!q) return;
    if (this.state.level < q.unlockLevel) {
      this.cb.onToast(`Cần đạt cấp ${q.unlockLevel} để mở ${q.name}`, 'warn');
      return;
    }
    if (this.state.coins < q.cost || this.state.gems < q.gemCost) {
      this.cb.onToast(`Không đủ tài nguyên (${q.cost} Xu${q.gemCost > 0 ? ` · ${q.gemCost} Kim cương` : ''})`, 'warn');
      farmAudio.error();
      return;
    }
    this.state.coins -= q.cost;
    this.state.gems -= q.gemCost;
    this.state.unlockedQuadrants.push(qId);
    this.buildLockedBoundaries();
    this.refreshGrassColors();
    farmAudio.levelUp();
    this.cb.onToast(`Đã mở khóa ${q.name}!`, 'success');
    this.saveState();
    this.emitHud(true);
  }

  public sellItem(key: string): void {
    const qty = this.state.inventory[key] ?? 0;
    if (qty <= 0) return;
    const meta = getItemLabel(key);
    const mult = getSellPriceMultiplier(this.state.tiles);
    const total = Math.round(meta.sellPrice * qty * mult);
    delete this.state.inventory[key];
    this.state.coins += total;
    this.state.stats.totalCoinsEarned += total;
    farmAudio.coin();
    this.cb.onToast(`Đã bán ${qty} ${meta.name} (+${total} Xu)`, 'success');
    this.saveState();
    this.emitHud(true);
  }

  public sellAllInventory(): void {
    const mult = getSellPriceMultiplier(this.state.tiles);
    let total = 0;
    let count = 0;
    for (const [key, qty] of Object.entries(this.state.inventory)) {
      if (qty <= 0) continue;
      const meta = getItemLabel(key);
      total += Math.round(meta.sellPrice * qty * mult);
      count += qty;
    }
    if (count === 0) {
      this.cb.onToast('Kho hàng đang trống!', 'info');
      return;
    }
    this.state.inventory = {};
    this.state.coins += total;
    this.state.stats.totalCoinsEarned += total;
    farmAudio.coin();
    this.cb.onToast(`Đã bán tất cả ${count} nông sản (+${total} Xu)!`, 'success');
    this.saveState();
    this.emitHud(true);
  }

  public claimQuest(questId: string): void {
    const idx = this.state.quests.findIndex((q) => q.id === questId);
    if (idx === -1) return;
    const q = this.state.quests[idx];
    if (q.claimed || q.progress < q.required) return;
    q.claimed = true;
    this.state.coins += q.rewardCoins;
    this.state.gems += q.rewardGems;
    this.state.medals += q.rewardMedals;
    this.state.stats.totalCoinsEarned += q.rewardCoins;
    this.state.stats.totalQuestsDone += 1;
    grantXp(this.state, q.rewardXp);
    this.state.quests[idx] = generateQuest(this.state.level);
    farmAudio.levelUp();
    this.cb.onToast(`Nhận thưởng: +${q.rewardCoins} Xu · +${q.rewardGems} Kim cương · +${q.rewardMedals} Huy chương!`, 'success');
    this.saveState();
    this.emitHud(true);
  }

  public rotateCamera(dir: 1 | -1 = 1): void {
    this.cameraTargetYaw += dir * (Math.PI * 0.25);
  }

  public advanceSeason(): void {
    this.state.season = getNextSeason(this.state.season);
    this.state.seasonTimer = 0;
    this.state.weather = rollWeather(this.state.season);
    this.applySeasonTheme(false);
    this.cb.onToast(`Đã chuyển sang Mùa ${SEASON_META[this.state.season].name}!`, 'info');
    this.saveState();
    this.emitHud(true);
  }

  public toggleSpeed(): void {
    this.speedMultiplier = this.speedMultiplier === 1 ? 2 : 1;
    this.emitHud(true);
  }

  public toggleMute(): void {
    farmAudio.toggleMute();
    this.emitHud(true);
  }

  public getSellBonusPct(): number {
    return Math.round((getSellPriceMultiplier(this.state.tiles) - 1) * 100);
  }

  // --- Events ---
  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);

    if (e.code === 'Space' || e.code === 'Enter') {
      this.actionHeld = true;
      if (!e.repeat && this.mode === 'playing') {
        this.performFootAction(false);
      }
      return;
    }

    if (e.repeat || this.mode !== 'playing') return;

    if (e.code === 'Digit1') this.setTool(ToolId.Hoe);
    else if (e.code === 'Digit2') this.setTool(ToolId.Water);
    else if (e.code === 'Digit3') this.setTool(ToolId.Harvest);
    else if (e.code === 'Digit4') this.setTool(ToolId.Seed);
    else if (e.code === 'Digit5') this.setTool(ToolId.Fertilize);
    else if (e.code === 'Digit6') this.setTool(ToolId.Build);
    else if (e.code === 'KeyT') this.toggleTractor();
    else if (e.code === 'KeyF') this.handleFishingAction();
    else if (e.code === 'KeyM') this.toggleMute();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space' || e.code === 'Enter') {
      this.actionHeld = false;
    }
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.actionHeld = false;
    this.isDraggingOrbit = false;
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.mode !== 'playing') return;
    farmAudio.unlock();
    this.isDraggingOrbit = true;
    this.dragMoved = false;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    // Left click acts strictly under feet (if it turns out not to be a camera drag!)
    if (e.button === 0) {
      this.actionHeld = true;
      this.performFootAction(false);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingOrbit || this.mode !== 'playing') return;
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;
    if (Math.hypot(dx, dy) > 4) {
      this.dragMoved = true;
      this.actionHeld = false;
    }
    if (this.dragMoved) {
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.cameraTargetYaw -= dx * 0.008;
      this.cameraTargetPitch = THREE.MathUtils.clamp(this.cameraTargetPitch + dy * 0.005, 0.2, 0.92);
    }
  };

  private onPointerUp = (): void => {
    this.isDraggingOrbit = false;
    this.actionHeld = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.mode !== 'playing') return;
    this.cameraTargetDistance = THREE.MathUtils.clamp(
      this.cameraTargetDistance + e.deltaY * 0.008,
      5.0,
      14.5,
    );
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    this.saveState();
    farmAudio.stopTractorEngine();
    this.textures.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
