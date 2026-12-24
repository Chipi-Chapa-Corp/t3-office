import * as THREE from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DrawBatch } from "./drawBatch.ts";
import { RenderGraph } from "./renderGraph.ts";
import { PLACE_FLOATS, SURFACE_FLOATS } from "./sceneTables.ts";
import type { TextureUploader } from "./textureShelf.ts";

const box = new THREE.BoxGeometry();
const ball = new THREE.SphereGeometry();

let source: THREE.Scene;
let graph: RenderGraph;
let camera: THREE.PerspectiveCamera;

function solid(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color });
}

function add(parent: THREE.Object3D, mesh: THREE.Mesh, x = 0): THREE.Mesh {
  mesh.position.x = x;
  parent.add(mesh);
  mesh.updateMatrixWorld(true);
  return mesh;
}

function batches(): DrawBatch[] {
  return graph.scene.children.filter((child) => child instanceof DrawBatch && !child.castShadow) as DrawBatch[];
}

const copyToShelf = vi.fn<TextureUploader["copyToLayer"]>();
const uploader: TextureUploader = { initTexture() {}, copyToLayer: copyToShelf, refreshMipmaps() {} };

function draw(): number {
  graph.update(camera);
  graph.uploadTextures(uploader);
  let instances = 0;
  for (const batch of batches()) {
    instances += batch.drawCount;
  }
  return instances;
}

function drawnBy({ tables, firstDraw }: DrawBatch, draw: number): { readonly place: number; readonly surface: number } {
  const at = (firstDraw + draw) * 2;
  return { place: tables.draws.data[at]!, surface: tables.draws.data[at + 1]! >> 1 };
}

function drawnColor(draw: number): number[] {
  const batch = batches()[0]!;
  const start = drawnBy(batch, draw).surface * SURFACE_FLOATS;
  return [...batch.tables.surfaces.data.slice(start, start + 3)];
}

function drawnPositions(): number[] {
  draw();
  return batches().flatMap((batch) =>
    Array.from({ length: batch.drawCount }, (_, draw) => {
      const slot = drawnBy(batch, draw).place;
      return batch.tables.places.data[slot * PLACE_FLOATS + 3]!;
    }),
  ).sort((a, b) => a - b);
}

beforeEach(() => {
  copyToShelf.mockClear();
  source = new THREE.Scene();
  source.matrixWorldAutoUpdate = false;
  graph = new RenderGraph(source);
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.z = 20;
  camera.updateMatrixWorld();
});

describe("RenderGraph", () => {
  it("draws differently coloured and shaped meshes in one call", () => {
    for (let i = 0; i < 200; i += 1) add(source, new THREE.Mesh(i % 2 ? box : ball, solid(i * 1000)), (i % 10) - 5);
    expect(draw()).toBe(200);
    expect(graph.scene.children).toHaveLength(1);
  });

  it("uploads nothing when nothing in the scene has changed", () => {
    const material = solid(0xff0000);
    for (let i = 0; i < 50; i += 1) add(source, new THREE.Mesh(box, material), (i % 10) - 5);
    draw();
    const [batch] = batches();
    const { places, surfaces, draws } = batch!.tables;
    const pictures = [places, surfaces, draws].map(({ uniform }) => uniform.value);
    for (const picture of pictures) picture.hasDirtyRows = false;
    draw();
    expect(pictures.map(({ hasDirtyRows }) => hasDirtyRows)).toEqual([false, false, false]);
  });

  it("follows moves reported by either way of updating matrices", () => {
    const group = new THREE.Group();
    source.add(group);
    add(group, new THREE.Mesh(box, solid(1)), 1);
    add(group, new THREE.Mesh(box, solid(2)), 2);
    expect(drawnPositions()).toEqual([1, 2]);
    group.position.x = 3;
    group.updateMatrixWorld();
    expect(drawnPositions()).toEqual([4, 5]);
    group.position.x = -3;
    graph.pose(group);
    expect(drawnPositions()).toEqual([-2, -1]);
  });

  it("poses a part of a tree exactly as Three.js would, and leaves the hidden and the rest alone", () => {
    const world = new THREE.Group();
    source.add(world);
    const actor = new THREE.Group();
    const joint = new THREE.Group();
    const hand = new THREE.Mesh(box, solid(1));
    const hidden = new THREE.Mesh(box, solid(2));
    const neighbour = new THREE.Mesh(box, solid(3));
    hidden.visible = false;
    joint.add(hand, hidden);
    actor.add(joint);
    world.add(actor, neighbour);
    world.position.set(1, 2, 3);
    world.updateMatrixWorld(true);
    draw();
    actor.position.set(0.3, -0.2, 0.1);
    joint.rotation.set(0.4, -1.1, 2.3);
    joint.scale.set(1.5, 0.5, 2);
    hand.position.set(0.7, 0.1, -0.4);
    hidden.position.x = 9;
    neighbour.position.x = 9;
    const still = [hidden, neighbour].map(({ matrixWorld }) => matrixWorld.toArray());
    graph.pose(actor);
    const posed = [actor, joint, hand].map(({ matrixWorld }) => matrixWorld.toArray());
    expect([hidden, neighbour].map(({ matrixWorld }) => matrixWorld.toArray())).toEqual(still);
    actor.updateMatrixWorld(true);
    [actor, joint, hand].forEach(({ matrixWorld }, index) => {
      matrixWorld.toArray().forEach((value, at) => expect(posed[index]![at]).toBeCloseTo(value, 12));
    });
    const drawn = drawnPositions();
    expect(drawn.at(-1)).toBeCloseTo(hand.matrixWorld.elements[12]!, 5);
  });

  it("sees a batch member cross the edge of a still view", () => {
    const still = add(source, new THREE.Mesh(box, solid(1)), 2);
    const walker = add(source, new THREE.Mesh(box, solid(2)), 1);
    expect(drawnPositions()).toEqual([1, 2]);
    for (const [x, seen] of [[500, [2]], [501, [2]], [-1, [-1, 2]]] as const) {
      walker.position.x = x;
      walker.updateMatrixWorld();
      expect(drawnPositions()).toEqual(seen);
    }
    still.visible = false;
    expect(drawnPositions()).toEqual([-1]);
  });

  it("draws a mesh where it is after it moved while hidden", () => {
    const mesh = add(source, new THREE.Mesh(box, solid(1)), 1);
    draw();
    mesh.visible = false;
    expect(draw()).toBe(0);
    mesh.position.x = 4;
    mesh.updateMatrixWorld();
    expect(draw()).toBe(0);
    mesh.visible = true;
    expect(drawnPositions()).toEqual([4]);
  });

  it("hides everything below a hidden parent", () => {
    const group = new THREE.Group();
    source.add(group);
    add(group, new THREE.Mesh(box, solid(1)));
    draw();
    group.visible = false;
    expect(draw()).toBe(0);
    group.visible = true;
    expect(draw()).toBe(1);
  });

  it("casts every shadow from one batch, whatever the meshes look like", () => {
    for (let i = 0; i < 30; i += 1) {
      const material = i % 3 === 0 ? new THREE.MeshBasicMaterial({ color: i }) : solid(i);
      const mesh = add(source, new THREE.Mesh(box, material), (i % 10) - 5);
      mesh.castShadow = i % 2 === 0;
    }
    expect(draw()).toBe(30);
    const casters = graph.scene.children.filter((child) => child.castShadow) as DrawBatch[];
    expect(casters).toHaveLength(1);
    casters[0]!.select(camera);
    expect(casters[0]!.drawCount).toBe(15);
  });

  it("skips meshes outside the camera view", () => {
    add(source, new THREE.Mesh(box, solid(1)), 0);
    add(source, new THREE.Mesh(box, solid(1)), 500);
    expect(draw()).toBe(1);
  });

  it("tracks meshes added, removed and re-shaped deep in the tree", () => {
    const group = new THREE.Group();
    source.add(group);
    const first = add(group, new THREE.Mesh(box, solid(1)));
    expect(draw()).toBe(1);
    add(group, new THREE.Mesh(box, solid(2)));
    expect(draw()).toBe(2);
    first.geometry = ball;
    expect(draw()).toBe(2);
    group.remove(first);
    expect(draw()).toBe(1);
    source.remove(group);
    expect(draw()).toBe(0);
  });

  it("repaints a mesh when its colour or its whole material changes", () => {
    const material = solid(0x000000);
    const mesh = add(source, new THREE.Mesh(box, material));
    const paint = () => {
      draw();
      return drawnColor(0);
    };
    expect(paint()).toEqual([0, 0, 0]);
    material.color.setRGB(1, 0, 0);
    expect(paint()).toEqual([1, 0, 0]);
    const next = solid(0);
    next.color.setRGB(0, 1, 0);
    mesh.material = next;
    expect(paint()).toEqual([0, 1, 0]);
  });

  it("draws a mesh on its own while its material is transparent", () => {
    const material = solid(1);
    const mesh = add(source, new THREE.Mesh(box, material));
    expect(draw()).toBe(1);
    material.transparent = true;
    material.needsUpdate = true;
    expect(draw()).toBe(0);
    expect(graph.scene.children).toContain(mesh);
  });

  it("hands a see-through surface to the renderer as its owner made it", () => {
    const glass = add(source, new THREE.Mesh(box, new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide })));
    draw();
    expect(graph.scene.children).toEqual([glass]);
  });

  it("casts the shadow of see-through furniture from the shared batch, once", () => {
    const glass = add(source, new THREE.Mesh(box, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.4 })));
    glass.castShadow = true;
    draw();
    const casters = graph.scene.children.filter((child) => child.castShadow);
    expect(casters).toHaveLength(1);
    expect(casters[0]).toBeInstanceOf(DrawBatch);
    expect(graph.scene.children).toHaveLength(2);
    source.remove(glass);
    draw();
    expect(graph.scene.children.filter((child) => !child.castShadow)).toHaveLength(0);
  });

  it("follows a material that is recompiled while its meshes live in different units", () => {
    const material = solid(0x112233);
    add(source, new THREE.Mesh(box, material), -1);
    add(source, new THREE.Mesh(ball, material), 1);
    draw();
    material.flatShading = true;
    material.needsUpdate = true;
    expect(draw()).toBe(2);
    material.color.setRGB(0.5, 0.25, 0.125);
    draw();
    expect(drawnColor(0)).toEqual([0.5, 0.25, 0.125]);
    expect(drawnColor(1)).toEqual([0.5, 0.25, 0.125]);
  });

  describe("when a rebuilt world replaces the old one", () => {
    function furnish(world: THREE.Group, x: number): THREE.Mesh {
      const map = new THREE.Texture({ width: 2, height: 2 });
      return add(world, new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map })), x);
    }

    function replace(previous: THREE.Group, next: THREE.Group): void {
      source.remove(previous);
      source.add(next);
    }

    it("takes over the meshes both worlds share without uploading them again", () => {
      const [before, after] = [new THREE.Group(), new THREE.Group()];
      const kept = furnish(before, 1);
      furnish(before, 2);
      source.add(before);
      expect(drawnPositions()).toEqual([1, 2]);
      const versions = batches().map((batch) => batch.geometry.index!.version);
      after.add(kept);
      replace(before, after);
      expect(drawnPositions()).toEqual([1]);
      expect(batches().map((batch) => batch.geometry.index!.version)).toEqual(versions);
      expect(copyToShelf).toHaveBeenCalledTimes(2);
    });

    it("reuses the shapes and pictures of cloned meshes", () => {
      const [before, after] = [new THREE.Group(), new THREE.Group()];
      const original = furnish(before, 1);
      source.add(before);
      draw();
      add(after, original.clone(), 3);
      replace(before, after);
      expect(drawnPositions()).toEqual([3]);
      expect(copyToShelf).toHaveBeenCalledTimes(1);
    });

    it("keeps following a mesh it took over", () => {
      const [before, after] = [new THREE.Group(), new THREE.Group()];
      const kept = furnish(before, 1);
      source.add(before);
      draw();
      kept.position.x = 4;
      kept.updateMatrixWorld();
      after.add(kept);
      replace(before, after);
      expect(drawnPositions()).toEqual([4]);
      kept.position.x = 5;
      kept.updateMatrixWorld();
      expect(drawnPositions()).toEqual([5]);
      kept.visible = false;
      expect(drawnPositions()).toEqual([]);
    });

    it("lets go of everything the new world left behind", () => {
      const before = new THREE.Group();
      furnish(before, 1);
      source.add(before);
      draw();
      replace(before, new THREE.Group());
      expect(drawnPositions()).toEqual([]);
      expect(graph.scene.children).toHaveLength(0);
    });
  });

  it("draws floor decals together, under everything else that is see-through", () => {
    for (let i = 0; i < 10; i += 1) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2 }));
      decal.userData.floorDecal = true;
      add(source, decal, i - 5);
    }
    expect(draw()).toBe(10);
    expect(batches()).toHaveLength(1);
    expect(batches()[0]!.renderOrder).toBeLessThan(0);
    expect(batches()[0]!.material.transparent).toBe(true);
  });

  it("copies every picture to its own layer of the shelf, once, and again when the shelf grows or the picture changes", () => {
    const layers = new Map<THREE.Texture, number>();
    copyToShelf.mockImplementation((picture, _shelf, layer) => void layers.set(picture, layer));
    const upload = () => {
      copyToShelf.mockClear();
      draw();
      return copyToShelf.mock.calls.length;
    };
    const pictures = Array.from({ length: 9 }, () => new THREE.Texture({ width: 2, height: 2 }));
    const pin = (map: THREE.Texture) => {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true, map }));
    decal.userData.floorDecal = true;
      return add(source, decal);
    };
    const [first] = pictures.slice(0, 8).map(pin);
    expect(upload()).toBe(8);
    expect(upload()).toBe(0);
    pin(pictures[8]!);
    expect(upload()).toBe(9);
    expect(new Set(layers.values()).size).toBe(9);
    pictures[3]!.needsUpdate = true;
    expect(upload()).toBe(1);
    expect(copyToShelf.mock.calls[0]![0]).toBe(pictures[3]);
    source.remove(first!);
    pin(new THREE.Texture({ width: 2, height: 2 }));
    expect(upload()).toBe(1);
  });

  it("leaves a static world as its owner built it", () => {
    const world = new THREE.Group();
    world.userData.staticWorld = true;
    const mesh = add(world, new THREE.Mesh(box, solid(1)));
    source.add(world);
    expect(draw()).toBe(0);
    expect(graph.scene.children).toEqual([mesh]);
  });

  it("keeps every shape intact while meshes come and go", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const live: THREE.Mesh[] = [];
    for (let step = 0; step < 400; step += 1) {
      if (live.length > 0 && random() < 0.45) {
        source.remove(live.splice(Math.floor(random() * live.length), 1)[0]!);
      } else {
        const size = 1 + Math.floor(random() * 6);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, 1, 1, size), solid(step));
        live.push(add(source, mesh, random() * 8 - 4));
      }
      draw();
      if (step % 20 !== 0) continue;
      const drawnSizes = batches().flatMap((batch) =>
        Array.from({ length: batch.drawCount }, (_, draw) => {
          const start = batch.starts[draw]! / 4;
          const points = batch.geometry.getAttribute("position");
          let extent = 0;
          for (let i = 0; i < batch.counts[draw]!; i += 1) {
            extent = Math.max(extent, points.getX(batch.geometry.index!.getX(start + i)));
          }
          return extent * 2;
        }),
      );
      const expected = live.map((mesh) => (mesh.geometry as THREE.BoxGeometry).parameters.width);
      expect(drawnSizes.sort()).toEqual(expected.sort());
    }
  });

  it("lists everything that may be drawn later for shader compilation, without lights that would change the shaders", () => {
    add(source, new THREE.Mesh(box, solid(0xff0000)), 10_000);
    const hidden = new THREE.Points(box, new THREE.PointsMaterial());
    hidden.visible = false;
    source.add(hidden, new THREE.PointLight());
    draw();
    const drawables = graph.allToCompile();
    expect(graph.firstToCompile().filter((drawable) => drawable instanceof DrawBatch)).toHaveLength(1);
    expect(graph.firstToCompile()).not.toContain(hidden);
    expect(drawables.filter((drawable) => drawable instanceof DrawBatch)).toHaveLength(1);
    expect(drawables).toContain(hidden);
    expect(drawables.some((drawable) => drawable instanceof THREE.Light)).toBe(false);
  });

  it("does not ask for shaders of things that left the world since the last frame", () => {
    const piece = () => new THREE.Points(box, new THREE.PointsMaterial());
    const [house, garden, shed, pond] = [piece(), piece(), piece(), piece()];
    const street = new THREE.Group().add(house, garden);
    source.add(street, shed);
    draw();
    street.remove(house);
    source.remove(shed);
    source.add(pond);
    expect(graph.allToCompile()).toEqual([garden, pond]);
    draw();
    expect(graph.visibleToCompile()).toEqual([garden, pond]);
  });

  it("draws only what is compiled, and the lights", () => {
    const compiled = new THREE.Points(box, new THREE.PointsMaterial());
    const waiting = new THREE.Points(box, new THREE.PointsMaterial());
    const lamp = new THREE.PointLight();
    source.add(compiled, waiting, lamp);
    draw();
    const [first, second] = graph.visibleToCompile();
    graph.keepVisible((drawable) => drawable === first);
    expect(graph.scene.children).toContain(first);
    expect(graph.scene.children).not.toContain(second);
    expect(graph.scene.children.some((drawable) => drawable instanceof THREE.Light)).toBe(true);
    draw();
    expect(graph.visibleToCompile()).toEqual([first, second]);
  });
});
