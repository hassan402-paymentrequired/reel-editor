# Next: motion graphics

Goal: Shakur can build and edit animated graphics by hand, the way he would in After Effects, and Claude can make them for him as layers he can then change. Graphics can sit on a talking video or stand alone with no video.

This is a plan, not finished code. If the code has moved on since it was written (29 December 2026, commit `3cf7edb`), trust the code and adjust.

## Before starting

1. The editor has only been tested with stand-in speech and a cartoon face. Check that the basics work on this Mac with a real phone clip: import, cut pauses, speech into words (include some Yoruba), export. Fix what breaks before adding anything.
2. Read `CLAUDE.md` and `docs/style-guide.md`.
3. Make a branch for each phase. Stop at the end of each one so Shakur can try it.

## How it fits what exists

A scene is a new kind of visual. It joins headline, number, quote and the others in `VisualContent`, so timing to words, dragging on the timeline, sounds, undo and live sync with Claude already work.

```ts
// src/plan.ts
| { type: "scene"; title: string; layers: Layer[] }

type Ease = "linear" | "in" | "out" | "inOut" | "spring" | "hold";
/** Seconds since the scene appeared. The ease is how it travels to the next key. */
type Key = { at: number; value: number; ease: Ease };
/** A fixed number, or one that changes over time. Keys stay sorted by time. */
type Animated = number | Key[];

type Layer = {
  id: string;
  name: string;
  hidden: boolean;
  locked: boolean;
  /** When it is in the scene, in seconds since the scene appeared. No end means until the scene leaves. */
  from: number;
  to: number | null;
  x: Animated; y: Animated;          // centre of the layer, 0 to 100 percent of the scene's area
  scale: Animated; rotation: Animated; opacity: Animated;
  shape:
    | { type: "text"; text: string; size: number; weight: number; stretch: Animated; align: "left" | "center" | "right"; color: Paint }
    | { type: "box"; width: number; height: number; radius: number; fill: Paint; stroke: Paint | null; strokeWidth: number }
    | { type: "ellipse"; width: number; height: number; fill: Paint; stroke: Paint | null; strokeWidth: number }
    | { type: "path"; d: string; viewBox: [number, number]; width: number; stroke: Paint | null; strokeWidth: number; fill: Paint | null; draw: Animated }
    | { type: "icon"; name: string; size: number; color: Paint; strokeWidth: number }
    | { type: "image"; file: string; width: number };
};
/** A colour from the project's look, so changing the look recolours every scene, or a fixed hex. */
type Paint = "background" | "ink" | "accent" | `#${string}`;
```

Decisions behind this:

- **Layers are data, never generated code.** That is what lets Shakur edit what Claude made.
- **Key times are local to the scene**, unlike word, clip and visual times. The scene itself is still placed in original-clip time.
- **Positions are percentages and sizes are for a 1080-wide frame**, multiplied by `unit` as the other visuals do, so a scene survives a change of shape.
- **The first layer in the list is at the back.**
- **No groups or parenting yet.** They complicate every part of the canvas.
- **`draw` runs from 0 to 1** and reveals a stroke along its length, for arrows and connecting lines.

Add a third placement, `"full"`: the scene covers the whole frame and the speaker is hidden, but still heard.

## Phase 1: scenes that Claude can make

- Types and defaults in `src/plan.ts`, checks in `src/schema.ts`. Cap a scene at 60 layers and a property at 60 keys. Reject unsorted keys and unknown icon names.
- `valueAt(animated, seconds, fps)` as a pure function in a new `src/animate.ts`. Test it: before the first key, after the last, between keys, two keys at the same time, `hold`, and a plain number.
- `remotion/visuals/Scene.tsx` and one file for each layer type. Everything is worked out from the current frame. No CSS transitions, timers or random numbers, because they make exports flicker.
- Skip the tip-up entrance in `VisualCard` for scenes. They bring their own movement.
- Icons come from `lucide-react`, which is already installed. Look them up by name from a fixed list so the bundle stays small.
- MCP tools:
  - `add_scene`: from word, to word, placement, sound, title, layers
  - `change_layer`: change, add, remove or reorder one layer. Only what is passed changes.
  - `preview_scene`: a grid of 6 frames spread across the scene in one image, so Claude can check movement and not just one still
- Add design guidance to the server instructions: 3 to 8 layers for most scenes, stagger entrances by 0.08 to 0.15 seconds, use `out` or `spring` to arrive and `in` to leave, nothing still for more than about 2 seconds, keep text above 40 in size.

Done when: Claude is asked for "a server sending emails to three phones", makes it as separate named layers, checks it with `preview_scene`, and it exports the same as it plays.

## Phase 2: edit layers on the video

- Selecting a scene opens it for editing on the stage. Escape leaves.
- Draw handles in a layer above the `Player`, never inside the video. Convert pointer distance using the player's size on screen.
- Click to select, drag to move, corners to scale, a handle above to rotate. Arrow keys nudge, Shift nudges further. Double-click text to type.
- Snap to the centre, the edges and other layers, with guide lines. Hold Cmd to turn snapping off.
- A layer list in the detail panel: reorder, rename, hide, lock, duplicate, delete.
- Add text, box, ellipse, line, icon and picture from the panel.
- Keep the existing drag pattern from `useRibbonDrag`: show changes with `preview` while moving, set `busy`, and `save` once on release. One drag is one undo.

Done when: a scene can be built from nothing by hand, with no Claude involved.

## Phase 3: keyframes

- While a scene is open, the timeline shows a row for each layer, with a bar for when it is in the scene. Unfold a row to see the properties that have keys.
- A diamond beside each property adds or removes a key at the marker. If a property has keys, changing it at the marker sets a key there. If it has none, it changes the fixed value.
- Drag keys to retime them, Shift-click for several, copy and paste, delete. Pick the ease from a small menu with a picture of each curve.
- Ready-made moves that write ordinary keys: fade, slide, pop, draw on, type on, and a matching exit.
- **Pin a key to a word.** Give `Key` an optional `word` number. Its time then follows when that word is said, worked out with `wordsOnTimeline`, so it stays in sync after cuts. If the word is cut, fall back to `at`. This is the part After Effects doesn't have, so it is worth getting right.

Done when: a layer moves, eases, and lands on a chosen word, and still lands on it after pauses are cut.

## Phase 4: projects with no video

- Make `plan.source` nullable and add `length` in seconds for these projects. Put the check in one place in `src/plan.ts`, so `segments`, `outputFrames` and `visualsOnTimeline` treat a blank project as one unbroken clip.
- Find every other use of `source` with the type checker. Cutting pauses and speech into words should say plainly that there is no speech.
- "Start without a video" in the library, beside the drop area, and a `create_project` MCP tool.
- The script side has no words here, so give the space to the scenes: a list of them in order, each with a small picture.
- Let a voice recording be added on its own. Then words, captions and pinned keys all work without a camera.

Done when: a 10 second graphics-only video can be made and exported.

## Phase 5: reuse

- Save a scene as a template in `~/ReelEditor/templates`, copying in any pictures it uses.
- Text layers can be marked as fill-ins, so a template asks for its words when it is used.
- `list_templates` and `use_template` for Claude.
- Add what Shakur likes to `docs/style-guide.md` as templates are made.

## Leave out for now

Masks, motion tracking, particles, blend modes, expressions, a graph editor, groups, and 3D. Real 3D scenes can come later with Three.js and `@remotion/three`, pinned to the same version as the other Remotion packages.

## Watch out for

- **Fonts:** pass every text layer to `useFont`, or Yoruba letters may be missing from the first frames.
- **Speed:** 60 layers must still play smoothly. Work out only what is on screen at that frame.
- **SVG uploads:** a picture file can carry scripts. If SVG is added to `IMAGE_TYPES`, show it only through an image tag and serve it with `Content-Security-Policy: sandbox`. Check `d` on path layers against a list of allowed characters.
- **Old projects:** they must still open. Fill in new fields in `loadPlan`, as it does now.
- **Colour meanings:** yellow is now, red is cut, cobalt is on screen. Handles and keys belong to things on screen, so use cobalt, and yellow only for the marker.

## For every phase

Run `npm run typecheck`, `npm test` and `npm run build`. Drive the interface in a browser and look at it in light and dark. Export a short video and compare it with the preview. Update `CLAUDE.md` and `README.md`, then tell Shakur what to try.
