---
name: blender-pixar-craft
description: Adversarial Pixar-grade 3D craft, material, lighting, and visual-audit standard for T3 Office. Load before creating, editing, or reviewing any 3D asset, Blender generator, world texture, or Three.js lighting/shader setup.
---

# Pixar Craft Standard (Zero Slop, Zero Plastic)

Every asset and lighting pass must feel like one cohesive, multi-million-dollar Pixar forest world while running smoothly on modest GPUs and slow networks.

## 1. The Adversarial Self-Interrogation Loop (Mandatory on EVERY Element)

Never inspect to confirm it "looks fine." Inspect to **find what a sharp-eyed player will roast**. For EVERY object, joint, leaf, light, and surface, ask and prove:

1. **Does it make physical and ergonomic sense?** Where does the load go? Are armrests at the outer edges at elbow height inside continuous side frames? Do bolts actually fasten two real parts instead of sitting on an empty pipe? Could a real gnome sit on, hold, open, or ride this?
2. **Does it look like a real tactile material under grazing light — or plastic/clay?** If any non-emissive surface looks smooth, uniform, or plasticky, it FAILS.
3. **Does it fit the world's lighting, scale, and palette?** Compare directly against the twilight Pixar Gnome Forest mood: cool misty blue-violet forest air, warm honey-amber lanterns, weathered mossy stone, grained hardwood, hammered brass/iron, woven wool/linen, pebbled leather.
4. **Is there ANY clipping, floating gap, or 2D shortcut?** Check every shelf-to-post joint, prop-to-upper-shelf clearance (`>= 3.5 cm`), hair-to-ear boundary, bent joint seam, and effect volume.

## 2. Four Hard Craft Gates

- **Packed PBR textures on 100% of `.glb` assets (`images > 0`, `textures > 0`)**: Blender's glTF exporter drops procedural shader nodes unless baked/generated into packed `ShaderNodeTexImage` maps (`Base Color` + `Normal/Bump` + `Roughness`) with clean UVs. Assert this programmatically on the exported `.glb`.
- **Real 3D volume & physical bindings — zero "CS:GO skins on flat boxes"**:
  - Never fake 3D stone curbs, borders, or masonry by stretching a flat stone texture over a straight 5-face extruded box — build real individual 3D beveled/chiseled stone blocks with real mortar joints and variation.
  - Ropes, lashings, straps, and bands MUST wrap strictly **outside** the surfaces they bind (real square-lashing / saddle-wrap paths) — NEVER flat toruses slicing inside a wooden branch.
  - Never plant wooden posts/trees out of solid boulders, jam copy-pasted identical rocks into stumps, or assemble props from stacked primitives (slab-on-cylinders, egg mice, sphere+torus knobs, white cubes in jars). Vary every repeated element genuinely.
- **Zero paper foliage, zero lollipop flowers, zero 2D FX cutouts & real matte grass lighting**:
  - Every leaf, ivy, fern, vine, bush, tree, flower, and moss patch must use curved organic geometry + veined/velvety botanical PBR maps + real stems (never flat 4-vertex green diamonds, straight-stick + round-ball + identical flat-triangle lollipop flowers, Play-Doh moss blobs, melted-wax cones, icosphere trees, or hexagonal cardboard mushrooms). Every flower needs an organically arched/varied stem, a small green calyx cup, and varied rounded/cupped overlapping petals with delicate stamen detail.
  - Never paste `AdditiveBlending` yellow light stickers onto grass or lower grass roughness in rain (grass stays matte `roughness >= 0.93` and relies on real `PointLight`s + dense 3D grass tufts).
  - Every fire, glow, or water effect must be sculpted 3D volume with rich gradient textures and live animation (never flat pink paper cutouts or static floating dot stickers).
- **Re-imported GLB macro + live WebGL audit**: Run Blender with `nice -n 19`, re-import the **exported `.glb`** (never audit only the pre-export scene), render tight macro close-ups of every joint, rope lashing, base contact, leaf cluster, firebox, face/ear, and bent limb, and iterate until zero defects survive. For world, architecture, road, foliage, or lighting changes, ALSO verify in the **live Three.js WebGL scene** (isometric camera, night + day lighting, ground transitions, horizon depth, no untextured greybox slabs or corporate clashes). Verify Three.js `GLTFLoader`, `Y = 0` grounding, exact required pivot/interactive/emissive node names, and lean file size.
