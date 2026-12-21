# Color Stash

A private hex color tool for prototyping. Preview colors, check contrast, build
shades and harmonies, extract palettes from images, and keep a stash in your browser.

**Live:** [colorstash.kosta.lol](https://colorstash.kosta.lol/)

![Color Stash](src/assets/screenshots/app-desktop.png)

## Why

- Plain HTML, CSS and JavaScript modules. No build step, no framework, no dependencies.
- No tracking and no accounts. Your palette lives in your browser's `localStorage`.
- Installable, and works offline. The app makes no external network requests.
- Runs on any static host, such as GitHub Pages.

## Features

**Current color**

- Type a hex value, use the color picker, or pick a color from the screen where the browser supports it
- Paste any CSS color anywhere on the page: `rgb()`, `hsl()`, `oklch()`, a color name, or a line like `color: #446ccf;`
- Copy as HEX, RGB, HSL or OKLCH
- Go back to any of the last eight colors
- Shortcuts: `S` saves, `C` copies, `R` picks a random color

**Derived from it**

- Tints and shades
- Complementary, analogous, triadic and split complementary harmonies, rotated in OKLCH
- WCAG contrast as text on white, on black and on every color in your stash

**Palettes**

- Extract up to six colors from an image. Drop it, paste it, choose it, or share it to the
  installed app from your phone. The image is read on the device and never uploaded.
- Save, name, reorder and delete colors. Saving, importing and deleting can be undone.
- Reorder by dragging, also on touch, or with the arrow keys on the handle
- Share a palette as a link. Colors and names are encoded in the URL hash.
- Copy as CSS variables (hex or OKLCH), SCSS, Tailwind v4, Tailwind v3 or W3C design tokens
- Export and import a JSON file

**Hexle**

- A daily color guess. The puzzle is computed from the date, so everyone gets the same one
  without a server. Five hex codes, three guesses, a streak and a result to share.

**Interface**

- Light, dark or matching the system, with an optional tint in the current color
- Works with the keyboard and from 320 px width, and respects `prefers-reduced-motion`

## Run locally

Serve the folder with any static server:

```sh
python -m http.server 8000
# then open http://localhost:8000
```

Opening `index.html` directly does not work, because browsers block JavaScript modules on
`file://`.

The service worker stays off on localhost, where its cache would hide your edits. Open
`http://localhost:8000/?sw` to test offline use and updates.

## Project structure

```
index.html                markup, document head, inline SVG icons
manifest.json             PWA manifest
sw.js                     service worker
src/app/app.css           all styling
src/app/main.js           entry point: current color, theme, shortcuts, updates
src/app/stash.js          the saved palette: list, storage, sharing, files
src/app/image-palette.js  image input and result
src/app/hexle.js          Hexle dialog
src/app/ui.js             storage access, toasts, clipboard, menus, swatch strips
src/app/color.js          color maths
src/app/palette.js        palette formats: links, files, code
src/app/quantize.js       dominant colors of an image
src/app/hexle-puzzle.js   Hexle rules
tests/                    node --test, no dependencies
src/assets/               font, icons, images
```

`color.js`, `palette.js`, `quantize.js` and `hexle-puzzle.js` never touch the page, so Node
can test them directly.

## Deploy

Change `VERSION` in `sw.js` whenever you change a file it caches. Returning visitors then get
a "new version" message with a reload button. Without the change they keep the old version.

New files in `src/app/` must be added to `PRECACHE_URLS` in `sw.js`. The tests check this.

## Tests

```sh
npm test
```

The tests cover the color maths, palette formats, image quantizer, Hexle rules and the
service worker's file list. The interface has no automated tests.

## Roadmap

Planned improvements are tracked in [`IMPROVEMENTS.md`](./IMPROVEMENTS.md).

## License

See [`LICENSE.md`](./LICENSE.md).
