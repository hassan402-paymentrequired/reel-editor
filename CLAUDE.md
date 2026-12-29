# Reel editor

Personal, local-only video editor. TypeScript throughout. Read `docs/style-guide.md` before designing anything that appears in a video.

- `src/plan.ts`: the edit as JSON, and all timing maths. Pure functions, used by the server, the timeline and the renderer. Test changes here.
- `src/store.ts`: saves plans, with undo and a lock, because Claude and the timeline can run as separate processes.
- `src/actions.ts`: slow edits, run as jobs. Shared by MCP tools and timeline buttons.
- `src/server.ts`: MCP tools. stdout is the protocol, so never print to it.
- `src/web.ts`: serves the timeline and its API on localhost:4310.
- `src/schema.ts`: checks edits coming from the interface and from Claude.
- `src/scene.ts`, `src/animate.ts`, `src/moves.ts`: scenes made of layers, values that change over time, and ready-made arrivals. Pure functions. `src/sceneSchema.ts` checks scenes, `src/sceneTools.ts` and `src/sceneEdit.ts` are Claude's tools for them.
- `src/pauses.ts`, `src/speech.ts`: finding pauses, and speech into words. Both refuse a clip that is only noise.
- `src/pace.ts`: how wide to draw each word, from how long it took to say.
- `remotion/`: what a frame looks like. The preview and the export both use it, so they match. `remotion/visuals/` has one file per kind of visual, and `remotion/scene/` draws scene layers.
- `ui/`: the interface. Pages lay out components, hooks hold state, `services/` calls the API. Avara UI components are in `ui/components/custom`; add more with `npx shadcn@latest add @avara-ui/<name>`. Shared pieces go in `components/general`, the rest by feature.

Rules: word, clip and visual times are seconds in the original clip. Times inside a scene count from when it appears, except pins, which are original-clip times. Everything drawn is worked out from the current frame: no CSS transitions, timers or random numbers. A new feature is a field in the plan, something in `remotion/` that draws it, an MCP tool, and a control in the interface.

Design: yellow means now, red means cut, cobalt means shown on screen. Don't use those colours for anything else. Colours come from the tokens in `ui/styles.css`. Anybody is for words and titles, Hanken Grotesk for controls.

Checks: `npm run typecheck`, `npm test` and `npm run build`. After changing server code, quit and reopen the Claude desktop app.

Plan for what comes next: `docs/motion-graphics-plan.md`.

Not built yet: true 3D scenes (Remotion works with Three.js), and automatic pacing from the style guide.
