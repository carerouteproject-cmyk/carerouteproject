# CareRoute landing page redesign (mockup)

The approved direction for CareRoute's page at `/`. **Applied to `apps/careroute`**, which is
now the source of truth; this folder keeps the original mockup.
Open `index.html` in a browser (it needs internet for Figtree and three.js).

- `index.html`: the whole page, with a simulated chat and sample bookings.
- `city.js`: the 3D city (three.js r160): buildings, trees, traffic and the accessible van.
- `preview.png`: a still of the first screen.

## Design decisions

- Reference: nexfyapp.com (white space, one accent, one leading animation, little text).
- Colors: white, graphite `#0e1513`, deep green `#0f4c3f`, soft mint `#bfe8d4`, pale `#f4f6f4`.
- Type: Figtree. Headline: "Care is not one website. It's a Route."
- The hero shows a van going home -> clinic -> pharmacy, with a card at each stop.
- Motion has a Pause button and stops under `prefers-reduced-motion`. Without WebGL the
  city falls back to simple 2D blocks; slow machines get a lighter drawing.

