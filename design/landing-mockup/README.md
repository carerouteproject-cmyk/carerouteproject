# CareRoute landing page redesign (mockup)

The approved direction for CareRoute's page at `/`. **Not applied to the site yet.**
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

## To apply it to `apps/careroute`

1. Port the styles to `src/app/globals.css` and the sections to `page.tsx` and `components/`.
   Load three.js from the app (an npm dependency), not from the CDN.
2. Replace the simulated chat with the real `AssistantSection`, styled with these tokens.
   Keep the AI model settings and the notice about the AI provider visible next to it.
3. Turn the plan, connected services and profile cards into the three tabs, still talking
   only to the page object. Keep connect, change, disconnect and remove actions.
4. Keep `data-text="large"` and `data-contrast="high"`, the voice layer and the skip link.
5. Check smoothness on a real phone, then build and run `check_site.mjs` on `/`.
