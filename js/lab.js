// Nova Motion lab: five toys, each in its own function.
// A toy only runs while it is on screen and has something to draw. With reduced motion nothing
// loops: every toy draws one complete still and redraws it when you change it.
(() => {
  if (!window.gsap) {
    document.getElementById("lab-off").hidden = false;
    return;
  }

  const CYAN = [0, 255, 255];
  const VIOLET = [123, 47, 247];
  const MAGENTA = [241, 7, 163];
  const GREEN = [0, 255, 128];

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const $ = (id) => document.getElementById(id);
  const clamp = gsap.utils.clamp;
  const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);
  const rgb = (color, alpha = 1) => `rgba(${color.map(Math.round).join(",")},${alpha})`;

  // === SHARED ===

  // Toys that move on their own rest after this many seconds without input
  const IDLE = 8;
  let lastInput = performance.now();
  const resting = () => performance.now() - lastInput > IDLE * 1000;

  const loops = [];
  function woken() {
    lastInput = performance.now();
    loops.forEach((one) => { if (one.auto()) one.wake(); });
  }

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

  // Calls step(seconds) every frame while one of the elements is on screen and
  // step answers true. After that nothing runs until wake() is called.
  // auto says if any input on the page should wake it, not only its own
  function loop(elements, step, auto = () => false) {
    const seen = new Set();
    let running = false;
    let last = 0;
    const tick = () => {
      const now = performance.now();
      // Fast screens get every second frame, 60 a second is plenty here
      if (now - last < 10) return;
      const delta = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!step(delta)) stop();
    };
    function stop() {
      if (!running) return;
      running = false;
      gsap.ticker.remove(tick);
    }
    function wake() {
      if (running || !seen.size || still.matches || document.hidden) return;
      running = true;
      last = performance.now();
      gsap.ticker.add(tick);
    }
    elements.forEach((element) => whileInView(element, () => {
      seen.add(element);
      lastInput = performance.now();
      wake();
    }, () => {
      seen.delete(element);
      if (!seen.size) stop();
    }));
    still.addEventListener("change", () => (still.matches ? stop() : wake()));
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) return stop();
      lastInput = performance.now();
      wake();
    });
    const one = { wake, auto, isRunning: () => running };
    loops.push(one);
    return one;
  }

  // Sharp enough, but never more than about a million pixels
  const pixelRatio = (width, height, most) =>
    Math.min(window.devicePixelRatio || 1, most, Math.sqrt(1e6 / Math.max(width * height, 1)));

  // A 2D canvas that follows the size of its stage and draws in CSS pixels
  function canvas2d(canvas, onResize) {
    const view = { ctx: canvas.getContext("2d"), width: 0, height: 0 };
    new ResizeObserver(() => {
      view.width = canvas.clientWidth;
      view.height = canvas.clientHeight;
      const ratio = pixelRatio(view.width, view.height, 1.5);
      canvas.width = Math.round(view.width * ratio);
      canvas.height = Math.round(view.height * ratio);
      view.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      onResize();
    }).observe(canvas);
    return view;
  }

  // Pointer position inside an element. Read fresh, because the page scrolls
  function inside(element, event) {
    const box = element.getBoundingClientRect();
    return { x: event.clientX - box.left - element.clientLeft, y: event.clientY - box.top - element.clientTop };
  }

  // Press, move, release. A cancelled touch counts as a release
  function drag(element, { start, move, end }) {
    let id = null;
    element.addEventListener("pointerdown", (event) => {
      if (id !== null || event.button) return;
      id = event.pointerId;
      element.setPointerCapture(id);
      element.classList.add("is-held");
      start(event);
    });
    element.addEventListener("pointermove", (event) => {
      if (event.pointerId === id) move(event);
    });
    const release = (event) => {
      if (event.pointerId !== id) return;
      id = null;
      element.classList.remove("is-held");
      end?.(event);
    };
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((name) => element.addEventListener(name, release));
  }

  // One step of a damped spring. Long frames are cut into tiny steps,
  // so 30, 60 and 120 frames per second all give the same path
  function springStep(body, target, stiffness, damping, delta) {
    const count = Math.max(1, Math.ceil(delta * 480));
    const h = delta / count;
    for (let i = 0; i < count; i++) {
      body.speed += (-stiffness * (body.value - target) - damping * body.speed) * h;
      body.value += body.speed * h;
    }
  }

  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  // === 1. CURVE ===
  function curveToy() {
    const graph = $("curve-graph");
    const handles = [$("handle-1"), $("handle-2")];
    const lanes = [...document.querySelectorAll("#curve-race .lab-lane")];
    const runners = lanes.map((lane) => lane.querySelector(".lab-runner"));
    const presets = [...document.querySelectorAll("[data-curve]")];
    const race = $("curve-race");
    const slider = $("curve-duration");
    const code = $("curve-code");
    const TICKS = 31;
    const REST = 0.7;
    const points = { x1: 0.16, y1: 1, x2: 0.3, y2: 1 };
    let clock = 0;
    let shown = 0;
    let duration = 1.2;
    let raceWidth = 0;
    let shownCode = "";

    const ticks = lanes.map((lane) => Array.from({ length: TICKS }, () => {
      const tick = document.createElement("i");
      lane.querySelector(".lab-ticks").append(tick);
      return tick;
    }));

    // Cubic Bezier from 0 to 1 with two free points
    const bezier = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;

    // CSS asks "how far at this time", so first find t for the given x.
    // x only ever grows, which makes halving the range safe
    function ease(x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let low = 0;
      let high = 1;
      let t = x;
      for (let i = 0; i < 24; i++) {
        if (bezier(points.x1, points.x2, t) < x) low = t;
        else high = t;
        t = (low + high) / 2;
      }
      return bezier(points.y1, points.y2, t);
    }

    const view = canvas2d(graph.querySelector("canvas"), () => apply());

    // The graph shows time from 0 to 1 and position from -0.5 to 1.5
    const pad = () => (view.width < 500 ? 28 : 40);
    const toX = (x) => pad() + x * (view.width - pad() * 2);
    const toY = (y) => 28 + ((1.5 - y) / 2) * (view.height - 56);
    const fromPixel = ({ x, y }) => ({
      x: (x - pad()) / (view.width - pad() * 2),
      y: 1.5 - ((y - 28) / (view.height - 56)) * 2
    });

    function draw(progress) {
      const { ctx, width, height } = view;
      if (!width) return;
      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 1;
      ctx.lineCap = "round";

      // Quarters of time, then the two lines that matter: start and end
      ctx.strokeStyle = "rgba(255,255,255,0.13)";
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        ctx.moveTo(toX(i / 4), 0);
        ctx.lineTo(toX(i / 4), height);
      }
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.6)";
      ctx.beginPath();
      for (const y of [0, 1]) {
        ctx.moveTo(0, toY(y));
        ctx.lineTo(width, toY(y));
      }
      ctx.stroke();

      ctx.font = '300 14px "Inter", sans-serif';
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.textAlign = "right";
      ctx.fillText("arrived", width, toY(1) - 18);
      ctx.fillText("time", width, toY(0) + 22);
      ctx.textAlign = "left";
      ctx.fillText("start", 0, toY(0) + 22);

      // Linear, for comparison
      ctx.setLineDash([2, 7]);
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.beginPath();
      ctx.moveTo(toX(0), toY(0));
      ctx.lineTo(toX(1), toY(1));
      ctx.stroke();
      ctx.setLineDash([]);

      // Arms of the two handles
      ctx.strokeStyle = "white";
      ctx.beginPath();
      ctx.moveTo(toX(0), toY(0));
      ctx.lineTo(toX(points.x1), toY(points.y1));
      ctx.moveTo(toX(1), toY(1));
      ctx.lineTo(toX(points.x2), toY(points.y2));
      ctx.stroke();

      const color = ctx.createLinearGradient(toX(0), 0, toX(1), 0);
      color.addColorStop(0, rgb(MAGENTA));
      color.addColorStop(0.5, rgb(VIOLET));
      color.addColorStop(1, rgb(CYAN));
      ctx.strokeStyle = color;
      for (const [alpha, thick] of [[0.16, 18], [0.25, 9], [1, 3]]) {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = thick;
        ctx.beginPath();
        ctx.moveTo(toX(0), toY(0));
        ctx.bezierCurveTo(toX(points.x1), toY(points.y1), toX(points.x2), toY(points.y2), toX(1), toY(1));
        ctx.stroke();
      }

      if (progress === null) return;

      // The tail covers the last fifth of the time, so it is long where the move is fast
      let from = Math.max(0, progress - 0.2);
      const parts = 24;
      const size = (progress - from) / parts;
      ctx.strokeStyle = "white";
      let reached = ease(from);
      for (let i = 0; i < parts && size > 0; i++) {
        ctx.globalAlpha = ((i + 1) / parts) ** 2;
        ctx.lineWidth = 1 + (i / parts) * 5;
        ctx.beginPath();
        ctx.moveTo(toX(from), toY(reached));
        from += size;
        reached = ease(from);
        ctx.lineTo(toX(from), toY(reached));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      const x = toX(progress);
      const y = toY(ease(progress));
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 46);
      glow.addColorStop(0, "rgba(255,255,255,0.9)");
      glow.addColorStop(0.2, "rgba(0,255,255,0.45)");
      glow.addColorStop(1, "rgba(0,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 46, y - 46, 92, 92);
      ctx.fillStyle = "white";
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Room on both sides, because a curve may go past the end
    const place = (value) => raceWidth * (0.2 + value * 0.6);

    function moveRunners(first, second) {
      runners[0].style.transform = `translateX(${place(first)}px)`;
      runners[1].style.transform = `translateX(${place(second)}px)`;
    }

    const short = (value) => String(Math.round(value * 100) / 100);

    function apply() {
      raceWidth = race.clientWidth;
      [[points.x1, points.y1], [points.x2, points.y2]].forEach(([x, y], i) => {
        handles[i].style.transform = `translate(${toX(x)}px, ${toY(y)}px)`;
        handles[i].setAttribute("aria-valuenow", short(x));
        handles[i].setAttribute("aria-valuetext", `time ${short(x)}, position ${short(y)}`);
      });
      // One mark for every tenth of a second: a longer move leaves more marks
      ticks.forEach((lane, which) => lane.forEach((tick, i) => {
        const time = Math.min(1, (i * 0.1) / duration);
        tick.style.transform = `translateX(${place(which ? time : ease(time))}px)`;
        tick.style.opacity = i * 0.1 <= duration + 0.001 ? 1 : 0;
      }));

      const values = [points.x1, points.y1, points.x2, points.y2].map(short).join(", ");
      if (values !== shownCode) {
        shownCode = values;
        code.textContent = `cubic-bezier(${values})`;
        presets.forEach((preset) => {
          preset.setAttribute("aria-pressed", preset.dataset.curve.split(",").map(short).join(", ") === values);
        });
      }
      if (still.matches) {
        draw(null);
        moveRunners(1, 1);
      } else if (!motion.isRunning()) show();
    }

    function show() {
      draw(shown);
      const back = clock >= duration + REST;
      if (back) moveRunners(1 - ease(shown), 1 - shown);
      else moveRunners(ease(shown), shown);
    }

    // There, a short rest, and back with the same curve.
    // Without input it finishes the move and stays where it arrived
    const motion = loop([graph, race], (delta) => {
      clock = (clock + delta) % ((duration + REST) * 2);
      shown = Math.min(1, (clock % (duration + REST)) / duration);
      show();
      return !resting() || shown < 1;
    }, () => true);

    function setPoint(i, { x, y }) {
      gsap.killTweensOf(points);
      points[`x${i + 1}`] = Math.round(clamp(0, 1, x) * 100) / 100;
      points[`y${i + 1}`] = Math.round(clamp(-0.5, 1.5, y) * 100) / 100;
      apply();
    }

    handles.forEach((handle, i) => {
      let grip = { x: 0, y: 0 };
      drag(handle, {
        start(event) {
          const at = inside(graph, event);
          grip = { x: toX(points[`x${i + 1}`]) - at.x, y: toY(points[`y${i + 1}`]) - at.y };
        },
        move(event) {
          const at = inside(graph, event);
          setPoint(i, fromPixel({ x: at.x + grip.x, y: at.y + grip.y }));
        }
      });
      handle.addEventListener("keydown", (event) => {
        const arrow = ARROWS[event.key];
        if (!arrow) return;
        event.preventDefault();
        const step = event.shiftKey ? 0.1 : 0.01;
        setPoint(i, { x: points[`x${i + 1}`] + arrow[0] * step, y: points[`y${i + 1}`] - arrow[1] * step });
      });
    });

    presets.forEach((preset) => preset.addEventListener("click", () => {
      const [x1, y1, x2, y2] = preset.dataset.curve.split(",").map(Number);
      clock = 0;
      gsap.to(points, {
        x1, y1, x2, y2,
        duration: still.matches ? 0 : 0.7,
        ease: "expo.out",
        overwrite: true,
        onUpdate: apply,
        onComplete: apply
      });
    }));

    const output = slider.parentElement.querySelector("output");
    slider.addEventListener("input", () => {
      const progress = clock / (duration + REST);
      duration = Number(slider.value) / 1000;
      clock = progress * (duration + REST);
      output.textContent = `${duration.toFixed(2)} s`;
      apply();
    });

    // --- Copy: say what really happened ---
    const button = $("curve-copy");
    const status = $("curve-status");
    let timer;
    button.addEventListener("click", async () => {
      let done = false;
      try {
        await navigator.clipboard.writeText(code.textContent);
        done = true;
      } catch {
        window.getSelection().selectAllChildren(code);
      }
      button.textContent = done ? "copied" : "not copied";
      status.textContent = done
        ? "Copied. Paste it into any CSS transition."
        : "The browser blocked copying. The text is selected, so copy it by hand.";
      clearTimeout(timer);
      timer = setTimeout(() => {
        button.textContent = "copy";
        status.textContent = "";
      }, done ? 2500 : 8000);
    });

    still.addEventListener("change", apply);
  }

  // === 2. STAGGER ===
  function staggerToy() {
    const field = $("stagger-field");
    const holder = field.querySelector(".lab-bars");
    const ring = field.querySelector(".lab-origin");
    const slider = $("stagger-gap");
    const code = $("stagger-code");
    const radios = [...field.closest("section").querySelectorAll("[name=origin]")];
    const LENGTH = 1.25;
    let bars = [];
    let columns = 0;
    let rows = 0;
    let waves = [];
    let origin = { column: 0, row: 0 };
    let gap = 0.05;
    let idle = 1.2;
    let touched = false;
    let moving = false;

    const from = () => radios.find((radio) => radio.checked).value;

    function build() {
      const width = field.clientWidth;
      const height = field.clientHeight;
      const phone = width <= 768;
      const nextColumns = phone ? 12 : clamp(18, 30, Math.round(width / 50));
      const nextRows = phone ? clamp(6, 13, Math.round(height / 41)) : clamp(5, 11, Math.round(height / 48));
      if (nextColumns !== columns || nextRows !== rows) {
        columns = nextColumns;
        rows = nextRows;
        waves = [];
        origin = { column: Math.round(columns * 0.3), row: Math.round(rows * 0.6) };
        holder.style.gridTemplate = `repeat(${rows}, 1fr) / repeat(${columns}, 1fr)`;
        bars = Array.from({ length: columns * rows }, (_, i) => {
          const column = i % columns;
          const row = Math.floor(i / columns);
          const across = (column / (columns - 1)) * 0.75 + (row / (rows - 1)) * 0.25;
          const element = document.createElement("i");
          element.style.background = rgb(across < 0.5 ? mix(MAGENTA, VIOLET, across * 2) : mix(VIOLET, CYAN, across * 2 - 1));
          return { element, column, row, rest: true };
        });
        holder.replaceChildren(...bars.map((bar) => bar.element));
      }
      moveRing();
      describe();
      if (still.matches) drawStill();
    }

    // The settings on screen, exactly as GSAP takes them
    function settings() {
      const ratio = (value, count) => Math.round(((value + 0.5) / count) * 100) / 100;
      const start = {
        point: { from: [ratio(origin.column, columns), ratio(origin.row, rows)] },
        left: { from: "start", axis: "x" },
        edges: { from: "edges" }
      }[from()];
      return { each: gap, grid: [rows, columns], ...start };
    }

    // GSAP turns them into one delay per bar, so the line of code is the wave you see
    function newWave() {
      const delayOf = gsap.utils.distribute(settings());
      const delays = bars.map((bar, i) => delayOf(i, bar, bars));
      return { from: from(), column: origin.column, delays, last: Math.max(...delays), age: 0, weight: 1, dropped: false };
    }

    // Quick up, long way down
    const pulse = (p) => (p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p ** 0.45));

    function pose(bar, lift, turn) {
      const { style } = bar.element;
      if (lift < 0.002) {
        if (bar.rest) return;
        bar.rest = true;
        style.transform = "";
        style.opacity = "";
        return;
      }
      bar.rest = false;
      style.transform = `rotate(${(turn * 115).toFixed(1)}deg) scale(${(1 + lift * 0.5).toFixed(3)}, ${(1 + lift * 0.45).toFixed(3)})`;
      style.opacity = Math.min(1, 0.3 + lift * 0.85).toFixed(3);
    }

    // Waves add up where they meet, so a second tap never cuts off the first
    function draw() {
      bars.forEach((bar, i) => {
        let lift = 0;
        let turn = 0;
        for (const wave of waves) {
          const value = pulse((wave.age - wave.delays[i]) / LENGTH) * wave.weight;
          lift += value;
          turn += value * (wave.from === "point" && bar.column < wave.column ? -1 : 1);
        }
        pose(bar, Math.min(lift, 1.6), turn);
      });
    }

    // Reduced motion: the order as a still, first bars bright, last ones dim
    function drawStill() {
      const wave = newWave();
      bars.forEach((bar, i) => {
        const order = clamp(0, 1, (wave.delays[i] / wave.last) * (0.6 + gap * 8));
        pose(bar, (1 - order) ** 1.5, (1 - order) * 0.7);
      });
    }

    function moveRing() {
      gsap.set(ring, {
        x: holder.offsetLeft + ((origin.column + 0.5) / columns) * holder.offsetWidth,
        y: holder.offsetTop + ((origin.row + 0.5) / rows) * holder.offsetHeight
      });
      field.classList.toggle("has-origin", from() === "point" && touched);
    }

    function describe() {
      const values = Object.entries(settings()).map(([name, value]) => `${name}: ${JSON.stringify(value).replace(",", ", ")}`);
      code.textContent = `stagger: { ${values.join(", ")} }`;
    }

    function send() {
      describe();
      moveRing();
      if (still.matches) return drawStill();
      waves.push(newWave());
      motion.wake();
      // Too many at once: the oldest fades out instead of stopping dead
      const running = waves.filter((wave) => !wave.dropped);
      if (running.length > 10) running[0].dropped = true;
      if (touched && from() === "point") {
        gsap.fromTo(ring, { scale: 0.4 }, { scale: 1, duration: 0.9, ease: "elastic.out(1, 0.4)", overwrite: true });
      }
    }

    function play() {
      touched = true;
      send();
    }

    const motion = loop([field], (delta) => {
      // Until someone plays, the field shows what it can do
      if (!touched && !resting() && (idle -= delta) < 0) {
        idle = 4.5;
        origin = { column: gsap.utils.random(2, columns - 3, 1), row: gsap.utils.random(1, rows - 2, 1) };
        send();
      }
      waves.forEach((wave) => {
        wave.age += delta;
        if (wave.dropped) wave.weight = Math.max(0, wave.weight - delta * 4);
      });
      waves = waves.filter((wave) => wave.weight && wave.age < wave.last + LENGTH);
      if (waves.length || moving) draw();
      moving = waves.length > 0;
      return moving || (!touched && !resting());
    }, () => !touched);

    field.addEventListener("click", (event) => {
      const at = inside(holder, event);
      origin = {
        column: clamp(0, columns - 1, Math.floor((at.x / holder.offsetWidth) * columns)),
        row: clamp(0, rows - 1, Math.floor((at.y / holder.offsetHeight) * rows))
      };
      // A tap always means "from here"
      radios[0].checked = true;
      play();
    });

    field.addEventListener("keydown", (event) => {
      const arrow = ARROWS[event.key];
      if (!arrow && event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      if (!arrow) return play();
      touched = true;
      radios[0].checked = true;
      origin.column = clamp(0, columns - 1, origin.column + arrow[0]);
      origin.row = clamp(0, rows - 1, origin.row + arrow[1]);
      moveRing();
      describe();
      if (still.matches) drawStill();
    });

    radios.forEach((radio) => radio.addEventListener("change", play));
    $("stagger-go").addEventListener("click", play);

    slider.addEventListener("input", () => {
      gap = Number(slider.value) / 1000;
      slider.parentElement.querySelector("output").textContent = `${slider.value} ms`;
      describe();
      if (still.matches) drawStill();
    });
    slider.addEventListener("change", play);

    new ResizeObserver(build).observe(field);
    still.addEventListener("change", () => {
      waves = [];
      if (still.matches) drawStill();
      else draw();
    });
  }

  // === 3. SPRING ===
  function springToy() {
    const stage = $("spring-stage");
    const disc = stage.querySelector(".lab-disc");
    const face = disc.firstElementChild;
    const verdict = $("spring-verdict");
    const inputs = { k: $("spring-k"), c: $("spring-c") };
    const SECONDS = 3;
    const TRAIL = 0.75;
    const x = { value: 0, speed: 0 };
    const y = { value: 0, speed: 0 };
    let k = 170;
    let c = 9;
    let time = 0;
    let trail = [];
    let samples = [];
    let held = false;
    let asleep = true;
    let grip = { x: 0, y: 0 };
    let plan = [];
    let live = [];
    let flight = null;

    let size = disc.offsetWidth / 2;
    const refresh = () => {
      size = disc.offsetWidth / 2;
      place();
      draw();
    };
    const view = canvas2d(stage.querySelector("canvas"), refresh);
    new ResizeObserver(refresh).observe(disc);
    const radius = () => size;
    const plotHeight = () => (view.height < 400 ? 64 : view.height < 600 ? 92 : 128);
    const center = () => ({ x: view.width / 2, y: (view.height - plotHeight()) / 2 });

    // The whole throw worked out in advance: distance over time, from 1 to -1
    function predict(value, speed) {
      const body = { value, speed };
      const path = [value];
      for (let i = 0; i < SECONDS * 120; i++) {
        springStep(body, 0, k, c, 1 / 120);
        path.push(body.value);
      }
      const peak = Math.max(...path.map(Math.abs), 1e-6);
      return { path: path.map((point) => point / peak), peak };
    }

    function describe() {
      const body = { value: 1, speed: 0 };
      let settled = 0;
      for (let t = 0; t < 12; t += 1 / 120) {
        springStep(body, 0, k, c, 1 / 120);
        if (Math.abs(body.value) > 0.02) settled = t;
      }
      const ratio = c / (2 * Math.sqrt(k));
      const mood = ratio >= 1 ? "No bounce" : ratio > 0.6 ? "A small overshoot" : ratio > 0.25 ? "Bouncy" : "Very bouncy";
      verdict.textContent = `${mood}. Back at rest after about ${settled.toFixed(1)} seconds.`;
      plan = predict(1, 0).path;
      live = [];
      flight = null;
    }

    function place() {
      const home = center();
      disc.style.transform = `translate(${home.x + x.value}px, ${home.y + y.value}px)`;
      // Speed stretches the disc along its way
      const stretch = held ? 0 : Math.min(Math.hypot(x.speed, y.speed) / 9000, 0.28);
      const angle = Math.atan2(y.speed, x.speed);
      face.style.transform = `rotate(${angle}rad) scale(${1 + stretch}, ${1 - stretch * 0.7}) rotate(${-angle}rad)`;
    }

    // Thin lines side by side, narrow at the tail: a ribbon like the ones in the header
    function drawTrail(ctx) {
      if (trail.length < 3) return;
      const strands = 11;
      const spreadMax = radius() * 0.82;
      ctx.globalCompositeOperation = "lighter";
      ctx.lineWidth = 2;
      ctx.lineCap = "butt";
      const life = trail.map((point) => (still.matches ? 0.75 : clamp(0, 1, 1 - (time - point.time) / TRAIL)));
      const normals = trail.map((_, i) => {
        const a = trail[Math.max(0, i - 2)];
        const b = trail[Math.min(trail.length - 1, i + 2)];
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return [-(b.y - a.y) / length, (b.x - a.x) / length];
      });
      const bunch = 3;
      for (let i = 0; i + 1 < trail.length; i += bunch) {
        const end = Math.min(trail.length - 1, i + bunch);
        const age = life[i];
        ctx.strokeStyle = rgb(age > 0.5 ? mix(VIOLET, CYAN, age * 2 - 1) : mix(MAGENTA, VIOLET, age * 2), age * 0.85);
        ctx.beginPath();
        for (let s = 0; s < strands; s++) {
          const side = (s / (strands - 1)) * 2 - 1;
          for (let j = i; j <= end; j++) {
            const spread = side * spreadMax * life[j] ** 1.4 * Math.cos(trail[j].time * 5 + 0.4);
            const px = trail[j].x + normals[j][0] * spread;
            const py = trail[j].y + normals[j][1] * spread;
            if (j === i) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
    }

    function drawPlot(ctx) {
      const height = plotHeight();
      const top = view.height - height;
      const middle = top + height / 2;
      const reach = height / 2 - 16;
      const line = (path, color, width) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        path.forEach((point, i) => {
          const px = (i / (SECONDS * 120)) * view.width;
          if (i) ctx.lineTo(px, middle - point * reach);
          else ctx.moveTo(px, middle - point * reach);
        });
        ctx.stroke();
      };
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.lineTo(view.width, top);
      for (let i = 1; i < SECONDS; i++) {
        ctx.moveTo((i / SECONDS) * view.width, top);
        ctx.lineTo((i / SECONDS) * view.width, view.height);
      }
      ctx.stroke();
      line(plan, still.matches ? rgb(CYAN) : "rgba(255,255,255,0.4)", still.matches ? 2 : 1);
      if (live.length > 1) line(live, rgb(CYAN), 2.5);

      ctx.font = '300 14px "Inter", sans-serif';
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.textAlign = "left";
      for (let i = 1; i < SECONDS; i++) ctx.fillText(`${i} s`, (i / SECONDS) * view.width + 10, view.height - 12);
    }

    function draw() {
      const { ctx, width, height } = view;
      if (!width) return;
      const home = center();
      ctx.clearRect(0, 0, width, height);

      // Rings show how far a throw went, like the arcs of the logo
      ctx.lineWidth = 1;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, height - plotHeight());
      ctx.clip();
      for (let i = 1; i < 8; i++) {
        ctx.strokeStyle = `rgba(255,255,255,${0.2 / i ** 0.6})`;
        ctx.beginPath();
        ctx.arc(home.x, home.y, radius() + 14 + i * radius() * (0.5 + i * 0.09), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Home, and the thread that pulls toward it
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(home.x, home.y, radius() + 14, 0, Math.PI * 2);
      ctx.moveTo(home.x, home.y);
      ctx.lineTo(home.x + x.value, home.y + y.value);
      ctx.stroke();

      drawTrail(ctx);
      drawPlot(ctx);
    }

    function remember() {
      const home = center();
      const point = { x: home.x + x.value, y: home.y + y.value, time };
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(point.x - last.x, point.y - last.y) > 5) trail.push(point);
    }

    function release() {
      // A hard throw on a soft spring would leave the stage, so cap the speed
      const top = Math.sqrt(k) * Math.min(view.width, view.height - plotHeight()) * 0.75;
      const speed = Math.hypot(x.speed, y.speed);
      if (speed > top) {
        x.speed *= top / speed;
        y.speed *= top / speed;
      }
      // The graph follows the direction of the throw
      const away = Math.hypot(x.value, y.value) > 8;
      const [dx, dy] = away ? [x.value, y.value] : [x.speed, y.speed];
      const length = Math.hypot(dx, dy) || 1;
      const axis = [dx / length, dy / length];
      const { path, peak } = predict(x.value * axis[0] + y.value * axis[1], x.speed * axis[0] + y.speed * axis[1]);
      asleep = false;
      if (peak > 1) {
        plan = path;
        live = [];
        flight = { axis, peak, age: 0 };
      }
      if (still.matches) drawStill();
      else motion.wake();
    }

    // Reduced motion: the disc is home at once and the path stays as a drawing
    function drawStill() {
      const home = center();
      trail = [{ x: home.x + x.value, y: home.y + y.value, time: 0 }];
      for (let t = 0; t < SECONDS; t += 1 / 240) {
        springStep(x, 0, k, c, 1 / 240);
        springStep(y, 0, k, c, 1 / 240);
        time = t;
        remember();
      }
      x.value = x.speed = y.value = y.speed = 0;
      flight = null;
      place();
      draw();
    }

    const motion = loop([stage], (delta) => {
      if (asleep && !held) return false;
      const start = time;
      if (!held) {
        // Several short steps per frame keep the trail round at high speed
        for (let i = 1; i <= 4; i++) {
          springStep(x, 0, k, c, delta / 4);
          springStep(y, 0, k, c, delta / 4);
          time = start + (delta * i) / 4;
          remember();
        }
        if (flight) {
          flight.age += delta;
          const value = (x.value * flight.axis[0] + y.value * flight.axis[1]) / flight.peak;
          const index = Math.min(SECONDS * 120, Math.round(flight.age * 120));
          const first = live.length;
          const before = first ? live[first - 1] : plan[0];
          for (let i = first; i <= index; i++) live[i] = before + (value - before) * ((i - first + 1) / (index - first + 1));
        }
      }
      time = start + delta;
      let old = 0;
      while (old < trail.length && time - trail[old].time >= TRAIL) old++;
      if (old) trail.splice(0, old);
      const energy = Math.abs(x.value) + Math.abs(y.value) + (Math.abs(x.speed) + Math.abs(y.speed)) / 20;
      if (!held && energy < 0.2 && !trail.length) {
        x.value = x.speed = y.value = y.speed = 0;
        asleep = true;
      }
      place();
      draw();
      // A disc that is held still has nothing new to show
      return held ? trail.length > 0 : !asleep;
    });

    drag(disc, {
      start(event) {
        const at = inside(stage, event);
        const home = center();
        held = true;
        flight = null;
        samples = [];
        if (still.matches) trail = [];
        grip = { x: home.x + x.value - at.x, y: home.y + y.value - at.y };
        x.speed = y.speed = 0;
        motion.wake();
      },
      move(event) {
        const home = center();
        const now = inside(stage, event);
        const events = event.getCoalescedEvents?.() || [];
        for (const step of events.length ? events : [event]) {
          x.value = clamp(-home.x, home.x, now.x + step.clientX - event.clientX + grip.x - home.x);
          y.value = clamp(-home.y, home.y, now.y + step.clientY - event.clientY + grip.y - home.y);
          samples.push({ x: x.value, y: y.value, time: step.timeStamp });
          if (!still.matches) remember();
        }
        samples = samples.filter((sample) => event.timeStamp - sample.time < 80);
        if (still.matches) {
          place();
          draw();
        } else motion.wake();
      },
      end(event) {
        held = false;
        // Speed of the last 80 ms. A hand that stopped first throws nothing
        const recent = samples.filter((sample) => event.timeStamp - sample.time < 80);
        const first = recent[0];
        const last = recent[recent.length - 1];
        const thrown = recent.length > 1 && event.type === "pointerup";
        const seconds = thrown ? Math.max(last.time - first.time, 8) / 1000 : 1;
        x.speed = thrown ? (last.x - first.x) / seconds : 0;
        y.speed = thrown ? (last.y - first.y) / seconds : 0;
        release();
      }
    });

    function push(dx, dy) {
      const force = Math.sqrt(k) * Math.min(view.width, view.height) * 0.5;
      x.speed += dx * force;
      y.speed += dy * force;
      release();
    }

    function throwIt() {
      const angle = gsap.utils.random(-0.75, 0.75) + (Math.random() < 0.5 ? Math.PI : 0);
      push(Math.cos(angle), Math.sin(angle));
    }

    disc.addEventListener("keydown", (event) => {
      const arrow = ARROWS[event.key];
      if (!arrow) return;
      event.preventDefault();
      if (!event.repeat) push(...arrow);
    });
    // A click without a pointer is Enter or Space on the disc
    disc.addEventListener("click", (event) => { if (!event.detail) throwIt(); });
    $("spring-go").addEventListener("click", throwIt);

    for (const input of [inputs.k, inputs.c]) {
      input.addEventListener("input", () => {
        k = Number(inputs.k.value);
        c = Number(inputs.c.value);
        input.parentElement.querySelector("output").textContent = input.value;
        describe();
        asleep = false;
        if (still.matches) draw();
        else motion.wake();
      });
      // Feel the new numbers right away
      input.addEventListener("change", throwIt);
    }

    describe();
    still.addEventListener("change", () => {
      trail = [];
      x.value = x.speed = y.value = y.speed = 0;
      place();
      draw();
    });

    // One throw as a hello, the first time the stage is really in view
    const hello = new IntersectionObserver(([entry]) => {
      // On a small screen the stage may never fit, so filling the screen counts too
      if (entry.intersectionRatio < 0.6 && entry.intersectionRect.height < window.innerHeight * 0.6) return;
      hello.disconnect();
      if (asleep) push(0.95, -0.35);
    }, { threshold: [0.3, 0.4, 0.5, 0.6] });
    hello.observe(stage);
  }

  // === 4. TYPE WAVE ===
  function typeToy() {
    const stage = $("type-stage");
    const word = stage.querySelector(".lab-word");
    const input = $("type-input");
    const slider = $("type-reach");
    const TINTS = [MAGENTA, VIOLET, CYAN, GREEN];
    let letters = [];
    let size = 100;
    let reach = 6;
    let clock = 0;
    let pointer = null;
    let sway = 1;
    let stageWidth = 0;
    let stageHeight = 0;

    const force = () => reach / 10;

    // Middle of every letter without its own transform, so nothing jitters
    function measure() {
      stageWidth = stage.clientWidth;
      stageHeight = stage.clientHeight;
      word.style.fontSize = "100px";
      const room = stageWidth * 0.9;
      size = Math.min((room / Math.max(word.offsetWidth, 1)) * 100, stageHeight * 0.62);
      word.style.fontSize = `${size}px`;
      for (const letter of letters) {
        letter.x = word.offsetLeft + letter.element.offsetLeft + letter.element.offsetWidth / 2;
        letter.y = word.offsetTop + letter.element.offsetTop + letter.element.offsetHeight / 2;
      }
      if (still.matches) draw(0);
      else motion.wake();
    }

    function write() {
      const text = [...input.value];
      const old = letters;
      // Letters that stay keep moving, only new ones drop in
      let head = 0;
      while (head < old.length && head < text.length && old[head].char === text[head]) head++;
      let tail = 0;
      while (tail < old.length - head && tail < text.length - head
        && old[old.length - 1 - tail].char === text[text.length - 1 - tail]) tail++;
      letters = text.map((char, i) => {
        if (i < head) return old[i];
        if (i >= text.length - tail) return old[old.length - (text.length - i)];
        const element = document.createElement("span");
        element.textContent = char;
        element.dataset.letter = char;
        const letter = { char, element, near: 0, tint: "" };
        for (const name of ["rise", "turn", "grow"]) letter[name] = { value: 0, speed: 0 };
        if (old.length && !still.matches) {
          letter.rise.value = -0.7;
          letter.turn.value = 24;
          gsap.from(element, { opacity: 0, duration: 0.25 });
        }
        return letter;
      });
      letters.forEach((letter, i) => {
        letter.element.style.setProperty("--tint", rgb(TINTS[i % TINTS.length]));
      });
      word.replaceChildren(...letters.map((letter) => letter.element));
      measure();
    }

    // Answers true while a letter still moves
    function draw(delta) {
      const calm = resting();
      let moving = !calm;
      // The swaying calms down while a pointer is near, and ends without input
      sway += ((calm ? 0 : pointer ? 0.15 : 1) - sway) * (1 - Math.exp(-delta * 4));
      const radius = Math.max(size * 0.9, stageWidth * 0.12) * (0.6 + force() * 0.9);

      letters.forEach((letter, i) => {
        const phase = clock * 2.1 - i * 0.55;
        let rise = Math.sin(phase) * 0.13 * sway;
        let turn = Math.cos(phase) * 5 * sway;
        let near = 0;
        if (pointer) {
          const dx = letter.x - pointer.x;
          const dy = letter.y - pointer.y;
          near = Math.min(1, Math.exp(-(dx * dx + dy * dy * 0.6) / (2 * radius * radius)) * (0.4 + force()));
          // Up when the pointer is below the letter, down when it is above
          rise += near * 0.34 * clamp(-1, 1, dy / (size * 0.25));
          turn += near * 26 * clamp(-1, 1, dx / (size * 0.6));
        }
        if (delta) {
          springStep(letter.rise, rise, 190, 13, delta);
          springStep(letter.turn, turn, 190, 13, delta);
          springStep(letter.grow, -near * 0.3, 190, 15, delta);
          letter.near += (near - letter.near) * (1 - Math.exp(-delta * 9));
          moving ||= sway > 0.004 || Math.abs(letter.rise.speed) > 0.002 || Math.abs(letter.turn.speed) > 0.05
            || Math.abs(letter.grow.speed) > 0.002 || Math.abs(letter.near - near) > 0.002;
        } else {
          letter.rise.value = rise;
          letter.turn.value = turn;
          letter.grow.value = -near * 0.3;
          letter.near = near;
        }
        const { style } = letter.element;
        style.transform = `translateY(${(letter.rise.value * size).toFixed(2)}px) rotate(${letter.turn.value.toFixed(2)}deg) scale(${(1 + letter.grow.value).toFixed(3)})`;
        const tint = letter.near.toFixed(3);
        if (tint !== letter.tint) style.setProperty("--near", tint);
        letter.tint = tint;
      });
      return moving;
    }

    const motion = loop([stage], (delta) => {
      clock += delta;
      return draw(delta);
    }, () => true);

    let preview;
    const follow = (event) => {
      clearTimeout(preview);
      pointer = inside(stage, event);
      if (still.matches) draw(0);
    };
    const leave = () => {
      pointer = null;
      motion.wake();
      if (still.matches) {
        sway = 1;
        draw(0);
      }
    };
    stage.addEventListener("pointermove", follow, { passive: true });
    stage.addEventListener("pointerdown", follow, { passive: true });
    stage.addEventListener("pointerleave", leave);
    stage.addEventListener("pointercancel", leave);

    input.addEventListener("input", write);
    input.addEventListener("keydown", (event) => { if (event.key === "Enter") input.blur(); });
    slider.addEventListener("input", () => {
      reach = Number(slider.value);
      slider.parentElement.querySelector("output").textContent = slider.value;
      // The hand is on the slider, so a stand-in pointer shows what changed
      pointer = { x: stageWidth * (0.1 + force() * 0.6), y: stageHeight / 2 + size * 0.4 };
      clearTimeout(preview);
      preview = setTimeout(leave, 1100);
      if (still.matches) draw(0);
    });

    write();
    new ResizeObserver(measure).observe(stage);
    document.fonts?.load('600 100px "Space Grotesk"').then(measure).catch(() => {});
    still.addEventListener("change", () => {
      sway = 1;
      draw(0);
    });
  }

  // === 5. LIGHT ===
  // A stroke is a row of points. Every frame it becomes a strip of triangles,
  // and the shader fills the strip with the fine strands of the page headers
  function lightToy() {
    const stage = $("paint-stage");
    const canvas = stage.querySelector("canvas");
    const brushMark = stage.querySelector(".lab-brush");
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!gl) {
      stage.querySelector("p").textContent = "This toy needs WebGL, which is off in this browser.";
      stage.querySelector(".lab-paint-controls").hidden = true;
      return;
    }

    const VERTEX = `
      attribute vec2 spot;
      attribute vec4 info;
      attribute float halfWidth;
      uniform vec2 size;
      varying vec4 v;
      varying float w;
      void main(){
        v = info;
        w = halfWidth;
        gl_Position = vec4(spot / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
      }`;
    // v: x distance from the middle, y along the ribbon, z light left, w how open it is.
    // Dividing by the half width here, per pixel, keeps the strands smooth where it narrows
    const FRAGMENT = `
      precision highp float;
      varying vec4 v;
      varying float w;
      uniform vec3 colorA, colorB;
      uniform float time, seed;
      float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      float noise(float x){
        float i = floor(x), f = fract(x);
        f = f * f * (3. - 2. * f);
        return mix(hash(i), hash(i + 1.), f);
      }
      void main(){
        float side = v.x / (abs(w) < .001 ? .001 : w);
        float edge = 1. - smoothstep(.5, 1., abs(side));
        float strands = noise(side * 8. + seed * 11.) * .55 + noise(side * 27. + seed * 5.) * .45;
        strands = pow(strands, 2.4) * 2.2 + pow(noise(side * 52. + seed * 3.), 8.) * 1.6;
        float flow = .45 + .9 * noise(v.y * .006 - time * .8 + side * 1.2 + seed * 9.);
        vec3 color = mix(colorA, colorB, clamp(side * .5 + .5 + sin(v.y * .003 + seed) * .45, 0., 1.));
        float light = edge * strands * flow * mix(1.7, .85, v.w) * v.z;
        vec3 glow = color * light + vec3(1.) * pow(light, 3.) * .12 + color * edge * v.z * .07;
        gl_FragColor = vec4(1. - exp(-glow * 1.3), 1.);
      }`;

    const LIFE = 5.5;
    const STEP = 8;
    const LIMIT = 1600;
    const PAIRS = [[MAGENTA, VIOLET], [CYAN, VIOLET], [GREEN, CYAN], [MAGENTA, CYAN]]
      .map((pair) => pair.map((color) => new Float32Array(color.map((value) => value / 255))));
    const data = new Float32Array(LIMIT * 2 * 7);
    const spots = new Float32Array(LIMIT * 2);
    const at = {};
    const keys = new Set();
    let strokes = [];
    let stroke = null;
    let ghost = null;
    let pair = 0;
    let clock = 0;
    let pace = 1;
    let quiet = 99;
    let width = 0;
    let height = 0;
    let dirty = true;
    let ready = false;
    let brush = null;
    let byKeys = false;

    function setup() {
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      ready = gl.getProgramParameter(program, gl.LINK_STATUS);
      if (!ready) return;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      [["spot", 2, 0], ["info", 4, 8], ["halfWidth", 1, 24]].forEach(([name, count, offset]) => {
        const place = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(place);
        gl.vertexAttribPointer(place, count, gl.FLOAT, false, 28, offset);
      });
      for (const name of ["size", "colorA", "colorB", "time", "seed"]) at[name] = gl.getUniformLocation(program, name);
      // Light adds up where ribbons cross
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.clearColor(0.039, 0.039, 0.039, 1);
    }

    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const ratio = pixelRatio(width, height, window.innerWidth <= 768 ? 1.5 : 1.25);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      dirty = true;
      // A new size empties the canvas, so fill it even when the toy rests
      if (still.matches) drawStill();
      else draw();
    }

    function newStroke(x, y) {
      const line = { points: [], colors: PAIRS[pair], seed: Math.random() * 10, length: 0, speed: 0, x, y, targetX: x, targetY: y, midX: x, midY: y };
      strokes.push(line);
      return line;
    }

    function addPoint(line, x, y, born, speed) {
      const last = line.points[line.points.length - 1];
      const gone = last ? Math.hypot(x - last.x, y - last.y) : 0;
      if (last && gone < STEP) return;
      line.length += gone;
      line.points.push({ x, y, born, length: line.length, width: 12 + Math.min(speed / 26, 58) });
    }

    // The brush runs after the pointer, and the path between two frames is a
    // curve through the middles, so fast moves stay round
    function moveBrush(line, delta) {
      const follow = 1 - Math.exp(-delta * 16);
      const x = line.x + (line.targetX - line.x) * follow;
      const y = line.y + (line.targetY - line.y) * follow;
      const gone = Math.hypot(x - line.x, y - line.y);
      const before = line.speed;
      line.speed += (gone / Math.max(delta, 0.001) - line.speed) * (1 - Math.exp(-delta * 10));
      if (gone < 0.05) return;
      const midX = (line.x + x) / 2;
      const midY = (line.y + y) / 2;
      const count = Math.ceil(gone / STEP) + 1;
      for (let i = 1; i <= count; i++) {
        const t = i / count;
        const a = (1 - t) * (1 - t);
        const b = 2 * (1 - t) * t;
        // Age and speed are spread over the frame too, or the ribbon gets steps
        addPoint(line, a * line.midX + b * line.x + t * t * midX, a * line.midY + b * line.y + t * t * midY,
          clock - delta * (1 - t), before + (line.speed - before) * t);
      }
      Object.assign(line, { midX, midY, x, y });
    }

    // Returns how many points it used
    function drawStroke(line, room) {
      const { points } = line;
      const first = Math.max(0, points.length - room);
      const count = points.length - first;
      if (count < 3) return 0;
      const end = points[points.length - 1].length;
      const begin = points[first].length;
      let n = 0;
      for (let i = 0; i < count; i++) {
        const point = points[first + i];
        // Old light drifts like smoke
        const age = still.matches ? 0 : clock - point.born;
        spots[i * 2] = point.x + Math.sin(point.y * 0.008 + line.seed + age * 0.5) * age * 9;
        spots[i * 2 + 1] = point.y + Math.cos(point.x * 0.007 + line.seed + age * 0.4) * age * 9;
      }
      for (let i = 0; i < count; i++) {
        const point = points[first + i];
        const age = still.matches ? 0 : (clock - point.born) / LIFE;
        const a = Math.max(0, i - 4) * 2;
        const b = Math.min(count - 1, i + 4) * 2;
        const dx = spots[b] - spots[a];
        const dy = spots[b + 1] - spots[a + 1];
        const size = Math.hypot(dx, dy) || 1;
        const open = Math.sin(point.length * 0.0042 + line.seed + clock * 0.25);
        const tip = Math.min(1, (end - point.length) / 90 + 0.06) * Math.min(1, (point.length - begin) / 90 + 0.02);
        const wide = point.width * (1 + age * 0.9) * open * Math.sqrt(tip);
        const half = Math.sign(wide || 1) * Math.max(Math.abs(wide), 0.8);
        const light = Math.max(0, 1 - age) ** 1.6;
        for (let side = -1; side < 2; side += 2) {
          data[n++] = spots[i * 2] - (dy / size) * half * side;
          data[n++] = spots[i * 2 + 1] + (dx / size) * half * side;
          data[n++] = half * side;
          data[n++] = point.length;
          data[n++] = light;
          data[n++] = Math.abs(open);
          data[n++] = half;
        }
      }
      gl.uniform3fv(at.colorA, line.colors[0]);
      gl.uniform3fv(at.colorB, line.colors[1]);
      gl.uniform1f(at.seed, line.seed);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, n));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2);
      return count;
    }

    function draw() {
      if (!ready || !width) return;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(at.size, width, height);
      gl.uniform1f(at.time, clock);
      // Newest first, so the point limit only ever costs old light
      let room = LIMIT;
      for (let i = strokes.length - 1; i >= 0 && room > 2; i--) room -= drawStroke(strokes[i], room);
    }

    // The path the light takes when nobody is painting: an eight that keeps leaning
    const ghostSpot = (t) => ({
      x: width * (0.5 + 0.4 * Math.sin(t * 1.15 + 0.6)),
      y: height * (0.4 + 0.25 * Math.sin(t * 2.3 + 0.9 * Math.sin(t * 0.31)))
    });

    function aim(line, spot) {
      line.targetX = spot.x;
      line.targetY = spot.y;
    }

    loop([stage], (real) => {
      // Without input time slows down to zero and the light stays as a picture
      const calm = resting() && !keys.size;
      pace += ((calm ? 0 : 1) - pace) * (1 - Math.exp(-real * (calm ? 3 : 12)));
      if (calm && pace < 0.01) pace = 0;
      const delta = real * pace;
      clock += delta;
      quiet += delta;

      if (keys.size && brush) {
        let { x, y } = brush;
        for (const key of keys) {
          x += ARROWS[key][0] * real * 620;
          y += ARROWS[key][1] * real * 620;
        }
        paintTo(clamp(0, width, x), clamp(0, height, y));
      }

      if (quiet > 6 && width) {
        const spot = ghostSpot(clock);
        ghost ||= newStroke(spot.x, spot.y);
        aim(ghost, spot);
        moveBrush(ghost, delta);
      }
      if (stroke) moveBrush(stroke, real);

      for (const line of strokes) {
        const alive = line.points.findIndex((point) => clock - point.born < LIFE);
        if (alive) line.points.splice(0, alive < 0 ? line.points.length : alive);
      }
      strokes = strokes.filter((line) => line.points.length || line === stroke || line === ghost);

      if (strokes.length || dirty) draw();
      dirty = strokes.length > 0;
      return pace > 0;
    }, () => true);

    function drawStill() {
      if (!strokes.length && quiet > 6 && width) {
        const line = newStroke(ghostSpot(0).x, ghostSpot(0).y);
        for (let t = 0; t < 5.2; t += 1 / 60) {
          aim(line, ghostSpot(t));
          moveBrush(line, 1 / 60);
        }
      }
      draw();
    }

    function paintTo(x, y) {
      quiet = 0;
      ghost = null;
      stroke ||= newStroke(x, y);
      aim(stroke, { x, y });
      brush = { x, y };
      brushMark.style.transform = `translate(${x}px, ${y}px)`;
      brushMark.classList.add("is-on");
      if (still.matches) {
        // No loop here, so let the brush catch up at once
        for (let i = 0; i < 14; i++) moveBrush(stroke, 1 / 60);
        // Without fading, the oldest strokes go once there are too many points
        let total = strokes.reduce((sum, line) => sum + line.points.length, 0);
        while (total > LIMIT && strokes.length > 1) total -= strokes.shift().points.length;
        requestAnimationFrame(draw);
      }
    }

    function lift() {
      stroke = null;
      quiet = 0;
      brushMark.classList.remove("is-on");
    }

    const paint = (event) => {
      // The mouse starts its own stroke, not at the end of the keyboard one
      if (byKeys) stroke = null;
      byKeys = false;
      const spot = inside(canvas, event);
      paintTo(spot.x, spot.y);
    };
    canvas.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "mouse") lift();
      paint(event);
    });
    canvas.addEventListener("pointermove", paint);
    canvas.addEventListener("pointerleave", lift);
    canvas.addEventListener("pointercancel", lift);

    canvas.addEventListener("keydown", (event) => {
      const arrow = ARROWS[event.key];
      if (!arrow) return;
      event.preventDefault();
      brush ||= { x: width / 2, y: height / 2 };
      if (still.matches) paintTo(clamp(0, width, brush.x + arrow[0] * 28), clamp(0, height, brush.y + arrow[1] * 28));
      else if (!event.repeat) {
        // The first step comes at once, so a short tap paints too
        stroke ||= newStroke(brush.x, brush.y);
        byKeys = true;
        keys.add(event.key);
        paintTo(clamp(0, width, brush.x + arrow[0] * 24), clamp(0, height, brush.y + arrow[1] * 24));
      }
    });
    canvas.addEventListener("keyup", (event) => keys.delete(event.key));
    canvas.addEventListener("blur", () => {
      keys.clear();
      lift();
    });

    $("paint-clear").addEventListener("click", () => {
      strokes = [];
      stroke = ghost = null;
      quiet = 0;
      dirty = true;
      if (still.matches) draw();
    });

    $("paint-color").addEventListener("click", () => {
      pair = (pair + 1) % PAIRS.length;
      // Light that is already there changes too, so the button has a visible effect
      strokes.forEach((line) => { line.colors = PAIRS[pair]; });
      if (still.matches) draw();
    });

    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      ready = false;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      setup();
      resize();
    });

    setup();
    new ResizeObserver(resize).observe(canvas);
    still.addEventListener("change", () => {
      strokes = [];
      stroke = ghost = null;
      quiet = 99;
      dirty = true;
      if (still.matches) drawStill();
    });
  }

  [curveToy, staggerToy, springToy, typeToy, lightToy].forEach((toy) => toy());
})();
