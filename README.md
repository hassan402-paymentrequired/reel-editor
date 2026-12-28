# Reel editor

A small video editor for talking-head clips. You edit on a timeline in the browser, Claude edits the same project through MCP, and both see each other's changes live. It all runs on your Mac.

## Set up

```sh
brew install node ffmpeg whisper-cpp
npm install
npm run setup
```

Setup downloads the speech model (about 550 MB, once) and connects the editor to the Claude desktop app. Quit Claude with Cmd+Q and open it again.

## Use it

With Claude: "Import ~/Downloads/myclip.mov with reel-editor, open the timeline, cut the silences and add captions."

Without Claude: `npm start`, then drop in a clip.

| Do this | How |
| --- | --- |
| Play or pause | Space |
| Split at the playhead | S |
| Delete a clip, or hide a caption | Select it, then Delete |
| Trim | Drag either edge of a clip |
| Reorder | Drag a clip |
| Shift a caption | Drag it |
| Fix a caption | Select it, then type on the right |
| Undo | Cmd+Z |

Projects and exports are saved in `~/ReelEditor/projects`. Your original clip is never changed.

## Yoruba

Speech recognition is weak at Yoruba, more so when it's mixed into an English sentence. Check those words before exporting. Fixing one keeps its timing.
