import * as THREE from "three";
import type { FurnitureKind } from "@t3-office/protocol";

export interface FurnitureCatalogItem {
  readonly kind: FurnitureKind;
  readonly label: string;
  readonly sittable?: boolean;
}

export const FURNITURE_CATALOG: readonly FurnitureCatalogItem[] = [
  { kind: "sofa", label: "Sofa", sittable: true },
  { kind: "armchair", label: "Chair", sittable: true },
  { kind: "beanbag", label: "Beanbag", sittable: true },
  { kind: "coffee_table", label: "Table" },
  { kind: "plant", label: "Monstera" },
  { kind: "bookshelf", label: "Shelf" },
  { kind: "espresso_bar", label: "Espresso" },
  { kind: "arcade", label: "Arcade" },
  { kind: "floor_lamp", label: "Arc Lamp" },
  { kind: "whiteboard", label: "Board" },
];

function roundedSlab(
  w: number,
  d: number,
  height: number,
  radius: number,
  bevel = 0.035,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  const r = Math.min(radius, w / 2, d / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const b = Math.min(bevel, height * 0.35, r * 0.4);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.01, height - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, b, 0);
  return geo;
}

function createHeartLeafGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(-0.22, 0.08, -0.32, 0.34, -0.18, 0.56);
  s.bezierCurveTo(-0.08, 0.72, 0, 0.78, 0, 0.78);
  s.bezierCurveTo(0, 0.78, 0.08, 0.72, 0.18, 0.56);
  s.bezierCurveTo(0.32, 0.34, 0.22, 0.08, 0, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.015,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createArcadeScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#090616";
  ctx.fillRect(0, 0, 256, 192);

  ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
  ctx.lineWidth = 1;
  for (let y = 110; y < 192; y += 14) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = -40; x <= 296; x += 28) {
    ctx.beginPath();
    ctx.moveTo(128 + (x - 128) * 0.25, 110);
    ctx.lineTo(x, 192);
    ctx.stroke();
  }

  const grad = ctx.createLinearGradient(0, 32, 0, 102);
  grad.addColorStop(0, "#fde047");
  grad.addColorStop(0.55, "#f97316");
  grad.addColorStop(1, "#ec4899");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 76, 36, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#090616";
  for (let y = 78; y < 110; y += 7) {
    ctx.fillRect(88, y, 80, 2.5);
  }

  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(114, 148, 28, 8);
  ctx.fillRect(122, 140, 12, 8);
  ctx.fillStyle = "#f472b6";
  ctx.fillRect(46, 28, 18, 10);
  ctx.fillRect(190, 38, 18, 10);
  ctx.fillStyle = "#34d399";
  ctx.fillRect(126, 118, 4, 14);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 13px monospace";
  ctx.fillText("1UP  042800", 14, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createArcadeMarqueeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 256, 64);
  grad.addColorStop(0, "#7c3aed");
  grad.addColorStop(0.5, "#db2777");
  grad.addColorStop(1, "#f59e0b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 30px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("T3 ARCADE", 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWhiteboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f4f5f7";
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = "#18181b";
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 44, 118, 66);
  ctx.strokeRect(204, 44, 128, 66);
  ctx.strokeRect(374, 44, 102, 66);
  ctx.strokeStyle = "#2563eb";
  ctx.strokeRect(204, 168, 150, 74);

  ctx.strokeStyle = "#3f3f46";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(154, 77);
  ctx.lineTo(200, 77);
  ctx.moveTo(332, 77);
  ctx.lineTo(370, 77);
  ctx.moveTo(268, 110);
  ctx.lineTo(268, 164);
  ctx.stroke();

  ctx.fillStyle = "#18181b";
  ctx.font = "700 18px Inter, sans-serif";
  ctx.fillText("OFFICE", 60, 83);
  ctx.fillText("AGENTS", 232, 83);
  ctx.fillText("T3 WS", 396, 83);
  ctx.fillStyle = "#2563eb";
  ctx.fillText("60+ FPS", 236, 212);

  const stickies: Array<[number, number, string]> = [
    [42, 164, "#fde047"],
    [104, 174, "#f9a8d4"],
    [42, 224, "#86efac"],
    [396, 170, "#93c5fd"],
  ];
  for (const [sx, sy, col] of stickies) {
    ctx.fillStyle = col;
    ctx.fillRect(sx, sy, 48, 44);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(sx + 6, sy + 12, 30, 3);
    ctx.fillRect(sx + 6, sy + 20, 22, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createFurnitureMesh(kind: FurnitureKind): THREE.Group {
  const g = new THREE.Group();

  if (kind === "sofa") {
    const walnut = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.45 });
    const fabric = new THREE.MeshStandardMaterial({ color: 0x2f3542, roughness: 0.88 });
    const cushion = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.84 });
    const pillowTerracotta = new THREE.MeshStandardMaterial({ color: 0xc96f4a, roughness: 0.82 });
    const pillowCream = new THREE.MeshStandardMaterial({ color: 0xe7dfd3, roughness: 0.85 });
    const throwMat = new THREE.MeshStandardMaterial({ color: 0x8b9a8b, roughness: 0.92 });

    for (const lx of [-1.42, 1.42]) {
      for (const lz of [-0.46, 0.46]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.028, 0.22, 10), walnut);
        leg.position.set(lx, 0.11, lz);
        leg.rotation.z = lx < 0 ? 0.1 : -0.1;
        leg.castShadow = true;
        g.add(leg);
      }
    }

    const plinth = new THREE.Mesh(roundedSlab(3.26, 1.16, 0.12, 0.12, 0.02), walnut);
    plinth.position.y = 0.18;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const frame = new THREE.Mesh(roundedSlab(3.22, 1.12, 0.22, 0.16, 0.03), fabric);
    frame.position.y = 0.26;
    frame.castShadow = true;
    frame.receiveShadow = true;
    g.add(frame);

    const backFrame = new THREE.Mesh(roundedSlab(3.22, 0.28, 0.72, 0.14, 0.04), fabric);
    backFrame.position.set(0, 0.42, -0.44);
    backFrame.castShadow = true;
    g.add(backFrame);

    for (const ax of [-1.48, 1.48]) {
      const arm = new THREE.Mesh(roundedSlab(0.28, 1.12, 0.56, 0.14, 0.04), fabric);
      arm.position.set(ax, 0.26, 0);
      arm.castShadow = true;
      g.add(arm);
    }

    for (const cx of [-0.9, 0, 0.9]) {
      const seatC = new THREE.Mesh(roundedSlab(0.86, 0.88, 0.18, 0.14, 0.045), cushion);
      seatC.position.set(cx, 0.46, 0.08);
      seatC.castShadow = true;
      seatC.receiveShadow = true;
      g.add(seatC);

      const backC = new THREE.Mesh(roundedSlab(0.84, 0.24, 0.48, 0.12, 0.045), cushion);
      backC.position.set(cx, 0.62, -0.26);
      backC.rotation.x = -0.16;
      backC.castShadow = true;
      g.add(backC);
    }

    const p1 = new THREE.Mesh(roundedSlab(0.42, 0.16, 0.36, 0.1, 0.04), pillowTerracotta);
    p1.position.set(-1.12, 0.64, -0.12);
    p1.rotation.set(-0.22, 0.38, 0.08);
    p1.castShadow = true;
    g.add(p1);

    const p2 = new THREE.Mesh(roundedSlab(0.38, 0.14, 0.32, 0.1, 0.04), pillowCream);
    p2.position.set(-0.78, 0.63, -0.14);
    p2.rotation.set(-0.18, 0.15, -0.06);
    p2.castShadow = true;
    g.add(p2);

    const blanketTop = new THREE.Mesh(roundedSlab(0.48, 0.64, 0.06, 0.08, 0.02), throwMat);
    blanketTop.position.set(1.44, 0.81, 0.08);
    g.add(blanketTop);
    const blanketDrop = new THREE.Mesh(roundedSlab(0.06, 0.6, 0.46, 0.04, 0.015), throwMat);
    blanketDrop.position.set(1.63, 0.38, 0.08);
    g.add(blanketDrop);

    return g;
  }

  if (kind === "armchair") {
    const walnut = new THREE.MeshStandardMaterial({ color: 0x62412b, roughness: 0.44 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x9c5a34, roughness: 0.52 });
    const leatherDark = new THREE.MeshStandardMaterial({ color: 0x7c4425, roughness: 0.56 });
    const pillow = new THREE.MeshStandardMaterial({ color: 0xe7dfd3, roughness: 0.84 });

    for (const lx of [-0.52, 0.52]) {
      for (const lz of [-0.46, 0.46]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.025, 0.32, 10), walnut);
        leg.position.set(lx, 0.16, lz);
        leg.rotation.z = lx < 0 ? 0.14 : -0.14;
        leg.rotation.x = lz < 0 ? -0.1 : 0.1;
        leg.castShadow = true;
        g.add(leg);
      }
    }

    const shell = new THREE.Mesh(roundedSlab(1.28, 1.12, 0.16, 0.22, 0.03), walnut);
    shell.position.y = 0.26;
    shell.castShadow = true;
    g.add(shell);

    const seat = new THREE.Mesh(roundedSlab(1.06, 0.96, 0.2, 0.18, 0.045), leather);
    seat.position.set(0, 0.38, 0.04);
    seat.castShadow = true;
    seat.receiveShadow = true;
    g.add(seat);

    const back = new THREE.Mesh(roundedSlab(1.08, 0.24, 0.68, 0.18, 0.045), leather);
    back.position.set(0, 0.5, -0.4);
    back.rotation.x = -0.18;
    back.castShadow = true;
    g.add(back);

    for (const ax of [-0.58, 0.58]) {
      const arm = new THREE.Mesh(roundedSlab(0.18, 0.94, 0.36, 0.1, 0.03), leatherDark);
      arm.position.set(ax, 0.38, -0.02);
      arm.castShadow = true;
      g.add(arm);
    }

    const lumbar = new THREE.Mesh(roundedSlab(0.66, 0.14, 0.28, 0.1, 0.04), pillow);
    lumbar.position.set(0, 0.56, -0.22);
    lumbar.rotation.x = -0.2;
    g.add(lumbar);

    return g;
  }

  if (kind === "plant") {
    const potPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.34, 0.14),
      new THREE.Vector2(0.38, 0.42),
      new THREE.Vector2(0.35, 0.58),
      new THREE.Vector2(0.39, 0.62),
      new THREE.Vector2(0.33, 0.62),
      new THREE.Vector2(0.32, 0.52),
    ];
    const potMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc5, roughness: 0.62 });
    const pot = new THREE.Mesh(new THREE.LatheGeometry(potPts, 24), potMat);
    pot.castShadow = true;
    pot.receiveShadow = true;
    g.add(pot);

    const standMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.48 });
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.42, 8), standMat);
      leg.position.set(Math.cos(a) * 0.36, 0.21, Math.sin(a) * 0.36);
      leg.castShadow = true;
      g.add(leg);
    }

    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.06, 18),
      new THREE.MeshStandardMaterial({ color: 0x2a1e16, roughness: 0.96 }),
    );
    soil.position.y = 0.54;
    g.add(soil);

    const stemMat = new THREE.MeshStandardMaterial({ color: 0x2b593c, roughness: 0.55 });
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: 0x265d40, roughness: 0.38 }),
      new THREE.MeshStandardMaterial({ color: 0x357a54, roughness: 0.35 }),
      new THREE.MeshStandardMaterial({ color: 0x459469, roughness: 0.36 }),
    ];
    const leafGeo = createHeartLeafGeometry();

    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2 + (i % 2) * 0.25;
      const tier = i % 3;
      const height = 0.52 + tier * 0.28 + (i % 2) * 0.1;
      const reach = 0.24 + tier * 0.14;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0.55, 0),
        new THREE.Vector3(Math.cos(angle) * reach * 0.45, 0.55 + height * 0.65, Math.sin(angle) * reach * 0.45),
        new THREE.Vector3(Math.cos(angle) * reach, 0.55 + height, Math.sin(angle) * reach),
      );
      const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, 0.018, 6, false), stemMat);
      g.add(stem);

      const leaf = new THREE.Mesh(leafGeo, leafMats[tier]!);
      const s = 0.68 + (tier === 1 ? 0.22 : tier === 2 ? 0.08 : 0);
      leaf.scale.set(s, s, s);
      leaf.position.set(Math.cos(angle) * reach, 0.55 + height, Math.sin(angle) * reach);
      leaf.rotation.y = -angle + Math.PI / 2;
      leaf.rotation.x = 0.42 + tier * 0.08;
      leaf.castShadow = true;
      g.add(leaf);
    }

    return g;
  }

  if (kind === "coffee_table") {
    const walnut = new THREE.MeshStandardMaterial({ color: 0x7c5032, roughness: 0.4 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc99c55, metalness: 0.8, roughness: 0.25 });
    const top = new THREE.Mesh(roundedSlab(1.88, 1.12, 0.09, 0.32, 0.025), walnut);
    top.position.y = 0.44;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);

    const shelf = new THREE.Mesh(roundedSlab(1.42, 0.72, 0.045, 0.18, 0.015), walnut);
    shelf.position.y = 0.2;
    shelf.receiveShadow = true;
    g.add(shelf);

    for (const lx of [-0.68, 0.68]) {
      for (const lz of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.45, 10), walnut);
        leg.position.set(lx, 0.225, lz);
        leg.rotation.z = lx < 0 ? 0.12 : -0.12;
        leg.castShadow = true;
        g.add(leg);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.024, 0.08, 10), brass);
        cap.position.set(lx + (lx < 0 ? -0.022 : 0.022), 0.04, lz);
        g.add(cap);
      }
    }

    const bookA = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.055, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
    );
    bookA.position.set(-0.36, 0.56, 0.04);
    bookA.rotation.y = 0.12;
    g.add(bookA);

    const bookB = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.045, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xe7dfd3, roughness: 0.65 }),
    );
    bookB.position.set(-0.35, 0.61, 0.03);
    bookB.rotation.y = -0.08;
    g.add(bookB);

    const ceramic = new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.22 });
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.022, 16), ceramic);
    saucer.position.set(0.44, 0.54, 0.12);
    g.add(saucer);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.12, 16), ceramic);
    cup.position.set(0.44, 0.61, 0.12);
    g.add(cup);
    const coffee = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074, 0.074, 0.015, 14),
      new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.15 }),
    );
    coffee.position.set(0.44, 0.665, 0.12);
    g.add(coffee);

    return g;
  }

  if (kind === "bookshelf") {
    const steel = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.72, roughness: 0.34 });
    const oak = new THREE.MeshStandardMaterial({ color: 0x92623c, roughness: 0.48 });

    for (const sx of [-0.88, 0.88]) {
      for (const sz of [-0.18, 0.18]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.92, 0.045), steel);
        post.position.set(sx, 0.96, sz);
        post.castShadow = true;
        g.add(post);
      }
      for (const barY of [0.5, 1.1, 1.65]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.38), steel);
        brace.position.set(sx, barY, 0);
        g.add(brace);
      }
    }

    const palette = [0xe4e4e7, 0x3f3f46, 0xc96f4a, 0x4b6b8a, 0xd4a359, 0x3b6e58, 0x71717a];
    for (let shelf = 0; shelf < 4; shelf += 1) {
      const sy = 0.22 + shelf * 0.5;
      const plank = new THREE.Mesh(roundedSlab(1.76, 0.4, 0.055, 0.03, 0.01), oak);
      plank.position.set(0, sy, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      g.add(plank);

      if (shelf < 3) {
        let bx = -0.74;
        for (let b = 0; b < 8 && bx < 0.36; b += 1) {
          const bw = 0.075 + ((b + shelf) % 2) * 0.035;
          const bh = 0.28 + ((b * 3 + shelf) % 3) * 0.055;
          const book = new THREE.Mesh(
            new THREE.BoxGeometry(bw, bh, 0.26),
            new THREE.MeshStandardMaterial({
              color: palette[(b + shelf * 2) % palette.length]!,
              roughness: 0.58,
            }),
          );
          book.position.set(bx + bw / 2, sy + 0.055 + bh / 2, 0.02);
          g.add(book);
          bx += bw + 0.022;
        }
        const leaning = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.32, 0.26),
          new THREE.MeshStandardMaterial({ color: palette[(shelf + 4) % palette.length]!, roughness: 0.55 }),
        );
        leaning.position.set(0.56, sy + 0.2, 0.02);
        leaning.rotation.z = 0.34;
        g.add(leaning);
      }
    }

    const vase = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0),
          new THREE.Vector2(0.11, 0),
          new THREE.Vector2(0.14, 0.12),
          new THREE.Vector2(0.07, 0.28),
          new THREE.Vector2(0.085, 0.34),
        ],
        16,
      ),
      new THREE.MeshStandardMaterial({ color: 0xe7dfd3, roughness: 0.35 }),
    );
    vase.position.set(-0.46, 1.78, 0);
    g.add(vase);

    return g;
  }

  if (kind === "espresso_bar") {
    const darkOak = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.54 });
    const marble = new THREE.MeshStandardMaterial({ color: 0xefede8, roughness: 0.2, metalness: 0.05 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.88, roughness: 0.16 });
    const matteBlack = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.42 });

    const cabinet = new THREE.Mesh(roundedSlab(2.0, 0.92, 0.96, 0.08, 0.02), darkOak);
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    g.add(cabinet);

    const counter = new THREE.Mesh(roundedSlab(2.12, 1.04, 0.09, 0.08, 0.02), marble);
    counter.position.y = 0.96;
    counter.castShadow = true;
    counter.receiveShadow = true;
    g.add(counter);

    const body = new THREE.Mesh(roundedSlab(0.84, 0.54, 0.48, 0.06, 0.02), chrome);
    body.position.set(-0.34, 1.05, -0.06);
    body.castShadow = true;
    g.add(body);

    const dripTray = new THREE.Mesh(roundedSlab(0.8, 0.24, 0.06, 0.03, 0.01), matteBlack);
    dripTray.position.set(-0.34, 1.05, 0.24);
    g.add(dripTray);

    for (const gx of [-0.52, -0.16]) {
      const groupHead = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.12, 14), chrome);
      groupHead.position.set(gx, 1.38, 0.22);
      g.add(groupHead);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.2, 8), darkOak);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(gx, 1.32, 0.34);
      g.add(handle);
    }

    const grinderBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.34, 16), matteBlack);
    grinderBase.position.set(0.36, 1.22, -0.04);
    g.add(grinderBase);
    const hopper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.07, 0.26, 16),
      new THREE.MeshStandardMaterial({ color: 0x3b2314, transparent: true, opacity: 0.78, roughness: 0.15 }),
    );
    hopper.position.set(0.36, 1.52, -0.04);
    g.add(hopper);

    const clocheBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 18), darkOak);
    clocheBase.position.set(0.76, 1.07, 0.08);
    g.add(clocheBase);
    const croissant = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.045, 8, 12, Math.PI * 1.3),
      new THREE.MeshStandardMaterial({ color: 0xd99142, roughness: 0.7 }),
    );
    croissant.rotation.x = Math.PI / 2;
    croissant.position.set(0.76, 1.12, 0.08);
    g.add(croissant);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.26, roughness: 0.08 }),
    );
    dome.position.set(0.76, 1.08, 0.08);
    g.add(dome);

    return g;
  }

  if (kind === "arcade") {
    const profile = new THREE.Shape();
    profile.moveTo(-0.46, 0);
    profile.lineTo(0.46, 0);
    profile.lineTo(0.46, 0.92);
    profile.lineTo(0.62, 1.02);
    profile.lineTo(0.62, 1.12);
    profile.lineTo(0.38, 1.16);
    profile.lineTo(0.28, 1.72);
    profile.lineTo(0.54, 1.84);
    profile.lineTo(0.54, 2.08);
    profile.lineTo(-0.34, 2.08);
    profile.lineTo(-0.46, 1.72);
    profile.closePath();

    const cabGeo = new THREE.ExtrudeGeometry(profile, {
      depth: 0.92,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    cabGeo.translate(0, 0, -0.46);
    cabGeo.rotateY(-Math.PI / 2);

    const cabMat = new THREE.MeshStandardMaterial({ color: 0x181822, roughness: 0.36, metalness: 0.25 });
    const cab = new THREE.Mesh(cabGeo, cabMat);
    cab.castShadow = true;
    cab.receiveShadow = true;
    g.add(cab);

    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xec4899,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    for (const tx of [-0.47, 0.47]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.98, 0.03), trimMat);
      strip.position.set(tx, 1.04, 0.46);
      g.add(strip);
    }

    const screenTex = createArcadeScreenTexture();
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.56),
      new THREE.MeshStandardMaterial({
        map: screenTex,
        emissiveMap: screenTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.95,
        roughness: 0.12,
      }),
    );
    screen.position.set(0, 1.44, 0.36);
    screen.rotation.x = -0.2;
    g.add(screen);

    const marqueeTex = createArcadeMarqueeTexture();
    const marquee = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.2),
      new THREE.MeshStandardMaterial({
        map: marqueeTex,
        emissiveMap: marqueeTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 1.0,
        roughness: 0.2,
      }),
    );
    marquee.position.set(0, 1.95, 0.57);
    g.add(marquee);

    const metalMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.85, roughness: 0.2 });
    const stickColors = [0xef4444, 0x38bdf8];
    for (let i = 0; i < 2; i += 1) {
      const sx = i === 0 ? -0.24 : 0.14;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 8), metalMat);
      shaft.position.set(sx, 1.15, 0.48);
      g.add(shaft);
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.044, 12, 10),
        new THREE.MeshStandardMaterial({ color: stickColors[i]!, roughness: 0.2 }),
      );
      ball.position.set(sx, 1.22, 0.48);
      g.add(ball);
    }
    const btnColors = [0xfbbf24, 0x34d399, 0xf472b6, 0x38bdf8];
    for (let b = 0; b < 4; b += 1) {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 0.025, 10),
        new THREE.MeshStandardMaterial({ color: btnColors[b]!, roughness: 0.25 }),
      );
      btn.position.set(-0.08 + (b % 2) * 0.08 + (b >= 2 ? 0.34 : 0), 1.12, 0.47 + (b % 2) * 0.05);
      g.add(btn);
    }

    return g;
  }

  if (kind === "floor_lamp") {
    const marble = new THREE.MeshStandardMaterial({ color: 0x222228, roughness: 0.28 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xd4a359, metalness: 0.86, roughness: 0.2 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.24, 20), marble);
    base.position.y = 0.12;
    base.castShadow = true;
    g.add(base);

    const archCurve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, 0.24, -0.1),
      new THREE.Vector3(0, 1.85, -0.22),
      new THREE.Vector3(0, 2.45, 0.18),
      new THREE.Vector3(0, 2.15, 0.56),
    );
    const stem = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 20, 0.026, 8, false), brass);
    stem.castShadow = true;
    g.add(stem);

    const shade = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      brass,
    );
    shade.position.set(0, 1.94, 0.56);
    shade.castShadow = true;
    g.add(shade);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 14, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfff6e0,
        emissive: 0xffc978,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      }),
    );
    bulb.position.set(0, 1.94, 0.56);
    g.add(bulb);

    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffd28a,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.02, 0.56);
    g.add(pool);

    return g;
  }

  if (kind === "whiteboard") {
    const alu = new THREE.MeshStandardMaterial({ color: 0xa1a1aa, metalness: 0.78, roughness: 0.26 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.45 });

    for (const sx of [-0.96, 0.96]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.92, 10), alu);
      leg.position.set(sx, 0.98, 0);
      leg.castShadow = true;
      g.add(leg);
      const foot = new THREE.Mesh(roundedSlab(0.1, 0.68, 0.055, 0.03, 0.01), alu);
      foot.position.set(sx, 0.04, 0);
      g.add(foot);
      for (const wz of [-0.26, 0.26]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 10), dark);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(sx, 0.04, wz);
        g.add(wheel);
      }
    }

    const frame = new THREE.Mesh(roundedSlab(1.94, 0.08, 1.22, 0.04, 0.015), alu);
    frame.position.set(0, 0.72, 0);
    frame.castShadow = true;
    g.add(frame);

    const boardTex = createWhiteboardTexture();
    const surfaceMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.22 });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.82, 1.12), surfaceMat);
    front.position.set(0, 1.33, 0.045);
    g.add(front);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1.82, 1.12), surfaceMat);
    back.position.set(0, 1.33, -0.045);
    back.rotation.y = Math.PI;
    g.add(back);

    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.035, 0.12), alu);
    tray.position.set(0, 0.73, 0.08);
    g.add(tray);

    const markerCols = [0xef4444, 0x2563eb, 0x18181b];
    for (let i = 0; i < 3; i += 1) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.14, 8),
        new THREE.MeshStandardMaterial({ color: markerCols[i]!, roughness: 0.35 }),
      );
      m.rotation.z = Math.PI / 2;
      m.position.set(-0.32 + i * 0.22, 0.76, 0.1);
      g.add(m);
    }

    return g;
  }

  const poufPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.48, 0.0),
    new THREE.Vector2(0.68, 0.14),
    new THREE.Vector2(0.7, 0.36),
    new THREE.Vector2(0.54, 0.56),
    new THREE.Vector2(0.28, 0.64),
    new THREE.Vector2(0.0, 0.58),
  ];
  const bagMat = new THREE.MeshStandardMaterial({ color: 0xb93b4c, roughness: 0.9 });
  const seamMat = new THREE.MeshStandardMaterial({ color: 0x8f2938, roughness: 0.85 });
  const bag = new THREE.Mesh(new THREE.LatheGeometry(poufPts, 24), bagMat);
  bag.castShadow = true;
  bag.receiveShadow = true;
  g.add(bag);

  const seam = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.022, 8, 24), seamMat);
  seam.rotation.x = Math.PI / 2;
  seam.position.y = 0.52;
  g.add(seam);

  const headrest = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), bagMat);
  headrest.scale.set(1.1, 1.15, 0.75);
  headrest.position.set(0, 0.62, -0.34);
  headrest.castShadow = true;
  g.add(headrest);

  return g;
}

let cachedThumbnails: Record<FurnitureKind, string> | null = null;

export function getFurnitureThumbnails(): Record<FurnitureKind, string> {
  if (cachedThumbnails) return cachedThumbnails;

  const size = 112;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(size, size);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xffffff, 0x3b3530, 1.1);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff5e6, 1.6);
  key.position.set(4, 7, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x93c5fd, 0.55);
  rim.position.set(-4, 4, -5);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
  const result = {} as Record<FurnitureKind, string>;

  for (const item of FURNITURE_CATALOG) {
    const mesh = createFurnitureMesh(item.kind);
    scene.add(mesh);

    const box = new THREE.Box3().setFromObject(mesh);
    const center = new THREE.Vector3();
    const dim = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(dim);
    const radius = Math.max(0.6, Math.max(dim.x, dim.y, dim.z) * 0.75);
    const dist = radius / Math.sin((camera.fov * Math.PI) / 360);

    camera.position.set(center.x + dist * 0.62, center.y + dist * 0.54, center.z + dist * 0.72);
    camera.lookAt(center);
    renderer.render(scene, camera);
    result[item.kind] = renderer.domElement.toDataURL("image/png");

    scene.remove(mesh);
    mesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if ("map" in mat && mat.map instanceof THREE.Texture) mat.map.dispose();
          if ("emissiveMap" in mat && mat.emissiveMap instanceof THREE.Texture) {
            mat.emissiveMap.dispose();
          }
          mat.dispose();
        }
      }
    });
  }

  renderer.dispose();
  cachedThumbnails = result;
  return result;
}
