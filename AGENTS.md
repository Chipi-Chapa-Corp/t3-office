# Project

This is a production AAA game with a multi-million-dollar budget, built for players across different regions, on very different hardware and network conditions.

Everything must look like high-end Pixar-level production work and at the same time be optimized down to the smallest detail, without losing quality:
- It must run smoothly on modest, non-flagship hardware.
- It must use the network efficiently and stay playable on slow, high-latency or unstable connections.

# Modeling

- **Mandatory skill**: Read and strictly follow `.agents/skills/blender-pixar-craft/SKILL.md` before creating, modifying, or auditing any 3D model, Blender script, or world texture.
- Use Blender for all modeling. Render the **re-imported `.glb`** (including tight macro close-ups of every joint, shelf, leaf/foliage cluster, and portrait) and inspect the result yourself; keep iterating until there is no clipping, no intersecting geometry, and nothing that looks odd or out of place.
- Never build models out of stacked primitive shapes. Always create detailed, well-thought-out, complex forms that look appropriate in the scene.
- When many random elements are needed, make them genuinely varied. Do NOT duplicate the same element several times at different rotations or scales; make each one actually different.
- **Everything must be richly, finely textured with tactile, believable physical materials that catch light naturally. NOTHING may look like plastic, clay, or Play-Doh.** Every exported `.glb` MUST contain packed PBR image textures (`images > 0` in glTF — Blender drops procedural shader nodes unless baked/generated into packed `ShaderNodeTexImage` maps) with proper UVs, micro-surface detail, and physically plausible base color + roughness + normal/bump maps (real wood grain and pores, furrowed bark, weathered stone with mortar/lichen, woven wool/linen knit, pebbled stitched leather, brushed/patinated brass & wrought iron, frosted/clear glass, matte stoneware ceramic).
- **Zero flat low-poly paper leaves or foliage anywhere.** This applies to EVERY leaf, vine, ivy, fern, bush, tree, plant, and mushroom across all models and the world: never use flat untextured 4-vertex green diamonds, sharp cardboard polygons, or flat disc mushrooms. Every leaf must have organic curved/lobed geometry, stem/petiole attachment, rich veined botanical PBR textures (albedo + normal + roughness), genuine variation, and zero clipping.

# UI & Visual Craft

- No AI-slop UI: no borders/frames around floating glass elements, no tiny cramped metadata labels, no generic gray bordered rectangles, no overlapping/clipped composers.
- Every UI surface must feel bespoke, calm, tactile, and seamlessly integrated into the Pixar Gnome Forest aesthetic: warm frosted obsidian glass, soft ambient shadows (no hard border lines!), generous readable typography, and effortless spatial hierarchy.
