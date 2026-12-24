import * as THREE from "three";
import { getVakhterBoothRect, type Rect, type VakhterPhase, type VakhterStatus } from "@t3-office/protocol";
import { WORLD_SCALE, toWorldX, toWorldZ } from "./office3dBuilder.ts";

export interface VakhterBoothRig {
  readonly rect: Rect;
  readonly root: THREE.Group;
  readonly hitMeshes: readonly THREE.Object3D[];
  readonly worldX: number;
  readonly worldZ: number;
  readonly labelY: number;
  readonly beaconWorldY: number;
  update(status: VakhterStatus, timeSec: number, dt: number): void;
  getLightSpec(status: VakhterStatus, timeSec: number): {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly color: number;
    readonly intensity: number;
    readonly distance: number;
  };
  dispose(): void;
}

function createFrontSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#12151e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    ctx.fillStyle = "#f3f4f6";
    ctx.font = "600 46px 'Inter', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ВАХТЁР", canvas.width / 2, canvas.height / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createConsoleScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#0b111a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "rgba(52, 211, 153, 0.18)";
    ctx.fillRect(14, 14, 108, 52);
    ctx.fillStyle = "rgba(56, 189, 248, 0.18)";
    ctx.fillRect(134, 14, 108, 52);
    ctx.fillStyle = "rgba(148, 163, 184, 0.22)";
    ctx.fillRect(14, 78, 228, 16);
    ctx.fillStyle = "#34d399";
    ctx.fillRect(22, 24, 52, 6);
    ctx.fillRect(22, 38, 78, 5);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(142, 24, 64, 6);
    ctx.fillRect(142, 38, 82, 5);
    for (let i = 0; i < 6; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? "#34d399" : "#38bdf8";
      ctx.fillRect(18 + i * 36, 108, 24, 18);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PHASE_COLORS: Record<VakhterPhase, number> = {
  offline: 0x64748b,
  idle: 0x34d399,
  listening: 0x22d3ee,
  thinking: 0x3b82f6,
  speaking: 0x10b981,
  error: 0xef4444,
};

export function buildVakhterBooth3D(hallwayRect: Rect, previous?: VakhterBoothRig): VakhterBoothRig {
  const boothRect = getVakhterBoothRect(hallwayRect);
  if (previous && JSON.stringify(previous.rect) === JSON.stringify(boothRect)) return previous;
  const bw = boothRect.w * WORLD_SCALE;
  const bd = boothRect.h * WORLD_SCALE;
  const worldX = toWorldX(boothRect.x + boothRect.w / 2);
  const worldZ = toWorldZ(boothRect.y + boothRect.h / 2);

  const root = new THREE.Group();
  root.position.set(worldX, 0, worldZ);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const hitMeshes: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  const oakMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd49658, roughness: 0.54, metalness: 0.02 }),
  );
  const walnutMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9b663a, roughness: 0.58, metalness: 0.02 }),
  );
  const slateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b475c, roughness: 0.48, metalness: 0.12 }),
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x343f52, roughness: 0.48, metalness: 0.12 }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2ba68, roughness: 0.32, metalness: 0.45 }),
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdcf2ff,
      transparent: true,
      opacity: 0.16,
      roughness: 0.1,
      metalness: 0.04,
      depthWrite: false,
    }),
  );
  const matCarpet = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x394354, roughness: 0.9, metalness: 0.02 }),
  );
  const underglowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffdfb0,
      emissive: 0xffc878,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    }),
  );
  const beaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x34d399,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.15,
    }),
  );
  const ringMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const frontSignTex = createFrontSignTexture();
  disposableTextures.push(frontSignTex);
  const frontSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: frontSignTex,
      emissiveMap: frontSignTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.28,
      roughness: 0.38,
      metalness: 0.15,
    }),
  );

  const screenTex = createConsoleScreenTexture();
  disposableTextures.push(screenTex);
  const screenMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    }),
  );

  const counterH = 0.96;
  const partitionH = 1.48;
  const beaconPostH = 1.72;
  const postW = 0.068;
  const postX = bw / 2 - 0.04;
  const postZFront = bd / 2 - 0.04;
  const postZBack = -bd / 2 + 0.04;

  const platform = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bw + 0.14, 0.04, bd + 0.14)),
    matCarpet,
  );
  platform.position.y = 0.02;
  platform.receiveShadow = true;
  root.add(platform);

  const frontCounter = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bw - 0.08, counterH, 0.12)),
    oakMat,
  );
  frontCounter.position.set(0, counterH / 2 + 0.04, bd / 2 - 0.08);
  frontCounter.castShadow = true;
  frontCounter.receiveShadow = true;
  frontCounter.userData.vakhterBooth = true;
  hitMeshes.push(frontCounter);
  root.add(frontCounter);

  const frontKickplate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bw + 0.02, 0.12, 0.15)),
    darkMetalMat,
  );
  frontKickplate.position.set(0, 0.1, bd / 2 - 0.075);
  root.add(frontKickplate);

  const underglowStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bw - 0.16, 0.022, 0.024)),
    underglowMat,
  );
  underglowStrip.position.set(0, 0.17, bd / 2 - 0.008);
  root.add(underglowStrip);

  const frontSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.92, 0.2)), frontSignMat);
  frontSign.position.set(0, 0.64, bd / 2 - 0.014);
  frontSign.userData.vakhterBooth = true;
  hitMeshes.push(frontSign);
  root.add(frontSign);

  const sideSpanZ = Math.max(0.2, postZFront - postZBack);
  const sideCounterZ0 = postZBack + 0.04;
  const sideCounterZ1 = bd / 2 - 0.14;
  const sideCounterLen = Math.max(0.16, sideCounterZ1 - sideCounterZ0);
  const sideCounterMidZ = (sideCounterZ0 + sideCounterZ1) / 2;
  const glassBottomY = counterH + 0.088;
  const glassTopY = partitionH + 0.024;
  const glassH = Math.max(0.1, glassTopY - glassBottomY);

  for (const side of [-1, 1] as const) {
    const sideCounter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, counterH, sideCounterLen)),
      oakMat,
    );
    sideCounter.position.set(side * postX, counterH / 2 + 0.04, sideCounterMidZ);
    sideCounter.castShadow = true;
    sideCounter.receiveShadow = true;
    sideCounter.userData.vakhterBooth = true;
    hitMeshes.push(sideCounter);
    root.add(sideCounter);

    const sideGlass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.024, glassH, Math.max(0.12, sideSpanZ - postW))),
      glassMat,
    );
    sideGlass.position.set(side * postX, glassBottomY + glassH / 2, 0);
    root.add(sideGlass);

    const sideRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.048, 0.044, sideSpanZ)),
      darkMetalMat,
    );
    sideRail.position.set(side * postX, partitionH + 0.04, 0);
    root.add(sideRail);
  }

  const backPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(Math.max(0.2, bw - 0.08 - postW), partitionH, 0.075)),
    walnutMat,
  );
  backPanel.position.set(0, partitionH / 2 + 0.04, postZBack);
  backPanel.castShadow = true;
  backPanel.receiveShadow = true;
  root.add(backPanel);

  const backCap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(Math.max(0.2, bw - 0.08), 0.044, 0.056)),
    darkMetalMat,
  );
  backCap.position.set(0, partitionH + 0.04, postZBack);
  root.add(backCap);

  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const isBeaconCorner = sx === 1 && sz === -1;
      const h = isBeaconCorner ? beaconPostH + 0.02 : partitionH + 0.026;
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(postW, h, postW)), darkMetalMat);
      post.position.set(sx * postX, h / 2 + 0.04, sz === 1 ? postZFront : postZBack);
      post.castShadow = false;
      root.add(post);
    }
  }

  const counterTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bw + 0.14, 0.065, 0.44)),
    slateMat,
  );
  counterTop.position.set(0, counterH + 0.055, bd / 2 - 0.06);
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  counterTop.userData.vakhterBooth = true;
  hitMeshes.push(counterTop);
  root.add(counterTop);

  const counterEdge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bw + 0.15, 0.02, 0.024)),
    brassMat,
  );
  counterEdge.position.set(0, counterH + 0.075, bd / 2 + 0.155);
  root.add(counterEdge);

  const interiorDesk = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bw - 0.24, 0.05, 0.48)),
    walnutMat,
  );
  interiorDesk.position.set(0, counterH - 0.02, bd / 2 - 0.36);
  root.add(interiorDesk);

  const monitorFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.34, 0.04)),
    darkMetalMat,
  );
  monitorFrame.position.set(-0.56, counterH + 0.25, bd / 2 - 0.42);
  monitorFrame.rotation.y = 0.42;
  root.add(monitorFrame);

  const monitorScreen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.5, 0.28)), screenMat);
  monitorScreen.position.set(
    -0.56 + Math.sin(0.42) * 0.023,
    counterH + 0.25,
    bd / 2 - 0.42 + Math.cos(0.42) * 0.023,
  );
  monitorScreen.rotation.y = 0.42;
  root.add(monitorScreen);

  const monitorStand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.02, 0.03, 0.16, 10)),
    darkMetalMat,
  );
  monitorStand.position.set(-0.56, counterH + 0.06, bd / 2 - 0.44);
  root.add(monitorStand);

  const lampBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.065, 0.08, 0.03, 14)),
    darkMetalMat,
  );
  lampBase.position.set(0.68, counterH + 0.1, bd / 2 - 0.26);
  root.add(lampBase);

  const lampNeck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.012, 0.015, 0.34, 8)),
    brassMat,
  );
  lampNeck.position.set(0.68, counterH + 0.27, bd / 2 - 0.28);
  lampNeck.rotation.z = 0.24;
  root.add(lampNeck);

  const lampShade = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.11, 0.1, 14, 1, true)),
    darkMetalMat,
  );
  lampShade.position.set(0.6, counterH + 0.42, bd / 2 - 0.26);
  lampShade.rotation.z = 0.32;
  root.add(lampShade);

  const lampBulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.048, 10, 8)), underglowMat);
  lampBulb.position.set(0.6, counterH + 0.38, bd / 2 - 0.26);
  root.add(lampBulb);

  const beaconX = bw / 2 - 0.04;
  const beaconZ = -bd / 2 + 0.04;
  const beaconBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.085, 0.1, 0.05, 16)),
    darkMetalMat,
  );
  beaconBase.position.set(beaconX, beaconPostH + 0.06, beaconZ);
  root.add(beaconBase);

  const beaconDome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.085, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65)),
    beaconMat,
  );
  beaconDome.position.set(beaconX, beaconPostH + 0.08, beaconZ);
  beaconDome.userData.vakhterBooth = true;
  hitMeshes.push(beaconDome);
  root.add(beaconDome);

  const micBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 0.025, 12)),
    darkMetalMat,
  );
  micBase.position.set(-0.22, counterH + 0.1, bd / 2 - 0.04);
  root.add(micBase);

  const micStem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.008, 0.01, 0.2, 8)),
    brassMat,
  );
  micStem.position.set(-0.22, counterH + 0.2, bd / 2 - 0.06);
  micStem.rotation.x = -0.35;
  root.add(micStem);

  const micHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 10, 8)), brassMat);
  micHead.position.set(-0.22, counterH + 0.29, bd / 2 - 0.11);
  root.add(micHead);

  const phoneBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.2, 0.075, 0.18)),
    darkMetalMat,
  );
  phoneBase.position.set(0.34, counterH + 0.11, bd / 2 - 0.12);
  root.add(phoneBase);

  const phoneDial = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.015, 14)),
    brassMat,
  );
  phoneDial.position.set(0.34, counterH + 0.15, bd / 2 - 0.1);
  phoneDial.rotation.x = 0.28;
  root.add(phoneDial);

  const handsetGroup = new THREE.Group();
  const handsetBar = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.022, 0.16, 6, 8)),
    darkMetalMat,
  );
  handsetBar.rotation.z = Math.PI / 2;
  handsetGroup.add(handsetBar);
  for (const endX of [-0.095, 0.095] as const) {
    const cap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.028, 0.045, 10)),
      darkMetalMat,
    );
    cap.position.set(endX, -0.02, 0);
    handsetGroup.add(cap);
  }
  const handsetCradlePos = new THREE.Vector3(0.34, counterH + 0.18, bd / 2 - 0.14);
  const handsetCradleRot = new THREE.Euler(0, 0.12, 0);
  const handsetEarPos = new THREE.Vector3(0.18, 1.58, -0.02);
  const handsetEarRot = new THREE.Euler(0.2, -0.3, 1.32);
  handsetGroup.position.copy(handsetCradlePos);
  handsetGroup.rotation.copy(handsetCradleRot);
  root.add(handsetGroup);

  const character = new THREE.Group();
  character.position.set(0.02, 0.06, -0.1);
  character.visible = false;

  const uniformMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2c4263, roughness: 0.58, metalness: 0.08 }),
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.68 }),
  );
  const tieMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf5c8a4, roughness: 0.58 }),
  );
  const mustacheMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 }),
  );
  const mouthMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.65 }),
  );

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.86, 0);
  character.add(torsoPivot);

  const torso = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.2, 0.23, 0.54, 14)),
    uniformMat,
  );
  torso.position.y = 0.27;
  torso.castShadow = true;
  torso.userData.vakhterBooth = true;
  hitMeshes.push(torso);
  torsoPivot.add(torso);

  const shirtChest = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.18, 0.08)),
    shirtMat,
  );
  shirtChest.position.set(0, 0.42, 0.17);
  torsoPivot.add(shirtChest);

  const tie = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.16, 0.02)), tieMat);
  tie.position.set(0, 0.39, 0.212);
  torsoPivot.add(tie);

  for (const sx of [-0.17, 0.17] as const) {
    const epaulette = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.025, 0.06)), brassMat);
    epaulette.position.set(sx, 0.53, 0);
    torsoPivot.add(epaulette);
  }

  for (let b = 0; b < 3; b += 1) {
    const button = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.016, 8, 6)), brassMat);
    button.position.set(0, 0.3 - b * 0.08, 0.21);
    torsoPivot.add(button);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.59, 0);
  torsoPivot.add(headPivot);

  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.17, 16, 14)), skinMat);
  head.position.y = 0.14;
  head.castShadow = true;
  head.userData.vakhterBooth = true;
  hitMeshes.push(head);
  headPivot.add(head);

  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.02, 8, 8));
  for (const ex of [-0.058, 0.058] as const) {
    const eye = new THREE.Mesh(eyeGeo, darkMetalMat);
    eye.position.set(ex, 0.165, 0.15);
    headPivot.add(eye);
  }

  const mustache = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.019, 0.09, 4, 8)),
    mustacheMat,
  );
  mustache.rotation.z = Math.PI / 2;
  mustache.position.set(0, 0.102, 0.156);
  headPivot.add(mustache);

  const mouth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.022, 0.02)), mouthMat);
  mouth.position.set(0, 0.072, 0.154);
  headPivot.add(mouth);

  const capCrown = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.185, 0.16, 0.1, 16)),
    uniformMat,
  );
  capCrown.position.set(0, 0.285, -0.01);
  headPivot.add(capCrown);

  const capBand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.165, 0.165, 0.028, 16)),
    brassMat,
  );
  capBand.position.set(0, 0.24, -0.005);
  headPivot.add(capBand);

  const capVisor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.23, 0.022, 0.14)),
    darkMetalMat,
  );
  capVisor.position.set(0, 0.23, 0.15);
  capVisor.rotation.x = 0.16;
  headPivot.add(capVisor);

  const capBadge = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 10)),
    brassMat,
  );
  capBadge.rotation.x = Math.PI / 2;
  capBadge.position.set(0, 0.282, 0.168);
  headPivot.add(capBadge);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.23, 0.45, 0.02);
  const leftArmMesh = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.054, 0.3, 6, 8)),
    uniformMat,
  );
  leftArmMesh.position.set(0, -0.17, 0);
  leftArmPivot.add(leftArmMesh);
  torsoPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.23, 0.45, 0.02);
  const rightArmMesh = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.054, 0.3, 6, 8)),
    uniformMat,
  );
  rightArmMesh.position.set(0, -0.17, 0);
  rightArmPivot.add(rightArmMesh);
  torsoPivot.add(rightArmPivot);

  root.add(character);

  const signalRings: THREE.Mesh[] = [];
  const ringGeo = trackGeo(new THREE.RingGeometry(0.22, 0.265, 32));
  for (let i = 0; i < 3; i += 1) {
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.visible = false;
    root.add(ring);
    signalRings.push(ring);
  }

  let phoneBlend = 0;
  let leanBlend = 0;

  root.updateMatrixWorld(true);

  return {
    rect: boothRect,
    root,
    hitMeshes,
    worldX,
    worldZ,
    labelY: 2.38,
    beaconWorldY: beaconPostH + 0.18,

    update(status: VakhterStatus, timeSec: number, dt: number): void {
      const phase = status.phase;
      character.visible = phase !== "offline";
      const smooth = Math.min(1, dt * 7);
      const targetPhone = phase === "thinking" ? 1 : 0;
      const targetLean = phase === "listening" || phase === "speaking" ? 1 : 0;
      phoneBlend += (targetPhone - phoneBlend) * smooth;
      leanBlend += (targetLean - leanBlend) * smooth;

      const phaseColor = PHASE_COLORS[phase];
      beaconMat.color.setHex(phaseColor);
      beaconMat.emissive.setHex(phaseColor);
      ringMat.color.setHex(phaseColor);

      if (phase === "offline") {
        beaconMat.emissiveIntensity = 0.15;
        underglowMat.emissiveIntensity = 0.65;
        frontSignMat.emissiveIntensity = 0.24;
      } else if (phase === "idle") {
        beaconMat.emissiveIntensity = 0.7 + Math.sin(timeSec * 2.2) * 0.25;
        underglowMat.emissiveIntensity = 0.95;
        frontSignMat.emissiveIntensity = 0.42;
      } else if (phase === "listening") {
        beaconMat.emissiveIntensity = 1.5 + Math.sin(timeSec * 7.5) * 0.55;
        underglowMat.emissiveIntensity = 1.15;
        frontSignMat.emissiveIntensity = 0.62;
      } else if (phase === "thinking") {
        beaconMat.emissiveIntensity = 1.65 + Math.sin(timeSec * 10) * 0.6;
        underglowMat.emissiveIntensity = 1.1;
        frontSignMat.emissiveIntensity = 0.58;
      } else if (phase === "speaking") {
        beaconMat.emissiveIntensity = 1.75 + Math.sin(timeSec * 12) * 0.5;
        underglowMat.emissiveIntensity = 1.25;
        frontSignMat.emissiveIntensity = 0.72;
      } else {
        beaconMat.emissiveIntensity = 1.9 * (0.5 + 0.5 * Math.sin(timeSec * 18));
        underglowMat.emissiveIntensity = 0.85;
        frontSignMat.emissiveIntensity = 0.45;
      }

      torsoPivot.rotation.x = leanBlend * 0.16 + Math.sin(timeSec * 1.6) * 0.015;
      torsoPivot.position.y = 0.86 + Math.sin(timeSec * 1.6) * 0.01;

      if (phase === "offline") {
        headPivot.rotation.x = 0.1 + Math.sin(timeSec * 0.9) * 0.04;
        headPivot.rotation.y = Math.sin(timeSec * 0.5) * 0.12;
        headPivot.rotation.z = 0.03;
        mouth.scale.y = 0.45;
      } else if (phase === "idle") {
        headPivot.rotation.x = 0.02;
        headPivot.rotation.y = Math.sin(timeSec * 0.85) * 0.36;
        headPivot.rotation.z = 0;
        mouth.scale.y = 0.5;
      } else if (phase === "listening") {
        headPivot.rotation.x = -0.05;
        headPivot.rotation.y = Math.sin(timeSec * 2.4) * 0.12;
        headPivot.rotation.z = 0.16;
        mouth.scale.y = 0.55;
      } else if (phase === "thinking") {
        headPivot.rotation.x = 0.04 + Math.sin(timeSec * 4.2) * 0.08;
        headPivot.rotation.y = -0.14 + Math.sin(timeSec * 1.9) * 0.1;
        headPivot.rotation.z = -0.1;
        mouth.scale.y = 0.5 + Math.abs(Math.sin(timeSec * 6.5)) * 0.7;
      } else if (phase === "speaking") {
        headPivot.rotation.x = -0.02 + Math.sin(timeSec * 5.2) * 0.06;
        headPivot.rotation.y = Math.sin(timeSec * 2.8) * 0.18;
        headPivot.rotation.z = Math.sin(timeSec * 3.1) * 0.05;
        mouth.scale.y = 0.6 + Math.abs(Math.sin(timeSec * 15)) * 1.8;
      } else {
        headPivot.rotation.x = 0.05;
        headPivot.rotation.y = Math.sin(timeSec * 20) * 0.28;
        headPivot.rotation.z = 0;
        mouth.scale.y = 0.5;
      }

      const rightArmPhoneX = -2.25;
      const rightArmPhoneZ = -0.45;
      const rightArmIdleX = phase === "speaking" ? -0.85 + Math.sin(timeSec * 7.5) * 0.25 : -0.42;
      const rightArmIdleZ = phase === "speaking" ? -0.18 : -0.08;
      rightArmPivot.rotation.x = rightArmIdleX + (rightArmPhoneX - rightArmIdleX) * phoneBlend;
      rightArmPivot.rotation.z = rightArmIdleZ + (rightArmPhoneZ - rightArmIdleZ) * phoneBlend;

      if (phase === "listening") {
        leftArmPivot.rotation.x = -1.65;
        leftArmPivot.rotation.z = 0.42;
      } else if (phase === "thinking") {
        leftArmPivot.rotation.x = -0.78 + Math.sin(timeSec * 12) * 0.12;
        leftArmPivot.rotation.z = 0.12;
      } else if (phase === "speaking") {
        leftArmPivot.rotation.x = -0.95 + Math.cos(timeSec * 6.4) * 0.28;
        leftArmPivot.rotation.z = 0.22;
      } else {
        leftArmPivot.rotation.x = -0.45;
        leftArmPivot.rotation.z = 0.08;
      }

      handsetGroup.position.lerpVectors(handsetCradlePos, handsetEarPos, phoneBlend);
      handsetGroup.rotation.set(
        handsetCradleRot.x + (handsetEarRot.x - handsetCradleRot.x) * phoneBlend,
        handsetCradleRot.y + (handsetEarRot.y - handsetCradleRot.y) * phoneBlend,
        handsetCradleRot.z + (handsetEarRot.z - handsetCradleRot.z) * phoneBlend,
      );

      const showRings = phase === "listening" || phase === "thinking" || phase === "speaking";
      if (!showRings) {
        for (const ring of signalRings) {
          ring.visible = false;
        }
      } else {
        ringMat.opacity = 0.65;
        const speed = phase === "speaking" ? 1.55 : phase === "thinking" ? 1.15 : 0.95;
        for (let i = 0; i < signalRings.length; i += 1) {
          const ring = signalRings[i]!;
          ring.visible = true;
          const cycle = (timeSec * speed + i / signalRings.length) % 1;
          if (phase === "thinking") {
            ring.rotation.set(-Math.PI / 2, 0, 0);
            ring.position.set(beaconX, beaconPostH + 0.18 + cycle * 0.85, beaconZ);
            const scale = 0.55 + cycle * 2.1;
            ring.scale.set(scale, scale, 1);
          } else if (phase === "speaking") {
            ring.rotation.set(0, 0, 0);
            ring.position.set(0, counterH + 0.44, bd / 2 + 0.16 + cycle * 0.9);
            const scale = 0.45 + cycle * 2.2;
            ring.scale.set(scale, scale, 1);
          } else {
            ring.rotation.set(0, 0, 0);
            ring.position.set(0, counterH + 0.44, bd / 2 + 0.16 + (1 - cycle) * 0.7);
            const scale = 0.4 + (1 - cycle) * 1.9;
            ring.scale.set(scale, scale, 1);
          }
          ring.updateMatrixWorld(true);
        }
      }

      character.updateMatrixWorld(true);
      handsetGroup.updateMatrixWorld(true);
    },

    getLightSpec(status: VakhterStatus, timeSec: number) {
      const phase = status.phase;
      const color =
        phase === "offline" || phase === "idle" ? 0xffdfb2 : PHASE_COLORS[phase];
      const baseIntensity =
        phase === "offline"
          ? 1.15
          : phase === "idle"
            ? 1.45
            : 2.0 + Math.sin(timeSec * 8) * 0.35;
      return {
        x: worldX + 0.2,
        y: 2.05,
        z: worldZ + bd * 0.45,
        color,
        intensity: baseIntensity,
        distance: 6.5,
      };
    },

    dispose(): void {
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      for (const t of disposableTextures) t.dispose();
    },
  };
}
