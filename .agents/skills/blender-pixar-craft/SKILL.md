---
name: blender-pixar-craft
description: Mandatory production standard for all Blender 3D modeling, PBR texturing, botanical foliage, joinery, and macro visual verification in T3 Office. Use before creating, editing, or auditing any 3D asset, Blender generator script, or `.glb` model.
---

# Pixar-Grade 3D Modeling & Material Standard

Every 3D asset in this project is held to feature-film Pixar production craft while staying fast and lightweight for modest GPUs and slow networks.

## 1. Non-Negotiable Material Law — ZERO Plastic, Clay, or Play-Doh

- **Every surface must be richly, finely textured with tactile physical materials that catch light naturally.**
- **NEVER ship flat untextured surfaces.** Blender's glTF exporter silently drops procedural Shader Nodes (`Noise`, `Wave`, `Voronoi`, `Musgrave`, `Bump` without image input). Every non-emissive material MUST use **packed `ShaderNodeTexImage` maps (`image.pack()`)** with clean UVs:
  - **Base Color (albedo)** with organic tonal variation, grain, pores, mortar, stains, or micro-pattern.
  - **Normal / Bump map** giving real tactile surface relief under grazing light.
  - **Roughness map** so wood pores, mortar seams, worn edges, polished brass, oiled leather, matte stoneware, and waxy leaves respond differently to light.
- **Hard automated gate before finishing**: parse every exported `.glb` JSON chunk and assert `len(gltf["images"]) > 0`, `len(gltf["textures"]) > 0`, and that **no non-emissive material** is left as a bare flat color without an image texture.

## 2. Botanical Law — ZERO Flat Paper Leaves, Blobs, or Cardboard Mushrooms

This applies to **EVERY leaf, vine, ivy, fern, bush, tree, flower, moss patch, and mushroom** across ALL models (characters, furniture, workstations, booths, exterior, skatepark):

- **NEVER** build leaves or ferns out of flat 4-vertex diamonds, untextured triangles, or sharp paper polygons.
- **NEVER** build moss out of smooth Play-Doh spheres, sausage blobs, parallel green cylinders, or melted-wax dripping cones.
- **NEVER** build shelf fungi or mushrooms out of flat hexagonal discs or plain cones.
- **NEVER** build tree canopies out of faceted low-poly icospheres.
- **ALWAYS** build botanical geometry with:
  - Smoothly curved, arched, organically contoured leaf blades attached cleanly via real stems/petioles/vines.
  - Packed veined botanical PBR maps (albedo with midrib, lateral veins, tip variation + normal relief + natural satin/waxy roughness).
  - Genuine per-element variation (curl, droop, twist, size, hue shift — never identical duplicates rotated around).
  - Organic thick bracket fungi / mushrooms with ruffled margins, concentric banded PBR textures, and porous/gilled undersides.
  - Low-profile velvety displaced moss mats nestled naturally into stone/shingle crevices with mossy micro-normal texture.

## 3. Structural Craft, Physical Sense & Zero-Clipping Law

- **Everything must make physical, structural, and ergonomic sense.** Before approving any object, think like a real carpenter/engineer:
  - *How does it stand and carry load?* Legs, frames, brackets, and crossbars must connect continuously so parts never float or poke aimlessly into the middle of a board.
  - *Are interactive/ergonomic parts in the right place and scale?* Park bench armrests belong at the **outer left and right ends** at elbow height, integrated continuously into the side leg frames — NEVER tiny low loops bolted into the middle of the seat planks. Handles, levers, pedals, seats, railings, and shelves must match human/gnome ergonomics.
  - *Do fasteners fasten real parts?* Bolts, rivets, and brackets belong at real joints (fastening slat-to-frame or bracket-to-post), NEVER stuck randomly onto the middle of an empty pipe.
- **Never assemble models from stacked primitive shapes** (no flat slab + 4 cylinders, no egg mice, no sphere+torus knobs, no white cubes inside jars).
- **Fire, water, glowing lanterns, and organic FX must be 3D sculptural & richly textured — NEVER flat 2D clipart cutouts.**
  - Fireplaces MUST have a real wrought-iron grate/andirons, criss-crossed split firewood logs with charred bark & glowing ember cracks over an incandescent coal/ash bed, and sculptural 3D curling flame tongues with rich fiery gradient emissive textures (white-gold core -> bright orange -> deep crimson tips) — NEVER flat pink/cream paper silhouette cutouts or static floating oval dot stickers.
  - Water/fountains/aquariums must look translucent, layered, and physically integrated into carved basins.
- **Real carpentry joinery**:
  - Shelves, tabletops, and drawers MUST sit cleanly inside recessed cleats, dadoes, or frame rails — **NEVER slicing straight through corner legs or vertical posts**.
  - Every prop resting on a shelf or surface MUST sit flush on the support below AND have **verified vertical clearance (`>= 3.5 cm`)** below any shelf/overhang above it (check spouts, handles, corks, fronds, towels).
- **Characters & articulated rigs**:
  - Single clean pair of eyebrows (zero stray forehead lumps under hat brims).
  - Zero hair triangles intersecting ears (verify programmatically + macro portrait render).
  - Smooth overlapping joint blends at elbows/shoulders/knees in BOTH straight and bent poses.
  - Standing upright neutral pose (`Y = 0` at boot soles) — never bake squats into static meshes.

## 4. Mandatory Macro Visual Audit Workflow

Distant beauty shots and small contact sheets hide clipping and plastic leaves. Before marking ANY asset complete:

1. Run Blender with `nice -n 19` so the host stays responsive.
2. Re-import the **exported `.glb`** (never render only the pre-export Blender scene, which hides dropped procedural nodes!).
3. Render:
   - Full three-quarter, front, and side views.
   - **Tight macro close-ups** of:
     - Every furniture/architectural joint, shelf-to-post corner, and prop-to-shelf clearance.
     - Every botanical cluster (ivy leaves, ferns, shelf fungi, moss, potted plants, tree bark/foliage).
     - Every character portrait (eyes/eyebrows/ears/collar) and bent elbow/knee joint.
4. Open and inspect **every macro render visually** yourself. If you spot ANY flat plastic/clay surface, ANY paper-diamond leaf, ANY Play-Doh blob, or ANY clipping/floating geometry — fix it and re-render until it passes cleanly.
5. Verify every exported `.glb` loads cleanly in Three.js (`GLTFLoader`), is grounded at `Y = 0`, preserves all required pivot/interactive/emissive node names, and stays within the performance/file-size budget.
