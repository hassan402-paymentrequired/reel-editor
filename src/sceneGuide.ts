/** Design advice for Claude, sent with the server's instructions. */
export const SCENE_GUIDE = [
  "For anything the ready-made visuals can't show, draw it with add_scene: named layers of text, boxes, ellipses, paths, icons and pictures that move. Always check it with preview_scene and fix overlaps, cut-off text and dull stretches.",
  "Scene design: 3 to 8 layers for most scenes, one clear idea each. Stagger arrivals by 0.08 to 0.15 seconds, or put layers on the word they illustrate with on_word. Use out or spring to arrive and in to leave. Nothing should stay still for more than about 2 seconds. Keep text above 40 in size and inside 8 to 92 percent.",
  "Scene colours: use ink and accent from the look, with one accented thing at a time. Beside the speaker the area is about 950 wide and 900 tall on a vertical video. With over and full it is the whole frame: keep over scenes in the top third, clear of the face, and keep the captions clear in both.",
].join("\n");
