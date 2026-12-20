import * as THREE from 'three';
import { CROPS, TREES, type AnimalId, type CropId, type StructureId, type ToolId, type TreeId } from './types';
import type { VoxelTextureSet } from './textures';

function makeBox(
  w: number,
  h: number,
  d: number,
  color: string | number,
  roughness = 0.88,
  metalness = 0.02,
  map?: THREE.Texture,
): THREE.Mesh {
  const params: THREE.MeshStandardMaterialParameters = {
    color: map ? 0xffffff : color,
    roughness,
    metalness,
    envMapIntensity: metalness > 0.3 ? 0.65 : 0.1,
  };
  if (map) params.map = map;
  const mat = new THREE.MeshStandardMaterial(params);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makePixelCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeTexturedFaceMat(tex: THREE.CanvasTexture, roughness = 0.8): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness, metalness: 0.02 });
}

function makeNoiseTex(baseRgb: [number, number, number], variance = 16, patches?: Array<[number, number, number, number, string]>): THREE.CanvasTexture {
  return makePixelCanvasTex(16, 16, (ctx) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = Math.sin(x * 19.3 + y * 47.7) * 43758.5;
        const r = (n - Math.floor(n) - 0.5) * 2 * variance;
        const R = Math.max(0, Math.min(255, Math.round(baseRgb[0] + r)));
        const G = Math.max(0, Math.min(255, Math.round(baseRgb[1] + r)));
        const B = Math.max(0, Math.min(255, Math.round(baseRgb[2] + r)));
        ctx.fillStyle = `rgb(${R},${G},${B})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    if (patches) {
      for (const [px, py, pw, ph, col] of patches) {
        ctx.fillStyle = col;
        ctx.fillRect(px, py, pw, ph);
      }
    }
  });
}

// --- Held tool sub-meshes for farmer right hand ---
function buildHeldTools(): Record<string, THREE.Group> {
  const tools: Record<string, THREE.Group> = {};

  // Hoe (Cuốc)
  const hoe = new THREE.Group();
  const hHandle = makeBox(0.06, 0.72, 0.06, '#7a4f28', 0.86);
  hHandle.position.set(0, 0.2, 0.22);
  hHandle.rotation.x = Math.PI * 0.34;
  const hBlade = makeBox(0.24, 0.1, 0.06, '#9da4ad', 0.35, 0.78);
  hBlade.position.set(0, 0.42, 0.52);
  const hEdge = makeBox(0.24, 0.06, 0.05, '#c8d0d8', 0.25, 0.85);
  hEdge.position.set(0, 0.36, 0.55);
  hoe.add(hHandle, hBlade, hEdge);
  tools['hoe'] = hoe;

  // Watering Can (Bình tưới)
  const water = new THREE.Group();
  const wBody = makeBox(0.28, 0.26, 0.3, '#3b9be0', 0.32, 0.35);
  wBody.position.set(0, 0.02, 0.18);
  const wSpout = makeBox(0.08, 0.08, 0.26, '#2a7ab5', 0.32, 0.45);
  wSpout.position.set(0, 0.08, 0.38);
  wSpout.rotation.x = -0.35;
  const wHead = makeBox(0.14, 0.14, 0.06, '#d9e6f2', 0.25, 0.75);
  wHead.position.set(0, 0.14, 0.5);
  const wHandle = makeBox(0.06, 0.16, 0.18, '#25608f', 0.4, 0.4);
  wHandle.position.set(0, 0.2, 0.14);
  water.add(wBody, wSpout, wHead, wHandle);
  tools['water'] = water;

  // Harvest Basket (Giỏ thu hoạch)
  const harvest = new THREE.Group();
  const bBase = makeBox(0.32, 0.2, 0.28, '#b88246', 0.88);
  bBase.position.set(0, 0, 0.18);
  const bRim = makeBox(0.36, 0.06, 0.32, '#8c5e2b', 0.88);
  bRim.position.set(0, 0.1, 0.18);
  const bWheat = makeBox(0.22, 0.1, 0.18, '#f0c243', 0.78);
  bWheat.position.set(0, 0.14, 0.18);
  harvest.add(bBase, bRim, bWheat);
  tools['harvest'] = harvest;

  // Seed Bag (Túi hạt giống)
  const seed = new THREE.Group();
  const sBag = makeBox(0.24, 0.28, 0.18, '#d4b47e', 0.92);
  sBag.position.set(0, 0.02, 0.16);
  const sTie = makeBox(0.14, 0.06, 0.14, '#4e9c3f', 0.8);
  sTie.position.set(0, 0.18, 0.16);
  seed.add(sBag, sTie);
  tools['seed'] = seed;

  // Fertilizer bag (Phân bón)
  const fert = new THREE.Group();
  const fBag = makeBox(0.24, 0.28, 0.18, '#e8f59d', 0.8);
  fBag.position.set(0, 0.02, 0.16);
  const fBand = makeBox(0.25, 0.08, 0.19, '#57b84b', 0.75);
  fBand.position.set(0, 0.02, 0.16);
  fert.add(fBag, fBand);
  tools['fertilize'] = fert;

  // Hammer (Búa xây dựng)
  const build = new THREE.Group();
  const mHandle = makeBox(0.06, 0.46, 0.06, '#7a4f28', 0.85);
  mHandle.position.set(0, 0.12, 0.18);
  mHandle.rotation.x = Math.PI * 0.22;
  const mHead = makeBox(0.22, 0.14, 0.14, '#7d8590', 0.3, 0.82);
  mHead.position.set(0, 0.32, 0.28);
  build.add(mHandle, mHead);
  tools['build'] = build;

  return tools;
}

export function createFarmerMesh(shirtColor = '#2e7d5b', hatColor = '#dfb45c'): THREE.Group {
  const g = new THREE.Group();
  const bodyPivot = new THREE.Group();
  g.add(bodyPivot);

  // Articulated legs (pivot at hip y = 0.42!)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.11, 0.42, 0);
  const lLeg = makeBox(0.2, 0.36, 0.2, '#35507d', 0.85);
  lLeg.position.set(0, -0.18, 0);
  const lBoot = makeBox(0.21, 0.1, 0.24, '#47301c', 0.88);
  lBoot.position.set(0, -0.37, 0.02);
  leftLegPivot.add(lLeg, lBoot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.11, 0.42, 0);
  const rLeg = makeBox(0.2, 0.36, 0.2, '#35507d', 0.85);
  rLeg.position.set(0, -0.18, 0);
  const rBoot = makeBox(0.21, 0.1, 0.24, '#47301c', 0.88);
  rBoot.position.set(0, -0.37, 0.02);
  rightLegPivot.add(rLeg, rBoot);

  // Torso (overalls)
  const torso = makeBox(0.46, 0.48, 0.26, shirtColor, 0.8);
  torso.position.set(0, 0.66, 0);
  const bib = makeBox(0.32, 0.32, 0.28, '#35507d', 0.85);
  bib.position.set(0, 0.58, 0.01);
  const strapL = makeBox(0.08, 0.2, 0.28, '#35507d', 0.85);
  strapL.position.set(-0.14, 0.82, 0.0);
  const strapR = strapL.clone();
  strapR.position.x = 0.14;
  const buttonL = makeBox(0.05, 0.05, 0.04, '#f2c96b', 0.3, 0.8);
  buttonL.position.set(-0.13, 0.72, 0.145);
  const buttonR = buttonL.clone();
  buttonR.position.x = 0.13;
  // Backpack (nice 3rd-person back silhouette!)
  const pack = makeBox(0.32, 0.3, 0.14, '#8f5d32', 0.88);
  pack.position.set(0, 0.68, -0.18);
  const packFlap = makeBox(0.34, 0.09, 0.16, '#6e4422', 0.88);
  packFlap.position.set(0, 0.8, -0.18);

  // Articulated arms (pivot at shoulder y = 0.84)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.31, 0.84, 0);
  const lSleeve = makeBox(0.16, 0.22, 0.18, shirtColor, 0.8);
  lSleeve.position.set(0, -0.09, 0);
  const lHand = makeBox(0.14, 0.22, 0.16, '#f0c49a', 0.75);
  lHand.position.set(0, -0.29, 0);
  leftArmPivot.add(lSleeve, lHand);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.31, 0.84, 0);
  const rSleeve = makeBox(0.16, 0.22, 0.18, shirtColor, 0.8);
  rSleeve.position.set(0, -0.09, 0);
  const rHand = makeBox(0.14, 0.22, 0.16, '#f0c49a', 0.75);
  rHand.position.set(0, -0.29, 0);
  const toolAnchor = new THREE.Group();
  toolAnchor.position.set(0.08, -0.34, 0.08);
  toolAnchor.scale.setScalar(1.25);
  toolAnchor.rotation.z = -0.14;
  const heldTools = buildHeldTools();
  Object.entries(heldTools).forEach(([k, obj]) => {
    obj.visible = k === 'harvest';
    toolAnchor.add(obj);
  });
  rightArmPivot.add(rSleeve, rHand, toolAnchor);

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.9, 0);
  const faceTex = makePixelCanvasTex(8, 8, (ctx) => {
    ctx.fillStyle = '#f0c49a';
    ctx.fillRect(0, 0, 8, 8);
    // Hair fringe
    ctx.fillStyle = '#5c3b20';
    ctx.fillRect(0, 0, 8, 2);
    // Eyes
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(1, 3, 2, 2);
    ctx.fillRect(5, 3, 2, 2);
    ctx.fillStyle = '#241b15';
    ctx.fillRect(2, 3, 1, 2);
    ctx.fillRect(5, 3, 1, 2);
    // Rosy cheeks
    ctx.fillStyle = '#e89d8b';
    ctx.fillRect(1, 5, 1, 1);
    ctx.fillRect(6, 5, 1, 1);
    // Smile
    ctx.fillStyle = '#b56e54';
    ctx.fillRect(3, 6, 2, 1);
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f0c49a', roughness: 0.75 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#5c3b20', roughness: 0.88 });
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.44), [
    skinMat,
    skinMat,
    hairMat,
    skinMat,
    makeTexturedFaceMat(faceTex, 0.72), // +Z face
    hairMat, // -Z hair back (looks great in 3rd-person!)
  ]);
  head.position.set(0, 0.21, 0);
  head.castShadow = true;

  // Straw sun hat (wide brim + red ribbon + cute wheat sprig!)
  const brim = makeBox(0.76, 0.06, 0.76, hatColor, 0.9);
  brim.position.set(0, 0.42, 0);
  const crown = makeBox(0.46, 0.18, 0.46, hatColor, 0.9);
  crown.position.set(0, 0.54, 0);
  const band = makeBox(0.49, 0.07, 0.49, '#c23b2b', 0.7);
  band.position.set(0, 0.48, 0);
  const bandTail = makeBox(0.1, 0.16, 0.06, '#c23b2b', 0.7);
  bandTail.position.set(0.08, 0.4, -0.26);
  bandTail.rotation.x = 0.25;

  headPivot.add(head, brim, crown, band, bandTail);

  bodyPivot.add(
    leftLegPivot,
    rightLegPivot,
    torso,
    bib,
    strapL,
    strapR,
    buttonL,
    buttonR,
    pack,
    packFlap,
    leftArmPivot,
    rightArmPivot,
    headPivot,
  );

  g.userData = {
    bodyPivot,
    leftLeg: leftLegPivot,
    rightLeg: rightLegPivot,
    leftArm: leftArmPivot,
    rightArm: rightArmPivot,
    headPivot,
    heldTools,
    setTool: (tool: ToolId) => {
      Object.entries(heldTools).forEach(([k, obj]) => {
        obj.visible = k === tool;
      });
    },
  };
  return g;
}

export function createTractorMesh(): THREE.Group {
  const g = new THREE.Group();
  const bodyPivot = new THREE.Group();
  g.add(bodyPivot);

  // Chassis base
  const chassis = makeBox(0.96, 0.3, 1.5, '#2b2c30', 0.58, 0.5);
  chassis.position.set(0, 0.42, 0);

  // Red engine hood (front +Z)
  const hood = makeBox(0.74, 0.5, 0.82, '#cc3528', 0.38, 0.28);
  hood.position.set(0, 0.74, 0.36);
  const stripe = makeBox(0.76, 0.07, 0.78, '#f0c243', 0.35, 0.55);
  stripe.position.set(0, 0.76, 0.36);

  // Grille & headlights
  const grille = makeBox(0.62, 0.34, 0.06, '#e0a93f', 0.32, 0.78);
  grille.position.set(0, 0.7, 0.78);
  const lightMat = new THREE.MeshStandardMaterial({
    color: '#fff4c2',
    emissive: '#ffcf66',
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.13, 0.08), lightMat);
  hlL.position.set(-0.25, 0.82, 0.78);
  const hlR = hlL.clone();
  hlR.position.x = 0.25;

  // Exhaust pipe (left front)
  const exhaust = makeBox(0.1, 0.52, 0.1, '#4a4e54', 0.35, 0.82);
  exhaust.position.set(0.28, 1.15, 0.46);
  const exhaustCap = makeBox(0.14, 0.05, 0.14, '#2c2f33', 0.4, 0.8);
  exhaustCap.position.set(0.28, 1.43, 0.46);

  // Steering wheel & seat & cute mini-driver silhouette!
  const wheelStem = makeBox(0.08, 0.36, 0.08, '#2b2b2b', 0.5, 0.6);
  wheelStem.position.set(0, 0.88, -0.02);
  wheelStem.rotation.x = -0.35;
  const seat = makeBox(0.54, 0.22, 0.44, '#473221', 0.88);
  seat.position.set(0, 0.7, -0.34);

  // Mini farmer sitting in tractor (so 3rd-person view feels alive!)
  const driverTorso = makeBox(0.38, 0.36, 0.22, '#2e7d5b', 0.8);
  driverTorso.position.set(0, 0.96, -0.34);
  const driverHead = makeBox(0.34, 0.32, 0.34, '#f0c49a', 0.76);
  driverHead.position.set(0, 1.28, -0.34);
  const driverBrim = makeBox(0.62, 0.05, 0.62, '#dfb45c', 0.88);
  driverBrim.position.set(0, 1.45, -0.34);
  const driverCrown = makeBox(0.36, 0.14, 0.36, '#dfb45c', 0.88);
  driverCrown.position.set(0, 1.54, -0.34);
  const driverBand = makeBox(0.38, 0.05, 0.38, '#c23b2b', 0.72);
  driverBand.position.set(0, 1.49, -0.34);

  // Roll cage & roof
  const pillarGeo = new THREE.BoxGeometry(0.08, 1.05, 0.08);
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.48, metalness: 0.55 });
  const p1 = new THREE.Mesh(pillarGeo, pillarMat);
  p1.position.set(-0.4, 1.12, -0.66);
  const p2 = p1.clone();
  p2.position.x = 0.4;
  const p3 = p1.clone();
  p3.position.set(-0.4, 1.12, -0.02);
  const p4 = p1.clone();
  p4.position.set(0.4, 1.12, -0.02);
  const roof = makeBox(0.96, 0.1, 0.82, '#f0ebe0', 0.6);
  roof.position.set(0, 1.68, -0.34);

  // Taillights (visible right in front of 3rd-person camera!)
  const tailMat = new THREE.MeshStandardMaterial({ color: '#ff3b30', emissive: '#e0281f', emissiveIntensity: 0.6, roughness: 0.3 });
  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), tailMat);
  tlL.position.set(-0.34, 0.66, -0.76);
  const tlR = tlL.clone();
  tlR.position.x = 0.34;

  // Rear fenders over big wheels
  const fenderL = makeBox(0.34, 0.1, 0.74, '#cc3528', 0.4, 0.25);
  fenderL.position.set(-0.6, 0.72, -0.4);
  const fenderR = fenderL.clone();
  fenderR.position.x = 0.6;

  // Wheels (2 big rear, 2 small front)
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1b1b1d', roughness: 0.94 });
  const hubMat = new THREE.MeshStandardMaterial({ color: '#e8b941', roughness: 0.28, metalness: 0.72 });
  const treadMat = new THREE.MeshStandardMaterial({ color: '#2b2b2e', roughness: 0.95 });

  const wheels: THREE.Object3D[] = [];
  const makeWheel = (big: boolean, x: number, y: number, z: number) => {
    const wg = new THREE.Group();
    const s = big ? 0.66 : 0.44;
    const w = big ? 0.3 : 0.22;
    const tire = new THREE.Mesh(new THREE.BoxGeometry(w, s, s), tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, s * 0.44, s * 0.44), hubMat);
    const tread = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, s * 1.04, s * 0.25), treadMat);
    wg.add(tire, hub, tread);
    wg.position.set(x, y, z);
    wheels.push(wg);
    g.add(wg);
  };

  makeWheel(true, -0.62, 0.33, -0.4);
  makeWheel(true, 0.62, 0.33, -0.4);
  makeWheel(false, -0.54, 0.22, 0.5);
  makeWheel(false, 0.54, 0.22, 0.5);

  // Rear 3x3 farming attachment / plow bar (animates down when working!)
  const plowBar = new THREE.Group();
  plowBar.position.set(0, 0.24, -0.84);
  const beam = makeBox(1.9, 0.1, 0.12, '#696e75', 0.42, 0.78);
  plowBar.add(beam);
  [-0.78, -0.26, 0.26, 0.78].forEach((tx) => {
    const tine = makeBox(0.1, 0.22, 0.12, '#a8b0ba', 0.3, 0.85);
    tine.position.set(tx, -0.1, -0.06);
    plowBar.add(tine);
  });

  bodyPivot.add(
    chassis,
    hood,
    stripe,
    grille,
    hlL,
    hlR,
    exhaust,
    exhaustCap,
    wheelStem,
    seat,
    driverTorso,
    driverHead,
    driverBrim,
    driverCrown,
    driverBand,
    p1,
    p2,
    p3,
    p4,
    roof,
    tlL,
    tlR,
    fenderL,
    fenderR,
    plowBar,
  );

  g.userData = { bodyPivot, wheels, exhaust, plowBar };
  return g;
}

// --- Iconic Minecraft-Style Articulated Animals! ---
export function createAnimalMesh(animalId: AnimalId): THREE.Group {
  const g = new THREE.Group();
  const bodyPivot = new THREE.Group();
  g.add(bodyPivot);

  if (animalId === 'chicken') {
    const featherTex = makeNoiseTex([248, 245, 236], 12);
    const bodyMat = makeTexturedFaceMat(featherTex, 0.9);
    const headFace = makePixelCanvasTex(8, 8, (ctx) => {
      ctx.fillStyle = '#f8f5ec';
      ctx.fillRect(0, 0, 8, 8);
      // Expressive black eyes
      ctx.fillStyle = '#181412';
      ctx.fillRect(1, 2, 1, 2);
      ctx.fillRect(6, 2, 1, 2);
      ctx.fillStyle = '#f0a629';
      ctx.fillRect(2, 4, 4, 2);
      ctx.fillStyle = '#d93226';
      ctx.fillRect(3, 6, 2, 2);
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.5), bodyMat);
    body.position.set(0, 0.38, 0);
    body.castShadow = true;

    // Articulated flapping wings!
    const wingL = new THREE.Group();
    wingL.position.set(-0.22, 0.48, 0);
    const wlMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.34), bodyMat);
    wlMesh.position.set(-0.02, -0.09, 0);
    wingL.add(wlMesh);

    const wingR = new THREE.Group();
    wingR.position.set(0.22, 0.48, 0);
    const wrMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.34), bodyMat);
    wrMesh.position.set(0.02, -0.09, 0);
    wingR.add(wrMesh);

    // Tail feathers
    const tail = makeBox(0.24, 0.2, 0.16, '#ece7d8', 0.9);
    tail.position.set(0, 0.5, -0.28);
    tail.rotation.x = 0.4;

    // Head pivot
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.56, 0.22);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.26), [
      bodyMat,
      bodyMat,
      bodyMat,
      bodyMat,
      makeTexturedFaceMat(headFace, 0.85),
      bodyMat,
    ]);
    head.position.set(0, 0.14, 0.04);
    head.castShadow = true;
    const beak = makeBox(0.18, 0.09, 0.14, '#f0a629', 0.62);
    beak.position.set(0, 0.1, 0.2);
    const wattle = makeBox(0.09, 0.11, 0.08, '#d93226', 0.72);
    wattle.position.set(0, 0.02, 0.18);
    const comb = makeBox(0.08, 0.11, 0.18, '#d93226', 0.72);
    comb.position.set(0, 0.32, 0.05);
    headPivot.add(head, beak, wattle, comb);

    // Articulated orange legs + wide toes
    const legL = new THREE.Group();
    legL.position.set(-0.1, 0.22, 0);
    const lLeg = makeBox(0.06, 0.2, 0.06, '#e89b25', 0.7);
    lLeg.position.set(0, -0.1, 0);
    const lFoot = makeBox(0.14, 0.04, 0.16, '#e89b25', 0.7);
    lFoot.position.set(0, -0.2, 0.04);
    legL.add(lLeg, lFoot);

    const legR = new THREE.Group();
    legR.position.set(0.1, 0.22, 0);
    const rLeg = makeBox(0.06, 0.2, 0.06, '#e89b25', 0.7);
    rLeg.position.set(0, -0.1, 0);
    const rFoot = makeBox(0.14, 0.04, 0.16, '#e89b25', 0.7);
    rFoot.position.set(0, -0.2, 0.04);
    legR.add(rLeg, rFoot);

    bodyPivot.add(body, wingL, wingR, tail, headPivot, legL, legR);
    g.userData = { bodyPivot, headPivot, wingL, wingR, legs: [legL, legR] };
    return g;
  }

  if (animalId === 'cow') {
    const cowBodyTex = makeNoiseTex(
      [242, 237, 226],
      10,
      [
        [1, 2, 6, 5, '#423124'],
        [9, 1, 6, 6, '#423124'],
        [5, 9, 5, 5, '#594230'],
        [11, 11, 4, 4, '#423124'],
      ],
    );
    const bodyMat = makeTexturedFaceMat(cowBodyTex, 0.85);
    const brownMat = new THREE.MeshStandardMaterial({ color: '#473425', roughness: 0.86 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f2ede2', roughness: 0.86 });

    const cowFaceTex = makePixelCanvasTex(8, 8, (ctx) => {
      ctx.fillStyle = '#523c2a';
      ctx.fillRect(0, 0, 8, 8);
      // White forehead blaze (classic dairy cow!)
      ctx.fillStyle = '#f2ede2';
      ctx.fillRect(2, 0, 4, 4);
      ctx.fillRect(3, 4, 2, 1);
      // Wide expressive eyes on outer edges
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 3, 2, 2);
      ctx.fillRect(6, 3, 2, 2);
      ctx.fillStyle = '#14110f';
      ctx.fillRect(0, 3, 1, 2);
      ctx.fillRect(7, 3, 1, 2);
      // Pink muzzle & dark nostrils
      ctx.fillStyle = '#e8b3b8';
      ctx.fillRect(1, 5, 6, 3);
      ctx.fillStyle = '#40262b';
      ctx.fillRect(2, 6, 1, 1);
      ctx.fillRect(5, 6, 1, 1);
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 1.02), bodyMat);
    body.position.set(0, 0.68, 0);
    body.castShadow = true;

    // Pink udder underneath!
    const udder = makeBox(0.32, 0.14, 0.34, '#f0b6c0', 0.72);
    udder.position.set(0, 0.38, -0.2);

    // Head pivot
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.88, 0.5);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.42), [
      brownMat,
      brownMat,
      brownMat,
      brownMat,
      makeTexturedFaceMat(cowFaceTex, 0.8),
      brownMat,
    ]);
    head.position.set(0, 0.04, 0.18);
    head.castShadow = true;
    const muzzle = makeBox(0.38, 0.18, 0.12, '#e8b3b8', 0.72);
    muzzle.position.set(0, -0.08, 0.4);
    const nostrilL = makeBox(0.06, 0.06, 0.04, '#3d252a', 0.6);
    nostrilL.position.set(-0.09, -0.07, 0.46);
    const nostrilR = nostrilL.clone();
    nostrilR.position.x = 0.09;
    // Curved ivory horns
    const hornL = makeBox(0.08, 0.16, 0.08, '#dfd3b2', 0.55);
    hornL.position.set(-0.22, 0.28, 0.12);
    hornL.rotation.z = 0.28;
    const hornR = hornL.clone();
    hornR.position.x = 0.22;
    hornR.rotation.z = -0.28;
    // Ears
    const earL = makeBox(0.18, 0.1, 0.08, '#523c2a', 0.85);
    earL.position.set(-0.3, 0.14, 0.1);
    const earR = earL.clone();
    earR.position.x = 0.3;
    headPivot.add(head, muzzle, nostrilL, nostrilR, hornL, hornR, earL, earR);

    // Swinging tufted tail!
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.86, -0.5);
    const tailStem = makeBox(0.08, 0.36, 0.08, '#473425', 0.85);
    tailStem.position.set(0, -0.18, -0.02);
    const tailTuft = makeBox(0.14, 0.14, 0.14, '#291e16', 0.92);
    tailTuft.position.set(0, -0.36, -0.02);
    tailPivot.add(tailStem, tailTuft);

    // 4 articulated legs with white stockings & dark hooves
    const legs: THREE.Group[] = [];
    [
      [-0.22, 0.34],
      [0.22, 0.34],
      [-0.22, -0.34],
      [0.22, -0.34],
    ].forEach(([lx, lz], i) => {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.44, lz);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.18), i % 2 === 0 ? whiteMat : brownMat);
      upper.position.set(0, -0.17, 0);
      upper.castShadow = true;
      const hoof = makeBox(0.19, 0.12, 0.2, '#2b221c', 0.78);
      hoof.position.set(0, -0.38, 0.01);
      lp.add(upper, hoof);
      bodyPivot.add(lp);
      legs.push(lp);
    });

    bodyPivot.add(body, udder, headPivot, tailPivot);
    g.userData = { bodyPivot, headPivot, tailPivot, legs };
    return g;
  }

  if (animalId === 'pig') {
    const pigBodyTex = makeNoiseTex([242, 162, 168], 14, [
      [3, 4, 4, 3, '#e89098'],
      [10, 8, 5, 4, '#eba0a8'],
    ]);
    const bodyMat = makeTexturedFaceMat(pigBodyTex, 0.76);
    const pinkMat = new THREE.MeshStandardMaterial({ color: '#f2a2a8', roughness: 0.76 });

    const pigFaceTex = makePixelCanvasTex(8, 8, (ctx) => {
      ctx.fillStyle = '#f2a2a8';
      ctx.fillRect(0, 0, 8, 8);
      // Iconic Minecraft side-set eyes!
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 3, 2, 1);
      ctx.fillRect(6, 3, 2, 1);
      ctx.fillStyle = '#181412';
      ctx.fillRect(0, 3, 1, 1);
      ctx.fillRect(7, 3, 1, 1);
      // Subtle blush
      ctx.fillStyle = '#e08690';
      ctx.fillRect(0, 4, 1, 1);
      ctx.fillRect(7, 4, 1, 1);
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.46, 0.84), bodyMat);
    body.position.set(0, 0.5, 0);
    body.castShadow = true;

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.56, 0.42);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.44), [
      pinkMat,
      pinkMat,
      pinkMat,
      pinkMat,
      makeTexturedFaceMat(pigFaceTex, 0.74),
      pinkMat,
    ]);
    head.position.set(0, 0.04, 0.16);
    head.castShadow = true;
    // Iconic 3D protruding Minecraft snout!
    const snout = makeBox(0.28, 0.18, 0.14, '#e88b96', 0.68);
    snout.position.set(0, -0.04, 0.4);
    const nostrilL = makeBox(0.06, 0.08, 0.04, '#6e343c', 0.6);
    nostrilL.position.set(-0.08, -0.04, 0.46);
    const nostrilR = nostrilL.clone();
    nostrilR.position.x = 0.08;
    // Floppy ears
    const earL = makeBox(0.14, 0.16, 0.1, '#e68c95', 0.78);
    earL.position.set(-0.2, 0.28, 0.12);
    earL.rotation.z = 0.35;
    const earR = earL.clone();
    earR.position.x = 0.2;
    earR.rotation.z = -0.35;
    headPivot.add(head, snout, nostrilL, nostrilR, earL, earR);

    // Cute curly tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.6, -0.44);
    const t1 = makeBox(0.1, 0.1, 0.1, '#e88b96', 0.75);
    const t2 = makeBox(0.08, 0.08, 0.08, '#d97582', 0.75);
    t2.position.set(0.06, 0.06, -0.06);
    tailPivot.add(t1, t2);

    // 4 articulated short legs with dark pink hooves
    const legs: THREE.Group[] = [];
    [
      [-0.19, 0.28],
      [0.19, 0.28],
      [-0.19, -0.28],
      [0.19, -0.28],
    ].forEach(([lx, lz]) => {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.32, lz);
      const leg = makeBox(0.17, 0.24, 0.17, '#f2a2a8', 0.78);
      leg.position.set(0, -0.12, 0);
      const hoof = makeBox(0.18, 0.09, 0.18, '#a6626a', 0.8);
      hoof.position.set(0, -0.27, 0);
      lp.add(leg, hoof);
      bodyPivot.add(lp);
      legs.push(lp);
    });

    bodyPivot.add(body, headPivot, tailPivot);
    g.userData = { bodyPivot, headPivot, tailPivot, legs };
    return g;
  }

  // Sheep (thick fluffy Minecraft wool fleece over darker face!)
  const woolTex = makeNoiseTex([244, 240, 232], 18, [
    [2, 2, 3, 3, '#d9d3c7'],
    [9, 7, 4, 3, '#ffffff'],
    [5, 11, 4, 3, '#dcd6ca'],
  ]);
  const woolMat = makeTexturedFaceMat(woolTex, 0.96);
  const skinFaceTex = makePixelCanvasTex(8, 8, (ctx) => {
    ctx.fillStyle = '#c9a98e';
    ctx.fillRect(0, 0, 8, 8);
    // White wool cap on top
    ctx.fillStyle = '#f2eee6';
    ctx.fillRect(0, 0, 8, 2);
    // Cute wide Minecraft eyes
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(1, 3, 2, 2);
    ctx.fillRect(5, 3, 2, 2);
    ctx.fillStyle = '#181412';
    ctx.fillRect(2, 3, 1, 2);
    ctx.fillRect(5, 3, 1, 2);
    // Cute pink nose/mouth
    ctx.fillStyle = '#b57b7e';
    ctx.fillRect(3, 6, 2, 1);
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#c9a98e', roughness: 0.85 });

  const woolOuter = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.6, 0.92), woolMat);
  woolOuter.position.set(0, 0.62, 0);
  woolOuter.castShadow = true;
  const woolTop = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.78), woolMat);
  woolTop.position.set(0, 0.94, -0.02);
  const woolBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.16), woolMat);
  woolBack.position.set(0, 0.68, -0.5);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.74, 0.44);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.42), [
    skinMat,
    skinMat,
    woolMat,
    skinMat,
    makeTexturedFaceMat(skinFaceTex, 0.82),
    woolMat,
  ]);
  head.position.set(0, 0, 0.16);
  head.castShadow = true;
  const woolCrown = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.34), woolMat);
  woolCrown.position.set(0, 0.18, 0.08);
  const earL = makeBox(0.16, 0.1, 0.08, '#ad8c72', 0.86);
  earL.position.set(-0.26, 0.04, 0.12);
  earL.rotation.z = 0.25;
  const earR = earL.clone();
  earR.position.x = 0.26;
  earR.rotation.z = -0.25;
  headPivot.add(head, woolCrown, earL, earR);

  const legs: THREE.Group[] = [];
  [
    [-0.2, 0.28],
    [0.2, 0.28],
    [-0.2, -0.28],
    [0.2, -0.28],
  ].forEach(([lx, lz]) => {
    const lp = new THREE.Group();
    lp.position.set(lx, 0.36, lz);
    const fluff = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.2), woolMat);
    fluff.position.set(0, -0.04, 0);
    const leg = makeBox(0.14, 0.22, 0.14, '#c9a98e', 0.86);
    leg.position.set(0, -0.18, 0);
    const hoof = makeBox(0.15, 0.09, 0.15, '#473c35', 0.84);
    hoof.position.set(0, -0.32, 0);
    lp.add(fluff, leg, hoof);
    bodyPivot.add(lp);
    legs.push(lp);
  });

  bodyPivot.add(woolOuter, woolTop, woolBack, headPivot);
  g.userData = { bodyPivot, headPivot, legs };
  return g;
}

export function createFarmhouseMesh(tex: VoxelTextureSet): THREE.Group {
  const g = new THREE.Group();

  const base = makeBox(4.4, 0.45, 3.4, '#8d877c', 0.9, 0.04, tex.stonePath);
  base.position.set(0, 0.225, 0);

  const walls = makeBox(4.1, 2.2, 3.1, '#d9b589', 0.85, 0.02, tex.woodPlanks);
  walls.position.set(0, 1.55, 0);

  const beamMat = new THREE.MeshStandardMaterial({ map: tex.oakBark, roughness: 0.9 });
  [
    [-2.04, 1.55, -1.54],
    [2.04, 1.55, -1.54],
    [-2.04, 1.55, 1.54],
    [2.04, 1.55, 1.54],
  ].forEach(([bx, by, bz]) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.28, 0.28), beamMat);
    beam.position.set(bx, by, bz);
    beam.castShadow = true;
    g.add(beam);
  });

  for (let i = 0; i < 4; i++) {
    const w = 4.65;
    const d = 3.7 - i * 0.82;
    const layer = makeBox(w, 0.42, d, '#b83c2f', 0.78, 0.04, tex.barnRoof);
    layer.position.set(0, 2.8 + i * 0.42, 0);
    g.add(layer);
  }

  const chimney = makeBox(0.65, 1.4, 0.65, '#7c756d', 0.92);
  chimney.position.set(1.25, 4.1, -0.5);

  const door = makeBox(0.9, 1.4, 0.14, '#593a21', 0.8);
  door.position.set(0, 1.15, 1.56);
  const knob = makeBox(0.1, 0.1, 0.1, '#f2c96b', 0.25, 0.85);
  knob.position.set(0.26, 1.12, 1.63);

  const winMat = new THREE.MeshStandardMaterial({
    color: '#ffe29c',
    emissive: '#ffb845',
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.1,
  });
  [-1.2, 1.2].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.12), winMat);
    win.position.set(wx, 1.6, 1.56);
    const frame = makeBox(0.9, 0.12, 0.16, '#593a21', 0.85);
    frame.position.set(wx, 1.2, 1.57);
    g.add(win, frame);
  });

  const step = makeBox(1.5, 0.24, 0.65, '#a89f92', 0.9);
  step.position.set(0, 0.12, 1.9);

  g.add(base, walls, chimney, door, knob, step);
  return g;
}

export function createWindmillMesh(tex: VoxelTextureSet): { group: THREE.Group; blades: THREE.Group } {
  const g = new THREE.Group();

  const base = makeBox(2.2, 1.4, 2.2, '#8c857b', 0.9, 0.04, tex.stonePath);
  base.position.set(0, 0.7, 0);

  const mid = makeBox(1.8, 2.6, 1.8, '#e8dcc8', 0.85);
  mid.position.set(0, 2.7, 0);
  const top = makeBox(1.55, 1.5, 1.55, '#dfd0b8', 0.85);
  top.position.set(0, 4.75, 0);

  const cap1 = makeBox(1.9, 0.45, 1.9, '#b83c2f', 0.76, 0.04, tex.barnRoof);
  cap1.position.set(0, 5.65, 0);
  const cap2 = makeBox(1.3, 0.45, 1.3, '#a63428', 0.76, 0.04, tex.barnRoof);
  cap2.position.set(0, 6.1, 0);
  const spire = makeBox(0.5, 0.4, 0.5, '#7c241b', 0.76);
  spire.position.set(0, 6.5, 0);

  const door = makeBox(0.75, 1.15, 0.12, '#593a21', 0.82);
  door.position.set(0, 0.6, 1.1);

  const blades = new THREE.Group();
  blades.position.set(0, 4.85, 0.9);
  const hub = makeBox(0.45, 0.45, 0.36, '#4d331d', 0.65);
  blades.add(hub);

  const sailMat = new THREE.MeshStandardMaterial({ color: '#f7efd9', roughness: 0.92 });
  const sparMat = new THREE.MeshStandardMaterial({ color: '#694426', roughness: 0.82 });
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.75, 0.12), sparMat);
    spar.position.set(0, 1.38, 0.06);
    spar.castShadow = true;
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.15, 0.06), sailMat);
    cloth.position.set(0.38, 1.55, 0.08);
    cloth.castShadow = true;
    arm.add(spar, cloth);
    blades.add(arm);
  }

  g.add(base, mid, top, cap1, cap2, spire, door, blades);
  return { group: g, blades };
}

export function createCropMesh(cropId: CropId, progress: number): THREE.Group {
  const def = CROPS[cropId];
  const g = new THREE.Group();
  const stage = progress >= 1 ? 3 : progress >= 0.66 ? 2 : progress >= 0.33 ? 1 : 0;

  if (stage === 0) {
    const sMat = new THREE.MeshStandardMaterial({ color: '#5fa843', roughness: 0.85 });
    const offsets = [
      [-0.22, -0.2],
      [0.2, -0.18],
      [-0.14, 0.22],
      [0.22, 0.16],
    ];
    for (const [ox, oz] of offsets) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.1), sMat);
      m.position.set(ox, 0.09, oz);
      g.add(m);
    }
    return g;
  }

  if (cropId === 'pumpkin') {
    const h = stage === 1 ? 0.25 : stage === 2 ? 0.4 : 0.56;
    const w = stage === 1 ? 0.34 : stage === 2 ? 0.52 : 0.68;
    const body = makeBox(w, h, w, stage === 3 ? def.color : '#6e9e42', 0.78);
    body.position.set(0, h / 2, 0);
    const stem = makeBox(0.12, 0.16, 0.12, def.accentColor, 0.88);
    stem.position.set(0, h + 0.07, 0);
    g.add(body, stem);
    return g;
  }

  if (cropId === 'frost_cabbage') {
    const s = stage === 1 ? 0.36 : stage === 2 ? 0.52 : 0.66;
    const outer = makeBox(s, s * 0.72, s, def.color, 0.68);
    outer.position.set(0, (s * 0.72) / 2, 0);
    const inner = makeBox(s * 0.68, s * 0.82, s * 0.68, def.accentColor, 0.55);
    inner.position.set(0, (s * 0.82) / 2, 0);
    g.add(outer, inner);
    return g;
  }

  if (cropId === 'sunflower') {
    const stalkH = stage === 1 ? 0.38 : stage === 2 ? 0.68 : 0.96;
    const stalk = makeBox(0.14, stalkH, 0.14, '#4e9636', 0.85);
    stalk.position.set(0, stalkH / 2, 0);
    g.add(stalk);
    if (stage >= 2) {
      const petals = makeBox(0.56, 0.56, 0.12, def.color, 0.68);
      petals.position.set(0, stalkH + 0.12, 0);
      const core = makeBox(0.28, 0.28, 0.16, def.accentColor, 0.86);
      core.position.set(0, stalkH + 0.12, 0);
      g.add(petals, core);
    }
    return g;
  }

  if (cropId === 'moonberry') {
    const h = stage === 1 ? 0.28 : stage === 2 ? 0.44 : 0.56;
    const bushMat = new THREE.MeshStandardMaterial({ color: '#395f8f', roughness: 0.88, metalness: 0 });
    const berryMat = new THREE.MeshStandardMaterial({
      color: '#5ee6ff',
      emissive: '#3ac8ff',
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.1,
    });
    const offsets = [
      [-0.22, -0.2],
      [0.22, -0.18],
      [-0.18, 0.22],
      [0.2, 0.2],
    ];
    offsets.forEach(([ox, oz]) => {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.26, h * 0.72, 0.26), bushMat);
      leaf.position.set(ox, (h * 0.72) / 2, oz);
      leaf.castShadow = true;
      g.add(leaf);
      if (stage >= 2) {
        const berry = new THREE.Mesh(
          new THREE.BoxGeometry(stage === 3 ? 0.18 : 0.12, stage === 3 ? 0.18 : 0.12, stage === 3 ? 0.18 : 0.12),
          berryMat,
        );
        berry.position.set(ox, h * 0.72 + (stage === 3 ? 0.04 : 0), oz + 0.06);
        g.add(berry);
      }
    });
    if (stage === 3) {
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), berryMat);
      crown.position.set(0, h + 0.02, 0);
      crown.rotation.y = Math.PI / 4;
      g.add(crown);
    }
    return g;
  }

  if (cropId === 'starwheat') {
    const h = stage === 1 ? 0.36 : stage === 2 ? 0.64 : 0.86;
    const stalkMat = new THREE.MeshStandardMaterial({
      color: stage === 3 ? '#dceeff' : '#6c9ec4',
      emissive: stage === 3 ? '#7cb9ff' : '#000000',
      emissiveIntensity: stage === 3 ? 0.22 : 0,
      roughness: 0.78,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: '#ffe378',
      emissive: '#ffd24d',
      emissiveIntensity: 0.55,
      roughness: 0.32,
    });
    const positions = [
      [-0.24, -0.22],
      [0.24, -0.22],
      [0, 0],
      [-0.24, 0.22],
      [0.24, 0.22],
    ];
    positions.forEach(([px, pz], idx) => {
      const sh = h * (idx === 2 ? 1.12 : 0.94);
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.13, sh, 0.13), stalkMat);
      stalk.position.set(px, sh / 2, pz);
      stalk.castShadow = true;
      g.add(stalk);
      if (stage === 3) {
        const starTip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), tipMat);
        starTip.position.set(px, sh + 0.07, pz);
        starTip.rotation.y = Math.PI / 4;
        g.add(starTip);
      }
    });
    return g;
  }

  if (cropId === 'nebula_flower') {
    const stalkH = stage === 1 ? 0.34 : stage === 2 ? 0.62 : 0.84;
    const stem = makeBox(0.13, stalkH, 0.13, '#4e4896', 0.82);
    stem.position.set(0, stalkH / 2, 0);
    g.add(stem);
    const petalMat = new THREE.MeshStandardMaterial({
      color: '#c46bff',
      emissive: '#a045ff',
      emissiveIntensity: stage === 3 ? 0.42 : 0.18,
      roughness: 0.45,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#ff9ce6',
      emissive: '#ff69d4',
      emissiveIntensity: 0.6,
      roughness: 0.28,
    });
    if (stage >= 2) {
      const span = stage === 3 ? 0.56 : 0.38;
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(span, 0.14, span * 0.44), petalMat);
      p1.position.set(0, stalkH + 0.06, 0);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(span * 0.44, 0.14, span), petalMat);
      p2.position.set(0, stalkH + 0.06, 0);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), coreMat);
      core.position.set(0, stalkH + 0.12, 0);
      core.rotation.y = Math.PI / 4;
      g.add(p1, p2, core);
    }
    return g;
  }

  if (cropId === 'crystal_melon') {
    const s = stage === 1 ? 0.34 : stage === 2 ? 0.52 : 0.66;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: stage === 3 ? '#48f0d4' : '#3ea396',
      emissive: stage === 3 ? '#2fd1be' : '#1b5e58',
      emissiveIntensity: stage === 3 ? 0.42 : 0.15,
      roughness: 0.28,
      metalness: 0.14,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.82, s), bodyMat);
    body.position.set(0, (s * 0.82) / 2, 0);
    body.castShadow = true;
    g.add(body);
    if (stage >= 2) {
      const finMat = new THREE.MeshStandardMaterial({
        color: '#b3fff2',
        emissive: '#6efce4',
        emissiveIntensity: 0.5,
        roughness: 0.22,
      });
      const finL = new THREE.Mesh(new THREE.BoxGeometry(0.14, s * 0.62, 0.22), finMat);
      finL.position.set(-s * 0.52, s * 0.42, 0);
      finL.rotation.z = 0.25;
      const finR = finL.clone();
      finR.position.x = s * 0.52;
      finR.rotation.z = -0.25;
      g.add(finL, finR);
    }
    const stem = makeBox(0.12, 0.16, 0.12, '#c8fff5', 0.5);
    stem.position.set(0, s * 0.82 + 0.08, 0);
    g.add(stem);
    return g;
  }

  if (cropId === 'wheat' || cropId === 'corn') {
    const h = stage === 1 ? 0.32 : stage === 2 ? 0.58 : cropId === 'corn' ? 0.92 : 0.72;
    const color = stage === 3 ? def.color : '#6fb045';
    const positions = [
      [-0.24, -0.22],
      [0.24, -0.22],
      [0, 0],
      [-0.24, 0.22],
      [0.24, 0.22],
    ];
    positions.forEach(([px, pz], idx) => {
      const stalk = makeBox(0.14, h * (idx === 2 ? 1.08 : 0.92), 0.14, color, 0.82);
      stalk.position.set(px, (h * (idx === 2 ? 1.08 : 0.92)) / 2, pz);
      g.add(stalk);
    });
    if (cropId === 'corn' && stage === 3) {
      const cob = makeBox(0.2, 0.3, 0.2, '#ffcf38', 0.6);
      cob.position.set(0.1, 0.58, 0.08);
      g.add(cob);
    }
    return g;
  }

  const h = stage === 1 ? 0.26 : stage === 2 ? 0.44 : 0.58;
  const bushColor = cropId === 'carrot' ? '#4d9c38' : '#3f8c35';
  const offsets = [
    [-0.22, -0.18],
    [0.22, -0.16],
    [-0.16, 0.2],
    [0.2, 0.2],
  ];
  offsets.forEach(([ox, oz]) => {
    const leaf = makeBox(0.26, h * 0.75, 0.26, bushColor, 0.84);
    leaf.position.set(ox, (h * 0.75) / 2, oz);
    g.add(leaf);
    if (stage === 3) {
      const fruit = makeBox(0.18, 0.18, 0.18, def.color, 0.55);
      fruit.position.set(ox, cropId === 'carrot' ? 0.14 : h * 0.68, oz + 0.08);
      g.add(fruit);
    }
  });
  return g;
}

export function createFruitTreeMesh(treeId: TreeId, progress: number, tex: VoxelTextureSet): THREE.Group {
  const def = TREES[treeId];
  const g = new THREE.Group();
  const ripe = progress >= 1;

  // Textured bark trunk with root flare & tiny side stub branch
  const barkMat = new THREE.MeshStandardMaterial({
    color: treeId === 'moon_blossom' ? '#9cb2d4' : treeId === 'cherry' ? '#9e7f76' : '#c9b49f',
    map: tex.oakBark,
    roughness: 0.96,
    metalness: 0,
    envMapIntensity: 0.06,
  });
  const rootFlare = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.24, 0.5), barkMat);
  rootFlare.position.set(0, 0.12, 0);
  rootFlare.castShadow = true;
  rootFlare.receiveShadow = true;
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.48, 0.36), barkMat);
  trunk.position.set(0, 0.74, 0);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  const stub = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.2), barkMat);
  stub.position.set(0.24, 1.05, 0.04);
  stub.rotation.z = 0.28;
  stub.castShadow = true;

  // Multi-cluster pixel-textured Minecraft leaf canopy (zero plastic sheen!)
  const isMoonTree = treeId === 'moon_blossom';
  const leafTex = isMoonTree ? tex.leavesMoon : treeId === 'cherry' ? tex.leavesCherry : tex.leavesOak;
  const baseTint = isMoonTree ? '#bce8ff' : treeId === 'cherry' ? '#ffdbe6' : treeId === 'orange' ? '#dbe8b5' : '#e8f5d5';
  const shadeTint = isMoonTree ? '#85b2de' : treeId === 'cherry' ? '#d9a0b3' : treeId === 'orange' ? '#a6bd7a' : '#a8c98a';
  const crownTint = isMoonTree ? '#e8f8ff' : treeId === 'cherry' ? '#fff0f5' : treeId === 'orange' ? '#f2f7c8' : '#f4ffd6';

  const makeLeafMat = (tint: string) =>
    new THREE.MeshStandardMaterial({
      color: tint,
      map: leafTex,
      emissive: isMoonTree ? '#5eb8ff' : '#000000',
      emissiveIntensity: isMoonTree ? 0.16 : 0,
      roughness: 0.97,
      metalness: 0,
      envMapIntensity: 0.05,
    });
  const shadeMat = makeLeafMat(shadeTint);
  const midMat = makeLeafMat(baseTint);
  const crownMat = makeLeafMat(crownTint);

  const canopy = new THREE.Group();
  canopy.position.set(0, 1.62, 0);

  const addCluster = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    canopy.add(m);
  };

  // Underside shaded skirt + main lush body + asymmetric side lobes + sunlit crown
  addCluster(1.52, 0.44, 1.48, 0, -0.06, 0, shadeMat);
  addCluster(1.66, 0.52, 1.38, -0.06, 0.28, 0.04, midMat);
  addCluster(1.26, 0.48, 1.6, 0.08, 0.3, -0.06, midMat);
  addCluster(0.76, 0.42, 0.72, -0.58, 0.14, 0.42, shadeMat);
  addCluster(0.72, 0.38, 0.68, 0.56, 0.18, -0.38, midMat);
  addCluster(1.06, 0.44, 1.02, -0.04, 0.68, 0.02, crownMat);
  addCluster(0.62, 0.28, 0.58, 0.16, 0.92, -0.08, crownMat);

  if (ripe) {
    const fMat = new THREE.MeshStandardMaterial({
      color: def.fruitColor,
      emissive: def.fruitColor,
      emissiveIntensity: isMoonTree ? 0.52 : 0.14,
      roughness: isMoonTree ? 0.36 : 0.62,
      metalness: 0,
      envMapIntensity: 0.14,
    });
    const stemMat = new THREE.MeshStandardMaterial({ color: '#4a321c', roughness: 0.95 });
    const fGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    const sGeo = new THREE.BoxGeometry(0.05, 0.08, 0.05);
    const pts = [
      [-0.66, -0.2, 0.4],
      [0.64, -0.14, 0.32],
      [0.24, -0.22, -0.68],
      [-0.4, -0.04, -0.64],
      [0.08, 0.42, 0.72],
      [-0.58, 0.36, -0.18],
    ];
    pts.forEach(([fx, fy, fz]) => {
      const f = new THREE.Mesh(fGeo, fMat);
      f.position.set(fx, fy, fz);
      f.castShadow = true;
      const s = new THREE.Mesh(sGeo, stemMat);
      s.position.set(fx, fy + 0.13, fz);
      canopy.add(f, s);
    });
  }

  g.add(rootFlare, trunk, stub, canopy);
  g.userData = { canopy };
  return g;
}

export function createStructureMesh(structureId: Exclude<StructureId, 'path'>, tex: VoxelTextureSet): THREE.Group {
  const g = new THREE.Group();

  if (structureId === 'sprinkler') {
    const base = makeBox(0.56, 0.22, 0.56, '#6e7378', 0.5, 0.6);
    base.position.set(0, 0.11, 0);
    const pole = makeBox(0.2, 0.48, 0.2, '#b0b8bf', 0.32, 0.8);
    pole.position.set(0, 0.42, 0);
    const nozzle = makeBox(0.58, 0.12, 0.12, '#3ea4db', 0.3, 0.5);
    nozzle.position.set(0, 0.68, 0);
    const cap = makeBox(0.16, 0.14, 0.16, '#76d0ff', 0.22, 0.4);
    cap.position.set(0, 0.78, 0);
    g.add(base, pole, nozzle, cap);
    g.userData = { nozzle };
    return g;
  }

  if (structureId === 'fence') {
    const postL = makeBox(0.16, 0.78, 0.16, '#875f39', 0.88, 0.02, tex.oakBark);
    postL.position.set(-0.34, 0.39, 0);
    const postR = makeBox(0.16, 0.78, 0.16, '#875f39', 0.88, 0.02, tex.oakBark);
    postR.position.set(0.34, 0.39, 0);
    const rail1 = makeBox(0.96, 0.12, 0.1, '#a67a4e', 0.85);
    rail1.position.set(0, 0.56, 0);
    const rail2 = makeBox(0.96, 0.12, 0.1, '#a67a4e', 0.85);
    rail2.position.set(0, 0.28, 0);
    g.add(postL, postR, rail1, rail2);
    return g;
  }

  if (structureId === 'lantern') {
    const post = makeBox(0.14, 1.15, 0.14, '#593d25', 0.86);
    post.position.set(0, 0.575, 0);
    const arm = makeBox(0.36, 0.1, 0.12, '#47301c', 0.86);
    arm.position.set(0.12, 1.12, 0);
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#ffe59c',
      emissive: '#ffad33',
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.24), lampMat);
    bulb.position.set(0.24, 0.94, 0);
    const cap = makeBox(0.32, 0.08, 0.32, '#2d2d30', 0.45, 0.6);
    cap.position.set(0.24, 1.12, 0);
    g.add(post, arm, bulb, cap);
    return g;
  }

  const counter = makeBox(0.94, 0.56, 0.82, '#8c6239', 0.84, 0.02, tex.woodPlanks);
  counter.position.set(0, 0.28, 0);
  const pL = makeBox(0.1, 0.95, 0.1, '#5c3c20', 0.88);
  pL.position.set(-0.4, 0.95, -0.32);
  const pR = pL.clone();
  pR.position.x = 0.4;
  const awning = makeBox(1.04, 0.22, 0.96, '#c94538', 0.72);
  awning.position.set(0, 1.44, 0);
  const crate = makeBox(0.32, 0.22, 0.32, '#f2c94c', 0.68);
  crate.position.set(-0.2, 0.66, 0.05);
  const crate2 = makeBox(0.28, 0.22, 0.28, '#e04f3e', 0.62);
  crate2.position.set(0.22, 0.66, -0.05);
  g.add(counter, pL, pR, awning, crate, crate2);
  return g;
}

export function createDecorTreeMesh(variant: 'oak' | 'pine' | 'cherry', tex: VoxelTextureSet, tintHex?: string): THREE.Group {
  const g = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({
    color: variant === 'cherry' ? '#9e7f76' : '#c7b099',
    map: tex.oakBark,
    roughness: 0.96,
    metalness: 0,
    envMapIntensity: 0.06,
  });

  if (variant === 'pine') {
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.55, 0.42), barkMat);
    trunk.position.set(0, 0.775, 0);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    const pineMatDark = new THREE.MeshStandardMaterial({
      color: tintHex ?? '#b5cfb9',
      map: tex.leavesPine,
      roughness: 0.98,
      metalness: 0,
      envMapIntensity: 0.05,
    });
    const pineMatLight = new THREE.MeshStandardMaterial({
      color: tintHex ?? '#e0f2e0',
      map: tex.leavesPine,
      roughness: 0.97,
      metalness: 0,
      envMapIntensity: 0.05,
    });
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 1.85), pineMatDark);
    l1.position.set(0, 1.48, 0);
    l1.castShadow = true;
    l1.receiveShadow = true;
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.7, 1.42), pineMatDark);
    l2.position.set(0, 2.1, 0);
    l2.castShadow = true;
    l2.receiveShadow = true;
    const l3 = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.64, 0.96), pineMatLight);
    l3.position.set(0, 2.7, 0);
    l3.castShadow = true;
    const l4 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.48), pineMatLight);
    l4.position.set(0, 3.18, 0);
    l4.castShadow = true;
    g.add(trunk, l1, l2, l3, l4);
    return g;
  }

  const root = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.56), barkMat);
  root.position.set(0, 0.14, 0);
  root.castShadow = true;
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.85, 0.42), barkMat);
  trunk.position.set(0, 0.925, 0);
  trunk.castShadow = true;
  trunk.receiveShadow = true;

  const leafTex = variant === 'cherry' ? tex.leavesCherry : tex.leavesOak;
  const lowMat = new THREE.MeshStandardMaterial({
    color: variant === 'cherry' ? '#dfa8ba' : tintHex ?? '#b0cc91',
    map: leafTex,
    roughness: 0.97,
    metalness: 0,
    envMapIntensity: 0.05,
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: variant === 'cherry' ? '#ffe8f0' : tintHex ?? '#ebf7d2',
    map: leafTex,
    roughness: 0.97,
    metalness: 0,
    envMapIntensity: 0.05,
  });

  const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.64, 1.72), lowMat);
  c1.position.set(0, 1.9, 0);
  c1.castShadow = true;
  c1.receiveShadow = true;
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.62, 1.96), lowMat);
  c2.position.set(0.08, 2.02, -0.04);
  c2.castShadow = true;
  const c3 = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.56, 1.24), topMat);
  c3.position.set(-0.04, 2.54, 0.02);
  c3.castShadow = true;
  const c4 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.34, 0.66), topMat);
  c4.position.set(0.14, 2.9, -0.06);
  c4.castShadow = true;
  g.add(root, trunk, c1, c2, c3, c4);
  return g;
}

/**
 * Cute blocky Minecraft-style voxel fish for swimming strictly inside a single 1×1 pond tile.
 */
export function createVoxelFishMesh(
  colorHex: string,
  variant: 'regular' | 'moon_koi' | 'star_jelly' | 'nebula_ray' = 'regular',
): THREE.Group {
  const g = new THREE.Group();

  if (variant === 'star_jelly') {
    const bellMat = new THREE.MeshStandardMaterial({
      color: '#c694ff',
      emissive: '#a05eff',
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.88,
      roughness: 0.25,
    });
    const bell = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), bellMat);
    bell.position.set(0, 0.05, 0);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), bellMat);
    rim.position.set(0, -0.02, 0);
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.11, 0.11),
      new THREE.MeshBasicMaterial({ color: '#e6f7ff' }),
    );
    core.position.set(0, 0.06, 0);
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.03, -0.08);
    const tMat = new THREE.MeshBasicMaterial({ color: '#9eeaff' });
    [-0.07, 0, 0.07].forEach((tx, idx) => {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 0.18 + (idx === 1 ? 0.06 : 0)), tMat);
      t.position.set(tx, -0.01, -0.09);
      tailPivot.add(t);
    });
    g.add(bell, rim, core, tailPivot);
    g.userData = { tailPivot, isLunar: true };
    return g;
  }

  if (variant === 'nebula_ray') {
    const rayMat = new THREE.MeshStandardMaterial({
      color: '#342c6b',
      emissive: '#2bd4cc',
      emissiveIntensity: 0.3,
      roughness: 0.35,
    });
    const dotMat = new THREE.MeshBasicMaterial({ color: '#ff8ce3' });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.28), rayMat);
    const wings = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.2), rayMat);
    wings.position.set(0, -0.01, 0.02);
    const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), dotMat);
    d1.position.set(-0.14, 0.015, 0.03);
    const d2 = d1.clone();
    d2.position.x = 0.14;
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#9eeeff' });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.035), eyeMat);
    eyeL.position.set(-0.07, 0.03, 0.11);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.07;
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -0.14);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.22), new THREE.MeshBasicMaterial({ color: '#5ef2e6' }));
    tail.position.set(0, 0, -0.11);
    tailPivot.add(tail);
    g.add(body, wings, d1, d2, eyeL, eyeR, tailPivot);
    g.userData = { tailPivot, isLunar: true };
    return g;
  }

  const isKoi = variant === 'moon_koi';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isKoi ? '#9be0ff' : colorHex,
    emissive: isKoi ? '#4fc3ff' : '#000000',
    emissiveIntensity: isKoi ? 0.35 : 0,
    roughness: 0.36,
    metalness: 0.08,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.34), bodyMat);
  const stripe = makeBox(0.195, 0.11, 0.07, isKoi ? '#ffe87a' : '#fff7e0', 0.4, 0.05);
  stripe.position.set(0, 0.01, 0.04);
  stripe.castShadow = false;
  const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.2), bodyMat);
  dorsal.position.set(0, 0.1, -0.02);

  const eyeMat = new THREE.MeshBasicMaterial({ color: isKoi ? '#1a2740' : '#141720' });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), eyeMat);
  eyeL.position.set(-0.085, 0.02, 0.11);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.085;

  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.09), bodyMat);
  finL.position.set(-0.12, -0.01, 0.02);
  finL.rotation.z = 0.35;
  const finR = finL.clone();
  finR.position.x = 0.12;
  finR.rotation.z = -0.35;

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, -0.17);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.15), bodyMat);
  tail.position.set(0, 0, -0.075);
  tailPivot.add(tail);

  g.add(body, stripe, dorsal, eyeL, eyeR, finL, finR, tailPivot);
  g.userData = { tailPivot, isLunar: isKoi };
  return g;
}

/**
 * Visible 1×1 cozy straw/wooden-rim pen pad marking an animal's dedicated tile block.
 */
export function createAnimalTilePadMesh(): THREE.Group {
  const g = new THREE.Group();
  const straw = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.035, 0.86),
    new THREE.MeshStandardMaterial({ color: '#d4b362', roughness: 0.96, metalness: 0, envMapIntensity: 0.05 }),
  );
  straw.position.y = 0.018;
  straw.receiveShadow = true;

  const rimMat = new THREE.MeshStandardMaterial({ color: '#8a623a', roughness: 0.92, metalness: 0, envMapIntensity: 0.06 });
  const rimN = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.06), rimMat);
  rimN.position.set(0, 0.04, -0.45);
  const rimS = rimN.clone();
  rimS.position.z = 0.45;
  const rimW = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.86), rimMat);
  rimW.position.set(-0.45, 0.04, 0);
  const rimE = rimW.clone();
  rimE.position.x = 0.45;

  const cornerMat = new THREE.MeshStandardMaterial({ color: '#5c4128', roughness: 0.9 });
  [
    [-0.45, -0.45],
    [0.45, -0.45],
    [-0.45, 0.45],
    [0.45, 0.45],
  ].forEach(([cx, cz]) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.17, 0.09), cornerMat);
    post.position.set(cx, 0.085, cz);
    g.add(post);
  });

  g.add(straw, rimN, rimS, rimW, rimE);
  return g;
}

/**
 * Glowing alien lunar crystal cluster perched on a dark basalt boulder.
 */
export function createLunarCrystalMesh(tintHex = '#66e0ff'): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: '#4d5466', roughness: 0.95, metalness: 0.04, envMapIntensity: 0.08 });
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.46, 1.05), rockMat);
  base1.position.set(0, 0.23, 0);
  base1.receiveShadow = true;
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.36, 0.72), rockMat);
  base2.position.set(0.32, 0.18, -0.25);

  const crystalMat = new THREE.MeshStandardMaterial({
    color: tintHex,
    emissive: tintHex,
    emissiveIntensity: 0.48,
    roughness: 0.26,
    metalness: 0.18,
  });
  const tall = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.65, 0.34), crystalMat);
  tall.position.set(-0.08, 1.05, 0.04);
  tall.rotation.set(0.08, 0.4, 0.16);
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.15, 0.28), crystalMat);
  mid.position.set(0.28, 0.76, 0.16);
  mid.rotation.set(-0.12, 0.2, -0.28);
  const small = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 0.24), crystalMat);
  small.position.set(-0.28, 0.56, -0.24);
  small.rotation.set(-0.2, 0.8, 0.22);

  g.add(base1, base2, tall, mid, small);
  return g;
}

/**
 * Blocky lunar radar/communications dish for outpost atmosphere around the farm.
 */
export function createLunarDishMesh(): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#c8d1e0', roughness: 0.45, metalness: 0.52 });
  const dark = new THREE.MeshStandardMaterial({ color: '#4c5468', roughness: 0.6, metalness: 0.45 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#6ee7ff' });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 1.5), dark);
  pad.position.set(0, 0.15, 0);
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.75, 0.32), metal);
  mast.position.set(0, 1.1, 0);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 2.05, 0.1);
  dishPivot.rotation.set(-0.55, 0.25, 0);
  const dishBack = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.55, 0.2), dark);
  const dishInner = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.25, 0.16), metal);
  dishInner.position.set(0, 0, 0.14);
  const tipPole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.82), metal);
  tipPole.position.set(0, 0, 0.54);
  const tipLight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), beaconMat);
  tipLight.position.set(0, 0, 0.96);
  dishPivot.add(dishBack, dishInner, tipPole, tipLight);

  g.add(pad, mast, dishPivot);
  return g;
}

/**
 * Cute blocky lunar outpost flag planted near the crater ridge.
 */
export function createLunarFlagMesh(): THREE.Group {
  const g = new THREE.Group();
  const base = makeBox(0.55, 0.2, 0.55, '#596173', 0.9);
  base.position.set(0, 0.1, 0);
  const pole = makeBox(0.1, 2.6, 0.1, '#d9e2f0', 0.35, 0.7);
  pole.position.set(0, 1.4, 0);
  const crossbar = makeBox(1.15, 0.08, 0.08, '#d9e2f0', 0.35, 0.7);
  crossbar.position.set(0.58, 2.52, 0);
  const flag = makeBox(1.05, 0.65, 0.06, '#e59a1a', 0.72);
  flag.position.set(0.58, 2.18, 0);
  const stripe = makeBox(0.32, 0.32, 0.08, '#fff7dc', 0.7);
  stripe.position.set(0.58, 2.18, 0);
  g.add(base, pole, crossbar, flag, stripe);
  return g;
}

