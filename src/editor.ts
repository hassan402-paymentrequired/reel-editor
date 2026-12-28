import { openBrowser, startWeb } from "./web.ts";

const url = await startWeb();
console.log(`Timeline running at ${url} (Ctrl+C to stop)`);
if (!process.env.REEL_EDITOR_NO_OPEN) openBrowser(url);
