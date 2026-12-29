# Reel editor

A video editor for people who talk to camera. Your words are the editor: each one is drawn as wide as you took to say it, and cutting a word cuts the video. You and Claude edit the same project at the same time. It all runs on your Mac.

## Set up

```sh
brew install node ffmpeg whisper-cpp
npm install
npm run setup
```

Setup downloads the speech model (about 550 MB, once) and connects the editor to the Claude desktop app. Quit Claude with Cmd+Q and open it again.

## Use it

With Claude: "Import ~/Downloads/myclip.mov with reel-editor and open it. Cut the pauses, turn my speech into words, and show something on the points that matter."

Without Claude: `npm start`, then drop in a clip.

| Do this | How |
| --- | --- |
| Cut words | Drag across them in the script, then Cut |
| Bring words back | Click a struck-out word, then Bring back |
| Bring back a pause | Click the red mark between two clips |
| Show something while you say it | Pick the words, then a headline, number, quote, code, list, picture or scene |
| Fix a caption | Pick the word, then Fix |
| Trim or reorder | Drag a clip's edge, or the clip |
| Play, split, delete, undo | Space, S, Delete, Cmd+Z |

A scene is an animated drawing made of layers. Ask Claude for one, such as "show a server sending emails to three phones when I say sends", then change its words or hide layers yourself.

Yellow is where you are, red is what's cut, blue is what's shown on screen.

Projects and exports are saved in `~/ReelEditor/projects`. Your original clip is never changed.

## Yoruba

Speech recognition is weak at Yoruba, more so when it's mixed into an English sentence. Check those words before exporting. Fixing one keeps its timing.

## Credits

Interface components from [Avara UI](https://avaraui.com) (MIT), restyled. Typefaces: Anybody, Hanken Grotesk and Inter (Open Font License). Videos are drawn with [Remotion](https://remotion.dev), which is free for individuals and small companies; check its licence before using this in a bigger one.
