# Updates

## 1. Themes

## 1b. Visual style (belongs to T12 and the public home page; frontend only)
Style: bento grid, minimalism, a little glassmorphism, and a liquid glass hero. It is built on the theme tokens of section 1, so it works in Light, Dark and Paper.
- Bento grid: dashboards and the home page use a CSS grid (12 columns on desktop, 6 on tablet, 1 on phone) of tiles with different spans (for example 4x2, 4x1, 8x2). One tile, one purpose. Same radius (24px) and gap (16px) everywhere. Tiles stack in a sensible reading order on small screens.
- Minimalism: few colours (theme tokens only, one accent), two fonts at most, generous whitespace, no decorative clutter, no heavy gradients or shadows on normal tiles.
- Glassmorphism, only a little: use glass for the hero card, the sticky top bar, modals and popovers, and at most one or two highlight tiles per page. All other tiles are solid card tiles.
- Liquid glass hero: a translucent panel over a colourful but controlled background (gradient blobs or the hall timetable visual). Use backdrop-filter blur plus saturate, a 1px light border, a soft inner highlight and a gentle shadow. An SVG displacement filter for refraction is allowed only as progressive enhancement (it works in Chromium). Everything must still look good without it.
- Glass tokens per theme: --glass-bg, --glass-border, --glass-shadow. Light: rgba(255,255,255,0.55) and rgba(255,255,255,0.7). Dark: rgba(23,28,46,0.55) and rgba(255,255,255,0.12). Paper: rgba(255,253,248,0.6) and rgba(255,255,255,0.7). Blur 16 to 24px.
- Rules: text on glass must still reach 4.5:1 contrast, so keep the background behind the glass fixed and known, and test it in all three themes. Provide a solid fallback with @supports not (backdrop-filter) and for users who prefer reduced transparency. Respect prefers-reduced-motion (no animated refraction or floating blobs then). Limit blur layers per page for performance, especially on phones. Never put long text or forms directly on a busy background.
- The screenshots in design/ show layout and colours. Where they differ from this style, this section wins once I add new screenshots.

## 2.
