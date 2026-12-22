# Nova Motion

A concept motion design studio site, built by hand with HTML, CSS, JavaScript and GSAP.
It started as a single landing page for practising timelines and ScrollTrigger, and grew into a complete portfolio project.

**Live:** https://novamotion.netlify.app/

Nova Motion is not a real company. All work on the site is self-initiated and labelled as concept.

## Pages

| Path | What is there |
|------|---------------|
| `/` | Hero, motion, craft, process and call to action |
| `/studio/` | Approach, principles and services |
| `/work/` | Three concept projects |
| `/work/prism/` | Landing animation: a scroll-driven product story |
| `/work/orbit/` | Brand motion: a logo that plays in four moods |
| `/work/console/` | Interactive prototype: a playable control surface |
| `/process/` | Concept, design, refine, handoff and FAQ |
| `/contact/` | Contact form through Netlify Forms |
| `/privacy/`, `404.html` | Privacy policy and error page |

## Structure

- `css/style.css` and `js/script.js` are shared by every page: menu, footer, type, buttons, reveals and light effects.
- Each page can add one stylesheet, and one script when it has its own demo.
- `assets/` holds compressed media. Videos have a phone and a desktop size.
- `design/` keeps the original layouts and the animation plan.

## Motion rules

- Only `transform` and `opacity` are animated.
- Endless loops pause when they are off screen.
- Videos load when they come close to the viewport.
- `prefers-reduced-motion` turns all of it off, and the page still works without JavaScript.

## Run it

There is no build step. Serve the folder with any static server, for example `python3 -m http.server`.
Netlify publishes the root folder, as set in `netlify.toml`.

## Author

**Aleksandar**, Frontend and No-Code Developer.
