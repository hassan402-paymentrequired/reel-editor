# Reel editor

Personal, local-only video editor. TypeScript throughout. Read `docs/style-guide.md` before designing anything that appears in a video.

- `src/plan.ts`: the edit as JSON, and all timing maths. Pure functions, used by the server, the timeline and the renderer. Test changes here.
- `src/store.ts`: saves plans, with undo and a lock, because Claude and the timeline can run as separate processes.
- `src/actions.ts`: slow edits, run as jobs. Shared by MCP tools and timeline buttons.
- `src/server.ts`: MCP tools. stdout is the protocol, so never print to it.
- `src/web.ts`: serves the timeline and its API on localhost:4310.
- `remotion/`: what a frame looks like. The timeline preview and the export both use it, so they match.
- `ui/`: the timeline.

Rules: word and clip times are seconds in the original clip. A new feature is a field in the plan, something in `remotion/` that draws it, an MCP tool, and a control in the timeline.

Checks: `npm run typecheck` and `npm test`. After code changes, quit and reopen the Claude desktop app.

Next: face card layout, highlight cards, sound effects, visuals timed to spoken words. 3D scenes come after those.
