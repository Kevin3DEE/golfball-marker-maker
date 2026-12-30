# Golf ball marker maker

Design a golf ball marker in your browser, turn it round in 3D, and save it ready for 3D printing.

**[Open the app](https://kevin3dee.github.io/golfball-marker-maker/)** or [download the single-file version](download/ball-marker-maker.html), which works offline.

![Ball marker maker with a flag design in the preview](docs/screenshot.png)

## What it does

- 20 outlines, or one that follows your own artwork
- Your own pictures, 3D models (STL, OBJ, 3MF, GLB, PLY) and fonts, plus text, 32 golf icons and 256 flags
- Rims, grip notches, poker chip blocks and surface patterns such as dimples, argyle and mown stripes
- Sight lines for aiming, with a check on the size limit for markers that have them
- A magnet pocket, glued in or sealed inside, or spikes that push into the green, plus a cord loop
- A matching key ring, hat clip or divot tool that holds the marker with a magnet or snap-in clips, with holes for spikes
- A domed top, up to a true half golf ball, with artwork that follows the curve
- A ball stencil that fits over half a golf ball, with initials, icons and sight lines to fill in with a permanent marker. Prints without supports
- Team sets: one design with a different name on each marker
- Saves the marker, the ball stencil or both, as 3MF with colours kept, STL or STL per colour, plus a picture

![A golf ball with initials and lines on it, next to the stencil that made them](docs/ball-stencil.png)

Uploads and saved designs stay in your browser. Nothing is sent to a server.

## Run it on your own computer

The easiest way is to open `download/ball-marker-maker.html`.

To work on the source, serve the folder, because browsers won't load the separate files from disk:

```
python -m http.server 8000
```

Then open http://localhost:8000. There is no build step. The single-file version is packed separately, so it doesn't pick up changes to the source by itself.

## Source files

| File | What's in it |
| --- | --- |
| `index.html` | Page and styles |
| `app.js` | Panels, undo, saving and loading |
| `viewer.js` | 3D preview and scenes |
| `core.js` | Marker geometry, picture tracing, STL and 3MF files |
| `art.js` | Pictures, lettering and model files |
| `shapes.js`, `icons.js`, `model.js` | Outlines and patterns, icons, ready-made designs |

## Credits

Built with [three.js](https://threejs.org), [Manifold](https://github.com/elalish/manifold), [fflate](https://github.com/101arrowz/fflate) and fonts from Google Fonts. Their licences are in [THIRD-PARTY.md](THIRD-PARTY.md).

## More makers

See [kevin3dee.github.io](https://kevin3dee.github.io/) for my other apps, and [MakerWorld](https://makerworld.com/en/@kevin3dee) for models that are ready to print.
