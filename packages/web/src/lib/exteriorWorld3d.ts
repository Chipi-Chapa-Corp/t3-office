import * as THREE from "three";

export interface BuiltExteriorWorld {
  readonly root: THREE.Group;
  updateCars(dt: number, camX: number, camZ: number): number;
  dispose(): void;
}

interface DrivingCar {
  readonly group: THREE.Group;
  readonly wheels: THREE.Mesh[];
  readonly laneOffset: number;
  readonly direction: 1 | -1;
  readonly speed: number;
  progress: number;
}

function createGrassTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#1b3326";
  ctx.fillRect(0, 0, size, size);

  const shades = ["#1f3a2b", "#172d21", "#244331", "#1a3527", "#284b36"];
  for (let i = 0; i < 1800; i += 1) {
    ctx.fillStyle = shades[i % shades.length]!;
    const x = (i * 197 + 13) % size;
    const y = (i * 353 + 29) % size;
    const w = 3 + (i % 7);
    const h = 3 + ((i * 3) % 7);
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createCarMesh(colorHex: number, style: "sedan" | "suv" | "coupe"): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.42,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.6,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.55 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.8 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.85, roughness: 0.2 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff8db,
    emissive: 0xffeba8,
    emissiveIntensity: 2.2,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2b2b,
    emissive: 0xef4444,
    emissiveIntensity: 2.0,
  });

  const shape = new THREE.Shape();
  if (style === "suv") {
    shape.moveTo(-1.32, 0.24);
    shape.lineTo(1.32, 0.24);
    shape.lineTo(1.36, 0.56);
    shape.lineTo(0.86, 0.72);
    shape.lineTo(0.46, 1.18);
    shape.lineTo(-0.96, 1.18);
    shape.lineTo(-1.26, 0.72);
    shape.lineTo(-1.34, 0.56);
  } else if (style === "coupe") {
    shape.moveTo(-1.28, 0.2);
    shape.lineTo(1.34, 0.2);
    shape.lineTo(1.36, 0.48);
    shape.lineTo(0.76, 0.64);
    shape.lineTo(0.28, 0.98);
    shape.lineTo(-0.56, 0.98);
    shape.lineTo(-1.08, 0.66);
    shape.lineTo(-1.3, 0.48);
  } else {
    shape.moveTo(-1.34, 0.22);
    shape.lineTo(1.34, 0.22);
    shape.lineTo(1.38, 0.52);
    shape.lineTo(0.8, 0.68);
    shape.lineTo(0.4, 1.06);
    shape.lineTo(-0.58, 1.06);
    shape.lineTo(-0.98, 0.7);
    shape.lineTo(-1.34, 0.56);
  }
  shape.closePath();

  const width = style === "suv" ? 1.24 : 1.16;
  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  bodyGeo.translate(0, 0, -width / 2);
  bodyGeo.rotateY(-Math.PI / 2);

  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  group.add(body);

  const cabinZ = style === "suv" ? -0.18 : -0.08;
  const cabinLen = style === "suv" ? 1.38 : 1.02;
  const cabinH = style === "coupe" ? 0.3 : 0.36;
  const cabinY = style === "suv" ? 0.9 : 0.82;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, cabinH, cabinLen), glassMat);
  cabin.position.set(0, cabinY, cabinZ);
  group.add(cabin);

  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 0.14, 0.14), trimMat);
  bumperF.position.set(0, 0.28, 1.34);
  group.add(bumperF);

  const bumperR = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 0.14, 0.14), trimMat);
  bumperR.position.set(0, 0.28, -1.32);
  group.add(bumperR);

  for (const hx of [-0.42, 0.42]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.08), headMat);
    hl.position.set(hx, 0.46, 1.38);
    group.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.08), tailMat);
    tl.position.set(hx, 0.48, -1.35);
    group.add(tl);
  }

  const beam = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 3.2),
    new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
    }),
  );
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.04, 2.95);
  group.add(beam);

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.18, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.2, 10);
  hubGeo.rotateZ(Math.PI / 2);

  for (const wx of [-width / 2 - 0.02, width / 2 + 0.02]) {
    for (const wz of [-0.82, 0.84]) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(wx, 0.26, wz);
      const hub = new THREE.Mesh(hubGeo, rimMat);
      wheel.add(hub);
      group.add(wheel);
      wheels.push(wheel);
    }
  }

  return { group, wheels };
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

export function buildExteriorWorld(
  totalW: number,
  totalD: number,
  anisotropy: number,
): BuiltExteriorWorld {
  const root = new THREE.Group();
  const cx = totalW / 2;
  const cz = totalD / 2;

  const grassTex = createGrassTexture(anisotropy);
  const lawn = new THREE.Mesh(
    new THREE.PlaneGeometry(totalW + 240, totalD + 240),
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94 }),
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(cx, -0.52, cz);
  lawn.receiveShadow = true;
  root.add(lawn);

  const roadMargin = 5.4;
  const roadW = 5.8;
  const roadInnerHalfW = totalW / 2 + roadMargin;
  const roadInnerHalfD = totalD / 2 + roadMargin;
  const roadOuterHalfW = roadInnerHalfW + roadW;
  const roadOuterHalfD = roadInnerHalfD + roadW;

  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x3b3d46, roughness: 0.8 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x1b1c22, roughness: 0.86 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xd4d4d8, transparent: true, opacity: 0.55 });

  const outerSidewalk = new THREE.Mesh(
    new THREE.BoxGeometry(roadOuterHalfW * 2 + 2.8, 0.14, roadOuterHalfD * 2 + 2.8),
    sidewalkMat,
  );
  outerSidewalk.position.set(cx, -0.45, cz);
  outerSidewalk.receiveShadow = true;
  root.add(outerSidewalk);

  const roadSlab = new THREE.Mesh(
    new THREE.BoxGeometry(roadOuterHalfW * 2, 0.16, roadOuterHalfD * 2),
    asphaltMat,
  );
  roadSlab.position.set(cx, -0.43, cz);
  roadSlab.receiveShadow = true;
  root.add(roadSlab);

  const innerCampusSidewalk = new THREE.Mesh(
    new THREE.BoxGeometry(roadInnerHalfW * 2, 0.24, roadInnerHalfD * 2),
    sidewalkMat,
  );
  innerCampusSidewalk.position.set(cx, -0.4, cz);
  innerCampusSidewalk.receiveShadow = true;
  root.add(innerCampusSidewalk);

  const innerLawn = new THREE.Mesh(
    new THREE.BoxGeometry(roadInnerHalfW * 2 - 2.4, 0.26, roadInnerHalfD * 2 - 2.4),
    new THREE.MeshStandardMaterial({ color: 0x203b2c, roughness: 0.92 }),
  );
  innerLawn.position.set(cx, -0.39, cz);
  innerLawn.receiveShadow = true;
  root.add(innerLawn);

  const centerHalfW = roadInnerHalfW + roadW / 2;
  const centerHalfD = roadInnerHalfD + roadW / 2;
  const dashPositions: Array<[number, number, number]> = [];
  for (let x = cx - centerHalfW + 1.5; x < cx + centerHalfW - 1.5; x += 2.6) {
    dashPositions.push([x, cz - centerHalfD, 0]);
    dashPositions.push([x, cz + centerHalfD, 0]);
  }
  for (let z = cz - centerHalfD + 1.5; z < cz + centerHalfD - 1.5; z += 2.6) {
    dashPositions.push([cx - centerHalfW, z, Math.PI / 2]);
    dashPositions.push([cx + centerHalfW, z, Math.PI / 2]);
  }
  const dashGeo = new THREE.PlaneGeometry(1.2, 0.14);
  dashGeo.rotateX(-Math.PI / 2);
  const dashInst = new THREE.InstancedMesh(dashGeo, stripeMat, dashPositions.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dashPositions.length; i += 1) {
    const [dx, dz, rot] = dashPositions[i]!;
    dummy.position.set(dx, -0.34, dz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(i, dummy.matrix);
  }
  dashInst.instanceMatrix.needsUpdate = true;
  root.add(dashInst);

  const pathMat = new THREE.MeshStandardMaterial({ color: 0x4b4a46, roughness: 0.9 });
  const parkPathA = new THREE.Mesh(new THREE.BoxGeometry(roadOuterHalfW * 2 + 28, 0.06, 2.2), pathMat);
  parkPathA.position.set(cx, -0.49, cz + roadOuterHalfD + 9.5);
  parkPathA.receiveShadow = true;
  root.add(parkPathA);

  const parkPathB = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, roadOuterHalfD * 2 + 24), pathMat);
  parkPathB.position.set(cx - roadOuterHalfW - 9.5, -0.49, cz);
  parkPathB.receiveShadow = true;
  root.add(parkPathB);

  const pondX = cx + roadOuterHalfW + 11;
  const pondZ = cz - roadOuterHalfD + 8;
  const pondRim = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 5.9, 0.22, 28),
    new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.82 }),
  );
  pondRim.position.set(pondX, -0.46, pondZ);
  root.add(pondRim);
  const pondWater = new THREE.Mesh(
    new THREE.CylinderGeometry(5.1, 5.1, 0.24, 28),
    new THREE.MeshStandardMaterial({ color: 0x164e63, roughness: 0.14, metalness: 0.35 }),
  );
  pondWater.position.set(pondX, -0.45, pondZ);
  root.add(pondWater);

  const lilyMat = new THREE.MeshStandardMaterial({ color: 0x2f7d4c, roughness: 0.5 });
  for (let i = 0; i < 6; i += 1) {
    const a = i * 1.15;
    const r = 1.6 + (i % 3) * 1.1;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 12), lilyMat);
    pad.position.set(pondX + Math.cos(a) * r, -0.32, pondZ + Math.sin(a) * r);
    root.add(pad);
  }

  const treeCoords: Array<[number, number, number]> = [];
  const bushCoords: Array<[number, number, number]> = [];
  const minClearX = roadOuterHalfW + 4.2;
  const minClearZ = roadOuterHalfD + 4.2;

  for (let i = 0; i < 92; i += 1) {
    const angle = (i / 92) * Math.PI * 2 + (i % 3) * 0.04;
    const ring = 1 + (i % 4) * 0.38;
    const tx = cx + Math.cos(angle) * (minClearX + 6) * ring;
    const tz = cz + Math.sin(angle) * (minClearZ + 6) * ring;
    if (Math.abs(tx - cx) < minClearX && Math.abs(tz - cz) < minClearZ) continue;
    if (Math.hypot(tx - pondX, tz - pondZ) < 7.2) continue;
    if (Math.abs(tz - (cz + roadOuterHalfD + 9.5)) < 2.3) continue;
    if (Math.abs(tx - (cx - roadOuterHalfW - 9.5)) < 2.3) continue;
    treeCoords.push([tx, tz, 0.85 + ((i * 19) % 7) * 0.11]);
  }

  for (let i = 0; i < 64; i += 1) {
    const side = i % 4;
    const frac = ((i * 37) % 100) / 100 - 0.5;
    let bx = cx;
    let bz = cz;
    if (side === 0) {
      bx = cx + frac * (roadOuterHalfW * 2 + 12);
      bz = cz - roadOuterHalfD - 2.6 - (i % 3) * 1.4;
    } else if (side === 1) {
      bx = cx + frac * (roadOuterHalfW * 2 + 12);
      bz = cz + roadOuterHalfD + 2.6 + (i % 3) * 1.4;
    } else if (side === 2) {
      bx = cx - roadOuterHalfW - 2.6 - (i % 3) * 1.4;
      bz = cz + frac * (roadOuterHalfD * 2 + 12);
    } else {
      bx = cx + roadOuterHalfW + 2.6 + (i % 3) * 1.4;
      bz = cz + frac * (roadOuterHalfD * 2 + 12);
    }
    if (Math.hypot(bx - pondX, bz - pondZ) < 6.4) continue;
    bushCoords.push([bx, bz, 0.7 + (i % 4) * 0.2]);
  }

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 2.2, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4e3624, roughness: 0.88 });
  const canopyGeo = new THREE.DodecahedronGeometry(1.55, 1);
  const canopyMatA = new THREE.MeshStandardMaterial({ color: 0x265438, roughness: 0.82 });
  const canopyMatB = new THREE.MeshStandardMaterial({ color: 0x336b46, roughness: 0.78 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const canopyLowerInst = new THREE.InstancedMesh(canopyGeo, canopyMatA, treeCoords.length);
  const canopyUpperInst = new THREE.InstancedMesh(canopyGeo, canopyMatB, treeCoords.length);
  trunkInst.castShadow = true;
  canopyLowerInst.castShadow = true;

  for (let i = 0; i < treeCoords.length; i += 1) {
    const [tx, tz, sc] = treeCoords[i]!;
    dummy.position.set(tx, -0.52 + 1.1 * sc, tz);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, -0.52 + 2.75 * sc, tz);
    dummy.scale.set(sc * 1.05, sc * 0.88, sc * 1.05);
    dummy.updateMatrix();
    canopyLowerInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx + 0.3 * sc, -0.52 + 3.7 * sc, tz - 0.22 * sc);
    dummy.scale.set(sc * 0.74, sc * 0.72, sc * 0.74);
    dummy.updateMatrix();
    canopyUpperInst.setMatrixAt(i, dummy.matrix);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyLowerInst.instanceMatrix.needsUpdate = true;
  canopyUpperInst.instanceMatrix.needsUpdate = true;
  root.add(trunkInst, canopyLowerInst, canopyUpperInst);

  const bushGeo = new THREE.DodecahedronGeometry(0.68, 1);
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x2d6241, roughness: 0.84 });
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCoords.length);
  for (let i = 0; i < bushCoords.length; i += 1) {
    const [bx, bz, sc] = bushCoords[i]!;
    dummy.position.set(bx, -0.52 + 0.36 * sc, bz);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(sc * 1.2, sc * 0.75, sc * 1.1);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);
  }
  bushInst.instanceMatrix.needsUpdate = true;
  root.add(bushInst);

  const lampCoords: Array<[number, number]> = [];
  for (let x = cx - roadOuterHalfW + 3; x <= cx + roadOuterHalfW - 3; x += 12) {
    lampCoords.push([x, cz - roadOuterHalfD - 1.1]);
    lampCoords.push([x, cz + roadOuterHalfD + 1.1]);
  }
  for (let z = cz - roadOuterHalfD + 6; z <= cz + roadOuterHalfD - 6; z += 12) {
    lampCoords.push([cx - roadOuterHalfW - 1.1, z]);
    lampCoords.push([cx + roadOuterHalfW + 1.1, z]);
  }
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.08, 3.8, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x27272f, metalness: 0.7, roughness: 0.3 });
  const globeGeo = new THREE.SphereGeometry(0.22, 10, 8);
  const globeMat = new THREE.MeshStandardMaterial({
    color: 0xfff7dd,
    emissive: 0xffcf77,
    emissiveIntensity: 1.9,
  });
  const poolGeo = new THREE.CircleGeometry(2.4, 16);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    color: 0xffd280,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
  });

  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCoords.length);
  const globeInst = new THREE.InstancedMesh(globeGeo, globeMat, lampCoords.length);
  const poolInst = new THREE.InstancedMesh(poolGeo, poolMat, lampCoords.length);
  for (let i = 0; i < lampCoords.length; i += 1) {
    const [lx, lz] = lampCoords[i]!;
    dummy.position.set(lx, -0.45 + 1.9, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, -0.45 + 3.9, lz);
    dummy.updateMatrix();
    globeInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, -0.35, lz);
    dummy.updateMatrix();
    poolInst.setMatrixAt(i, dummy.matrix);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  globeInst.instanceMatrix.needsUpdate = true;
  poolInst.instanceMatrix.needsUpdate = true;
  root.add(poleInst, globeInst, poolInst);

  const carSpecs: Array<{
    color: number;
    style: "sedan" | "suv" | "coupe";
    laneOffset: number;
    direction: 1 | -1;
    speed: number;
    start: number;
  }> = [
    { color: 0xdc2626, style: "coupe", laneOffset: -1.45, direction: 1, speed: 0.044, start: 0.04 },
    { color: 0xe4e4e7, style: "sedan", laneOffset: -1.45, direction: 1, speed: 0.038, start: 0.36 },
    { color: 0x2563eb, style: "suv", laneOffset: -1.45, direction: 1, speed: 0.034, start: 0.7 },
    { color: 0xf59e0b, style: "coupe", laneOffset: 1.45, direction: -1, speed: 0.042, start: 0.18 },
    { color: 0x10b981, style: "sedan", laneOffset: 1.45, direction: -1, speed: 0.036, start: 0.52 },
    { color: 0x3f3f46, style: "suv", laneOffset: 1.45, direction: -1, speed: 0.033, start: 0.84 },
  ];

  const cars: DrivingCar[] = [];
  for (const spec of carSpecs) {
    const built = createCarMesh(spec.color, spec.style);
    root.add(built.group);
    cars.push({
      group: built.group,
      wheels: built.wheels,
      laneOffset: spec.laneOffset,
      direction: spec.direction,
      speed: spec.speed,
      progress: spec.start,
    });
  }

  const pNow = new THREE.Vector3();
  const pAhead = new THREE.Vector3();

  const updateCars = (dt: number, camX: number, camZ: number): number => {
    let closestDist = 999;
    for (const car of cars) {
      car.progress = (car.progress + car.direction * car.speed * dt + 1) % 1;
      const hw = centerHalfW + car.laneOffset;
      const hd = centerHalfD + car.laneOffset;
      sampleLoopPoint(cx - hw, cx + hw, cz - hd, cz + hd, car.progress, pNow);
      sampleLoopPoint(
        cx - hw,
        cx + hw,
        cz - hd,
        cz + hd,
        car.progress + car.direction * 0.004,
        pAhead,
      );
      car.group.position.set(pNow.x, -0.35, pNow.z);
      const yaw = Math.atan2(pAhead.x - pNow.x, pAhead.z - pNow.z);
      car.group.rotation.y = yaw;
      for (const w of car.wheels) {
        w.rotation.x += dt * 12;
      }
      const dist = Math.hypot(pNow.x - camX, pNow.z - camZ);
      if (dist < closestDist) closestDist = dist;
    }
    return closestDist;
  };

  updateCars(0, cx, cz);

  return {
    root,
    updateCars,
    dispose() {
      grassTex.dispose();
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.geometry && !geos.has(obj.geometry)) {
            geos.add(obj.geometry);
            obj.geometry.dispose();
          }
          const list = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of list) {
            if (mats.has(mat)) continue;
            mats.add(mat);
            mat.dispose();
          }
        }
      });
    },
  };
}
