// Orbit: one mark that moves in four moods.
// A mood is a set of numbers. The loop reads them on every frame, so a switch
// only eases the numbers and the drawing can never jump.
// The loop runs only while a mark is on screen and somebody is around.
(() => {
  // rate: beats per second, amp: swell, size: resting scale, spin: degrees per second,
  // stagger: delay per ring in beats, sharp: 1 is a soft wave and 5 is a hit,
  // light: opacity, lift: how far the letters hop in px
  const MOODS = {
    calm: {
      motion: { rate: 0.25, amp: 0.05, size: 0.94, spin: 10, stagger: 0.12, sharp: 1, light: 0.9, lift: 3 },
      blend: 1.2,
      open: { duration: 1.4, stagger: 0.16, ease: "power2.out" },
      text: "Slow breathing. The rings open one after another, like a chest filling with air."
    },
    bright: {
      motion: { rate: 1, amp: 0.09, size: 0.97, spin: 48, stagger: 0.15, sharp: 2, light: 1, lift: 10 },
      blend: 0.7,
      open: { duration: 0.9, stagger: 0.09, ease: "back.out(1.7)" },
      text: "A walking pace. The beat runs through the rings and on into the letters."
    },
    loud: {
      motion: { rate: 2, amp: 0.2, size: 0.92, spin: 120, stagger: 0.04, sharp: 5, light: 1, lift: 26 },
      blend: 0.45,
      open: { duration: 0.5, stagger: 0.03, ease: "expo.out" },
      text: "Two hits a second. All the rings strike almost together and the word jumps with them."
    },
    sleep: {
      motion: { rate: 0.1, amp: 0.03, size: 0.62, spin: 3, stagger: 0.2, sharp: 1, light: 0.45, lift: 0 },
      blend: 2.2,
      open: { duration: 2.6, stagger: 0.35, ease: "sine.inOut" },
      text: "Almost off. The mark curls up, dims and turns just enough to show it is still there."
    }
  };

  // Rings turn against each other, the outer ones slower
  const TURN = [1, -0.7, 0.5, -0.3];

  const stage = document.querySelector(".stage");
  const letters = [...document.querySelectorAll(".wordmark span")];
  const moodButtons = [...document.querySelectorAll("[data-mood]")];
  const replayButton = document.querySelector("[data-replay]");
  const moodText = document.querySelector("[data-mood-text]");
  const playerButton = document.querySelector(".player-button");
  const progressBar = document.querySelector(".player-progress");

  const REST_AFTER = 10000; // ms without input until the rings glide to a stop

  const marks = [...document.querySelectorAll("[data-mark]")].map((svg) => ({
    svg,
    // the box that is watched, it also holds the light behind the mark
    box: svg.closest(".stage, .poster, .player") || svg,
    glow: svg.closest(".stage, .poster")?.querySelector(".stage-light"),
    core: svg.querySelector("[data-core]"),
    rings: [...svg.querySelectorAll("[data-ring]")],
    angle: 0,
    level: 1, // 0 is stopped, used by the player bar
    visible: true
  }));
  const mainMark = marks.find((mark) => stage.contains(mark.svg));
  const playerMark = marks.find((mark) => mark.svg.closest(".player"));

  const now = { ...MOODS.calm.motion };
  // 1 is open, 0 is folded in. Core and rings first, then the letters.
  const opened = Array.from({ length: 5 + letters.length }, () => ({ value: 1 }));

  let mood = "calm";
  let beat = 0;
  let progress = 0.3;
  let moving = false;
  let running = false;
  let speed = 1; // 0 is at rest
  let waited = 0;
  let lastInput = performance.now();
  let replaying;

  // A cosine wave between 0 and 1, sharpened by the mood
  const pulse = (delay) => (0.5 + 0.5 * Math.cos((beat - delay * now.stagger) * Math.PI * 2)) ** now.sharp;
  const clamp = (value) => Math.min(1, Math.max(0, value));

  function drawMark(mark) {
    const openAt = (i) => (mark === mainMark ? opened[i].value : 1);
    const swell = now.amp * mark.level;
    const light = now.light * (0.5 + 0.5 * mark.level);

    mark.core.setAttribute("transform", `scale(${(now.size + swell * 1.4 * pulse(0)) * (0.3 + 0.7 * openAt(0))})`);
    mark.rings.forEach((ring, i) => {
      const beatNow = pulse(i + 1);
      const scale = (now.size + swell * beatNow) * (0.2 + 0.8 * openAt(i + 1));
      ring.setAttribute("transform", `rotate(${mark.angle * TURN[i]}) scale(${scale})`);
      ring.style.opacity = light * (0.7 + 0.3 * beatNow) * clamp(openAt(i + 1));
    });
    if (mark.glow) {
      mark.glow.style.transform = `scale(${now.size + now.amp * 2 * pulse(0)})`;
      mark.glow.style.opacity = now.light * (0.5 + 0.4 * pulse(0));
    }
    if (mark === mainMark) drawLetters();
    if (mark === playerMark) progressBar.style.transform = `scaleX(${progress})`;
  }

  function drawLetters() {
    letters.forEach((letter, i) => {
      const open = opened[5 + i].value;
      letter.style.transform = `translateY(${-now.lift * pulse(i + 1) + 24 * (1 - open)}px)`;
      letter.style.opacity = (0.3 + 0.7 * now.light) * clamp(open);
    });
  }

  function draw() {
    marks.forEach((mark) => mark.visible && drawMark(mark));
  }

  function tick(time, delta) {
    // Slow moods need 30 pictures a second, quick ones and the replay 60
    waited += delta;
    if (waited < (now.rate < 0.5 && !replaying?.isActive() ? 30 : 15)) return;
    const passed = Math.min(waited, 100);
    waited = 0;

    const resting = performance.now() - lastInput > REST_AFTER;
    speed += ((resting ? 0 : 1) - speed) * (1 - Math.exp(-passed / 700));
    const seconds = (passed / 1000) * speed;
    beat += seconds * now.rate;
    marks.forEach((mark) => { mark.angle += seconds * now.spin * mark.level; });
    progress = (progress + (seconds * playerMark.level) / 40) % 1;
    draw();
    if (resting && speed < 0.01) stopLoop();
  }

  // === START AND REST ===
  function startLoop() {
    if (running || !moving || document.hidden || !marks.some((mark) => mark.visible)) return;
    running = true;
    waited = 0;
    gsap.ticker.add(tick);
  }

  // GSAP puts its own clock to sleep once nothing listens to it
  function stopLoop() {
    if (!running) return;
    running = false;
    gsap.ticker.remove(tick);
  }

  function wake() {
    lastInput = performance.now();
    startLoop();
  }

  // === MOODS ===
  function showMood(name) {
    const { motion, text } = MOODS[name];
    const round = (value) => String(Math.round(value * 100) / 100);
    const values = {
      beat: `${round(1 / motion.rate)} s`,
      swell: `${round(motion.amp * 100)}%`,
      spin: `${motion.spin}° / s`,
      delay: `${round(motion.stagger / motion.rate)} s`
    };
    moodButtons.forEach((button) => button.setAttribute("aria-pressed", button.dataset.mood === name));
    document.querySelectorAll("[data-value]").forEach((item) => { item.textContent = values[item.dataset.value]; });
    moodText.textContent = text;
  }

  // Still version: every mood holds its own pose at the top of the beat
  function pose() {
    Object.assign(now, MOODS[mood].motion);
    opened.forEach((item) => { item.value = 1; });
    beat = 0;
    marks.forEach((mark) => { mark.angle = now.spin; });
    draw();
  }

  function setMood(name) {
    mood = name;
    showMood(name);
    if (!moving) return pose();
    wake();
    gsap.to(now, { ...MOODS[name].motion, duration: MOODS[name].blend, ease: "power3.out", overwrite: true });
  }

  function replay() {
    const { open } = MOODS[mood];
    if (replaying) replaying.kill();
    wake();
    replaying = gsap.timeline()
      .to(opened, { value: 0, duration: 0.3, ease: "power2.in" })
      .to(opened, { value: 1, ...open });
  }

  function togglePlayer() {
    const paused = playerButton.classList.toggle("is-paused");
    playerButton.setAttribute("aria-label", paused ? "Play the player bar" : "Pause the player bar");
    const level = paused ? 0 : 1;
    if (moving) {
      wake();
      gsap.to(playerMark, { level, duration: 0.9, ease: "power2.out", overwrite: true });
    } else {
      playerMark.level = level;
      draw();
    }
  }

  moodButtons.forEach((button) => button.addEventListener("click", () => setMood(button.dataset.mood)));
  replayButton.addEventListener("click", replay);
  playerButton.addEventListener("click", togglePlayer);

  // Marks off screen are skipped, and drawn once when they return
  marks.forEach((mark) => {
    whileInView(mark.box, () => {
      mark.visible = true;
      drawMark(mark);
      wake();
    }, () => {
      mark.visible = false;
      if (!marks.some((other) => other.visible)) stopLoop();
    });
  });

  for (const type of ["pointermove", "pointerdown", "scroll", "keydown"]) {
    window.addEventListener(type, wake, { passive: true });
  }
  document.addEventListener("visibilitychange", () => (document.hidden ? stopLoop() : wake()));

  replayButton.hidden = true;
  pose();
  if (!window.gsap) return;

  gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
    moving = true;
    replayButton.hidden = false;
    wake();

    return () => {
      moving = false;
      replayButton.hidden = true;
      stopLoop();
      gsap.killTweensOf([now, playerMark]);
      if (replaying) replaying.kill();
      pose();
    };
  });
})();
