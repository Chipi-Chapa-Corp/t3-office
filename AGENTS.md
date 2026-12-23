# Project

This is a production AAA game with a multi-million-dollar budget, built for players across different regions, on very different hardware and network conditions.

Everything must look like high-end Pixar-level production work and at the same time be optimized down to the smallest detail, without losing quality:
- It must run smoothly on modest, non-flagship hardware.
- It must use the network efficiently and stay playable on slow, high-latency or unstable connections.

# Modeling

- **Mandatory skill**: Read and strictly follow `.agents/skills/blender-pixar-craft/SKILL.md` before creating, modifying, or auditing any 3D model, Blender script, world texture, or lighting setup.
- Use Blender for all modeling. Re-import the exported `.glb`, render tight macro close-ups of every joint, surface, foliage cluster, and character seam, and interrogate every element ruthlessly (*is it physically logical? what will players roast?*) until zero clipping, zero plastic/clay surfaces, and zero out-of-place parts remain.
- Never build models out of stacked primitive shapes, flat untextured paper leaves, or 2D clipart FX. Every material must use packed PBR maps (`images > 0`: albedo + normal + roughness) catching light naturally, and repeated elements must be genuinely varied.

# UI & Visual Craft

- No AI-slop UI: no borders/frames around floating glass elements, no tiny cramped metadata labels, no generic gray bordered rectangles, no overlapping/clipped composers.
- Every UI surface must feel bespoke, calm, tactile, and seamlessly integrated into the Pixar Gnome Forest aesthetic: warm frosted obsidian glass, soft ambient shadows (no hard border lines!), generous readable typography, and effortless spatial hierarchy.

# Discord bot

- The bot never posts to Discord or renames itself on its own initiative to say something about itself (recording, privacy, status, deploys): it only answers commands that a person ran.
