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
- **Visual / Code** — works are full-width banners that play while in view (one at a time).
  The layout is chosen in the HTML: `<div class="works" data-layout="banner">`; without
  `data-layout` a list renders as the strip index.
- **Visual** — background film, the Motion reel (stage + film strip), the still-image montage.
- **Code** — live sketches, and the print archive as a large contact sheet with a lightbox.
- **MOPs** — the product page: centred hero, one column, the only red button on the site.
  Tutorials are YouTube videos: copy a `<figure>` in `mops.html` and change the id in `data-yt`.

## Files

- `js/data.js` — **all portfolio content**. Per work: `title`, `year`, `context`, `media`,
  `bodyHtml`, optional `postMedia`, `cover`, `coverY`, `order`.
- `js/app.js` — rendering + interaction. `styles.css` — design system.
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

## Preview locally

    node tools/serve.mjs

then open http://localhost:4176

## Performance notes

- Home artwork: terrain height is rendered once per frame into a small float texture
  instead of 27 noise evaluations per point; no per-point buffers; a governor lowers
  point count / pixel ratio when frames are slow and remembers the step.
- No embed exists until needed: work details are built on first open, Vimeo previews only
  while a row is hovered (one at a time), YouTube players only on click, sketches and the
  MOPs lessons load as they are approached and pause off screen.
- Images are responsive WebP with reserved boxes; films are capped-bitrate H.264 with
  `faststart`, posters, and 720p variants for phones and slow connections.
- Pages are prefetched on hover and cross-fade with the View Transitions API.
- `prefers-reduced-motion` disables the artwork, autoplay and transitions.

## Publish on GitHub Pages

Upload this folder to the repository, then Settings → Pages → main branch, root folder.
