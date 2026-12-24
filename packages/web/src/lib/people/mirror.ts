import * as THREE from "three";
import { hangArms } from "../gait3d.ts";
import { Crowd, type Person } from "./crowd.ts";
import { orderFigure } from "./figures.ts";

export type Focus = "body" | "face" | "hair" | "top" | "bottom" | "shoes" | "bag" | "chest";

interface Framing {
  readonly height: number;
  readonly distance: number;
  readonly turn: number;
}

const FRAMINGS: Readonly<Record<Focus, Framing>> = {
  body: { height: 0.82, distance: 5, turn: 0.35 },
  chest: { height: 1.19, distance: 0.8, turn: 0.1 },
  face: { height: 1.49, distance: 1.5, turn: 0.18 },
  hair: { height: 1.48, distance: 2, turn: 0.75 },
  top: { height: 1.09, distance: 2.6, turn: 0.4 },
  bottom: { height: 0.52, distance: 3, turn: 0.45 },
  shoes: { height: 0.11, distance: 1.5, turn: 0.95 },
  bag: { height: 1.2, distance: 3.1, turn: 2.5 },
};

const FIELD_OF_VIEW = 24;
const BOOTH = 40;
const LOWERED = 0.03;
const THUMB_SIZE = 168;
const BACKDROP_SIZE = 128;
const EASE_SECONDS = 0.16;
const TWIRL_SECONDS = 0.7;

export interface Portrait {
  readonly lookCode: string;
  readonly focus: Focus;
  readonly target: HTMLCanvasElement;
}

export class Mirror {
  readonly #renderer: THREE.WebGLRenderer;
  readonly #scene = new THREE.Scene();
  readonly #backdrop = paintBackdrop();
  readonly #camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 80);
  readonly #booth = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 80);
  readonly #crowd = new Crowd(orderFigure);
  readonly #self: Person;
  readonly #model: Person;
  readonly #size = new THREE.Vector2();
  readonly #resize: ResizeObserver;
  #portraits: readonly Portrait[] = [];
  #sitter: Portrait | null = null;
  #isInvited = false;
  #framing: Framing = FRAMINGS.body;
  #height = FRAMINGS.body.height;
  #distance = FRAMINGS.body.distance;
  #turn = FRAMINGS.body.turn;
  #wantedTurn = FRAMINGS.body.turn;
  #twirl = 1;
  #lastMs = 0;
  #frame = 0;

  constructor(canvas: HTMLCanvasElement, lookCode: string) {
    this.#renderer = new THREE.WebGLRenderer({ canvas, context: canvas.getContext("webgl2", { alpha: false, antialias: true })! });
    this.#renderer.toneMapping = THREE.NeutralToneMapping;
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = THREE.PCFShadowMap;
    this.#self = this.#crowd.enter(lookCode, () => undefined);
    this.#model = this.#crowd.enter(lookCode, () => undefined);
    this.#model.skeleton.root.position.x = BOOTH;
    this.#scene.background = this.#backdrop;
    const sky = new THREE.HemisphereLight(0xf2f6ff, 0x9a8f88, 1.5);
    const key = new THREE.DirectionalLight(0xfff6ea, 2.1);
    key.position.set(-2.2, 4.4, 4.2);
    key.target.position.set(0, 1, 0);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(1024);
    Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.6, bottom: -1.6, near: 1, far: 12 });
    key.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight(0xc4d8ff, 0.9);
    rim.position.set(3, 3, -4);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.ShadowMaterial({ opacity: 0.22 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.#scene.add(this.#self.skeleton.root, this.#model.skeleton.root, this.#crowd.mesh, sky, key, key.target, rim, floor);
    this.#resize = new ResizeObserver(() => this.#fit());
    this.#resize.observe(canvas);
    this.#fit();
    this.#frame = requestAnimationFrame(this.#step);
  }

  wear(lookCode: string): void {
    this.#self.wear(lookCode);
    this.#twirl = 0;
  }

  look(focus: Focus): void {
    this.#framing = FRAMINGS[focus];
    this.#wantedTurn = this.#framing.turn;
  }

  turn(radians: number): void {
    this.#wantedTurn += radians;
    this.#turn += radians;
  }

  paint(portraits: readonly Portrait[]): void {
    this.#portraits = portraits;
  }

  dispose(): void {
    cancelAnimationFrame(this.#frame);
    this.#resize.disconnect();
    this.#portraits = [];
    this.#crowd.dispose();
    this.#backdrop.dispose();
    this.#renderer.dispose();
  }

  #fit(): void {
    const { clientWidth, clientHeight } = this.#renderer.domElement;
    this.#size.set(Math.max(1, clientWidth), Math.max(1, clientHeight));
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.#renderer.setSize(this.#size.x, this.#size.y, false);
    this.#camera.aspect = this.#size.x / this.#size.y;
    this.#camera.updateProjectionMatrix();
  }

  readonly #step = (nowMs: number): void => {
    this.#frame = requestAnimationFrame(this.#step);
    const dt = Math.min(0.05, (nowMs - this.#lastMs) / 1000);
    this.#lastMs = nowMs;
    const share = 1 - Math.exp(-dt / EASE_SECONDS);
    this.#height += (this.#framing.height - this.#height) * share;
    this.#distance += (this.#framing.distance - this.#distance) * share;
    this.#turn += (this.#wantedTurn - this.#turn) * share;
    this.#twirl = Math.min(1, this.#twirl + dt / TWIRL_SECONDS);
    this.#idle(nowMs / 1000);
    if (this.#sitter) this.#develop(this.#sitter);
    this.#inviteNext();
    const distance = this.#distance * Math.max(1, 0.72 / this.#camera.aspect);
    aim(this.#camera, 0, this.#height * this.#self.skeleton.root.scale.y - distance * LOWERED, distance);
    this.#crowd.update(dt);
    this.#renderer.render(this.#scene, this.#camera);
  };

  #idle(time: number): void {
    const { skeleton } = this.#self;
    const twirl = this.#twirl * this.#twirl * (3 - 2 * this.#twirl);
    const lift = Math.sin(Math.PI * this.#twirl);
    skeleton.body.rotation.y = this.#turn + twirl * Math.PI * 2;
    skeleton.spine.rotation.set(Math.sin(time * 1.7) * 0.008, Math.sin(time * 0.6) * 0.04, Math.sin(time * 0.85) * 0.012);
    skeleton.head.rotation.set(Math.sin(time * 0.9) * 0.03 + lift * 0.16, Math.sin(time * 0.47) * 0.14, Math.sin(time * 0.7) * 0.02);
    const [left, right] = hangArms(time);
    for (const [arm, elbow, side] of [[skeleton.leftArm, skeleton.leftElbow, -1], [skeleton.rightArm, skeleton.rightElbow, 1]] as const) {
      const hang = side < 0 ? left : right;
      arm.rotation.set(hang.arm - lift * 0.12, 0, hang.spread + side * lift * 0.42);
      elbow.rotation.x = hang.elbow - lift * 0.32;
    }
    skeleton.root.updateMatrixWorld(true);
  }

  #inviteNext(): void {
    const [next, ...others] = this.#portraits;
    if (!next || this.#isInvited) return;
    this.#portraits = others;
    this.#isInvited = true;
    void orderFigure(next.lookCode).then(() => {
      this.#model.wear(next.lookCode);
      this.#sitter = next;
    });
  }

  #develop({ focus, target }: Portrait): void {
    const { height, distance, turn } = FRAMINGS[focus];
    this.#model.skeleton.body.rotation.y = turn;
    this.#model.skeleton.root.updateMatrixWorld(true);
    aim(this.#booth, BOOTH, height * this.#model.skeleton.root.scale.y, distance * (focus === "body" ? 1 : 1.05));
    this.#crowd.update(0);
    const canvas = this.#renderer.domElement;
    const side = THUMB_SIZE / this.#renderer.getPixelRatio();
    this.#renderer.setViewport(0, 0, side, side);
    this.#renderer.render(this.#scene, this.#booth);
    target.width = THUMB_SIZE;
    target.height = THUMB_SIZE;
    target.getContext("2d")!.drawImage(canvas, 0, canvas.height - THUMB_SIZE, THUMB_SIZE, THUMB_SIZE, 0, 0, THUMB_SIZE, THUMB_SIZE);
    this.#renderer.setViewport(0, 0, this.#size.x, this.#size.y);
    this.#sitter = null;
    this.#isInvited = false;
  }
}

function paintBackdrop(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = BACKDROP_SIZE;
  canvas.height = BACKDROP_SIZE;
  const paint = canvas.getContext("2d")!;
  const glow = paint.createRadialGradient(BACKDROP_SIZE / 2, BACKDROP_SIZE * 0.4, 0, BACKDROP_SIZE / 2, BACKDROP_SIZE * 0.4, BACKDROP_SIZE * 0.72);
  glow.addColorStop(0, "#ded6c7");
  glow.addColorStop(0.55, "#b9b2a8");
  glow.addColorStop(1, "#83848b");
  paint.fillStyle = glow;
  paint.fillRect(0, 0, BACKDROP_SIZE, BACKDROP_SIZE);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function aim(camera: THREE.PerspectiveCamera, x: number, height: number, distance: number): void {
  camera.position.set(x, height + distance * 0.07, distance);
  camera.lookAt(x, height, 0);
  camera.updateMatrixWorld();
}
