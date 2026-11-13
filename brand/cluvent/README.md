# Cluvent – Aperture identity

## Files
- `logo/` – symbol (light, on-dark, mono) and full lockup (light, on-dark). The lockup uses live text in Sora Medium; convert it to outlines in Figma or Illustrator before print or external use.
- `icons/` – `favicon.svg` (adapts to dark mode), `app-icon.svg` (rounded), `app-icon-maskable.svg` (Android), `site.webmanifest`.
- `pages/intro.html` – intro animation plus placeholder homepage. `pages/loading.html` – loading screen.
- `code/CluventLogo.jsx` + `code/brand.css` – React component, brand tokens, reusable animation.

## Colour
Ink #0F1B2D · Accent #2D5BFF · Paper #F4F6F8 · Muted #5B6778 · Line #DCE1E8
Dark mode: Ink #EEF1F6 · Accent #6C8CFF · Paper #0A0E15

## Usage rules
- Clear space around the logo: at least the height of the C's opening (about 40% of the C's height) on all sides.
- Minimum sizes: full lockup 80 px wide, symbol alone 16 px.
- The dot is the only accent. Never recolour the arc, add gradients, outlines or shadows, or stretch the logo.
- Use the mono symbol (`currentColor`) when only one colour is available.

## Integrating the intro
1. Copy the `#intro` block, its CSS and the two scripts from `pages/intro.html` into your homepage layout. For a React app, mount it once at the root.
2. It plays once per session (`sessionStorage`), skips with the button or Escape, and is skipped for reduced motion. Add `?nointro` to the URL to bypass it while developing.
3. Total length is about 2.4 s (1.8 s animation, short hold, 0.45 s fade).

## Still to do
- Export PNGs from `icons/*.svg` (192, 512, 180 apple-touch, 512 maskable); the manifest expects them. I could not render PNGs in this environment.
- Add to `<head>`: `<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">`, `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">`, `<link rel="manifest" href="/icons/site.webmanifest">`.
