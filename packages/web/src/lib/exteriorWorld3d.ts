import * as THREE from "three";
import {
  cloneModel,
  disposeObjectSafe,
  getPbrTextureSet,
  tintNamedMaterial,
} from "./modelLoader.ts";

export interface BuiltExteriorWorld {
  readonly root: THREE.Group;
  updateCars(dt: number, listenerX: number, listenerZ: number): number;
  dispose(): void;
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
  g.add(trunk);
  const foliage = new THREE.Mesh(
    isPine ? new THREE.ConeGeometry(1.2, 3.2, 8) : new THREE.DodecahedronGeometry(1.4, 1),
    new THREE.MeshStandardMaterial({ color: isPine ? 0x245643 : 0x3b7a45, roughness: 0.78 }),
  );
  foliage.position.y = isPine ? 2.8 : 2.6;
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
  g.add(body);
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
  const lawnW = totalW + 190;
  const lawnD = totalD + 190;
  const lawnGeo = new THREE.PlaneGeometry(lawnW, lawnD);
  const uv = lawnGeo.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i += 1) {
      uv.setXY(i, uv.getX(i) * (lawnW / 9), uv.getY(i) * (lawnD / 9));
    }
    uv.needsUpdate = true;
  }
  const lawn = new THREE.Mesh(
    lawnGeo,
    new THREE.MeshStandardMaterial({
      map: grassPbr.map,
      normalMap: grassPbr.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.92,
    }),
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(cx, groundY, cz);
  lawn.receiveShadow = true;
  root.add(lawn);

  const roadMargin = 6.8;
  const roadW = 5.4;
  const roadInnerHalfW = totalW / 2 + roadMargin;
  const roadInnerHalfD = totalD / 2 + roadMargin;
  const roadOuterHalfW = roadInnerHalfW + roadW;
  const roadOuterHalfD = roadInnerHalfD + roadW;

  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x52555f, roughness: 0.82 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x22242c, roughness: 0.86 });
  const stripeMat = new THREE.MeshBasicMaterial({
    color: 0xe4e4e7,
    transparent: true,
    opacity: 0.62,
  });

  root.add(createRoadRing(cx, cz, roadInnerHalfW - 1.4, roadInnerHalfD - 1.4, 1.4, groundY + 0.03, sidewalkMat));
  root.add(createRoadRing(cx, cz, roadInnerHalfW, roadInnerHalfD, roadW, groundY + 0.04, asphaltMat));
  root.add(createRoadRing(cx, cz, roadOuterHalfW, roadOuterHalfD, 1.4, groundY + 0.03, sidewalkMat));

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

  const pathMat = new THREE.MeshStandardMaterial({ color: 0x7a766e, roughness: 0.88 });
  const terraceW = totalW + 5.6;
  const terraceD = totalD + 5.6;
  const walkwayNorth = new THREE.Mesh(new THREE.PlaneGeometry(terraceW, 1.35), pathMat);
  walkwayNorth.rotation.x = -Math.PI / 2;
  walkwayNorth.position.set(cx, groundY + 0.02, cz - totalD / 2 - 2.3);
  const walkwaySouth = new THREE.Mesh(new THREE.PlaneGeometry(terraceW, 1.35), pathMat);
  walkwaySouth.rotation.x = -Math.PI / 2;
  walkwaySouth.position.set(cx, groundY + 0.02, cz + totalD / 2 + 2.3);
  root.add(walkwayNorth, walkwaySouth);

  const pondX = cx + totalW / 2 + 3.6;
  const pondZ = cz + totalD / 2 - 4.5;
  const pondRim = new THREE.Mesh(
    new THREE.CylinderGeometry(2.55, 2.75, 0.18, 24),
    new THREE.MeshStandardMaterial({ color: 0x6b6e76, roughness: 0.82 }),
  );
  pondRim.position.set(pondX, groundY + 0.09, pondZ);
  const pondWater = new THREE.Mesh(
    new THREE.CylinderGeometry(2.25, 2.25, 0.2, 24),
    new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      emissive: 0x083344,
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.35,
    }),
  );
  pondWater.position.set(pondX, groundY + 0.095, pondZ);
  root.add(pondRim, pondWater);

  const lilyMat = new THREE.MeshStandardMaterial({ color: 0x3f8f54, roughness: 0.5 });
  for (let i = 0; i < 5; i += 1) {
    const a = i * 1.28;
    const r = 0.7 + (i % 3) * 0.48;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 10), lilyMat);
    pad.position.set(pondX + Math.cos(a) * r, groundY + 0.21, pondZ + Math.sin(a) * r);
    root.add(pad);
  }

  const placeProp = (
    key: "exterior/tree_oak" | "exterior/tree_pine" | "exterior/bush" | "exterior/bench" | "exterior/lamp_post",
    x: number,
    z: number,
    scale: number,
    rotY: number,
    castShadow: boolean,
  ) => {
    const mesh =
      cloneModel(key) ??
      (key === "exterior/tree_oak"
        ? createFallbackTree(false)
        : key === "exterior/tree_pine"
          ? createFallbackTree(true)
          : null);
    if (!mesh) return;
    mesh.position.set(x, groundY, z);
    mesh.scale.setScalar(scale);
    mesh.rotation.y = rotY;
    if (!castShadow) {
      mesh.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = false;
      });
    }
    root.add(mesh);
  };

  const innerRingHalfW = totalW / 2 + 3.6;
  const innerRingHalfD = totalD / 2 + 3.6;
  let treeIdx = 0;

  for (let x = cx - innerRingHalfW + 1.5; x <= cx + innerRingHalfW - 1.5; x += 6.2) {
    for (const side of [-1, 1]) {
      const z = cz + side * innerRingHalfD;
      const isPine = treeIdx % 3 === 1;
      const scale = 0.85 + ((treeIdx * 17) % 10) * 0.032;
      placeProp(isPine ? "exterior/tree_pine" : "exterior/tree_oak", x, z, scale, treeIdx * 1.1, true);
      if (treeIdx % 2 === 0) {
        placeProp("exterior/bush", x + 2.3, z - side * 0.65, 0.85 + (treeIdx % 3) * 0.14, treeIdx, false);
      }
      if (treeIdx % 3 === 0) {
        placeProp("exterior/bench", x + 3.1, z - side * 1.1, 0.92, side > 0 ? Math.PI : 0, false);
      }
      if (treeIdx % 2 === 1) {
        placeProp("exterior/lamp_post", x - 2.6, z - side * 0.9, 0.95, side > 0 ? Math.PI : 0, false);
      }
      treeIdx += 1;
    }
  }

  for (let z = cz - innerRingHalfD + 5.2; z <= cz + innerRingHalfD - 5.2; z += 6.4) {
    for (const side of [-1, 1]) {
      const x = cx + side * innerRingHalfW;
      if (Math.hypot(x - pondX, z - pondZ) < 3.8) continue;
      const isPine = treeIdx % 2 === 0;
      const scale = 0.84 + ((treeIdx * 13) % 10) * 0.03;
      placeProp(isPine ? "exterior/tree_pine" : "exterior/tree_oak", x, z, scale, treeIdx * 1.3, true);
      placeProp("exterior/bush", x - side * 0.7, z + 2.4, 0.9, treeIdx * 0.7, false);
      treeIdx += 1;
    }
  }

  const outerHalfW = roadOuterHalfW + 4.4;
  const outerHalfD = roadOuterHalfD + 4.4;
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    const tx = cx + Math.cos(a) * (outerHalfW + 3.5 + (i % 3) * 3.8);
    const tz = cz + Math.sin(a) * (outerHalfD + 3.5 + ((i + 1) % 3) * 3.8);
    const isPine = i % 2 === 0;
    placeProp(
      isPine ? "exterior/tree_pine" : "exterior/tree_oak",
      tx,
      tz,
      0.95 + (i % 4) * 0.12,
      i * 0.9,
      false,
    );
  }

  const carConfigs: Array<{
    color: number;
    lane: number;
    dir: 1 | -1;
    speed: number;
    start: number;
  }> = [
    { color: 0xef4444, lane: -1.3, dir: 1, speed: 6.2, start: 0.04 },
    { color: 0xf8fafc, lane: -1.3, dir: 1, speed: 5.5, start: 0.38 },
    { color: 0x3b82f6, lane: -1.3, dir: 1, speed: 6.8, start: 0.72 },
    { color: 0xf59e0b, lane: 1.3, dir: -1, speed: 5.9, start: 0.16 },
    { color: 0x10b981, lane: 1.3, dir: -1, speed: 6.4, start: 0.52 },
    { color: 0xa1a1aa, lane: 1.3, dir: -1, speed: 5.3, start: 0.86 },
  ];

  const cars: DrivingCar[] = [];
  for (const cfg of carConfigs) {
    const carModel = cloneModel("exterior/car", { cloneMaterials: true }) ?? createFallbackCar(cfg.color);
    tintNamedMaterial(carModel, "CarPaintMat", cfg.color);
    const wheels: THREE.Object3D[] = [];
    for (const wName of ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]) {
      const w = carModel.getObjectByName(wName);
      if (w) wheels.push(w);
    }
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

  const perimBase = 2 * ((centerHalfW * 2) + (centerHalfD * 2));
  const curPos = new THREE.Vector3();
  const aheadPos = new THREE.Vector3();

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
    dispose() {
      disposeObjectSafe(root);
    },
  };
}
