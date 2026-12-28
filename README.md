# Ilgın İçözü — Portfolio Website (v6)

Static multi-page portfolio for GitHub Pages. No build step, no JavaScript libraries
(GSAP/ScrollTrigger were removed); the only external requests are the fonts, the home
artwork's three.js / Tone.js, and the Vimeo / YouTube / Bandcamp media themselves.

## Design

Two registers, taken from the work: **room** (black, light as material — every work page)
and **paper** (bone sheet, ink, one red mark — the About page, `data-theme="paper"`).
IBM Plex Sans + Mono, hairline rules, everything numbered. Red is reserved for signal
(current page, playhead, crosshair). Hover is inversion, like the home piece's click-flash.
Tokens are at the top of `styles.css`. On monitors wider than 1600px all text and spacing
grow with the screen (the `font-size` on `html`, up to 125% from 2400px).

- **Home** — the noise-terrain artwork full screen, a title block and the six-part index under it.
- **Sound** — on wide screens the works stand side by side as tall slices of their pictures
  (`data-desktop="columns"` on the list); the one under the pointer opens wide and plays its
  preview, a click opens the full work (player, text, stills) underneath. Phones get an index
  of image strips. `page.html#work-slug` deep-links to a work.
- **Visual** — `immersive-experience.html` opens with the two immersive projects.
  Link to a project by its title slug or to a tab with `#immersive-experience`,
  `#vis-videos` or `#vis-still-images`. Motion has a Play all option and Stills has
  a slideshow. Each visit to Stills shuffles the gallery and the slideshow together.
  Play reel runs the Vimeo films in order.
- **Code** — `creative-coding.html` groups work into Selected Exhibitions
  (`#creative-coding-list`), Selected Web-Based Interactive Works
  (`#creative-coding-list-live`) and Selected Still Images (`#cc-archive`).
  Exhibitions include project films and installation photographs.
  DeformedDiff and Palsa run locally. Their interactive versions open inline.
  The images reshuffle on each visit to the tab. Shop links remain at `#cc-store`.
- **MOPs** — the product page: centred hero, one column, the only red button on the site.
  Tutorials are YouTube videos: copy a `<figure>` in `mops.html` and change the id in `data-yt`.
- **Music** — browse releases, live sessions and Shorts at `released-music.html`.
  Append `#release-music`, `#youtube` or `#shorts` to link to a collection. Opening a
  work loads one Bandcamp or YouTube player.

On Visual, Code and Music, the viewer opens below the selected row. On phones it
opens below the tapped card or pair of Shorts. Project descriptions and credits
follow the video. With the viewer focused, use the arrow keys to browse and
Escape to return to the selected work. Switching tabs closes the player.

## Files

- `js/data.js` — **all portfolio content**. Per work: `title`, `year`, `context`, `media`,
  `bodyHtml`, optional `postMedia`, `cover`, `coverY`, `order`.
- `js/app.js` — rendering + interaction. `styles.css` — design system.
- `js/drawings.js` — the five header drawings inspired by Palsa. Each canvas's
  `data-art` value selects a drawing, with a new seed on every page load.
- `js/media.js` — generated image manifest (do not edit).
- `home-pageartwork/` — the home artwork (self-contained; quality ladder in `TIERS`).
- `tools/` — `serve.mjs` (local preview), `optimize-images.py`, `encode-videos.sh`.

## Adding media

1. Put images anywhere under `assets/` and reference the original path in `js/data.js`.
2. Run `python tools/optimize-images.py` — writes WebP variants to `assets/opt/` and
   refreshes `js/media.js`. An image missing from the manifest just loads its original.
3. New videos: `bash tools/encode-videos.sh <folder with the originals>` (edit the list at
   the bottom of the script), then run step 2 again so posters are picked up.
4. Vimeo / YouTube covers: save the thumbnail as `assets/covers/{vimeo-id}.jpg` or
   `assets/covers/yt-{youtube-id}.jpg`.

For Visual, edit `immersiveExperience` for the projects and `visualReel` for the
Vimeo IDs and titles in `js/data.js`. Add MP4 paths to `visualVideos`. Each entry
in `visualStills` has an image path (`src`) and a description (`alt`). The first and
twelfth positions in the shuffled gallery span two rows and two columns.

For Code, edit `codeExhibitions`, `codeLive` and `codeImages`. Exhibition photos
use `postMedia.slides`. Set `media.frameClass` to `media-square` for a square
sketch. The full view preserves its aspect ratio.

For Music, edit `releases`, `sessions` and `shorts` in `js/data.js`. Store the cover
art and video stills in `assets/music/`. Videos use the YouTube ID as the JPEG
filename. For a release, copy the `album=…` or `track=…` value from Bandcamp’s
embed code and set `tracks` to the number of tracks. The optional `label` shortens
a long title on the cover while keeping the full title in the player.

## Preview locally

    node tools/serve.mjs

then open http://localhost:4176

## Performance notes

- The home artwork scales the particle grid and height texture with the display.
  Offscreen particles skip lighting. Sustained slow frames lower the quality
  tier and the browser remembers that tier. Open `/?fps` to see the artwork's
  frame rate. The normal homepage keeps the meter hidden.
- No embed exists until needed: work details are built on first open, Vimeo previews only
  while a row is hovered (one at a time), YouTube players only on click, sketches and the
  MOPs lessons load as they are approached and pause off screen.
- Images are responsive WebP with reserved boxes; films are capped-bitrate H.264 with
  `faststart`, posters, and 720p variants for phones and slow connections.
- Pages are prefetched on hover and cross-fade with the View Transitions API.
- Sound, Visual, Code, Music and About keep their generated paths in memory.
  Resizing redraws the same composition. The drawings have no animation loop.
- `prefers-reduced-motion` disables the home artwork, autoplay and transitions.

## Publish on GitHub Pages

Upload this folder to the repository, then Settings → Pages → main branch, root folder.
