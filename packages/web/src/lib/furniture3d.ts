import * as THREE from "three";
import type { FurnitureKind } from "@t3-office/protocol";

export interface FurnitureCatalogItem {
  readonly kind: FurnitureKind;
  readonly label: string;
}

export const FURNITURE_CATALOG: readonly FurnitureCatalogItem[] = [
  { kind: "sofa", label: "Sofa" },
  { kind: "plant", label: "Plant" },
  { kind: "coffee_table", label: "Table" },
  { kind: "bookshelf", label: "Bookshelf" },
  { kind: "espresso_bar", label: "Coffee Bar" },
  { kind: "arcade", label: "Arcade" },
  { kind: "floor_lamp", label: "Lamp" },
  { kind: "whiteboard", label: "Whiteboard" },
  { kind: "beanbag", label: "Beanbag" },
];

function roundedSlab(w: number, d: number, height: number, radius: number): THREE.ExtrudeGeometry {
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
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: Math.min(0.03, height * 0.3),
    bevelSize: Math.min(0.03, r * 0.35),
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export function createFurnitureMesh(kind: FurnitureKind): THREE.Group {
  const g = new THREE.Group();

  if (kind === "sofa") {
    const fabric = new THREE.MeshStandardMaterial({ color: 0x3b536b, roughness: 0.85 });
    const cush = new THREE.MeshStandardMaterial({ color: 0x4e6c88, roughness: 0.82 });
    const pillow = new THREE.MeshStandardMaterial({ color: 0xe6a15c, roughness: 0.8 });
    const base = new THREE.Mesh(roundedSlab(3.2, 1.15, 0.42, 0.2), fabric);
    base.position.y = 0.08;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);
    const back = new THREE.Mesh(roundedSlab(3.2, 0.32, 0.76, 0.14), fabric);
    back.position.set(0, 0.4, -0.44);
    back.castShadow = true;
    g.add(back);
    for (const ax of [-1.52, 1.52]) {
      const arm = new THREE.Mesh(roundedSlab(0.26, 1.15, 0.58, 0.12), fabric);
      arm.position.set(ax, 0.14, 0);
      arm.castShadow = true;
      g.add(arm);
    }
    for (const cx of [-0.72, 0.72]) {
      const c = new THREE.Mesh(roundedSlab(1.36, 0.9, 0.18, 0.14), cush);
      c.position.set(cx, 0.48, 0.06);
      c.castShadow = true;
      g.add(c);
    }
    const p = new THREE.Mesh(roundedSlab(0.45, 0.18, 0.36, 0.1), pillow);
    p.position.set(-1.05, 0.64, -0.2);
    p.rotation.y = 0.28;
    p.castShadow = true;
    g.add(p);
    return g;
  }

  if (kind === "plant") {
    const potMat = new THREE.MeshStandardMaterial({ color: 0xc26d48, roughness: 0.55 });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.24, 0.52, 20), potMat);
    pot.position.y = 0.26;
    pot.castShadow = true;
    g.add(pot);
    const leafA = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.42 });
    const leafB = new THREE.MeshStandardMaterial({ color: 0x40916c, roughness: 0.38 });
    const leafGeo = new THREE.SphereGeometry(0.24, 14, 12);
    leafGeo.scale(1.25, 0.36, 0.85);
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2;
      const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? leafA : leafB);
      const dist = 0.2 + (i % 2) * 0.12;
      leaf.position.set(Math.cos(angle) * dist, 0.96 + (i % 3) * 0.16, Math.sin(angle) * dist);
      leaf.rotation.y = -angle;
      leaf.rotation.z = -0.35;
      leaf.castShadow = true;
      g.add(leaf);
    }
    return g;
  }

  if (kind === "coffee_table") {
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.92, 0.08, 28),
      new THREE.MeshStandardMaterial({ color: 0x99653c, roughness: 0.42 }),
    );
    top.position.y = 0.5;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.36, 0.48, 16),
      new THREE.MeshStandardMaterial({ color: 0x263142, metalness: 0.5, roughness: 0.35 }),
    );
    ped.position.y = 0.24;
    ped.castShadow = true;
    g.add(ped);
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.09, 0.18, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 }),
    );
    mug.position.set(0.28, 0.63, 0.1);
    g.add(mug);
    return g;
  }

  if (kind === "bookshelf") {
    const wood = new THREE.MeshStandardMaterial({ color: 0x7c5130, roughness: 0.52 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.75, 0.08), wood);
    back.position.set(0, 0.875, -0.18);
    back.castShadow = true;
    g.add(back);
    for (const sx of [-0.82, 0.82]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.75, 0.42), wood);
      side.position.set(sx, 0.875, 0);
      side.castShadow = true;
      g.add(side);
    }
    const colors = [0x38bdf8, 0xf472b6, 0xfbbf24, 0x34d399, 0xa78bfa, 0xfb7185, 0xe2e8f0];
    for (let shelf = 0; shelf < 4; shelf += 1) {
      const sy = 0.12 + shelf * 0.52;
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.06, 0.42), wood);
      board.position.set(0, sy, 0);
      g.add(board);
      if (shelf < 3) {
        let bx = -0.68;
        for (let b = 0; b < 7 && bx < 0.62; b += 1) {
          const bw = 0.09 + ((b + shelf) % 2) * 0.04;
          const bh = 0.28 + ((b * 3 + shelf) % 3) * 0.05;
          const book = new THREE.Mesh(
            new THREE.BoxGeometry(bw, bh, 0.28),
            new THREE.MeshStandardMaterial({
              color: colors[(b + shelf * 2) % colors.length]!,
              roughness: 0.55,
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

  if (kind === "espresso_bar") {
    const counter = new THREE.Mesh(
      roundedSlab(1.8, 0.9, 1.0, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }),
    );
    counter.position.y = 0.02;
    counter.castShadow = true;
    counter.receiveShadow = true;
    g.add(counter);
    const machine = new THREE.Mesh(
      roundedSlab(0.68, 0.5, 0.55, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.18 }),
    );
    machine.position.set(-0.28, 1.04, 0);
    machine.castShadow = true;
    g.add(machine);
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.09, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 }),
    );
    cup.position.set(0.45, 1.12, 0.1);
    g.add(cup);
    return g;
  }

  if (kind === "arcade") {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x4c1d95,
      roughness: 0.3,
      clearcoat: 0.5,
    });
    const base = new THREE.Mesh(roundedSlab(0.95, 0.85, 1.95, 0.08), bodyMat);
    base.castShadow = true;
    g.add(base);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.55),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0xec4899,
        emissiveIntensity: 1.1,
        roughness: 0.1,
      }),
    );
    screen.position.set(0, 1.38, 0.44);
    screen.rotation.x = -0.22;
    g.add(screen);
    const marquee = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.22, 0.12),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.3,
      }),
    );
    marquee.position.set(0, 1.84, 0.42);
    g.add(marquee);
    const deck = new THREE.Mesh(
      roundedSlab(0.9, 0.36, 0.1, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }),
    );
    deck.position.set(0, 0.96, 0.5);
    g.add(deck);
    const stick = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.4 }),
    );
    stick.position.set(-0.2, 1.12, 0.54);
    g.add(stick);
    return g;
  }

  if (kind === "floor_lamp") {
    const brass = new THREE.MeshStandardMaterial({ color: 0xd4a359, metalness: 0.85, roughness: 0.22 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.06, 20), brass);
    base.position.y = 0.03;
    base.castShadow = true;
    g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.0, 12), brass);
    pole.position.y = 1.02;
    pole.castShadow = true;
    g.add(pole);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.36, 0.42, 20, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xfff7e6,
        emissive: 0xffc978,
        emissiveIntensity: 1.35,
        side: THREE.DoubleSide,
      }),
    );
    shade.position.y = 2.08;
    g.add(shade);
    const bulbLight = new THREE.PointLight(0xffd28a, 1.8, 7.5);
    bulbLight.position.set(0, 2.0, 0);
    g.add(bulbLight);
    return g;
  }

  if (kind === "whiteboard") {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.7,
      roughness: 0.28,
    });
    for (const sx of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.95, 10), frameMat);
      leg.position.set(sx, 0.98, 0);
      leg.castShadow = true;
      g.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.65), frameMat);
      foot.position.set(sx, 0.03, 0);
      g.add(foot);
    }
    const board = new THREE.Mesh(
      roundedSlab(1.88, 0.08, 1.15, 0.04),
      new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.15, clearcoat: 0.8 }),
    );
    board.position.set(0, 0.78, 0);
    board.castShadow = true;
    g.add(board);
    return g;
  }

  const bag = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 22, 18),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.88 }),
  );
  bag.scale.set(1.1, 0.68, 1.05);
  bag.position.y = 0.36;
  bag.castShadow = true;
  bag.receiveShadow = true;
  g.add(bag);
  return g;
}
