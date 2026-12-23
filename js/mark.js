// Nova Motion: the logo as a small 3D object, plain WebGL, no library.
// Usage: <canvas class="mark-3d" data-mark></canvas>
// It draws only while the scroll or the pointer moves it. At rest it costs nothing.
(() => {
  // Taken from logo.svg, measured in sizes of the white core.
  // Every wave is a crescent: thick in the middle, sharp at both tips
  const WAVES = [
    { radius: 0.954, offset: 1.694, thick: 0.43 },
    { radius: 0.763, offset: 1.36, thick: 0.343 },
    { radius: 0.623, offset: 1.023, thick: 0.28 }
  ];
  const RINGS = 40;
  const SLICES = 72;

  const VERTEX = `
    attribute vec2 grid;
    uniform float side, offset, radius, thick, aspect;
    uniform vec2 turn;
    varying vec3 normal, place;
    vec3 rotate(vec3 v){
      float c = cos(turn.y), s = sin(turn.y);
      v = vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x);
      c = cos(turn.x); s = sin(turn.x);
      return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
    }
    void main(){
      float b = grid.y * 6.2831853;
      vec3 n, p;
      if (thick > 0.) {
        float a = (grid.x - .5) * 3.4;
        float body = thick * .5 * max(cos(a * .92), .0);
        vec3 away = vec3(cos(a) * side, sin(a), 0.);
        n = away * cos(b) + vec3(0., 0., sin(b));
        p = away * (radius - body) + n * body + vec3(offset * side, 0., 0.);
      } else {
        float a = grid.x * 3.1415927;
        n = vec3(sin(a) * cos(b), cos(a), sin(a) * sin(b));
        p = n * radius;
      }
      place = rotate(p);
      normal = rotate(n);
      float depth = 9. - place.z;
      gl_Position = vec4(place.x * 3., place.y * 3. * aspect, -place.z * .1 * depth, depth);
    }`;

  // White, lit by the three site colors: magenta left, cyan right, violet below
  const FRAGMENT = `
    precision mediump float;
    varying vec3 normal, place;
    uniform float core;
    void main(){
      vec3 n = normalize(normal);
      vec3 eye = normalize(vec3(0., 0., 9.) - place);
      vec3 r = reflect(-eye, n);
      float rim = pow(1. - max(dot(n, eye), 0.), 2.2);
      float tint = mix(1., .6, core);
      vec3 color = vec3(.05, .045, .07);
      color += vec3(.95, .03, .64) * (smoothstep(.35, 1., -r.x) * .9 * tint + rim * max(-n.x, 0.));
      color += vec3(0., 1., 1.) * (smoothstep(.35, 1., r.x) * .7 * tint + rim * max(n.x, 0.));
      color += vec3(.48, .18, .97) * (smoothstep(.1, 1., -r.y) * .9 + rim * .5);
      float soft = max(dot(n, normalize(vec3(-.25, .75, .65))), 0.);
      color += vec3(1.) * (soft * mix(.5, .95, core) + smoothstep(.86, .97, r.y * .8 + r.z * .5) * .7);
      gl_FragColor = vec4(1. - exp(-color * 1.5), 1.);
    }`;

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");

  document.querySelectorAll("canvas[data-mark]").forEach((canvas) => {
    const gl = canvas.getContext("webgl", { antialias: true, powerPreference: "low-power" });
    let at, frame = 0, last = 0, visible = false;
    // The resting pose, also the one still picture for reduced motion
    const pose = { open: 1, x: 0.18, y: -0.5 };
    const target = { ...pose };
    const lean = { x: 0, y: 0 };

    function build() {
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
      gl.useProgram(program);

      // One grid of points. The shader bends it into the ball and into every wave
      const points = [];
      for (let i = 0; i < RINGS; i++) {
        for (let j = 0; j < SLICES; j++) {
          const [a, b, c, d] = [i / RINGS, (i + 1) / RINGS, j / SLICES, (j + 1) / SLICES];
          points.push(a, c, b, c, a, d, a, d, b, c, b, d);
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
      const grid = gl.getAttribLocation(program, "grid");
      gl.enableVertexAttribArray(grid);
      gl.vertexAttribPointer(grid, 2, gl.FLOAT, false, 0, 0);
      gl.enable(gl.DEPTH_TEST);

      at = {};
      for (const name of ["side", "offset", "radius", "thick", "aspect", "turn", "core"]) {
        at[name] = gl.getUniformLocation(program, name);
      }
      return true;
    }

    function part(side, radius, offset, thick) {
      gl.uniform1f(at.side, side);
      gl.uniform1f(at.radius, radius);
      gl.uniform1f(at.offset, offset);
      gl.uniform1f(at.thick, thick);
      gl.uniform1f(at.core, thick ? 0 : 1);
      gl.drawArrays(gl.TRIANGLES, 0, RINGS * SLICES * 6);
    }

    function draw() {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(at.turn, pose.x, pose.y);
      part(1, 1, 0, 0);
      WAVES.forEach(({ radius, offset, thick }, i) => {
        // The outer wave leaves the core first, the others follow
        const open = Math.min(1, Math.max(0, pose.open * 1.5 - i * 0.25));
        if (!open) return;
        part(-1, radius, offset * open, thick);
        part(1, radius, offset * open, thick);
      });
    }

    function resize() {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(canvas.clientWidth * scale);
      canvas.height = Math.round(canvas.clientHeight * scale);
      if (!canvas.width || !canvas.height) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(at.aspect, canvas.width / canvas.height);
      draw();
    }

    function aim() {
      // 0 when the object enters at the bottom, 1 when it leaves at the top
      const box = canvas.getBoundingClientRect();
      const way = Math.min(1, Math.max(0, 1 - (box.top + box.height / 2) / window.innerHeight));
      target.open = Math.min(1, Math.max(0, (way - 0.12) / 0.38));
      target.y = -1.5 + way * 2.3 + lean.x;
      target.x = 0.5 - way * 0.6 + lean.y;
    }

    function tick(now) {
      const ease = 1 - Math.exp(-Math.min(now - last, 100) / 160);
      last = now;
      let left = 0;
      for (const key in pose) {
        const step = target[key] - pose[key];
        pose[key] += step * ease;
        left = Math.max(left, Math.abs(step));
      }
      draw();
      frame = left > 0.001 ? requestAnimationFrame(tick) : 0;
    }

    function wake() {
      if (!visible || still.matches || gl.isContextLost()) return;
      aim();
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }

    if (!gl || !build()) {
      canvas.classList.add("is-picture");
      return;
    }

    new ResizeObserver(resize).observe(canvas);
    window.addEventListener("scroll", wake, { passive: true });
    canvas.closest("section").addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      lean.x = (event.clientX / window.innerWidth - 0.5) * 0.7;
      lean.y = (event.clientY / window.innerHeight - 0.5) * 0.4;
      wake();
    }, { passive: true });
    whileInView(canvas, () => { visible = true; wake(); }, () => {
      visible = false;
      cancelAnimationFrame(frame);
      frame = 0;
    });
    canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => { if (build()) { resize(); wake(); } });
  });
})();
