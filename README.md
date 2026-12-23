# Nova Motion

A concept motion design studio site, built by hand with HTML, CSS, JavaScript and GSAP.
It started as a single landing page for practising timelines and ScrollTrigger, and grew into a complete portfolio project.

**Live:** https://novamotion.netlify.app/

Nova Motion is not a real company. All work on the site is self-initiated and labelled as concept.

## Pages

| Path | What is there |
|------|---------------|
| `/` | Live light hero, the four concepts, one playable idea, services, process and notes |
| `/studio/` | Approach, principles and services |
| `/work/` | Four concept projects |
| `/work/prism/` | Landing animation: a scroll-driven product story |
| `/work/orbit/` | Brand motion: a logo that plays in four moods |
| `/work/console/` | Interactive prototype: a playable control surface |
| `/work/volume/` | Kinetic type: festival posters that react to a volume knob |
| `/lab/` | Small motion toys: curves, waves, springs, type and light |
| `/notes/` | Three short articles with live figures |
| `/process/` | Concept, design, refine, handoff and FAQ |
| `/contact/` | Contact form through Netlify Forms |
| `/privacy/`, `404.html` | Privacy policy and error page |

## Structure

- `css/style.css` and `js/script.js` are shared by every page: menu, footer, type, buttons, reveals and page transitions.
- `js/light.js` draws the ribbons of light in WebGL, with no library. Each page has its own colors and shape.
- Each page can add one stylesheet, and one script when it has its own demo.
- `assets/` holds compressed media. Videos have a phone and a desktop size.
- `design/` keeps the original layouts and the animation plan.

## Motion rules

- On the page itself only `transform` and `opacity` are animated. Light and trails are drawn on canvas.
- Endless loops pause when they are off screen.
- One video plays at a time, the one that fills most of the screen. Videos are recordings of the real demos, at 60 fps.
- Drawn light runs at 30 pictures a second and at most one million pixels. Every loop stops off screen and rests after about ten seconds without input.
- `js/mark.js` draws the 3D logo on the home page, only while the scroll or the pointer moves it.
- `prefers-reduced-motion` turns all of it off, and the page still works without JavaScript.

## Run it

There is no build step. Serve the folder with any static server, for example `python3 -m http.server`.
Netlify publishes the root folder, as set in `netlify.toml`.

## Author

**Aleksandar**, Frontend and No-Code Developer.
