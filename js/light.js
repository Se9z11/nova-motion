// Nova Motion: ribbons of light drawn live with WebGL, no library.
// Usage: <canvas class="light" data-light="home"></canvas>
// It is decoration only: without WebGL the page keeps its dark background.
(() => {
  const CYAN = [0, 1, 1];
  const VIOLET = [0.48, 0.18, 0.97];
  const MAGENTA = [0.95, 0.03, 0.64];
  const GREEN = [0, 1, 0.5];
  // One look per page. level is the height of the light: 0 bottom, 1 top
  const PRESETS = {
    home: { a: MAGENTA, b: VIOLET, c: CYAN, seed: 1.2, tilt: 0.34, level: 0.56, size: 1 },
    studio: { a: GREEN, b: CYAN, c: VIOLET, seed: 4.1, tilt: -0.3, level: 0.6, size: 0.8 },
    work: { a: VIOLET, b: MAGENTA, c: VIOLET, seed: 7.7, tilt: 0.55, level: 0.62, size: 0.8 },
    prism: { a: MAGENTA, b: VIOLET, c: GREEN, seed: 6.4, tilt: -0.4, level: 0.62, size: 0.8 },
    orbit: { a: CYAN, b: VIOLET, c: CYAN, seed: 8.2, tilt: 0.45, level: 0.62, size: 0.85 },
    console: { a: CYAN, b: GREEN, c: VIOLET, seed: 11.6, tilt: -0.2, level: 0.64, size: 0.8 },
    volume: { a: GREEN, b: MAGENTA, c: VIOLET, seed: 13.1, tilt: 0.5, level: 0.62, size: 0.9 },
    process: { a: CYAN, b: VIOLET, c: MAGENTA, seed: 2.6, tilt: -0.5, level: 0.6, size: 0.75 },
    lab: { a: GREEN, b: GREEN, c: CYAN, seed: 9.3, tilt: 0.2, level: 0.6, size: 0.85 },
    notes: { a: VIOLET, b: CYAN, c: GREEN, seed: 5.5, tilt: 0.4, level: 0.66, size: 0.65 },
    contact: { a: MAGENTA, b: MAGENTA, c: VIOLET, seed: 3.4, tilt: -0.35, level: 0.62, size: 0.75 }
  };

  const VERTEX = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }";
  const NOISE = `
    precision highp float;
    float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }
    float noise(float x){
      float i = floor(x), f = fract(x);
      f = f * f * (3. - 2. * f);
      return mix(hash(i), hash(i + 1.), f);
    }`;

  // The fine strands never change, so they are drawn once into a small
  // texture: one row per ribbon. Every frame after that only looks them up
  const STRANDS = NOISE + `
    uniform float seed;
    void main(){
      float v = gl_FragCoord.x / 1024. - 1.;
      float row = floor(gl_FragCoord.y);
      float s = seed + (row < 1. ? 0. : row < 2. ? 1.7 : 3.9);
      float strands = noise(v * 9. + s * 11.) * .55 + noise(v * 34. + s * 5.) * .45;
      strands = pow(strands, 2.6) * 1.9 + pow(noise(v * 74. + s * 3.), 9.) * 1.6;
      gl_FragColor = vec4(vec3(sqrt(strands / 3.5)), 1.);
    }`;

  const FRAGMENT = NOISE + `
    uniform sampler2D strandMap;
    uniform vec2 size;
    uniform vec2 pointer;
    uniform float time, force, seed, tilt, level, scale;
    uniform vec3 colorA, colorB, colorC;

    // One ribbon: a soft center line, a width that twists, fine strands across it
    vec3 ribbon(vec2 p, float s, float row, float width, vec3 from, vec3 to){
      float a = p.x * 1.15 + s * 2.3 + time * .11;
      float b = p.x * 2.1 - s - time * .07;
      float center = sin(a) * .3 + sin(b) * .13;
      float slope = cos(a) * .345 + cos(b) * .273;

      // The pointer pushes the light away like a hand in water
      float near = exp(-pow((p.x - pointer.x) * 1.7, 2.));
      center += near * force * (pointer.y - center) * .42;

      float twist = sin(p.x * .85 + s * 3.1 + time * .09);
      float open = max(abs(twist), .05);
      float v = (p.y - center) / (width * open * sqrt(1. + slope * slope)) * sign(twist);
      vec3 light = mix(from, to, .5) * exp(-abs(p.y - center) * 5.5 / scale) * .1;

      // Most of the picture is outside the ribbon and stops here
      if (abs(v) >= 1.) return light;

      float edge = 1. - smoothstep(.55, 1., abs(v));
      // Three looks inside one pixel keep the thin strands from breaking into dots
      vec2 spot = vec2(v * .5 + .5, (row + .5) / 4.);
      vec2 nudge = vec2(.18 / (width * open * size.y * scale), 0.);
      float strands = (texture2D(strandMap, spot - nudge).r + texture2D(strandMap, spot).r + texture2D(strandMap, spot + nudge).r) / 3.;
      strands *= strands * 3.5;
      // Where the ribbon is thinner than its strands, show their average
      strands = mix(.42, strands, smoothstep(8., 45., width * open * size.y * scale));
      float flow = .35 + .9 * noise(p.x * 1.5 - time * .45 + v * 1.2 + s * 9.);
      float dense = mix(1.5, .62, open);

      vec3 color = mix(from, to, clamp(v * .5 + .5 + sin(p.x + s) * .25, 0., 1.));
      light += color * edge * strands * flow * dense;
      light += vec3(1.) * edge * pow(strands * flow, 3.) * .16;
      return light;
    }

    void main(){
      vec2 uv = gl_FragCoord.xy / size;
      vec2 p = vec2((uv.x - .5) * size.x / size.y, uv.y - level);
      // Narrow screens see the same shapes, only closer together
      p.x *= mix(1.5, 1., smoothstep(.5, 1.5, size.x / size.y));
      float c = cos(tilt), s = sin(tilt);
      p = mat2(c, -s, s, c) * p / scale;

      vec3 light = ribbon(p, seed, 0., .3, colorA, colorB);
      light += ribbon(p + vec2(.3, -.08), seed + 1.7, 1., .22, colorB, colorC);
      light += ribbon(p + vec2(-.4, .12), seed + 3.9, 2., .1, colorC, colorA) * .8;

      // Melt into the page at the bottom
      light *= smoothstep(0., .34, uv.y);
      // Calmer behind the menu, so its links stay readable
      light *= mix(.4, 1., smoothstep(1., .84, uv.y));
      light = 1. - exp(-light * 1.25);
      light += (hash(dot(gl_FragCoord.xy, vec2(.129, .782))) - .5) / 255.;
      gl_FragColor = vec4(vec3(.039) + light * .961, 1.);
    }`;

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const MAX_PIXELS = 1000000;
  const FRAME = 30;
  const REST_AFTER = 10000;

  function start(canvas) {
    const preset = PRESETS[canvas.dataset.light] || PRESETS.home;
    const phone = window.innerWidth <= 768;
    const eased = { x: 0.4, y: 0, force: 0 };
    const target = { ...eased };
    let gl, uniforms;

    let quality = Math.min(window.devicePixelRatio || 1, phone ? 1 : 1.25);
    let clock = 20;
    let speed = 1;
    let visible = false;
    let frame = 0;
    let lastTick = 0;
    let lastDraw = 0;
    let lastInput = performance.now();
    let slow = 0;
    let tired = false;

    function link(fragment) {
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.bindAttribLocation(program, 0, "p");
      gl.linkProgram(program);
      return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
    }

    function build() {
      const strands = link(STRANDS);
      const program = link(FRAGMENT);
      if (!strands || !program) return false;

      // One triangle that covers the whole canvas
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 2048, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0);
      gl.viewport(0, 0, 2048, 4);
      gl.useProgram(strands);
      gl.uniform1f(gl.getUniformLocation(strands, "seed"), preset.seed);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      gl.useProgram(program);
      const at = (name) => gl.getUniformLocation(program, name);
      uniforms = { size: at("size"), pointer: at("pointer"), time: at("time"), force: at("force") };
      gl.uniform3fv(at("colorA"), preset.a);
      gl.uniform3fv(at("colorB"), preset.b);
      gl.uniform3fv(at("colorC"), preset.c);
      gl.uniform1f(at("seed"), preset.seed);
      gl.uniform1f(at("tilt"), preset.tilt);
      gl.uniform1f(at("level"), preset.level);
      gl.uniform1f(at("scale"), preset.size);
      return true;
    }

    function resize() {
      const area = canvas.clientWidth * canvas.clientHeight;
      if (!area) return;
      const scale = Math.min(quality, Math.sqrt(MAX_PIXELS / area));
      const width = Math.round(canvas.clientWidth * scale);
      const height = Math.round(canvas.clientHeight * scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      draw();
    }

    function draw() {
      gl.uniform2f(uniforms.size, canvas.width, canvas.height);
      gl.uniform2f(uniforms.pointer, eased.x, eased.y);
      gl.uniform1f(uniforms.time, clock);
      gl.uniform1f(uniforms.force, eased.force);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // A slow device first gets fewer pixels, then one still picture.
    // The first second does not count, the page is still loading
    function watchSpeed(delta, now) {
      if (now - lastInput > REST_AFTER || now < 2500) return;
      slow = delta > 24 && delta < 200 ? slow + 1 : Math.max(0, slow - 1);
      if (slow < 30) return;
      slow = 0;
      if (quality > 0.5) {
        quality *= 0.7;
        resize();
      } else {
        tired = true;
      }
    }

    function tick(now) {
      frame = 0;
      watchSpeed(now - lastTick, now);
      lastTick = now;

      // 30 pictures a second are plenty for light this slow, on any screen
      if (now - lastDraw >= FRAME) {
        const delta = Math.min(now - lastDraw, 100);
        lastDraw = now;

        // Nobody touched anything for a while: glide to a stop and rest
        const resting = now - lastInput > REST_AFTER;
        speed += ((resting ? 0 : 1) - speed) * (1 - Math.exp(-delta / 900));
        clock += (delta / 1000) * speed;
        const ease = 1 - Math.exp(-delta / 260);
        for (const key in eased) eased[key] += (target[key] - eased[key]) * ease;
        draw();
        if (resting && speed < 0.01) return;
      }
      if (!tired) frame = requestAnimationFrame(tick);
    }

    function play() {
      if (frame || !visible || tired || still.matches || gl.isContextLost()) return;
      lastTick = lastDraw = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function pause() {
      cancelAnimationFrame(frame);
      frame = 0;
    }

    function wake() {
      lastInput = performance.now();
      play();
    }

    // Without a real graphics card the page keeps a still picture instead
    gl = canvas.getContext("webgl", {
      alpha: false, antialias: false, depth: false,
      powerPreference: "low-power", failIfMajorPerformanceCaveat: true
    });
    if (!gl || !build()) {
      canvas.classList.add("is-lit", "is-picture");
      return;
    }

    // Pointer position in the same tilted space the shader uses
    canvas.parentElement.addEventListener("pointermove", (event) => {
      const box = canvas.getBoundingClientRect();
      const ratio = box.width / box.height;
      const narrow = Math.min(1, Math.max(0, ratio - 0.5));
      const x = ((event.clientX - box.left) / box.width - 0.5) * ratio * (1.5 - 0.5 * narrow * narrow * (3 - 2 * narrow));
      const y = 1 - (event.clientY - box.top) / box.height - preset.level;
      const cos = Math.cos(preset.tilt);
      const sin = Math.sin(preset.tilt);
      target.x = (cos * x + sin * y) / preset.size;
      target.y = (-sin * x + cos * y) / preset.size;
      target.force = 1;
    }, { passive: true });
    canvas.parentElement.addEventListener("pointerleave", () => { target.force = 0; });
    for (const type of ["pointermove", "pointerdown", "scroll", "keydown"]) {
      window.addEventListener(type, wake, { passive: true });
    }

    new ResizeObserver(resize).observe(canvas);
    resize();
    canvas.classList.add("is-lit");
    whileInView(canvas, () => { visible = true; wake(); }, () => { visible = false; pause(); });
    still.addEventListener("change", () => (still.matches ? pause() : wake()));

    // The browser may take the graphics card away and give it back later
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      pause();
    });
    canvas.addEventListener("webglcontextrestored", () => {
      if (build()) { resize(); wake(); }
    });
  }

  document.querySelectorAll("canvas[data-light]").forEach(start);
})();
