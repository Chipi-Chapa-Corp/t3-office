import * as THREE from "three";
import type { OfficeLayout, OfficeZone, T3ThreadStatus } from "@t3-office/protocol";

export const WORLD_SCALE = 0.04;

export function toWorldX(layoutX: number): number {
  return layoutX * WORLD_SCALE;
}

export function toWorldZ(layoutY: number): number {
  return layoutY * WORLD_SCALE;
}

export function toLayoutX(worldX: number): number {
  return worldX / WORLD_SCALE;
}

export function toLayoutY(worldZ: number): number {
  return worldZ / WORLD_SCALE;
}

export interface AnimatedAgentRig {
  readonly zoneId: string;
  readonly status: T3ThreadStatus | null;
  readonly root: THREE.Group;
  readonly head: THREE.Group;
  readonly leftArm: THREE.Group;
  readonly rightArm: THREE.Group;
  readonly monitorMaterials: THREE.MeshStandardMaterial[];
  readonly statusBadge: THREE.Sprite;
  readonly workHalo: THREE.Group | null;
  readonly doneRing: THREE.Mesh | null;
  readonly floorGlowMat: THREE.MeshBasicMaterial;
}

export interface BuiltOfficeWorld {
  readonly root: THREE.Group;
  readonly agentRigs: AnimatedAgentRig[];
  readonly newRoomSpinner: THREE.Group;
  readonly zoneFloorMats: Map<string, THREE.MeshBasicMaterial>;
  dispose(): void;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const rr = Math.min(r, w / 2, h / 2);
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + h - rr);
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  s.lineTo(x + rr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  return s;
}

function createBeveledSlab(w: number, d: number, height: number, radius: number): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(w, d, radius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: Math.min(0.03, height * 0.3),
    bevelSize: Math.min(0.03, radius * 0.35),
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createParquetTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const albedo = document.createElement("canvas");
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d")!;

  ctx.fillStyle = "#c99f72";
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#888888";
  bctx.fillRect(0, 0, size, size);

  const plankH = 32;
  const tones = ["#c89d70", "#d3aa7e", "#be9265", "#cfa578", "#c29668", "#d6ae83", "#b88c5e", "#cca174"];
  for (let row = 0; row < size / plankH; row += 1) {
    const y = row * plankH;
    const split1 = ((row * 137 + 53) % 240) + 40;
    const split2 = split1 + 220;
    const segments = [
      [0, split1],
      [split1, Math.min(size, split2)],
      [Math.min(size, split2), size],
    ];
    for (let s = 0; s < segments.length; s += 1) {
      const [x0, x1] = segments[s]!;
      if (x1! <= x0!) continue;
      ctx.fillStyle = tones[(row * 3 + s) % tones.length]!;
      ctx.fillRect(x0!, y, x1! - x0!, plankH);

      for (let g = 0; g < 6; g += 1) {
        ctx.fillStyle = g % 2 === 0 ? "rgba(92,55,24,0.06)" : "rgba(255,244,226,0.06)";
        ctx.fillRect(x0! + 2, y + 3 + g * 4.5, x1! - x0! - 4, 1.5);
      }

      bctx.fillStyle = s % 2 === 0 ? "#959595" : "#808080";
      bctx.fillRect(x0! + 1, y + 1, x1! - x0! - 2, plankH - 2);
    }

    ctx.fillStyle = "rgba(65, 38, 16, 0.28)";
    ctx.fillRect(0, y + plankH - 1.5, size, 1.5);
    bctx.fillStyle = "#303030";
    bctx.fillRect(0, y + plankH - 1.5, size, 1.5);

    ctx.fillRect(split1, y, 1.5, plankH);
    bctx.fillRect(split1, y, 1.5, plankH);
    if (split2 < size) {
      ctx.fillRect(split2, y, 1.5, plankH);
      bctx.fillRect(split2, y, 1.5, plankH);
    }
  }

  const map = new THREE.CanvasTexture(albedo);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = 8;

  return { map, bump };
}

function createTerrazzoTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#e8e4dc";
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = "#e1dcd3";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillRect(256, 256, 256, 256);

  ctx.strokeStyle = "rgba(110, 102, 92, 0.14)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);
  ctx.strokeRect(257, 257, 254, 254);

  const chips = ["#c4b7a6", "#9ca3af", "#d6c7b2", "#78716c", "#b48a64", "#cbd5e1"];
  for (let i = 0; i < 240; i += 1) {
    ctx.fillStyle = chips[i % chips.length]!;
    const cx = (i * 97 + 23) % (size - 12);
    const cy = (i * 173 + 41) % (size - 12);
    const w = 3 + (i % 5);
    const h = 2 + ((i * 3) % 4);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i % 7) * 0.45);
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createMonitorCodeTexture(status: T3ThreadStatus | null): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0b1120";
  ctx.fillRect(0, 0, 256, 144);

  ctx.fillStyle = "#162033";
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillStyle = "#ef4444";
  ctx.beginPath();
  ctx.arc(10, 9, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f59e0b";
  ctx.beginPath();
  ctx.arc(20, 9, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#22c55e";
  ctx.beginPath();
  ctx.arc(30, 9, 3, 0, Math.PI * 2);
  ctx.fill();

  const accent =
    status === "running" || status === "starting" || status === "preparing"
      ? "#38bdf8"
      : status === "completed"
        ? "#34d399"
        : status === "waiting" || status === "queued"
          ? "#fbbf24"
          : status === "failed"
            ? "#f87171"
            : "#64748b";

  ctx.fillStyle = "#111a2c";
  ctx.fillRect(0, 18, 44, 126);
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = i === 1 ? accent : "#334155";
    ctx.fillRect(8, 28 + i * 16, 26, 5);
  }

  const lineColors = [accent, "#cbd5e1", "#818cf8", "#34d399", "#94a3b8", accent, "#e2e8f0"];
  for (let i = 0; i < 9; i += 1) {
    const indent = (i % 3) * 14;
    const width = 50 + ((i * 43) % 115);
    ctx.fillStyle = lineColors[i % lineColors.length]!;
    ctx.fillRect(54 + indent, 28 + i * 11, Math.min(188 - indent, width), 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, "rgba(8, 12, 22, 0.48)");
  grad.addColorStop(0.6, "rgba(8, 12, 22, 0.18)");
  grad.addColorStop(1, "rgba(8, 12, 22, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export function createTextSprite(
  text: string,
  options?: {
    bg?: string;
    border?: string;
    color?: string;
    fontSize?: number;
    scaleY?: number;
  },
): THREE.Sprite {
  const fontSize = options?.fontSize ?? 28;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = `700 ${fontSize}px Inter, -apple-system, sans-serif`;
  const textW = ctx.measureText(text).width;
  const padX = 28;
  const padY = 16;
  canvas.width = Math.max(96, Math.ceil(textW + padX * 2));
  canvas.height = Math.ceil(fontSize + padY * 2);

  ctx.font = `700 ${fontSize}px Inter, -apple-system, sans-serif`;
  ctx.fillStyle = options?.bg ?? "rgba(15, 23, 42, 0.9)";
  ctx.beginPath();
  ctx.roundRect(3, 3, canvas.width - 6, canvas.height - 6, canvas.height / 2);
  ctx.fill();

  if (options?.border) {
    ctx.strokeStyle = options.border;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  ctx.fillStyle = options?.color ?? "#f8fafc";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  const scaleY = options?.scaleY ?? 0.62;
  const aspect = canvas.width / canvas.height;
  sprite.scale.set(scaleY * aspect, scaleY, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function statusMeta(status: T3ThreadStatus | null): {
  label: string;
  bg: string;
  border: string;
  color: string;
  glowHex: number;
  emissiveIntensity: number;
} {
  switch (status) {
    case "running":
    case "starting":
    case "preparing":
      return {
        label: "⚡ WORKING",
        bg: "rgba(3, 105, 161, 0.95)",
        border: "#38bdf8",
        color: "#e0f2fe",
        glowHex: 0x38bdf8,
        emissiveIntensity: 0.95,
      };
    case "completed":
      return {
        label: "✓ DONE",
        bg: "rgba(6, 95, 70, 0.96)",
        border: "#34d399",
        color: "#d1fae5",
        glowHex: 0x10b981,
        emissiveIntensity: 0.72,
      };
    case "waiting":
    case "queued":
      return {
        label: "⏳ WAITING",
        bg: "rgba(146, 64, 14, 0.95)",
        border: "#fbbf24",
        color: "#fef3c7",
        glowHex: 0xf59e0b,
        emissiveIntensity: 0.65,
      };
    case "failed":
      return {
        label: "! ERROR",
        bg: "rgba(153, 27, 27, 0.96)",
        border: "#f87171",
        color: "#fee2e2",
        glowHex: 0xef4444,
        emissiveIntensity: 0.85,
      };
    default:
      return {
        label: "💤 IDLE",
        bg: "rgba(30, 41, 59, 0.84)",
        border: "rgba(148, 163, 184, 0.45)",
        color: "#cbd5e1",
        glowHex: 0x475569,
        emissiveIntensity: 0.25,
      };
  }
}

function createSculptedPlant(): THREE.Group {
  const g = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: 0xc26d48, roughness: 0.55 });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.24, 0.52, 20), potMat);
  pot.position.y = 0.26;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 10, 24), potMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.52;
  g.add(rim);

  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.33, 0.33, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.95 }),
  );
  soil.position.y = 0.5;
  g.add(soil);

  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.42 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x40916c, roughness: 0.38 });
  const leafGeo = new THREE.SphereGeometry(0.24, 14, 12);
  leafGeo.scale(1.25, 0.36, 0.85);

  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    const stemH = 0.45 + (i % 3) * 0.16;
    const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? leafMatA : leafMatB);
    const dist = 0.2 + (i % 2) * 0.12;
    leaf.position.set(Math.cos(angle) * dist, 0.52 + stemH, Math.sin(angle) * dist);
    leaf.rotation.y = -angle;
    leaf.rotation.z = -0.35;
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

function createBookshelf(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x7c5130, roughness: 0.55 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 0.08), wood);
  back.position.set(0, 0.85, -0.18);
  back.castShadow = true;
  g.add(back);

  for (const sx of [-0.82, 0.82]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.7, 0.42), wood);
    side.position.set(sx, 0.85, 0);
    side.castShadow = true;
    g.add(side);
  }

  const bookColors = [0x38bdf8, 0xf472b6, 0xfbbf24, 0x34d399, 0xa78bfa, 0xfb7185, 0xe2e8f0];
  for (let shelf = 0; shelf < 4; shelf += 1) {
    const sy = 0.12 + shelf * 0.5;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.06, 0.42), wood);
    board.position.set(0, sy, 0);
    board.receiveShadow = true;
    g.add(board);

    if (shelf < 3) {
      let bx = -0.68;
      for (let b = 0; b < 7 && bx < 0.62; b += 1) {
        const bw = 0.09 + ((b + shelf) % 2) * 0.04;
        const bh = 0.28 + ((b * 3 + shelf) % 3) * 0.05;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(bw, bh, 0.28),
          new THREE.MeshStandardMaterial({
            color: bookColors[(b + shelf * 2) % bookColors.length]!,
            roughness: 0.6,
          }),
        );
        book.position.set(bx + bw / 2, sy + 0.03 + bh / 2, 0.02);
        book.castShadow = true;
        g.add(book);
        bx += bw + 0.04;
      }
    }
  }
  return g;
}

function createLoungeArea(hallCX: number, hallCZ: number, hallW: number): THREE.Group {
  const g = new THREE.Group();
  const baseX = hallCX - hallW / 2 + 5.2;

  const rugGeo = createBeveledSlab(6.4, 4.0, 0.04, 0.45);
  const rug = new THREE.Mesh(
    rugGeo,
    new THREE.MeshStandardMaterial({ color: 0x5c7a6c, roughness: 0.92 }),
  );
  rug.position.set(baseX, 0.01, hallCZ);
  rug.receiveShadow = true;
  g.add(rug);

  const sofaFabric = new THREE.MeshStandardMaterial({ color: 0x3b536b, roughness: 0.85 });
  const cushionFabric = new THREE.MeshStandardMaterial({ color: 0x4e6c88, roughness: 0.82 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0xe6a15c, roughness: 0.8 });

  const sofaBase = new THREE.Mesh(createBeveledSlab(3.4, 1.2, 0.42, 0.2), sofaFabric);
  sofaBase.position.set(baseX, 0.14, hallCZ - 1.1);
  sofaBase.castShadow = true;
  sofaBase.receiveShadow = true;
  g.add(sofaBase);

  const sofaBack = new THREE.Mesh(createBeveledSlab(3.4, 0.34, 0.78, 0.15), sofaFabric);
  sofaBack.position.set(baseX, 0.45, hallCZ - 1.54);
  sofaBack.castShadow = true;
  g.add(sofaBack);

  for (const ax of [-1.62, 1.62]) {
    const arm = new THREE.Mesh(createBeveledSlab(0.28, 1.2, 0.62, 0.12), sofaFabric);
    arm.position.set(baseX + ax, 0.2, hallCZ - 1.1);
    arm.castShadow = true;
    g.add(arm);
  }

  for (const cx of [-0.75, 0.75]) {
    const cush = new THREE.Mesh(createBeveledSlab(1.42, 0.95, 0.18, 0.16), cushionFabric);
    cush.position.set(baseX + cx, 0.55, hallCZ - 1.0);
    cush.castShadow = true;
    g.add(cush);
  }

  const pillow = new THREE.Mesh(createBeveledSlab(0.46, 0.18, 0.38, 0.12), pillowMat);
  pillow.position.set(baseX - 1.15, 0.7, hallCZ - 1.26);
  pillow.rotation.y = 0.28;
  pillow.rotation.x = -0.2;
  pillow.castShadow = true;
  g.add(pillow);

  const tableTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 0.08, 28),
    new THREE.MeshStandardMaterial({ color: 0x99653c, roughness: 0.45 }),
  );
  tableTop.position.set(baseX, 0.5, hallCZ + 0.65);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  g.add(tableTop);

  const tablePedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.36, 0.48, 16),
    new THREE.MeshStandardMaterial({ color: 0x263142, metalness: 0.5, roughness: 0.35 }),
  );
  tablePedestal.position.set(baseX, 0.24, hallCZ + 0.65);
  tablePedestal.castShadow = true;
  g.add(tablePedestal);

  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.09, 0.18, 14),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 }),
  );
  mug.position.set(baseX + 0.28, 0.63, hallCZ + 0.55);
  g.add(mug);

  const coffeeBarX = baseX + 4.4;
  const counter = new THREE.Mesh(
    createBeveledSlab(1.8, 0.9, 1.02, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 }),
  );
  counter.position.set(coffeeBarX, 0.02, hallCZ - 1.35);
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  const espresso = new THREE.Mesh(
    createBeveledSlab(0.65, 0.5, 0.55, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.2 }),
  );
  espresso.position.set(coffeeBarX - 0.3, 1.05, hallCZ - 1.35);
  espresso.castShadow = true;
  g.add(espresso);

  const p1 = createSculptedPlant();
  p1.position.set(baseX - 2.65, 0, hallCZ - 1.35);
  g.add(p1);

  const p2 = createSculptedPlant();
  p2.position.set(baseX + 2.75, 0, hallCZ + 1.35);
  g.add(p2);

  return g;
}

function createSwivelChair(): THREE.Group {
  const g = new THREE.Group();
  const chrome = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 });
  const cushion = new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.72 });

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.45, 12), chrome);
  stem.position.y = 0.26;
  g.add(stem);

  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.32, 4, 8), chrome);
    spoke.rotation.z = Math.PI / 2;
    spoke.rotation.y = a;
    spoke.position.set(Math.cos(a) * 0.16, 0.06, Math.sin(a) * 0.16);
    g.add(spoke);
  }

  const seat = new THREE.Mesh(createBeveledSlab(0.76, 0.72, 0.12, 0.18), cushion);
  seat.position.set(0, 0.48, 0);
  seat.castShadow = true;
  g.add(seat);

  const back = new THREE.Mesh(createBeveledSlab(0.72, 0.12, 0.74, 0.14), cushion);
  back.position.set(0, 0.62, -0.34);
  back.rotation.x = -0.08;
  back.castShadow = true;
  g.add(back);

  return g;
}

function createDeskLamp(): THREE.Group {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4a359, metalness: 0.82, roughness: 0.25 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.05, 16), brass);
  base.position.y = 0.025;
  g.add(base);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.46, 10), brass);
  stem.position.set(0, 0.26, -0.03);
  stem.rotation.x = 0.18;
  g.add(stem);

  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.18, 16, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xfff3d6,
      emissive: 0xffc978,
      emissiveIntensity: 1.2,
      roughness: 0.3,
      side: THREE.DoubleSide,
    }),
  );
  shade.position.set(0, 0.48, 0.04);
  shade.rotation.x = 0.35;
  g.add(shade);

  return g;
}

function buildWorkstation(zone: OfficeZone, isMain: boolean): {
  group: THREE.Group;
  rig: AnimatedAgentRig;
} {
  const group = new THREE.Group();
  const cx = toWorldX(zone.rect.x + zone.rect.w / 2);
  const cz = toWorldZ(zone.rect.y + zone.rect.h / 2);
  const zw = zone.rect.w * WORLD_SCALE;
  const zd = zone.rect.h * WORLD_SCALE;

  group.position.set(cx, 0, cz);

  const meta = statusMeta(zone.status);
  const floorGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(zone.accentColor),
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
  });
  const padGeo = createRoundedRectShape(zw - 0.35, zd - 0.35, 0.35);
  const floorPad = new THREE.Mesh(new THREE.ShapeGeometry(padGeo), floorGlowMat);
  floorPad.rotation.x = -Math.PI / 2;
  floorPad.position.y = 0.025;
  group.add(floorPad);

  if (isMain) {
    const slatWall = new THREE.Group();
    const felt = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(zw - 0.4, 6.2), 1.75, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1e2533, roughness: 0.95 }),
    );
    felt.position.set(0, 0.88, -zd / 2 + 0.08);
    slatWall.add(felt);

    const slatMat = new THREE.MeshStandardMaterial({ color: 0x8a5b36, roughness: 0.55 });
    const slatW = Math.min(zw - 0.6, 6.0);
    const count = Math.floor(slatW / 0.24);
    for (let i = 0; i < count; i += 1) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.72, 0.07), slatMat);
      slat.position.set(-slatW / 2 + 0.12 + i * 0.24, 0.88, -zd / 2 + 0.14);
      slat.castShadow = true;
      slatWall.add(slat);
    }
    group.add(slatWall);
  } else {
    const acousticMat = new THREE.MeshStandardMaterial({ color: 0x4b5a6e, roughness: 0.88 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.7,
      roughness: 0.25,
    });
    const h = 1.28;
    const t = 0.1;

    const back = new THREE.Mesh(createBeveledSlab(zw - 0.16, t, h, 0.04), acousticMat);
    back.position.set(0, 0, -zd / 2 + 0.1);
    back.castShadow = true;
    back.receiveShadow = true;
    group.add(back);

    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(zw - 0.16, 0.045, t + 0.02), trimMat);
    backTrim.position.set(0, h + 0.02, -zd / 2 + 0.1);
    group.add(backTrim);

    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(createBeveledSlab(t, zd * 0.68, h, 0.04), acousticMat);
      panel.position.set(side * (zw / 2 - 0.1), 0, -zd * 0.14);
      panel.castShadow = true;
      panel.receiveShadow = true;
      group.add(panel);
    }
  }

  const deskW = isMain ? Math.min(zw - 1.4, 5.2) : Math.min(zw - 0.9, 3.1);
  const deskD = isMain ? 1.5 : 1.18;
  const deskY = 0.88;
  const deskZ = isMain ? 0.56 : 0.42;

  const oakMat = new THREE.MeshStandardMaterial({
    color: isMain ? 0xa36f45 : 0xb37f54,
    roughness: 0.42,
    metalness: 0.04,
  });
  const metalLegMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    metalness: 0.75,
    roughness: 0.28,
  });

  const deskTop = new THREE.Mesh(createBeveledSlab(deskW, deskD, 0.1, 0.14), oakMat);
  deskTop.position.set(0, deskY, deskZ);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  group.add(deskTop);

  for (const lx of [-deskW / 2 + 0.22, deskW / 2 - 0.22]) {
    for (const lz of [deskZ - deskD / 2 + 0.18, deskZ + deskD / 2 - 0.18]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, deskY, 12), metalLegMat);
      leg.position.set(lx, deskY / 2, lz);
      leg.castShadow = true;
      group.add(leg);
    }
  }

  const screenTex = createMonitorCodeTexture(zone.status);
  const monitorMaterials: THREE.MeshStandardMaterial[] = [];
  const monitorOffsets = isMain ? [-0.74, 0.74] : [0];
  for (const mx of monitorOffsets) {
    const monW = isMain ? 1.24 : 1.04;
    const bezel = new THREE.Mesh(
      createBeveledSlab(monW, 0.07, 0.72, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.4 }),
    );
    bezel.position.set(mx, deskY + 0.22, deskZ + 0.16);
    bezel.castShadow = true;
    group.add(bezel);

    const screenMat = new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: meta.emissiveIntensity,
      roughness: 0.18,
    });
    monitorMaterials.push(screenMat);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(monW - 0.1, 0.62), screenMat);
    screen.position.set(mx, deskY + 0.58, deskZ + 0.115);
    screen.rotation.y = Math.PI;
    group.add(screen);

    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.22, 10), metalLegMat);
    stand.position.set(mx, deskY + 0.16, deskZ + 0.18);
    group.add(stand);
  }

  const keyboard = new THREE.Mesh(
    createBeveledSlab(0.92, 0.32, 0.035, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }),
  );
  keyboard.position.set(0, deskY + 0.1, deskZ - 0.26);
  group.add(keyboard);

  if (isMain) {
    const lamp = createDeskLamp();
    lamp.position.set(-deskW / 2 + 0.42, deskY + 0.1, deskZ + 0.18);
    lamp.rotation.y = 0.5;
    group.add(lamp);
  }

  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.085, 0.18, 14),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 }),
  );
  mug.position.set(deskW / 2 - 0.36, deskY + 0.19, deskZ - 0.14);
  group.add(mug);

  const seatZ = deskZ - 0.94;
  const chair = createSwivelChair();
  chair.position.set(0, 0, seatZ);
  group.add(chair);

  const agentRoot = new THREE.Group();
  agentRoot.position.set(0, 0.6, seatZ + 0.04);

  const accentColor = new THREE.Color(zone.accentColor);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    roughness: 0.35,
    clearcoat: 0.25,
    clearcoatRoughness: 0.3,
  });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.32, 10, 18), bodyMat);
  torso.position.y = 0.38;
  torso.castShadow = true;
  agentRoot.add(torso);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.96, 0);
  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 22, 18),
    new THREE.MeshPhysicalMaterial({
      color: 0xf1f5f9,
      roughness: 0.28,
      clearcoat: 0.35,
    }),
  );
  headMesh.scale.set(1.06, 0.96, 1.0);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const visor = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.085, 0.26, 8, 14),
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1120,
      emissive: meta.glowHex,
      emissiveIntensity: meta.emissiveIntensity * 0.9,
      roughness: 0.08,
      clearcoat: 1,
    }),
  );
  visor.rotation.z = Math.PI / 2;
  visor.position.set(0, 0.02, 0.21);
  headGroup.add(visor);

  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.29, 0.032, 8, 24, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.5 }),
  );
  band.position.y = 0.03;
  headGroup.add(band);

  for (const sx of [-0.3, 0.3]) {
    const earcup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.07, 14),
      new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.3, metalness: 0.3 }),
    );
    earcup.rotation.z = Math.PI / 2;
    earcup.position.set(sx, 0.02, 0);
    headGroup.add(earcup);
  }
  agentRoot.add(headGroup);

  const makeAgentArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.34, 0.56, 0.04);
    const arm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.08, 0.3, 8, 12),
      new THREE.MeshPhysicalMaterial({
        color: accentColor.clone().multiplyScalar(0.86),
        roughness: 0.38,
        clearcoat: 0.2,
      }),
    );
    arm.position.set(0, -0.18, 0.1);
    arm.castShadow = true;
    pivot.add(arm);
    return pivot;
  };

  const leftArm = makeAgentArm(-1);
  const rightArm = makeAgentArm(1);
  agentRoot.add(leftArm);
  agentRoot.add(rightArm);
  group.add(agentRoot);

  let workHalo: THREE.Group | null = null;
  const isWorking =
    zone.status === "running" || zone.status === "starting" || zone.status === "preparing";
  if (isWorking) {
    workHalo = new THREE.Group();
    workHalo.position.set(0, 2.38, seatZ);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.035, 10, 28),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.4,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    workHalo.add(ring);
    for (let k = 0; k < 3; k += 1) {
      const angle = (k / 3) * Math.PI * 2;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 12, 12),
        new THREE.MeshStandardMaterial({
          color: 0xbae6fd,
          emissive: 0x38bdf8,
          emissiveIntensity: 1.8,
        }),
      );
      orb.position.set(Math.cos(angle) * 0.48, 0.06, Math.sin(angle) * 0.48);
      workHalo.add(orb);
    }
    group.add(workHalo);
  }

  let doneRing: THREE.Mesh | null = null;
  if (zone.status === "completed") {
    doneRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.04, 10, 28),
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 1.3,
      }),
    );
    doneRing.rotation.x = Math.PI / 2;
    doneRing.position.set(0, 2.36, seatZ);
    group.add(doneRing);
  }

  const statusBadge = createTextSprite(meta.label, {
    bg: meta.bg,
    border: meta.border,
    color: meta.color,
    fontSize: 24,
    scaleY: 0.5,
  });
  statusBadge.position.set(0, 2.95, seatZ);
  group.add(statusBadge);

  if (!isMain) {
    const shortTitle = zone.label.length > 16 ? `${zone.label.slice(0, 15)}…` : zone.label;
    const namePlate = createTextSprite(shortTitle, {
      bg: "rgba(15, 23, 42, 0.88)",
      border: zone.accentColor,
      color: "#f8fafc",
      fontSize: 22,
      scaleY: 0.44,
    });
    namePlate.position.set(0, 1.85, deskZ + 0.58);
    group.add(namePlate);
  }

  return {
    group,
    rig: {
      zoneId: zone.id,
      status: zone.status,
      root: agentRoot,
      head: headGroup,
      leftArm,
      rightArm,
      monitorMaterials,
      statusBadge,
      workHalo,
      doneRing,
      floorGlowMat,
    },
  };
}

function addGlassRoomWalls(
  group: THREE.Group,
  room: {
    x: number;
    z: number;
    w: number;
    d: number;
    doorX: number;
    doorW: number;
    doorOnBottom: boolean;
  },
): void {
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.5 });
  const mullionMat = new THREE.MeshStandardMaterial({
    color: 0x1b2332,
    metalness: 0.65,
    roughness: 0.3,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbe7ff,
    transparent: true,
    opacity: 0.2,
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1,
  });

  const t = 0.14;
  const lowH = 0.48;
  const glassH = 1.42;

  const addSegment = (cx: number, cz: number, sx: number, sz: number) => {
    if (sx <= 0.05 && sz <= 0.05) return;
    const base = new THREE.Mesh(new THREE.BoxGeometry(sx, lowH, sz), baseMat);
    base.position.set(cx, lowH / 2, cz);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.98, glassH, sz * 0.98), glassMat);
    glass.position.set(cx, lowH + glassH / 2, cz);
    group.add(glass);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.07, sz), mullionMat);
    rail.position.set(cx, lowH + glassH + 0.035, cz);
    group.add(rail);
  };

  const left = room.x;
  const right = room.x + room.w;
  const top = room.z;
  const bottom = room.z + room.d;

  addSegment(left, top + room.d / 2, t, room.d);
  addSegment(right, top + room.d / 2, t, room.d);

  const doorLeft = room.doorX;
  const doorRight = room.doorX + room.doorW;

  if (room.doorOnBottom) {
    addSegment(left + room.w / 2, top, room.w, t);
    const seg1W = Math.max(0, doorLeft - left);
    const seg2W = Math.max(0, right - doorRight);
    if (seg1W > 0.1) addSegment(left + seg1W / 2, bottom, seg1W, t);
    if (seg2W > 0.1) addSegment(doorRight + seg2W / 2, bottom, seg2W, t);
  } else {
    addSegment(left + room.w / 2, bottom, room.w, t);
    const seg1W = Math.max(0, doorLeft - left);
    const seg2W = Math.max(0, right - doorRight);
    if (seg1W > 0.1) addSegment(left + seg1W / 2, top, seg1W, t);
    if (seg2W > 0.1) addSegment(doorRight + seg2W / 2, top, seg2W, t);
  }

  for (const [px, pz] of [
    [left, top],
    [right, top],
    [left, bottom],
    [right, bottom],
  ]) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, lowH + glassH + 0.1, 12),
      mullionMat,
    );
    post.position.set(px!, (lowH + glassH + 0.1) / 2, pz!);
    post.castShadow = true;
    group.add(post);
  }
}

export function buildOfficeWorld3D(layout: OfficeLayout): BuiltOfficeWorld {
  const root = new THREE.Group();
  const agentRigs: AnimatedAgentRig[] = [];
  const zoneFloorMats = new Map<string, THREE.MeshBasicMaterial>();

  const parquet = createParquetTextures();
  const terrazzoTex = createTerrazzoTexture();

  const totalW = layout.width * WORLD_SCALE;
  const totalD = layout.height * WORLD_SCALE;

  const studioGround = new THREE.Mesh(
    new THREE.PlaneGeometry(totalW + 240, totalD + 240),
    new THREE.MeshStandardMaterial({ color: 0x161c29, roughness: 0.92 }),
  );
  studioGround.rotation.x = -Math.PI / 2;
  studioGround.position.set(totalW / 2, -0.52, totalD / 2);
  studioGround.receiveShadow = true;
  root.add(studioGround);

  const plinth = new THREE.Mesh(
    createBeveledSlab(totalW + 2.4, totalD + 2.4, 0.42, 0.8),
    new THREE.MeshStandardMaterial({ color: 0x202938, roughness: 0.72 }),
  );
  plinth.position.set(totalW / 2, -0.48, totalD / 2);
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  root.add(plinth);

  const hw = layout.hallwayRect;
  const hallW = hw.w * WORLD_SCALE;
  const hallD = hw.h * WORLD_SCALE;
  const hallCX = toWorldX(hw.x + hw.w / 2);
  const hallCZ = toWorldZ(hw.y + hw.h / 2);

  const hallTex = terrazzoTex.clone();
  hallTex.needsUpdate = true;
  hallTex.repeat.set(Math.max(2, hallW / 3.6), Math.max(1, hallD / 3.6));

  const hallFloor = new THREE.Mesh(
    createBeveledSlab(hallW, hallD, 0.14, 0.25),
    new THREE.MeshStandardMaterial({ map: hallTex, roughness: 0.42, metalness: 0.05 }),
  );
  hallFloor.position.set(hallCX, -0.14, hallCZ);
  hallFloor.receiveShadow = true;
  root.add(hallFloor);

  const brassTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd4a359,
    metalness: 0.85,
    roughness: 0.22,
  });
  for (const dz of [-hallD / 2 + 0.12, hallD / 2 - 0.12]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(hallW - 0.6, 0.02, 0.06), brassTrimMat);
    strip.position.set(hallCX, 0.015, hallCZ + dz);
    root.add(strip);
  }

  root.add(createLoungeArea(hallCX, hallCZ, hallW));

  for (const room of layout.rooms) {
    const rw = room.rect.w * WORLD_SCALE;
    const rd = room.rect.h * WORLD_SCALE;
    const rx = toWorldX(room.rect.x);
    const rz = toWorldZ(room.rect.y);

    const roomWood = parquet.map.clone();
    roomWood.needsUpdate = true;
    roomWood.repeat.set(Math.max(2, rw / 4.2), Math.max(2, rd / 4.2));

    const roomBump = parquet.bump.clone();
    roomBump.needsUpdate = true;
    roomBump.repeat.set(Math.max(2, rw / 4.2), Math.max(2, rd / 4.2));

    const floor = new THREE.Mesh(
      createBeveledSlab(rw, rd, 0.16, 0.25),
      new THREE.MeshStandardMaterial({
        map: roomWood,
        bumpMap: roomBump,
        bumpScale: 0.025,
        roughness: 0.46,
      }),
    );
    floor.position.set(rx + rw / 2, -0.16, rz + rd / 2);
    floor.receiveShadow = true;
    root.add(floor);

    const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
    addGlassRoomWalls(root, {
      x: rx,
      z: rz,
      w: rw,
      d: rd,
      doorX: toWorldX(room.doorRect.x),
      doorW: room.doorRect.w * WORLD_SCALE,
      doorOnBottom,
    });

    const p1 = createSculptedPlant();
    p1.position.set(rx + 0.9, 0, rz + 0.9);
    root.add(p1);

    const p2 = createSculptedPlant();
    p2.position.set(rx + rw - 0.9, 0, rz + rd - 0.9);
    root.add(p2);

    const shelf = createBookshelf();
    shelf.position.set(rx + 2.35, 0, doorOnBottom ? rz + rd - 0.45 : rz + 0.45);
    shelf.rotation.y = doorOnBottom ? Math.PI : 0;
    root.add(shelf);

    const doorTitle = room.title.length > 34 ? `${room.title.slice(0, 33)}…` : room.title;
    const sign = createTextSprite(doorTitle, {
      bg: "rgba(15, 23, 42, 0.92)",
      border: "#64748b",
      color: "#f8fafc",
      fontSize: 22,
      scaleY: 0.5,
    });
    sign.position.set(
      toWorldX(room.doorRect.x + room.doorRect.w / 2),
      2.3,
      doorOnBottom ? rz + rd : rz,
    );
    root.add(sign);
  }

  for (const zone of layout.zones) {
    if (zone.kind !== "main_desk" && zone.kind !== "cubicle") continue;
    const { group, rig } = buildWorkstation(zone, zone.kind === "main_desk");
    root.add(group);
    agentRigs.push(rig);
    zoneFloorMats.set(zone.id, rig.floorGlowMat);
  }

  const door = layout.newRoomDoor;
  const dw = door.rect.w * WORLD_SCALE;
  const dd = door.rect.h * WORLD_SCALE;
  const dx = toWorldX(door.rect.x + door.rect.w / 2);
  const dz = toWorldZ(door.rect.y + door.rect.h / 2);

  const portalPad = new THREE.Mesh(
    createBeveledSlab(dw, dd, 0.16, 0.35),
    new THREE.MeshStandardMaterial({
      color: 0x064e3b,
      emissive: 0x10b981,
      emissiveIntensity: 0.32,
      roughness: 0.35,
    }),
  );
  portalPad.position.set(dx, -0.16, dz);
  portalPad.receiveShadow = true;
  root.add(portalPad);

  const newRoomSpinner = new THREE.Group();
  newRoomSpinner.position.set(dx, 1.45, dz);
  const plusMat = new THREE.MeshPhysicalMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.8,
    roughness: 0.15,
    clearcoat: 1,
  });
  const bar1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.72, 8, 14), plusMat);
  const bar2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.72, 8, 14), plusMat);
  bar2.rotation.z = Math.PI / 2;
  newRoomSpinner.add(bar1, bar2);
  root.add(newRoomSpinner);

  const portalLabel = createTextSprite("+ New Room", {
    bg: "rgba(6, 78, 59, 0.95)",
    border: "#34d399",
    color: "#d1fae5",
    fontSize: 22,
    scaleY: 0.5,
  });
  portalLabel.position.set(dx, 2.45, dz);
  root.add(portalLabel);

  return {
    root,
    agentRigs,
    newRoomSpinner,
    zoneFloorMats,
    dispose() {
      parquet.map.dispose();
      parquet.bump.dispose();
      terrazzoTex.dispose();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if ("map" in mat && mat.map instanceof THREE.Texture) {
              mat.map.dispose();
            }
            if ("bumpMap" in mat && mat.bumpMap instanceof THREE.Texture) {
              mat.bumpMap.dispose();
            }
            if ("emissiveMap" in mat && mat.emissiveMap instanceof THREE.Texture) {
              mat.emissiveMap.dispose();
            }
            mat.dispose();
          }
        }
      });
    },
  };
}
