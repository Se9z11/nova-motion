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
  const FRAGMENT = `
    precision highp float;
    uniform vec2 size;
    uniform vec2 pointer;
    uniform float time, force, seed, tilt, level, scale;
    uniform vec3 colorA, colorB, colorC;

    float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }
    float noise(float x){
      float i = floor(x), f = fract(x);
      f = f * f * (3. - 2. * f);
      return mix(hash(i), hash(i + 1.), f);
    }

    // One ribbon: a soft center line, a width that twists, fine strands across it
    vec3 ribbon(vec2 p, float s, float width, vec3 from, vec3 to){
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
      float edge = 1. - smoothstep(.55, 1., abs(v));

      float strands = noise(v * 9. + s * 11.) * .55 + noise(v * 34. + s * 5.) * .45;
      strands = pow(strands, 2.6) * 1.9 + pow(noise(v * 74. + s * 3.), 9.) * 1.6;
      float flow = .35 + .9 * noise(p.x * 1.5 - time * .45 + v * 1.2 + s * 9.);
      float dense = mix(1.5, .62, open);

      vec3 color = mix(from, to, clamp(v * .5 + .5 + sin(p.x + s) * .25, 0., 1.));
      vec3 light = color * edge * strands * flow * dense;
      light += vec3(1.) * edge * pow(strands * flow, 3.) * .16;
      light += mix(from, to, .5) * exp(-abs(p.y - center) * 5.5 / scale) * .1;
      return light;
    }

    void main(){
      vec2 uv = gl_FragCoord.xy / size;
      vec2 p = vec2((uv.x - .5) * size.x / size.y, uv.y - level);
      // Narrow screens see the same shapes, only closer together
      p.x *= mix(1.5, 1., smoothstep(.5, 1.5, size.x / size.y));
      float c = cos(tilt), s = sin(tilt);
      p = mat2(c, -s, s, c) * p / scale;

      vec3 light = ribbon(p, seed, .3, colorA, colorB);
      light += ribbon(p + vec2(.3, -.08), seed + 1.7, .22, colorB, colorC);
      light += ribbon(p + vec2(-.4, .12), seed + 3.9, .1, colorC, colorA) * .8;

      // Melt into the page at the bottom
      light *= smoothstep(0., .34, uv.y);
      // Calmer behind the menu, so its links stay readable
      light *= mix(.4, 1., smoothstep(1., .84, uv.y));
      light = 1. - exp(-light * 1.25);
      light += (hash(dot(gl_FragCoord.xy, vec2(.129, .782))) - .5) / 255.;
      gl_FragColor = vec4(vec3(.039) + light * .961, 1.);
    }`;

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");

  function start(canvas) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!gl) return;

    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    // One triangle that covers the whole canvas
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const at = (name) => gl.getUniformLocation(program, name);
    const uniforms = { size: at("size"), pointer: at("pointer"), time: at("time"), force: at("force") };
    const preset = PRESETS[canvas.dataset.light] || PRESETS.home;
    gl.uniform3fv(at("colorA"), preset.a);
    gl.uniform3fv(at("colorB"), preset.b);
    gl.uniform3fv(at("colorC"), preset.c);
    gl.uniform1f(at("seed"), preset.seed);
    gl.uniform1f(at("tilt"), preset.tilt);
    gl.uniform1f(at("level"), preset.level);
    gl.uniform1f(at("scale"), preset.size);

    let quality = Math.min(window.devicePixelRatio || 1, window.innerWidth <= 768 ? 1 : 1.25);
    let clock = 20;
    let last = 0;
    let frame = 0;
    let slow = 0;
    const target = { x: 0.4, y: 0, force: 0 };
    const eased = { x: 0.4, y: 0, force: 0 };

    function resize() {
      const width = Math.round(canvas.clientWidth * quality);
      const height = Math.round(canvas.clientHeight * quality);
      if (!width || (canvas.width === width && canvas.height === height)) return;
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }

    function draw() {
      gl.uniform2f(uniforms.size, canvas.width, canvas.height);
      gl.uniform2f(uniforms.pointer, eased.x, eased.y);
      gl.uniform1f(uniforms.time, clock);
      gl.uniform1f(uniforms.force, eased.force);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function tick(now) {
      const delta = Math.min(now - last, 100);
      last = now;
      clock += delta / 1000;

      // A slow device gets fewer pixels, never fewer frames
      slow = delta > 24 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 20 && quality > 0.5) {
        quality *= 0.75;
        slow = 0;
        resize();
      }

      const ease = 1 - Math.exp(-delta / 260);
      for (const key in eased) eased[key] += (target[key] - eased[key]) * ease;
      draw();
      frame = requestAnimationFrame(tick);
    }

    function play() {
      if (frame || still.matches) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function pause() {
      cancelAnimationFrame(frame);
      frame = 0;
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

    new ResizeObserver(() => { resize(); draw(); }).observe(canvas);
    resize();
    draw();
    canvas.classList.add("is-lit");
    whileInView(canvas, play, pause);
    still.addEventListener("change", () => (still.matches ? pause() : play()));
    canvas.addEventListener("webglcontextlost", () => {
      pause();
      canvas.classList.remove("is-lit");
    });
  }

  document.querySelectorAll("canvas[data-light]").forEach(start);
})();
