import { type Letter, sealOf } from "@t3-office/protocol";
import * as THREE from "three";
import { smooth } from "../people/form.ts";
import { ENVELOPE, SEAL_COLOURS } from "./letterRack.ts";
import { PAGE, type Page, type PageLink, layPage, linkAt } from "./page.ts";

const SHEET = { width: 0.24, height: 0.312 } as const;
const SECONDS = { fly: 0.6, break: 0.25, unfold: 0.45, leave: 0.3 } as const;
const FLAP = { tip: 0.088, thickness: 0.002, opens: 2.6 } as const;
const FILLS = 0.84;
const FOLDED = 1.5;
const FOLDS = 3;
const ARCS_UP = 0.22;
const SLIPS_DOWN = 0.34;
const PAPER = "#fbf5e6";
const LIT_LINE = "rgb(255 214 120 / 45%)";
const NIGHT_DIMS = 0.14;

const [ahead, target, side] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function foldFlap(): THREE.BufferGeometry {
  const half = ENVELOPE.width / 2;
  const outline = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(0, -FLAP.tip), new THREE.Vector2(half, 0)]);
  return new THREE.ExtrudeGeometry(outline, { depth: FLAP.thickness, bevelEnabled: false });
}

export class OpenLetter {
  readonly root = new THREE.Group();
  readonly #page: Page;
  readonly #ctx: CanvasRenderingContext2D;
  readonly #sheet: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #envelope = new THREE.Mesh(new THREE.BoxGeometry(ENVELOPE.width, ENVELOPE.height, ENVELOPE.thickness), new THREE.MeshStandardMaterial({ color: 0xf6ead0, roughness: 0.85 }));
  readonly #flap = new THREE.Mesh(foldFlap(), new THREE.MeshStandardMaterial({ color: 0xe6d3ac, roughness: 0.85 }));
  readonly #seal = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.006, 20).rotateX(Math.PI / 2).translate(0, -FLAP.tip, FLAP.thickness), new THREE.MeshStandardMaterial({ roughness: 0.4 }));
  readonly #from: THREE.Vector3;
  readonly #camera: THREE.PerspectiveCamera;
  #age = 0;
  #leaving = 0;
  #isClosed = false;
  #lit: PageLink | null = null;

  constructor(letter: Letter, from: THREE.Vector3, camera: THREE.PerspectiveCamera) {
    this.#page = layPage(letter);
    this.#from = from;
    this.#camera = camera;
    this.#ctx = Object.assign(document.createElement("canvas"), { ...PAGE }).getContext("2d")!;
    const map = new THREE.CanvasTexture(this.#ctx.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    this.#sheet = new THREE.Mesh(new THREE.PlaneGeometry(SHEET.width, SHEET.height, 1, FOLDS), new THREE.MeshBasicMaterial({ map, transparent: true }));
    this.#sheet.renderOrder = 10;
    const seal = sealOf(letter);
    this.#seal.visible = seal !== null;
    if (seal) this.#seal.material.color.setHex(SEAL_COLOURS[seal]);
    this.#flap.position.set(0, ENVELOPE.height / 2, ENVELOPE.thickness / 2);
    this.#envelope.add(this.#flap.add(this.#seal));
    this.root.add(this.#envelope, this.#sheet);
    this.#draw();
  }

  get isGone(): boolean {
    return this.#leaving >= SECONDS.leave;
  }

  close(): void {
    this.#isClosed = true;
  }

  pointAt(clientX: number, clientY: number, canvas: HTMLCanvasElement): PageLink | null {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    ray.setFromCamera(pointer.set(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2), this.#camera);
    const uv = this.#age > SECONDS.fly + SECONDS.unfold ? ray.intersectObject(this.#sheet)[0]?.uv : undefined;
    const link = uv ? linkAt(this.#page, (1 - uv.y) * PAGE.height) : null;
    if (link !== this.#lit) {
      this.#lit = link;
      this.#draw();
    }
    return link;
  }

  live(night: number, dt: number): void {
    this.#age += dt;
    if (this.#isClosed) this.#leaving += dt;
    const camera = this.#camera;
    const flight = smooth(0, 1, this.#age / SECONDS.fly);
    const opened = smooth(0, 1, (this.#age - SECONDS.fly) / SECONDS.unfold);
    const gone = smooth(0, 1, this.#leaving / SECONDS.leave);
    const away = SHEET.height / FILLS / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.getWorldDirection(ahead);
    side.set(0, -1, 0).applyQuaternion(camera.quaternion);
    target.copy(camera.position).addScaledVector(ahead, away).addScaledVector(side, gone * SLIPS_DOWN);

    this.#envelope.position.lerpVectors(this.#from, target, flight).addScaledVector(side, opened * SLIPS_DOWN);
    this.#envelope.position.y += Math.sin(flight * Math.PI) * ARCS_UP;
    this.#envelope.quaternion.copy(camera.quaternion);
    this.#envelope.visible = opened < 1;
    this.#flap.rotation.x = -FLAP.opens * smooth(0, 1, (this.#age - SECONDS.fly + SECONDS.break) / SECONDS.break);
    this.#sheet.position.copy(target).addScaledVector(side, (1 - opened) * 0.08);
    this.#sheet.quaternion.copy(camera.quaternion);
    this.#sheet.visible = opened > 0;
    this.#sheet.material.color.setScalar(1 - night * NIGHT_DIMS);
    this.#unfold(FOLDED * (1 - opened));
    this.root.updateMatrixWorld(true);
  }

  dispose(): void {
    for (const mesh of [this.#sheet, this.#envelope, this.#flap, this.#seal]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.#sheet.material.map!.dispose();
  }

  #unfold(angle: number): void {
    const { position } = this.#sheet.geometry.attributes as { position: THREE.BufferAttribute };
    const third = SHEET.height / FOLDS;
    const [reach, lift] = [Math.cos(angle) * third, Math.sin(angle) * third];
    [
      [third / 2 + reach, lift],
      [third / 2, 0],
      [-third / 2, 0],
      [-third / 2 - reach, lift],
    ].forEach(([y, z], row) => {
      for (const column of [0, 1]) position.setXYZ(row * 2 + column, (column - 0.5) * SHEET.width, y!, z!);
    });
    position.needsUpdate = true;
    this.#sheet.geometry.computeBoundingSphere();
  }

  #draw(): void {
    const ctx = this.#ctx;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, PAGE.width, PAGE.height);
    if (this.#lit) {
      ctx.fillStyle = LIT_LINE;
      ctx.fillRect(PAGE.width * 0.07, this.#lit.top, PAGE.width * 0.86, this.#lit.bottom - this.#lit.top);
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const { ink, width, path } of this.#page.strokes) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i < path.length; i += 2) ctx[i === 0 ? "moveTo" : "lineTo"](path[i]!, path[i + 1]!);
      ctx.stroke();
    }
    this.#sheet.material.map!.needsUpdate = true;
  }
}
