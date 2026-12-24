import { type CatMood, type CatNews, type ClientMessage, type OfficeLayout,catStage, isCatInReach } from "@t3-office/protocol";
import * as THREE from "three";
import { publicAssetUrl } from "../appUrl.ts";
import type { Offering } from "../offers/offer.ts";
import type { Crowd } from "../people/crowd.ts";
import { unpackFigure } from "../people/figures.ts";
import { smooth } from "../people/form.ts";
import type { Fur } from "../people/petting.ts";
import type { ThingHint } from "../things/thingHands.ts";
import { CAT } from "./beast.ts";
import { CAT_PACK, unpackCat } from "./catPack.ts";
import { type Arms, poseInArms } from "./inArms.ts";
import { type Moment, blendMoments, journey } from "./journey.ts";
import type { Led } from "./leading.ts";
import { Manner } from "./manner.ts";
import { POSES, STROKES } from "./poses.ts";
import { PURR_SECONDS } from "./purr.ts";
import { type Pose, Rig } from "./rig.ts";

const NEAR = 7;
const EARSHOT = 8;
const COMES_NEAR = 2.6;
const SETTLED_AFTER_MS = 2000;
const WATCHED = { from: 5, within: Math.cos(0.16) } as const;
const HEAD_HEIGHT = 0.3;
const TURNS_ROUND_MS = 320;
const FACED = Math.cos(1.1);
const HINT_HEIGHT = 0.55;

const sight = new THREE.Vector3();
const between = new THREE.Vector3();
const ahead = new THREE.Vector3();

export class Zaplatka {
  readonly root = new THREE.Object3D();
  readonly #rig = new Rig(CAT);
  pose: Pose = POSES.sit;
  readonly #manner = new Manner();
  readonly #purrs: (at: THREE.Vector3) => void;
  #purrsFor = 0;
  readonly bed = new THREE.Matrix4();
  readonly #shade: THREE.Mesh;
  #fur: Fur = { place: this.root.matrixWorld, ...STROKES.sit };
  #isNear = true;
  #hasBody = false;
  #voice: number | null = null;
  readonly #company = new Set<string>();
  #news: CatNews | null = null;
  #now: Moment | null = null;
  #before: { readonly moment: Moment; readonly at: number } | null = null;
  isUnderWay = false;

  constructor(softShadow: THREE.Texture, purrs: (at: THREE.Vector3) => void) {
    this.#purrs = purrs;
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.6), new THREE.MeshBasicMaterial({ map: softShadow, transparent: true, depthWrite: false }));
    shade.userData.floorDecal = true;
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.014;
    this.#shade = shade;
    this.root.add(shade);
    this.root.visible = false;
  }

  async enter(crowd: Crowd): Promise<void> {
    const response = await fetch(publicAssetUrl(`/${CAT_PACK}`));
    if (!response.ok) throw new Error(`The cat answered ${response.status}`);
    const { near, far } = unpackCat(await response.arrayBuffer());
    const write = (target: Float32Array, start: number) => this.#rig.write(target, start, this.root.matrixWorld);
    crowd.admit({ isSeen: () => this.root.visible && this.#isNear, write }, unpackFigure(near));
    crowd.admit({ isSeen: () => this.root.visible && !this.#isNear, write }, unpackFigure(far));
    this.#hasBody = true;
  }

  follow(news: CatNews, arms: Arms | null, now: number): boolean {
    const { plan } = news;
    if (plan !== this.#news?.plan && this.#now) this.#before = { moment: this.#now, at: now };
    const goal = journey(CAT, plan, now);
    const turned = this.#before ? (now - this.#before.at) / TURNS_ROUND_MS : 1;
    this.#now = this.#before && turned < 1 ? blendMoments(this.#before.moment, goal, smooth(0, 1, turned)) : goal;
    this.#news = news;
    this.root.visible = this.#hasBody;
    this.#lie(this.#now);
    this.root.updateMatrix();
    this.bed.copy(this.root.matrix);
    this.#shade.visible = !arms;
    if (arms) this.#restIn(arms, this.#now.pose, now);
    const stage = catStage(plan, now);
    this.#fur = { place: this.root.matrixWorld, ...STROKES[(stage.kind === "leaving" ? plan.from : plan.spot).doing] };
    this.isUnderWay = stage.kind !== "resting" || stage.sinceMs < SETTLED_AFTER_MS;
    return this.isUnderWay || arms !== null;
  }

  lead({ x, y, z, heading, pitch, pose }: Led, place: THREE.Vector3): void {
    this.#now = null;
    this.isUnderWay = true;
    this.root.visible = this.#hasBody;
    this.root.position.set(x, y, z).add(place);
    this.root.rotation.set(pitch, heading, 0, "YXZ");
    this.pose = pose;
    this.#shade.visible = true;
  }

  #lie({ x, y, z, heading, pose }: Moment): void {
    this.root.position.set(x, y, z);
    this.root.rotation.set(0, heading, 0, "YXZ");
    this.pose = pose;
  }

  #restIn(arms: Arms, lying: Pose, now: number): void {
    arms.place.decompose(this.root.position, this.root.quaternion, this.root.scale);
    this.pose = poseInArms(lying, arms, now / 1000);
    const { x, y, z } = this.root.position;
    this.#now = { x, y, z, heading: this.#heading(), pose: this.pose };
  }

  #heading(): number {
    ahead.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    return Math.atan2(ahead.x, ahead.z);
  }

  appear(moment: Moment): void {
    this.root.visible = this.#hasBody;
    this.#shade.visible = true;
    this.#lie(moment);
    this.isUnderWay = false;
  }

  get fur(): Fur {
    return this.#fur;
  }

  isPettedBy(id: string): boolean {
    return this.#news !== null && this.#news.petters.includes(id);
  }

  moodWith(id: string): CatMood | null {
    return this.#news?.carrier?.id === id ? this.#news.carrier.mood : null;
  }

  isCarriedBy(id: string): boolean {
    return this.moodWith(id) !== null;
  }

  hint(id: string, { x, y, angle }: { readonly x: number; readonly y: number; readonly angle: number }, layout: OfficeLayout, freeHands: number): ThingHint | null {
    if (!this.#news) return null;
    const { plan, carrier } = this.#news;
    const { position } = this.root;
    const hint = (...keys: ThingHint["keys"]): ThingHint => ({ at: [position.x, position.y + HINT_HEIGHT, position.z], keys });
    if (carrier) return carrier.id === id ? hint(["Q", "Put her down"]) : null;
    if (this.isUnderWay || freeHands === 0 || !isCatInReach(plan, { x, y }, layout)) return null;
    const isPetting = this.isPettedBy(id);
    if (!isPetting && Math.cos(Math.atan2(plan.spot.x - x, plan.spot.y - y) - angle) < FACED) return null;
    return hint(["E", isPetting ? "Let her be" : "Pet Zaplatka"], ...(freeHands === 2 ? [["Q", "Pick her up"] as const] : []));
  }

  hear(x: number, z: number): void {
    const { position } = this.root;
    if (Math.hypot(x - position.x, z - position.z) > EARSHOT) return;
    const bearing = Math.atan2(x - position.x, z - position.z) - this.#heading() - this.pose.neck[1]! - this.pose.head[1]!;
    this.#voice = Math.atan2(Math.sin(bearing), Math.cos(bearing));
  }

  notice(id: string, { x, z }: THREE.Vector3): void {
    const isNear = Math.hypot(x - this.root.position.x, z - this.root.position.z) < COMES_NEAR;
    if (isNear && !this.#company.has(id)) this.hear(x, z);
    if (isNear) this.#company.add(id);
    else this.#company.delete(id);
  }

  step(camera: THREE.Camera, night: number, dt: number): void {
    this.root.updateMatrixWorld();
    between.copy(this.root.position).setY(this.root.position.y + HEAD_HEIGHT).sub(camera.position);
    const distance = between.length();
    this.#isNear = distance < NEAR;
    const isRestless = this.#news?.carrier?.mood === "restless";
    const isWatched = !isRestless && distance < WATCHED.from && between.dot(camera.getWorldDirection(sight)) > WATCHED.within * distance;
    const isPetted = this.#news !== null && this.#news.petters.length > 0;
    this.#rig.bend(this.#manner.enliven(this.pose, { night, isWatched, isPetted, voice: this.#voice }, dt));
    this.#voice = null;
    this.#purrsFor = Math.max(0, this.#purrsFor - dt);
    if ((!isPetted && (!this.#news?.carrier || isRestless)) || this.#purrsFor > 0) return;
    this.#purrsFor = PURR_SECONDS;
    this.#purrs(this.root.position);
  }
}

export const offerCat: Offering = ({ selfId, self, freeHands, zaplatka, props, body }) => {
  const label = self.sittingOnId ? null : zaplatka.hint(selfId, self, props.layout, freeHands);
  const asking = (key: string, request: ClientMessage) => {
    if (!label?.keys.some(([shown]) => shown === key)) return null;
    return () => {
      body.tellWhereIAm();
      props.send(request);
    };
  };
  return label && {
    label,
    press: asking("E", { type: "pet_cat", isPetting: !zaplatka.isPettedBy(selfId) }),
    lift: asking("Q", { type: "carry_cat", isCarrying: !zaplatka.isCarriedBy(selfId) }),
  };
};
