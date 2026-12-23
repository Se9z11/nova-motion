// Volume: four words, one knob.
// Every poster is a pure function of its own clock, the volume and the pointer.
// The four posters sit on one endless strip, so a switch only changes where the
// strip is heading. It can be interrupted at any point and nothing can jump.
(() => {
  const ORDER = ["loud", "hush", "echo", "drop"];
  const TEXT = {
    loud: "Two hits a second, in capitals. The letter you point at hits hardest.",
    hush: "Turn it up and the letters drift further apart. They back away from you.",
    echo: "One word and nine answers. The trail always points away from you.",
    drop: "Jump, fall, squash, settle. More volume means more height and a longer flight."
  };
  const LABEL = {
    loud: "Magenta poster, the word loud in huge black capitals that rise from the bottom edge",
    hush: "Black poster, the word hush in small thin letters drifting apart",
    echo: "Violet poster, the word echo in white with outlined copies trailing behind it",
    drop: "Green poster, the word drop in black capitals landing on a line"
  };
  const COPIES = 9;
  const START = 80;

  const { exp, sin, cos, min, max, sqrt, abs, PI } = Math;
  const clamp = (value) => min(1, max(0, value));
  const mix = (a, b, k) => a + (b - a) * k;

  // === TIMING ===
  // The same functions move the posters and the dots in the timing chart

  // loud: how hard each letter hits on four beats, up in 0.05 s, then a long fall
  const BEAT = 0.5;
  const HITS = [[1, 0.3, 0.8, 0.45], [0.5, 1, 0.35, 0.8], [0.85, 0.4, 1, 0.3], [0.35, 0.75, 0.5, 1]];
  function hit(time, i) {
    const beat = Math.floor(time / BEAT);
    const inside = time - beat * BEAT;
    const at = (n) => HITS[i][((n % 4) + 4) % 4];
    if (inside > 0.05) return at(beat) * exp((0.05 - inside) * 6);
    const attack = 1 - (1 - inside / 0.05) ** 2;
    return mix(at(beat - 1) * exp((0.05 - BEAT) * 6), at(beat), attack);
  }

  // hush: one breath in 4 s
  const breath = (time) => 0.5 - 0.5 * cos((time / 4) * PI * 2);

  // echo: a call every 2 s, each copy answers 0.09 s later and weaker
  const ANSWER = 0.09;
  function call(time, i) {
    const inside = (((time - i * ANSWER) % 2) + 2) % 2;
    return inside < 0.12 ? sin((inside / 0.12) * PI / 2) : exp((0.12 - inside) * 3.4);
  }

  // drop: one jump in 2 s. Height decides the time in the air, as it does for a ball
  const JUMP = 2;
  const ENTRY = 0.5;
  function jump(time, height, level) {
    const flight = 0.28 + 0.8 * sqrt(height);
    const inside = ((time % JUMP) + JUMP) % JUMP;
    const launch = JUMP - flight;
    if (inside >= launch) {
      const v = (inside - launch) / flight;
      return { y: 4 * height * v * (1 - v), squash: -0.12 * level * (2 * v - 1) ** 2 * min(1, v * 12, (1 - v) * 12), air: sin(v * PI) };
    }
    const ring = level * 0.4 * min(1, inside / 0.04) * exp(-inside * 7) * cos(inside * 15);
    const crouch = level * 0.22 * sin(clamp((inside - launch + 0.2) / 0.2) * PI);
    return { y: 0, squash: ring + crouch, air: 0 };
  }

  // Still version: one good moment of every poster. The knob still changes it
  const STILL = { loud: 0.06, hush: 1.6, echo: 0.5, drop: ENTRY + JUMP - 0.42 };

  // === POSTERS ===
  function createPoster(element) {
    const poster = {
      element,
      word: element.dataset.word,
      letters: [...element.querySelectorAll(".letter")],
      small: element.querySelector(".poster-low"),
      glow: element.querySelector(".poster-glow"),
      life: 0,
      pace: 1,
      stop: 0,
      still: STILL[element.dataset.word],
      stale: true,
      width: 1,
      height: 1,
      places: [],
      visible: false
    };

    // The copies are only decoration, so they are made here and not in the HTML
    if (poster.word === "echo") {
      const front = element.querySelector(".echo-front");
      poster.copies = Array.from({ length: COPIES }, (_, i) => {
        const copy = front.cloneNode(true);
        copy.className = "echo-copy";
        copy.style.setProperty("--fade", `${100 - i * 8}%`);
        front.parentElement.prepend(copy);
        return copy;
      });
      poster.copies.unshift(front);
    }

    poster.measure = () => {
      poster.width = element.clientWidth || 1;
      poster.height = element.clientHeight || 1;
      poster.places = poster.letters.map((letter) => ({
        x: (letter.offsetLeft + letter.offsetWidth / 2 + letter.offsetParent.offsetLeft) / poster.width,
        y: (letter.offsetTop + letter.offsetHeight / 2 + letter.offsetParent.offsetTop) / poster.height
      }));
      if (poster.word === "drop") {
        const [letter] = poster.letters;
        poster.letterHeight = letter.offsetHeight || 1;
        poster.room = max(0.1, (letter.offsetTop + letter.offsetParent.offsetTop) / poster.height);
      }
      // loud is drawn at full height and scaled down, so the edges stay sharp
      if (poster.word === "loud") {
        const rows = poster.letters[3].offsetTop > poster.letters[0].offsetTop + 4 ? 2 : 1;
        const room = element.querySelector(".poster-word").clientHeight / rows;
        poster.rows = rows;
        element.style.setProperty("--stretch", (room * (rows === 2 ? 0.94 : 1)) / poster.letters[0].offsetHeight);
      }
    };
    new ResizeObserver(() => { poster.measure(); draw(poster); }).observe(element);
    poster.measure();
    return poster;
  }

  const NOBODY = { x: 0.5, y: 0.5, on: 0 };

  // How close the pointer is to a letter, 0 to 1
  function near(poster, i, hand) {
    const dx = (hand.x - poster.places[i].x) / 0.16;
    const dy = poster.rows === 2 ? (hand.y - poster.places[i].y) / 0.3 : 0;
    return hand.on * exp(-dx * dx - dy * dy);
  }

  const DRAW = {
    loud(poster, time, level, hand) {
      poster.letters.forEach((letter, i) => {
        const push = near(poster, i, hand);
        const size = 0.14 + level * (0.26 + 0.18 * push + 0.6 * hit(time, i));
        letter.style.transform = `scaleY(${min(1, size)})`;
      });
    },

    hush(poster, time, level, hand) {
      const { width, height } = poster;
      const air = breath(time);
      const small = min(width, height * 2);
      poster.letters.forEach((letter, i) => {
        const side = i - 1.5;
        const drift = level * (0.5 + 0.5 * air);
        const wave = (time / 4) * PI * 2 + i * 1.9;
        let x = side * drift * width * 0.17;
        let y = level * sin(wave) * height * 0.09 + level * (i % 2 ? 1 : -1) * height * 0.07 * air;
        // shy: away from the pointer, and never past the edge
        const dx = poster.places[i].x * width + x - hand.x * width;
        const dy = poster.places[i].y * height + y - hand.y * height;
        const distance = sqrt(dx * dx + dy * dy) || 1;
        const shove = hand.on * (0.1 + 0.9 * level) * small * 0.16 * exp(-((distance / (small * 0.22)) ** 2));
        x += (dx / distance) * shove;
        y += (dy / distance) * shove;
        letter.style.transform = `translate(${x}px, ${y}px) rotate(${level * sin(wave * 0.5) ** 2 * side * 7}deg) scale(${1 + level * 0.16 * air})`;
        letter.style.opacity = 1 - level * 0.5 * (0.5 - 0.5 * cos(wave));
      });
      poster.glow.style.transform = `scale(${0.6 + level * (0.3 + 0.35 * air)})`;
      poster.glow.style.opacity = 0.35 + level * 0.6 * air;
    },

    echo(poster, time, level, hand) {
      const { width, height } = poster;
      const tall = height > width;
      // resting trail goes up and to the right, the pointer pushes it away
      const restX = tall ? 0.022 : 0.045;
      const restY = tall ? -0.085 : -0.082;
      const stepX = mix(restX, (0.5 - hand.x) * 0.11, hand.on);
      const stepY = mix(restY, (0.5 - hand.y) * 0.17, hand.on);
      poster.copies.forEach((copy, i) => {
        const answer = call(time, i);
        const sway = sin((time / 4) * PI * 2 - i * 0.28);
        const reach = i * level * (0.72 + 0.5 * answer);
        const x = stepX * width * reach + sway * i * level * width * 0.0035;
        const y = stepY * height * reach + (i ? 0 : -answer * level * height * 0.018);
        copy.style.transform = `translate(${x}px, ${y}px) scale(${1 - i * 0.03 * level + (i ? 0 : 0.03 * level * answer)})`;
        if (i) copy.style.opacity = min(1, level * 5) * (0.5 + 0.5 * max(answer, 1 - i / 7));
      });
    },

    drop(poster, time, level, hand) {
      const { height, letterHeight, room } = poster;
      let knock = 0;
      poster.letters.forEach((letter, i) => {
        const since = time - [0, 0.13, 0.31, 0.2][i];
        // the first landing comes from above the sheet
        const entering = clamp(since / ENTRY);
        const reach = clamp(level * [0.82, 1, 0.7, 0.92][i] + level * 0.3 * near(poster, i, hand));
        const move = since < ENTRY
          ? { y: 0, squash: 0, air: 0 }
          : jump(since - ENTRY, reach, level);
        const fall = (1 - entering * entering) * (room * height + letterHeight * 1.4);
        const y = move.y * room * height * 0.9 + fall;
        const turn = move.air * level * [-9, 6, 14, -7][i];
        knock += max(0, move.squash) * 0.25;
        letter.style.transform = `translateY(${-y}px) rotate(${turn}deg) scale(${1 + move.squash * 0.55}, ${1 - move.squash})`;
      });
      if (poster.small) poster.small.style.transform = `translateY(${-knock * min(60, height * 0.1)}px)`;
    }
  };

  function draw(poster) {
    DRAW[poster.word](poster, poster.life, state.level, poster.onStage ? state.hand : NOBODY);
  }

  // === STATE ===
  const stage = document.querySelector(".stage");
  const buttons = [...document.querySelectorAll("[data-pick]")];
  const pickText = document.querySelector("[data-pick-text]");
  const desk = document.querySelector(".desk");
  const knob = document.querySelector(".knob");
  const hand = document.querySelector(".knob-hand");
  const ticks = [...document.querySelectorAll(".knob-ticks path")];
  const numbers = [...document.querySelectorAll("[data-volume]")];
  const slider = document.querySelector("#phone-volume");
  const rules = [...document.querySelectorAll("[data-rule]")];
  const rulesBox = document.querySelector(".rules");

  const state = {
    level: START / 100,
    hand: { x: 0.5, y: 0.5, on: 0 },
    target: { x: 0.5, y: 0.5, on: 0 }
  };
  const strip = { at: 0 };
  let volume = START;
  let heading = 0;
  let moving = false;

  const posters = [...document.querySelectorAll(".poster")].map(createPoster);
  const staged = posters.filter((poster) => stage.contains(poster.element));
  staged.forEach((poster) => { poster.onStage = true; });
  let stageVisible = false;
  let rulesVisible = false;
  const chart = { life: 0, pace: 1, stop: 0, still: 1.1 };

  // Distance from the middle of the stage, wrapped so the strip has no ends
  const away = (i) => ((((i - strip.at + 2) % 4) + 4) % 4) - 2;

  function placeStrip() {
    staged.forEach((poster, i) => {
      const distance = away(i);
      const visible = abs(distance) < 0.999;
      if (visible && !poster.visible) poster.stale = true;
      poster.visible = visible;
      poster.element.style.visibility = poster.visible ? "visible" : "hidden";
      poster.element.style.transform = `translateX(${distance * 100}%)`;
      // the sheet moves slower than its edge, which makes the switch a wipe
      poster.element.firstElementChild.style.transform = `translateX(${distance * -62}%)`;
    });
    wake();
  }

  // === TIMING CHART ===
  // Dots ride the drawn curves. Chart height is 0 to 1
  const TRACE = {
    loud: (time) => hit(time, 0),
    hush: (time) => breath(time),
    echo: (time) => call(time, 0),
    drop: (time) => jump(time, 0.6, 0.7).y / 0.75
  };

  function drawRules() {
    rules.forEach((rule) => {
      const time = chart.life % 4;
      rule.style.transform = `translateX(${(time / 4) * 100}%)`;
      rule.firstElementChild.style.transform = `translateY(${-TRACE[rule.dataset.rule](time) * 100}%)`;
    });
  }

  // === LOOP ===
  // Runs only while something on screen moves. Without input every clock slows
  // down after IDLE seconds and stops on its still moment, never in mid air
  const IDLE = 8;
  let lastInput = performance.now();
  let lastFrame = 0;
  let running = false;

  // Moves one clock on. Answers false when it stands
  function advance(clock, seconds, resting) {
    if (!resting) {
      clock.stop = 0;
      clock.pace += (1 - clock.pace) * (1 - exp(-seconds * 6));
      clock.life += seconds * clock.pace;
      return true;
    }
    if (!clock.pace) return false;
    if (!clock.stop) {
      let way = (((clock.still - clock.life) % 2) + 2) % 2;
      if (way < 0.4) way += 2;
      clock.stop = clock.life + way;
      clock.way = way / clock.pace ** 2;
    }
    clock.pace = max(0.04, sqrt(max(0, clock.stop - clock.life) / clock.way));
    clock.life += seconds * clock.pace;
    if (clock.life >= clock.stop) {
      clock.life = clock.stop;
      clock.pace = 0;
    }
    return true;
  }

  // ends exactly on the target, so zero volume really is still
  const follow = (from, to, amount) => (abs(to - from) < 0.001 ? to : mix(from, to, amount));

  function tick() {
    const now = performance.now();
    // Fast screens get every second frame, 60 a second is plenty here
    if (now - lastFrame < 10) return;
    const seconds = min(now - lastFrame, 50) / 1000;
    lastFrame = now;
    const resting = now - lastInput > IDLE * 1000;
    const { hand, target } = state;

    const settling = state.level !== volume / 100 || hand.on !== target.on
      || (hand.on > 0 && (hand.x !== target.x || hand.y !== target.y));
    if (settling) {
      state.level = follow(state.level, volume / 100, 1 - exp(-seconds * 14));
      hand.x = follow(hand.x, target.x, 1 - exp(-seconds * 9));
      hand.y = follow(hand.y, target.y, 1 - exp(-seconds * 9));
      hand.on = follow(hand.on, target.on, 1 - exp(-seconds * 5));
    }

    let busy = settling && (stageVisible || posters.some((poster) => !poster.onStage && poster.visible));
    for (const poster of posters) {
      if (!poster.visible || (poster.onStage && !stageVisible)) continue;
      // At zero volume nothing moves once the letters have landed
      const flat = state.level === 0 && poster.life > 1;
      const moved = !flat && advance(poster, seconds, resting);
      if (moved || settling || poster.stale) draw(poster);
      poster.stale = false;
      busy ||= moved;
    }
    if (rulesVisible && advance(chart, seconds, resting)) {
      drawRules();
      busy = true;
    }
    if (!busy) sleep();
  }

  function sleep() {
    if (!running) return;
    running = false;
    gsap.ticker.remove(tick);
  }

  function wake() {
    if (running || !moving || document.hidden) return;
    if (!stageVisible && !rulesVisible && !posters.some((poster) => !poster.onStage && poster.visible)) return;
    running = true;
    lastFrame = performance.now();
    gsap.ticker.add(tick);
  }

  function woken() {
    lastInput = performance.now();
    wake();
  }

  function pose() {
    state.level = volume / 100;
    posters.forEach((poster) => {
      poster.life = STILL[poster.word];
      draw(poster);
    });
    chart.life = chart.still;
    drawRules();
  }

  // === SWITCHER ===
  function pick(name) {
    const next = ORDER.indexOf(name);
    buttons.forEach((button) => button.setAttribute("aria-pressed", button.dataset.pick === name));
    stage.setAttribute("aria-label", LABEL[name]);
    desk.dataset.now = name;
    pickText.textContent = TEXT[name];

    // the short way round
    const turn = ((((next - heading + 1) % 4) + 4) % 4) - 1;
    heading += turn;
    if (!moving) {
      strip.at = heading;
      placeStrip();
      return;
    }
    // a poster that is out of sight starts from its first beat
    if (!staged[next].visible) Object.assign(staged[next], { life: 0, pace: 1, stop: 0 });
    gsap.to(strip, { at: heading, duration: 0.95, ease: "expo.out", overwrite: true, onUpdate: placeStrip });
  }

  buttons.forEach((button) => button.addEventListener("click", () => pick(button.dataset.pick)));

  // === VOLUME ===
  function setVolume(next) {
    volume = min(100, max(0, next));
    const shown = Math.round(volume);
    hand.style.transform = `rotate(${-135 + volume * 2.7}deg)`;
    ticks.forEach((mark, i) => { mark.style.opacity = i <= (volume / 100) * (ticks.length - 1) + 0.01 ? 1 : 0.28; });
    knob.setAttribute("aria-valuenow", shown);
    knob.setAttribute("aria-valuetext", shown ? `${shown} percent` : "silent");
    numbers.forEach((number) => { number.textContent = shown; });
    slider.value = shown;
    if (moving) wake();
    else pose();
  }

  let drag = null;
  knob.addEventListener("pointerdown", (event) => {
    if (event.button || drag) return;
    knob.setPointerCapture(event.pointerId);
    knob.classList.add("is-dragging");
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  // Up or right turns it up, 180px is the whole range
  knob.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.id) return;
    setVolume(volume + ((event.clientX - drag.x - (event.clientY - drag.y)) / 180) * 100);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  const release = (event) => {
    if (event.pointerId !== drag?.id) return;
    drag = null;
    knob.classList.remove("is-dragging");
  };
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((name) => knob.addEventListener(name, release));
  knob.addEventListener("dblclick", () => setVolume(START));
  knob.addEventListener("keydown", (event) => {
    const next = {
      ArrowUp: volume + 5,
      ArrowRight: volume + 5,
      ArrowDown: volume - 5,
      ArrowLeft: volume - 5,
      PageUp: volume + 20,
      PageDown: volume - 20,
      Home: 0,
      End: 100
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setVolume(next);
  });
  slider.addEventListener("input", () => setVolume(Number(slider.value)));

  // === POINTER ===
  function point(event) {
    const box = stage.getBoundingClientRect();
    state.target.x = clamp((event.clientX - box.left) / box.width);
    state.target.y = clamp((event.clientY - box.top) / box.height);
    // arrive under the pointer, do not fly in from the last place
    if (state.hand.on < 0.02) Object.assign(state.hand, { x: state.target.x, y: state.target.y });
    state.target.on = 1;
    if (!moving) {
      Object.assign(state.hand, state.target);
      pose();
    }
  }
  const leave = () => {
    state.target.on = 0;
    wake();
    if (!moving) {
      state.hand.on = 0;
      pose();
    }
  };
  stage.addEventListener("pointerdown", point);
  stage.addEventListener("pointermove", point);
  stage.addEventListener("pointerleave", leave);
  stage.addEventListener("pointercancel", leave);

  // === WAKE ===
  // Browsers also send a pointermove when only the page moved under the mouse
  let mouseX = null;
  let mouseY = null;
  window.addEventListener("pointermove", (event) => {
    if (event.screenX === mouseX && event.screenY === mouseY) return;
    mouseX = event.screenX;
    mouseY = event.screenY;
    woken();
  }, { passive: true, capture: true });
  ["pointerdown", "touchstart", "scroll", "keydown", "input", "click"].forEach((name) => {
    window.addEventListener(name, woken, { passive: true, capture: true });
  });
  document.addEventListener("visibilitychange", () => (document.hidden ? sleep() : woken()));

  // === START ===
  whileInView(stage, () => {
    stageVisible = true;
    staged.forEach((poster) => { poster.stale = true; });
    woken();
  }, () => { stageVisible = false; });
  whileInView(rulesBox, () => { rulesVisible = true; woken(); }, () => { rulesVisible = false; });
  posters.filter((poster) => !poster.onStage).forEach((poster) => {
    whileInView(poster.element, () => {
      poster.visible = true;
      poster.stale = true;
      woken();
    }, () => { poster.visible = false; });
  });

  setVolume(START);
  placeStrip();
  pose();
  document.fonts.ready.then(() => posters.forEach((poster) => { poster.measure(); draw(poster); }));
  if (!window.gsap) return;

  gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
    moving = true;
    woken();
    return () => {
      moving = false;
      sleep();
      gsap.killTweensOf(strip);
      strip.at = heading;
      placeStrip();
      pose();
    };
  });
})();
