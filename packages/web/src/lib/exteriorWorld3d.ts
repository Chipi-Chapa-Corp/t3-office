import * as THREE from "three";
import {
  type InstanceTransform,
  buildInstancedGLB,
  cloneModel,
  disposeObjectSafe,
  getPbrTextureSet,
  tintNamedMaterial,
} from "./modelLoader.ts";

export interface BuiltExteriorWorld {
  readonly root: THREE.Group;
  updateCars(dt: number, listenerX: number, listenerZ: number): number;
  setWeather(night: number, rain: number, cloudCover: number, timeSec: number): void;
  setNightFactor(night: number): void;
  dispose(): void;
}

let cachedLampPoolTexture: THREE.CanvasTexture | null = null;
let cachedCloudShadowTexture: THREE.CanvasTexture | null = null;
let cachedConeLightTexture: THREE.CanvasTexture | null = null;

function getConeLightTexture(): THREE.CanvasTexture {
  if (cachedConeLightTexture) return cachedConeLightTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "rgba(255, 222, 158, 0.55)");
  grad.addColorStop(0.45, "rgba(255, 198, 112, 0.18)");
  grad.addColorStop(1, "rgba(255, 180, 80, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedConeLightTexture = tex;
  return tex;
}

function getLampPoolTexture(): THREE.CanvasTexture {
  if (cachedLampPoolTexture) return cachedLampPoolTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, "rgba(255, 224, 152, 0.94)");
  grad.addColorStop(0.45, "rgba(255, 198, 108, 0.38)");
  grad.addColorStop(1, "rgba(255, 180, 80, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedLampPoolTexture = tex;
  return tex;
}

function getCloudShadowTexture(): THREE.CanvasTexture {
  if (cachedCloudShadowTexture) return cachedCloudShadowTexture;
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);

  const blobs: Array<[number, number, number, number]> = [
    [95, 110, 120, 0.34],
    [155, 130, 95, 0.28],
    [350, 90, 130, 0.32],
    [410, 145, 95, 0.26],
    [220, 310, 145, 0.36],
    [295, 345, 105, 0.28],
    [60, 410, 115, 0.30],
    [455, 420, 110, 0.28],
    [160, 460, 95, 0.24],
  ];
  for (const [bx, by, br, alpha] of blobs) {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const cx = bx + ox;
        const cy = by + oy;
        if (cx + br < 0 || cx - br > size || cy + br < 0 || cy - br > size) continue;
        const g = ctx.createRadialGradient(cx, cy, br * 0.12, cx, cy, br);
        g.addColorStop(0, `rgba(110, 124, 150, ${alpha})`);
        g.addColorStop(0.55, `rgba(150, 165, 188, ${alpha * 0.55})`);
        g.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, br, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 3.2);
  cachedCloudShadowTexture = tex;
  return tex;
}

interface DrivingCar {
  readonly group: THREE.Group;
  readonly wheels: THREE.Object3D[];
  readonly laneOffset: number;
  readonly direction: 1 | -1;
  readonly speed: number;
  progress: number;
}

function sampleLoopPoint(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  tNormalized: number,
  outPos: THREE.Vector3,
): void {
  const t = ((tNormalized % 1) + 1) % 1;
  const w = maxX - minX;
  const h = maxZ - minZ;
  const perim = 2 * (w + h);
  let d = t * perim;

  if (d < w) {
    outPos.set(minX + d, 0, minZ);
  } else if (d < w + h) {
    d -= w;
    outPos.set(maxX, 0, minZ + d);
  } else if (d < 2 * w + h) {
    d -= w + h;
    outPos.set(maxX - d, 0, maxZ);
  } else {
    d -= 2 * w + h;
    outPos.set(minX, 0, maxZ - d);
  }
}

function createRoadRing(
  cx: number,
  cz: number,
  innerHalfW: number,
  innerHalfD: number,
  bandWidth: number,
  y: number,
  mat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const outerW = (innerHalfW + bandWidth) * 2;
  const innerD = innerHalfD * 2;

  const north = new THREE.Mesh(new THREE.PlaneGeometry(outerW, bandWidth), mat);
  north.rotation.x = -Math.PI / 2;
  north.position.set(cx, y, cz - innerHalfD - bandWidth / 2);
  north.receiveShadow = true;

  const south = new THREE.Mesh(new THREE.PlaneGeometry(outerW, bandWidth), mat);
  south.rotation.x = -Math.PI / 2;
  south.position.set(cx, y, cz + innerHalfD + bandWidth / 2);
  south.receiveShadow = true;

  const west = new THREE.Mesh(new THREE.PlaneGeometry(bandWidth, innerD), mat);
  west.rotation.x = -Math.PI / 2;
  west.position.set(cx - innerHalfW - bandWidth / 2, y, cz);
  west.receiveShadow = true;

  const east = new THREE.Mesh(new THREE.PlaneGeometry(bandWidth, innerD), mat);
  east.rotation.x = -Math.PI / 2;
  east.position.set(cx + innerHalfW + bandWidth / 2, y, cz);
  east.receiveShadow = true;

  g.add(north, south, west, east);
  return g;
}

function createFallbackTree(isPine: boolean): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 1.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c3d2e, roughness: 0.88 }),
  );
  trunk.position.y = 0.8;
  trunk.castShadow = true;
  g.add(trunk);
  const foliage = new THREE.Mesh(
    isPine ? new THREE.ConeGeometry(1.2, 3.2, 8) : new THREE.DodecahedronGeometry(1.4, 1),
    new THREE.MeshStandardMaterial({ color: isPine ? 0x245643 : 0x3b7a45, roughness: 0.78 }),
  );
  foliage.position.y = isPine ? 2.8 : 2.6;
  foliage.castShadow = true;
  g.add(foliage);
  return g;
}

function createFallbackCar(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 0.75, 2.5),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.4 }),
  );
  body.position.y = 0.52;
  body.castShadow = true;
  g.add(body);
  return g;
}

function buildParkPergola(
  x: number,
  groundY: number,
  z: number,
): {
  readonly group: THREE.Group;
  readonly bulbMat: THREE.MeshStandardMaterial;
  readonly light: THREE.PointLight;
} {
  const group = new THREE.Group();
  group.position.set(x, groundY, z);

  const deckMat = new THREE.MeshStandardMaterial({ color: 0x6f5843, roughness: 0.76 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x4e3626, roughness: 0.62 });
  const stoneTrimMat = new THREE.MeshStandardMaterial({ color: 0x5e626d, roughness: 0.84 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 3.2), stoneTrimMat);
  base.position.y = 0.08;
  base.receiveShadow = true;
  base.castShadow = true;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.08, 2.9), deckMat);
  deck.position.y = 0.2;
  deck.receiveShadow = true;
  group.add(base, deck);

  for (const px of [-1.85, 1.85]) {
    for (const pz of [-1.25, 1.25]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.16), timberMat);
      post.position.set(px, 1.55, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);
    }
  }

  for (const pz of [-1.25, 1.25]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.16, 0.18), timberMat);
    beam.position.set(0, 2.92, pz);
    beam.castShadow = true;
    group.add(beam);
  }
  for (let i = -4; i <= 4; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 3.1), timberMat);
    slat.position.set(i * 0.45, 3.04, 0);
    slat.castShadow = true;
    group.add(slat);
  }

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffb84d,
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });
  const bulbGeo = new THREE.SphereGeometry(0.065, 8, 8);
  for (let i = 0; i < 9; i += 1) {
    const u = i / 8 - 0.5;
    const bx = u * 3.5;
    const sag = Math.cos(u * Math.PI) * 0.22;
    const b1 = new THREE.Mesh(bulbGeo, bulbMat);
    b1.position.set(bx, 2.76 - sag, -1.12);
    const b2 = new THREE.Mesh(bulbGeo, bulbMat);
    b2.position.set(bx, 2.76 - sag, 1.12);
    group.add(b1, b2);
  }

  const light = new THREE.PointLight(0xffb95c, 0, 14, 1.45);
  light.position.set(0, 2.45, 0);
  group.add(light);

  return { group, bulbMat, light };
}

function buildFlowerBed(x: number, groundY: number, z: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, groundY, z);

  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.26, 0.95),
    new THREE.MeshStandardMaterial({ color: 0x5c606a, roughness: 0.85 }),
  );
  rim.position.y = 0.13;
  rim.castShadow = true;
  rim.receiveShadow = true;
  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(2.08, 0.22, 0.74),
    new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.96 }),
  );
  soil.position.y = 0.16;
  g.add(rim, soil);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6b43, roughness: 0.78 });
  const blossomColors = [0xfef3c7, 0xfbcfe8, 0xddd6fe, 0xfed7aa];
  const bloomMat = new THREE.MeshStandardMaterial({
    color: blossomColors[seed % blossomColors.length]!,
    roughness: 0.6,
  });

  for (let i = 0; i < 5; i += 1) {
    const ox = -0.78 + i * 0.39;
    const oz = ((i + seed) % 2 === 0 ? 1 : -1) * 0.12;
    const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), leafMat);
    mound.scale.set(1.1, 0.75, 1.0);
    mound.position.set(ox, 0.34, oz);
    mound.castShadow = true;
    g.add(mound);
    for (let f = 0; f < 2; f += 1) {
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), bloomMat);
      bloom.position.set(
        ox + (f === 0 ? -0.09 : 0.08),
        0.48 + (f % 2) * 0.04,
        oz + (f === 0 ? 0.07 : -0.07),
      );
      g.add(bloom);
    }
  }
  return g;
}

export function buildExteriorWorld(
  totalW: number,
  totalD: number,
  anisotropy: number,
  centerX = totalW / 2,
  centerZ = totalD / 2,
): BuiltExteriorWorld {
  const root = new THREE.Group();
  const cx = centerX;
  const cz = centerZ;
  const groundY = -0.36;

  const grassPbr = getPbrTextureSet("park_grass", anisotropy, false);
  const lawnW = totalW + 210;
  const lawnD = totalD + 210;
  const lawnGeo = new THREE.PlaneGeometry(lawnW, lawnD);
  const uv = lawnGeo.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i += 1) {
      uv.setXY(i, uv.getX(i) * (lawnW / 9), uv.getY(i) * (lawnD / 9));
    }
    uv.needsUpdate = true;
  }
  const lawnMat = new THREE.MeshStandardMaterial({
    map: grassPbr.map,
    normalMap: grassPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.92,
  });
  const lawn = new THREE.Mesh(lawnGeo, lawnMat);
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(cx, groundY, cz);
  lawn.receiveShadow = true;
  root.add(lawn);

  const roadMargin = 7.4;
  const roadW = 5.6;
  const roadInnerHalfW = totalW / 2 + roadMargin;
  const roadInnerHalfD = totalD / 2 + roadMargin;
  const roadOuterHalfW = roadInnerHalfW + roadW;
  const roadOuterHalfD = roadInnerHalfD + roadW;

  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x5d616b, roughness: 0.84, metalness: 0.05 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x1e2028, roughness: 0.86, metalness: 0.08 });
  const stripeMat = new THREE.MeshBasicMaterial({
    color: 0xe4e4e7,
    transparent: true,
    opacity: 0.64,
  });

  root.add(createRoadRing(cx, cz, roadInnerHalfW - 1.5, roadInnerHalfD - 1.5, 1.5, groundY + 0.03, sidewalkMat));
  root.add(createRoadRing(cx, cz, roadInnerHalfW, roadInnerHalfD, roadW, groundY + 0.04, asphaltMat));
  root.add(createRoadRing(cx, cz, roadOuterHalfW, roadOuterHalfD, 1.5, groundY + 0.03, sidewalkMat));

  const centerHalfW = roadInnerHalfW + roadW / 2;
  const centerHalfD = roadInnerHalfD + roadW / 2;
  const dashPositions: Array<[number, number, number]> = [];
  for (let x = cx - centerHalfW + 1.6; x < cx + centerHalfW - 1.6; x += 2.8) {
    dashPositions.push([x, cz - centerHalfD, 0]);
    dashPositions.push([x, cz + centerHalfD, 0]);
  }
  for (let z = cz - centerHalfD + 1.6; z < cz + centerHalfD - 1.6; z += 2.8) {
    dashPositions.push([cx - centerHalfW, z, Math.PI / 2]);
    dashPositions.push([cx + centerHalfW, z, Math.PI / 2]);
  }
  const dashGeo = new THREE.PlaneGeometry(1.25, 0.14);
  dashGeo.rotateX(-Math.PI / 2);
  const dashInst = new THREE.InstancedMesh(dashGeo, stripeMat, dashPositions.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dashPositions.length; i += 1) {
    const [dx, dz, rot] = dashPositions[i]!;
    dummy.position.set(dx, groundY + 0.06, dz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(i, dummy.matrix);
  }
  dashInst.instanceMatrix.needsUpdate = true;
  root.add(dashInst);

  const zebraGeo = new THREE.PlaneGeometry(0.48, 3.6);
  zebraGeo.rotateX(-Math.PI / 2);
  for (let s = -2; s <= 2; s += 1) {
    const bar = new THREE.Mesh(zebraGeo, stripeMat);
    bar.position.set(cx + s * 0.92, groundY + 0.065, cz + centerHalfD);
    root.add(bar);
  }

  const pathMat = new THREE.MeshStandardMaterial({ color: 0x7c7870, roughness: 0.86, metalness: 0.04 });
  const terraceW = totalW + 6.4;
  const walkwayNorth = new THREE.Mesh(new THREE.PlaneGeometry(terraceW, 1.5), pathMat);
  walkwayNorth.rotation.x = -Math.PI / 2;
  walkwayNorth.position.set(cx, groundY + 0.025, cz - totalD / 2 - 2.4);
  walkwayNorth.receiveShadow = true;
  const walkwaySouth = new THREE.Mesh(new THREE.PlaneGeometry(terraceW, 1.5), pathMat);
  walkwaySouth.rotation.x = -Math.PI / 2;
  walkwaySouth.position.set(cx, groundY + 0.025, cz + totalD / 2 + 2.4);
  walkwaySouth.receiveShadow = true;
  root.add(walkwayNorth, walkwaySouth);

  const stepperMat = new THREE.MeshStandardMaterial({ color: 0x8e8a81, roughness: 0.84 });
  for (let i = 0; i < 6; i += 1) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.72), stepperMat);
    step.position.set(cx, groundY + 0.03, cz + totalD / 2 + 3.4 + i * 0.86);
    step.receiveShadow = true;
    root.add(step);
  }

  const pondX = cx + totalW / 2 + 3.9;
  const pondZ = cz + totalD / 2 - 4.2;
  const pondRim = new THREE.Mesh(
    new THREE.CylinderGeometry(2.85, 3.08, 0.24, 32),
    new THREE.MeshStandardMaterial({ color: 0x767a84, roughness: 0.78 }),
  );
  pondRim.position.set(pondX, groundY + 0.12, pondZ);
  pondRim.castShadow = true;
  pondRim.receiveShadow = true;
  const pondWaterMat = new THREE.MeshStandardMaterial({
    color: 0x0e7490,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.22,
    roughness: 0.08,
    metalness: 0.45,
  });
  const pondWater = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.22, 32), pondWaterMat);
  pondWater.position.set(pondX, groundY + 0.13, pondZ);
  pondWater.receiveShadow = true;

  const fountainPedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.62, 0.85, 16),
    new THREE.MeshStandardMaterial({ color: 0x8f949e, roughness: 0.72 }),
  );
  fountainPedestal.position.set(pondX, groundY + 0.52, pondZ);
  fountainPedestal.castShadow = true;
  const fountainBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.35, 0.24, 20),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.68 }),
  );
  fountainBowl.position.set(pondX, groundY + 0.96, pondZ);
  fountainBowl.castShadow = true;
  const waterSpireMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.3,
    transparent: true,
    opacity: 0.72,
    roughness: 0.1,
  });
  const waterSpire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.85, 12), waterSpireMat);
  waterSpire.position.set(pondX, groundY + 1.44, pondZ);
  const pondLight = new THREE.PointLight(0x38bdf8, 0, 11, 1.5);
  pondLight.position.set(pondX, groundY + 0.95, pondZ);
  root.add(pondRim, pondWater, fountainPedestal, fountainBowl, waterSpire, pondLight);

  const pondRipples: Array<{ readonly mesh: THREE.Mesh; readonly mat: THREE.MeshBasicMaterial; phase: number }> = [];
  for (let i = 0; i < 3; i += 1) {
    const rMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 28), rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(pondX, groundY + 0.255, pondZ);
    root.add(rMesh);
    pondRipples.push({ mesh: rMesh, mat: rMat, phase: i / 3 });
  }

  const lilyMat = new THREE.MeshStandardMaterial({ color: 0x36814b, roughness: 0.52 });
  const lotusMat = new THREE.MeshStandardMaterial({ color: 0xfce7f3, roughness: 0.48 });
  for (let i = 0; i < 5; i += 1) {
    const a = i * 1.28 + 0.4;
    const r = 1.25 + (i % 2) * 0.58;
    const lx = pondX + Math.cos(a) * r;
    const lz = pondZ + Math.sin(a) * r;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 12), lilyMat);
    pad.position.set(lx, groundY + 0.25, lz);
    root.add(pad);
    if (i % 2 === 0) {
      const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), lotusMat);
      lotus.scale.set(1, 0.65, 1);
      lotus.position.set(lx, groundY + 0.3, lz);
      root.add(lotus);
    }
  }

  const pergolaX = cx - totalW / 2 - 4.1;
  const pergolaZ = cz + totalD / 2 - 3.6;
  const pergola = buildParkPergola(pergolaX, groundY, pergolaZ);
  root.add(pergola.group);

  root.add(buildFlowerBed(cx - 4.5, groundY, cz + totalD / 2 + 4.4, 0));
  root.add(buildFlowerBed(cx + 4.5, groundY, cz + totalD / 2 + 4.4, 1));
  root.add(buildFlowerBed(cx - 4.5, groundY, cz - totalD / 2 - 4.4, 2));
  root.add(buildFlowerBed(cx + 4.5, groundY, cz - totalD / 2 - 4.4, 3));

  const oakShadowTransforms: InstanceTransform[] = [];
  const oakNoShadowTransforms: InstanceTransform[] = [];
  const pineShadowTransforms: InstanceTransform[] = [];
  const pineNoShadowTransforms: InstanceTransform[] = [];
  const bushTransforms: InstanceTransform[] = [];
  const benchTransforms: InstanceTransform[] = [];
  const lampTransforms: InstanceTransform[] = [];

  const placeProp = (
    key: "exterior/tree_oak" | "exterior/tree_pine" | "exterior/bush" | "exterior/bench" | "exterior/lamp_post",
    x: number,
    z: number,
    scale: number,
    rotY: number,
    castShadow: boolean,
  ) => {
    const tr: InstanceTransform = { x, y: groundY, z, sx: scale, sy: scale, sz: scale, rotY };
    if (key === "exterior/tree_oak") {
      (castShadow ? oakShadowTransforms : oakNoShadowTransforms).push(tr);
    } else if (key === "exterior/tree_pine") {
      (castShadow ? pineShadowTransforms : pineNoShadowTransforms).push(tr);
    } else if (key === "exterior/bush") {
      bushTransforms.push(tr);
    } else if (key === "exterior/bench") {
      benchTransforms.push(tr);
    } else {
      lampTransforms.push(tr);
    }
  };

  const innerRingHalfW = totalW / 2 + 4.0;
  const innerRingHalfD = totalD / 2 + 4.0;
  let treeIdx = 0;

  for (let x = cx - innerRingHalfW + 1.5; x <= cx + innerRingHalfW - 1.5; x += 6.0) {
    for (const side of [-1, 1]) {
      const z = cz + side * innerRingHalfD;
      if (Math.abs(x - cx) < 2.4 && side > 0) continue;
      const isPine = treeIdx % 3 === 1;
      const scale = 0.86 + ((treeIdx * 17) % 10) * 0.036;
      placeProp(isPine ? "exterior/tree_pine" : "exterior/tree_oak", x, z, scale, treeIdx * 1.1, true);
      if (treeIdx % 2 === 0) {
        placeProp("exterior/bush", x + 2.2, z - side * 0.65, 0.85 + (treeIdx % 3) * 0.14, treeIdx, true);
      }
      if (treeIdx % 3 === 0) {
        placeProp("exterior/bench", x + 3.0, z - side * 1.1, 0.94, side > 0 ? Math.PI : 0, true);
      }
      if (treeIdx % 2 === 1) {
        placeProp("exterior/lamp_post", x - 2.5, z - side * 0.9, 0.96, side > 0 ? Math.PI : 0, true);
      }
      treeIdx += 1;
    }
  }

  for (let z = cz - innerRingHalfD + 4.8; z <= cz + innerRingHalfD - 4.8; z += 6.2) {
    for (const side of [-1, 1]) {
      const x = cx + side * innerRingHalfW;
      if (Math.hypot(x - pondX, z - pondZ) < 4.2) continue;
      if (Math.hypot(x - pergolaX, z - pergolaZ) < 4.2) continue;
      const isPine = treeIdx % 2 === 0;
      const scale = 0.86 + ((treeIdx * 13) % 10) * 0.034;
      placeProp(isPine ? "exterior/tree_pine" : "exterior/tree_oak", x, z, scale, treeIdx * 1.3, true);
      placeProp("exterior/bush", x - side * 0.7, z + 2.3, 0.9, treeIdx * 0.7, true);
      treeIdx += 1;
    }
  }

  const outerHalfW = roadOuterHalfW + 4.4;
  const outerHalfD = roadOuterHalfD + 4.4;
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    const tx = cx + Math.cos(a) * (outerHalfW + 3.2 + (i % 3) * 3.6);
    const tz = cz + Math.sin(a) * (outerHalfD + 3.2 + ((i + 1) % 3) * 3.6);
    const isPine = i % 2 === 0;
    placeProp(
      isPine ? "exterior/tree_pine" : "exterior/tree_oak",
      tx,
      tz,
      0.95 + (i % 4) * 0.14,
      i * 0.9,
      true,
    );
  }

  const addBatchOrFallback = (
    key: "exterior/tree_oak" | "exterior/tree_pine" | "exterior/bush" | "exterior/bench" | "exterior/lamp_post",
    list: readonly InstanceTransform[],
    castShadow: boolean,
  ) => {
    if (list.length === 0) return;
    const batched = buildInstancedGLB(key, list, { castShadow, receiveShadow: true });
    if (batched) {
      root.add(batched);
      return;
    }
    if (key === "exterior/tree_oak" || key === "exterior/tree_pine") {
      for (const tr of list) {
        const fb = createFallbackTree(key === "exterior/tree_pine");
        fb.position.set(tr.x, tr.y, tr.z);
        fb.scale.set(tr.sx, tr.sy, tr.sz);
        fb.rotation.y = tr.rotY;
        root.add(fb);
      }
    }
  };

  addBatchOrFallback("exterior/tree_oak", oakShadowTransforms, true);
  addBatchOrFallback("exterior/tree_oak", oakNoShadowTransforms, false);
  addBatchOrFallback("exterior/tree_pine", pineShadowTransforms, true);
  addBatchOrFallback("exterior/tree_pine", pineNoShadowTransforms, false);
  addBatchOrFallback("exterior/bush", bushTransforms, true);
  addBatchOrFallback("exterior/bench", benchTransforms, true);
  addBatchOrFallback("exterior/lamp_post", lampTransforms, true);

  const lampBulbMats: THREE.MeshStandardMaterial[] = [];
  const seenLampMats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (
        mat instanceof THREE.MeshStandardMaterial &&
        !seenLampMats.has(mat) &&
        (mat.name.toLowerCase().includes("lanternbulb") || mat.name.toLowerCase().includes("lanternglass"))
      ) {
        seenLampMats.add(mat);
        lampBulbMats.push(mat);
      }
    }
  });

  const lampPoolMat = new THREE.MeshBasicMaterial({
    map: getLampPoolTexture(),
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lampConeMat = new THREE.MeshBasicMaterial({
    map: getConeLightTexture(),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const lampPointLights: THREE.PointLight[] = [];
  if (lampTransforms.length > 0) {
    const poolGeo = new THREE.PlaneGeometry(7.2, 7.2);
    poolGeo.rotateX(-Math.PI / 2);
    const poolInst = new THREE.InstancedMesh(poolGeo, lampPoolMat, lampTransforms.length);
    poolInst.matrixAutoUpdate = false;
    const coneGeo = new THREE.ConeGeometry(1.72, 2.75, 16, 1, true);
    const coneInst = new THREE.InstancedMesh(coneGeo, lampConeMat, lampTransforms.length);
    coneInst.matrixAutoUpdate = false;
    const poolDummy = new THREE.Object3D();
    const coneDummy = new THREE.Object3D();
    const lightStep = Math.max(1, Math.ceil(lampTransforms.length / 6));
    for (let i = 0; i < lampTransforms.length; i += 1) {
      const lt = lampTransforms[i]!;
      poolDummy.position.set(lt.x, groundY + 0.055, lt.z);
      poolDummy.rotation.set(0, 0, 0);
      poolDummy.scale.set(1, 1, 1);
      poolDummy.updateMatrix();
      poolInst.setMatrixAt(i, poolDummy.matrix);

      coneDummy.position.set(lt.x, groundY + 1.46, lt.z);
      coneDummy.rotation.set(0, 0, 0);
      coneDummy.scale.set(1, 1, 1);
      coneDummy.updateMatrix();
      coneInst.setMatrixAt(i, coneDummy.matrix);

      if (i % lightStep === 0 && lampPointLights.length < 6) {
        const pt = new THREE.PointLight(0xffbe6b, 0, 17, 1.45);
        pt.position.set(lt.x, groundY + 2.65, lt.z);
        root.add(pt);
        lampPointLights.push(pt);
      }
    }
    poolInst.instanceMatrix.needsUpdate = true;
    coneInst.instanceMatrix.needsUpdate = true;
    root.add(poolInst, coneInst);
  }

  const cloudShadowTex = getCloudShadowTexture();
  const cloudShadowMat = new THREE.MeshBasicMaterial({
    map: cloudShadowTex,
    transparent: true,
    opacity: 0.55,
    blending: THREE.MultiplyBlending,
    premultipliedAlpha: true,
    depthWrite: false,
  });
  const cloudPlane = new THREE.Mesh(new THREE.PlaneGeometry(lawnW * 0.9, lawnD * 0.9), cloudShadowMat);
  cloudPlane.rotation.x = -Math.PI / 2;
  cloudPlane.position.set(cx, 0.09, cz);
  cloudPlane.renderOrder = 2;
  root.add(cloudPlane);

  const carConfigs: Array<{
    color: number;
    lane: number;
    dir: 1 | -1;
    speed: number;
    start: number;
  }> = [
    { color: 0xef4444, lane: -1.35, dir: 1, speed: 6.2, start: 0.04 },
    { color: 0xf8fafc, lane: -1.35, dir: 1, speed: 5.5, start: 0.38 },
    { color: 0x3b82f6, lane: -1.35, dir: 1, speed: 6.8, start: 0.72 },
    { color: 0xf59e0b, lane: 1.35, dir: -1, speed: 5.9, start: 0.16 },
    { color: 0x10b981, lane: 1.35, dir: -1, speed: 6.4, start: 0.52 },
    { color: 0xa1a1aa, lane: 1.35, dir: -1, speed: 5.3, start: 0.86 },
  ];

  const headlightMat = new THREE.MeshBasicMaterial({
    map: getLampPoolTexture(),
    color: 0xfff3cc,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tailLightMat = new THREE.MeshBasicMaterial({
    color: 0xff2a2a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const cars: DrivingCar[] = [];
  for (const cfg of carConfigs) {
    const carModel = cloneModel("exterior/car", { cloneMaterials: true }) ?? createFallbackCar(cfg.color);
    tintNamedMaterial(carModel, "CarPaintMat", cfg.color);
    const wheels: THREE.Object3D[] = [];
    for (const wName of ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]) {
      const w = carModel.getObjectByName(wName);
      if (w) wheels.push(w);
    }
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.8), headlightMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, 0.085, 3.3);
    carModel.add(beam);
    const tailGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.85), tailLightMat);
    tailGlow.rotation.x = -Math.PI / 2;
    tailGlow.position.set(0, 0.085, -1.65);
    carModel.add(tailGlow);
    root.add(carModel);
    cars.push({
      group: carModel,
      wheels,
      laneOffset: cfg.lane,
      direction: cfg.dir,
      speed: cfg.speed,
      progress: cfg.start,
    });
  }

  const fireflyCount = 56;
  const fireflyBase = new Float32Array(fireflyCount * 3);
  const fireflyPositions = new Float32Array(fireflyCount * 3);
  for (let i = 0; i < fireflyCount; i += 1) {
    const angle = (i / fireflyCount) * Math.PI * 2 + (i % 5) * 0.37;
    const radW = innerRingHalfW + 1.2 + (i % 4) * 2.4;
    const radD = innerRingHalfD + 1.2 + ((i + 2) % 4) * 2.4;
    const fx = cx + Math.cos(angle) * radW;
    const fy = groundY + 0.9 + (i % 5) * 0.48;
    const fz = cz + Math.sin(angle) * radD;
    fireflyBase[i * 3] = fx;
    fireflyBase[i * 3 + 1] = fy;
    fireflyBase[i * 3 + 2] = fz;
    fireflyPositions[i * 3] = fx;
    fireflyPositions[i * 3 + 1] = fy;
    fireflyPositions[i * 3 + 2] = fz;
  }
  const fireflyGeo = new THREE.BufferGeometry();
  const fireflyAttr = new THREE.BufferAttribute(fireflyPositions, 3);
  fireflyGeo.setAttribute("position", fireflyAttr);
  const fireflyMat = new THREE.PointsMaterial({
    color: 0xfef08a,
    size: 0.26,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fireflies = new THREE.Points(fireflyGeo, fireflyMat);
  root.add(fireflies);

  const perimBase = 2 * ((centerHalfW * 2) + (centerHalfD * 2));
  const curPos = new THREE.Vector3();
  const aheadPos = new THREE.Vector3();

  const applyWeather = (night: number, rain: number, cloudCover: number, timeSec: number) => {
    const clampedNight = Math.max(0, Math.min(1, night));
    const clampedRain = Math.max(0, Math.min(1, rain));
    const nightSq = clampedNight * clampedNight;

    asphaltMat.roughness = 0.86 - clampedRain * 0.68;
    asphaltMat.metalness = 0.08 + clampedRain * 0.36;
    sidewalkMat.roughness = 0.84 - clampedRain * 0.56;
    sidewalkMat.metalness = 0.05 + clampedRain * 0.24;
    pathMat.roughness = 0.86 - clampedRain * 0.52;
    lawnMat.roughness = 0.92 - clampedRain * 0.32;

    cloudShadowTex.offset.set(timeSec * 0.012, timeSec * 0.007);
    const dayVisibility = Math.max(0, 1 - clampedNight * 1.15);
    cloudShadowMat.opacity = Math.min(0.85, cloudCover * 0.72 * dayVisibility);
    cloudPlane.visible = cloudShadowMat.opacity > 0.02;

    waterSpire.scale.y = 0.86 + Math.sin(timeSec * 7.5) * 0.16;
    pondWaterMat.emissiveIntensity = 0.18 + clampedNight * 0.85;
    pondLight.intensity = nightSq * 5.2;
    for (const r of pondRipples) {
      const p = (timeSec * 0.42 + r.phase) % 1;
      const scale = 0.75 + p * 3.4;
      r.mesh.scale.setScalar(scale);
      r.mat.opacity = (1 - p) * (0.42 + clampedRain * 0.25);
    }

    pergola.bulbMat.emissiveIntensity = 0.2 + clampedNight * 4.8;
    pergola.light.intensity = nightSq * 6.5;

    lampPoolMat.opacity = 0.02 + nightSq * 0.94 + clampedRain * 0.16;
    lampConeMat.opacity = Math.min(0.65, nightSq * 0.42 + clampedRain * (0.14 + clampedNight * 0.25));
    headlightMat.opacity = Math.max(0, (clampedNight - 0.18) * 1.2 + clampedRain * 0.35);
    tailLightMat.opacity = Math.max(0, (clampedNight - 0.18) * 0.85 + clampedRain * 0.28);
    const ffOpacity = Math.max(0, (clampedNight - 0.4) * 1.55) * (1 - clampedRain * 0.85);
    fireflyMat.opacity = ffOpacity;
    if (ffOpacity > 0.02) {
      for (let i = 0; i < fireflyCount; i += 1) {
        const bx = fireflyBase[i * 3]!;
        const by = fireflyBase[i * 3 + 1]!;
        const bz = fireflyBase[i * 3 + 2]!;
        fireflyPositions[i * 3] = bx + Math.sin(timeSec * 0.9 + i * 1.7) * 0.55;
        fireflyPositions[i * 3 + 1] = by + Math.sin(timeSec * 1.4 + i * 2.3) * 0.32;
        fireflyPositions[i * 3 + 2] = bz + Math.cos(timeSec * 0.85 + i * 1.3) * 0.55;
      }
      fireflyAttr.needsUpdate = true;
    }

    for (const mat of lampBulbMats) {
      mat.emissiveIntensity = 0.2 + clampedNight * 5.8;
    }
    const ptIntensity = nightSq * 8.2;
    for (const pt of lampPointLights) {
      pt.intensity = ptIntensity;
    }
  };

  return {
    root,
    updateCars(dt: number, listenerX: number, listenerZ: number): number {
      let minDist = Infinity;
      for (const car of cars) {
        car.progress = (car.progress + (car.direction * car.speed * dt) / Math.max(10, perimBase) + 1) % 1;
        const hw = centerHalfW + car.laneOffset;
        const hd = centerHalfD + car.laneOffset;
        sampleLoopPoint(cx - hw, cx + hw, cz - hd, cz + hd, car.progress, curPos);
        sampleLoopPoint(
          cx - hw,
          cx + hw,
          cz - hd,
          cz + hd,
          car.progress + car.direction * 0.002,
          aheadPos,
        );
        car.group.position.set(curPos.x, groundY + 0.04, curPos.z);
        car.group.rotation.y = Math.atan2(aheadPos.x - curPos.x, aheadPos.z - curPos.z);
        for (const w of car.wheels) {
          w.rotation.x += car.speed * dt * 2.4;
        }
        const d = Math.hypot(curPos.x - listenerX, curPos.z - listenerZ);
        if (d < minDist) minDist = d;
      }
      return minDist;
    },
    setWeather: applyWeather,
    setNightFactor(night: number): void {
      applyWeather(night, 0, 0.35, 0);
    },
    dispose() {
      disposeObjectSafe(root);
    },
  };
}
