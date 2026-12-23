// Console: a playable step sequencer.
// The audio clock leads. Notes are booked a moment ahead, and the lights wait
// in a queue until the same clock reaches them.
(() => {
  const STEPS = 8;
  const LOOKAHEAD = 0.1; // seconds of notes booked in advance
  const TICK = 25; // ms between two looks at the clock
  const BELL_NOTES = [440, 523.25, 659.25, 783.99, 880, 783.99, 659.25, 587.33];
  const VOLUME = 0.3;

  const panel = document.querySelector(".panel");
  const tracks = [...document.querySelectorAll(".track")].map((track) => ({
    name: track.dataset.track,
    pads: [...track.querySelectorAll(".pad")]
  }));
  const playButton = document.querySelector("[data-play]");
  const soundSwitch = document.querySelector("[data-sound]");
  const tempoInput = document.querySelector("#tempo");
  const tempoOutput = document.querySelector("[data-tempo]");
  const playhead = document.querySelector(".playhead");
  const status = document.querySelector("[data-status]");
  const lights = [document.querySelector(".light-cyan"), document.querySelector(".light-violet")];

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const canMove = () => Boolean(window.gsap) && !reduced.matches;

  let context;
  let noise;
  let run = null; // everything that belongs to the current play, or null when stopped
  let soundOn = true;
  let tone = 70;
  let space = 30;

  const stepLength = () => 60 / tempoInput.value / 2;
  const toneHz = () => 300 * 2 ** ((tone / 100) * 5.45);
  const isOn = (pad) => pad.getAttribute("aria-pressed") === "true";

  // === SOUND ===
  function makeNoise() {
    const buffer = context.createBuffer(1, context.sampleRate * 0.3, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // Each play gets its own chain, so stopping can silence notes that are already booked
  function makeChain() {
    const input = context.createGain();
    const filter = context.createBiquadFilter();
    const echo = context.createDelay(2);
    const send = context.createGain();
    const feedback = context.createGain();
    const output = context.createGain();

    filter.type = "lowpass";
    filter.frequency.value = toneHz();
    echo.delayTime.value = stepLength() * 1.5;
    send.gain.value = space / 170;
    feedback.gain.value = 0.35;
    output.gain.value = soundOn ? VOLUME : 0;

    input.connect(filter).connect(output).connect(context.destination);
    filter.connect(send).connect(echo).connect(output);
    echo.connect(feedback).connect(echo);
    return { input, filter, echo, send, output };
  }

  // A gain that starts at a level and fades to nothing
  function envelope(time, level, length) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + length);
    gain.connect(run.chain.input);
    return gain;
  }

  function sine(time, frequency, level, length, endFrequency) {
    const oscillator = context.createOscillator();
    oscillator.frequency.setValueAtTime(frequency, time);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, time + 0.12);
    oscillator.connect(envelope(time, level, length));
    oscillator.start(time);
    oscillator.stop(time + length);
  }

  function hiss(time, type, frequency, level, length) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    source.buffer = noise;
    filter.type = type;
    filter.frequency.value = frequency;
    source.connect(filter).connect(envelope(time, level, length));
    source.start(time);
    source.stop(time + length);
  }

  const voices = {
    kick: (time) => sine(time, 140, 0.9, 0.32, 46),
    clap: (time) => hiss(time, "bandpass", 1600, 0.8, 0.16),
    hat: (time) => hiss(time, "highpass", 7000, 0.3, 0.05),
    bell: (time, step) => {
      sine(time, BELL_NOTES[step], 0.28, 0.6);
      sine(time, BELL_NOTES[step] * 2.01, 0.08, 0.3);
    }
  };

  // === TRANSPORT ===
  function schedule() {
    // After a long stall skip ahead instead of playing every missed note at once
    if (run.nextTime < context.currentTime) run.nextTime = context.currentTime + 0.02;
    while (run.nextTime < context.currentTime + LOOKAHEAD) {
      const { nextTime: time, step } = run;
      tracks.forEach(({ name, pads }) => isOn(pads[step]) && voices[name](time, step));
      run.queue.push({ time, step });
      run.nextTime += stepLength();
      run.step = (step + 1) % STEPS;
    }
  }

  function drawFrame() {
    const heard = context.currentTime - (context.outputLatency || 0);
    while (run.queue.length && run.queue[0].time <= heard) showStep(run.queue.shift().step);
    run.frame = requestAnimationFrame(drawFrame);
  }

  async function play() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) {
      status.textContent = "This browser has no Web Audio, so the console can't play.";
      return;
    }
    const thisRun = { queue: [], step: 0 };
    run = thisRun;
    showPlaying(true, "Playing.");

    try {
      context = context || new Audio();
      noise = noise || makeNoise();
      await context.resume();
    } catch (error) {
      if (run === thisRun) stop("The browser didn't allow sound. Press play to try again.");
      return;
    }
    // Stop, or stop and play again, may have happened while the audio woke up
    if (run !== thisRun) {
      if (!run) context.suspend();
      return;
    }

    run.chain = makeChain();
    run.nextTime = context.currentTime + 0.05;
    schedule();
    run.timer = setInterval(schedule, TICK);
    drawFrame();
  }

  function stop(message = "Stopped.") {
    if (!run) return;
    const { timer, frame, chain } = run;
    run = null;
    clearInterval(timer);
    cancelAnimationFrame(frame);
    if (chain) {
      const { gain } = chain.output;
      gain.cancelScheduledValues(context.currentTime);
      gain.setValueAtTime(gain.value, context.currentTime);
      gain.linearRampToValueAtTime(0, context.currentTime + 0.05);
      setTimeout(() => {
        chain.output.disconnect();
        if (!run) context.suspend();
      }, 120);
    }
    showPlaying(false, message);
  }

  // === LIGHTS ===
  function showPlaying(playing, message) {
    playButton.textContent = playing ? "stop" : "play";
    playButton.classList.toggle("is-playing", playing);
    status.textContent = message;
    if (!playing) {
      if (window.gsap) gsap.killTweensOf(playhead);
      playhead.style.opacity = 0;
      clearHits();
    }
  }

  function showStep(step) {
    playhead.style.opacity = 1;
    if (canMove() && step > 0) {
      gsap.to(playhead, { xPercent: step * 100, duration: 0.09, ease: "power2.out", overwrite: true });
    } else if (window.gsap) {
      gsap.killTweensOf(playhead);
      gsap.set(playhead, { xPercent: step * 100 });
    } else {
      playhead.style.transform = `translateX(${step * 100}%)`;
    }
    clearHits();
    tracks.forEach(({ pads }, row) => isOn(pads[step]) && hit(pads[step], row));
  }

  // Reduced motion: the ring is simply on for the length of the step
  function clearHits() {
    panel.querySelectorAll(".is-hit").forEach((pad) => pad.classList.remove("is-hit"));
  }

  function hit(pad, row) {
    if (!canMove()) {
      pad.classList.add("is-hit");
      return;
    }
    const [face, ring] = pad.children;
    const vars = { duration: 0.42, ease: "power3.out", overwrite: true };
    gsap.fromTo(face, { scale: 1.14 }, { scale: 1, ...vars });
    gsap.fromTo(ring, { scale: 1, opacity: 1 }, { scale: 1.45, opacity: 0, ...vars });
    if (row < 2) gsap.fromTo(lights[row], { scale: 1.12, opacity: 1 }, { scale: 1, opacity: 0.4, ...vars, duration: 0.6 });
  }

  // === CONTROLS ===
  playButton.addEventListener("click", () => (run ? stop() : play()));

  soundSwitch.addEventListener("click", () => {
    soundOn = !soundOn;
    soundSwitch.setAttribute("aria-checked", soundOn);
    if (run?.chain) run.chain.output.gain.setTargetAtTime(soundOn ? VOLUME : 0, context.currentTime, 0.015);
  });

  tempoInput.addEventListener("input", () => {
    tempoOutput.textContent = `${tempoInput.value} bpm`;
    tempoInput.setAttribute("aria-valuetext", `${tempoInput.value} beats per minute`);
    if (run?.chain) run.chain.echo.delayTime.setTargetAtTime(stepLength() * 1.5, context.currentTime, 0.05);
  });

  // Click and not pointerdown, so a scroll that starts on the grid changes nothing
  function toggle(pad, on = !isOn(pad)) {
    pad.setAttribute("aria-pressed", on);
  }

  // One tab stop for the whole grid, arrow keys inside it
  const allPads = tracks.flatMap(({ pads }) => pads);
  function makeCurrent(pad) {
    allPads.forEach((other) => { other.tabIndex = other === pad ? 0 : -1; });
  }

  allPads.forEach((pad, index) => {
    pad.addEventListener("click", () => {
      toggle(pad);
      makeCurrent(pad);
    });
    pad.addEventListener("keydown", (event) => {
      const row = Math.floor(index / STEPS);
      const column = index % STEPS;
      const target = {
        ArrowLeft: [row, Math.max(0, column - 1)],
        ArrowRight: [row, Math.min(STEPS - 1, column + 1)],
        ArrowUp: [Math.max(0, row - 1), column],
        ArrowDown: [Math.min(tracks.length - 1, row + 1), column],
        Home: [row, 0],
        End: [row, STEPS - 1]
      }[event.key];
      if (!target) return;
      event.preventDefault();
      const next = tracks[target[0]].pads[target[1]];
      makeCurrent(next);
      next.focus();
    });
  });

  document.querySelector("[data-clear]").addEventListener("click", () => {
    allPads.forEach((pad) => toggle(pad, false));
  });

  // Random, but it always starts on a kick and never gets crowded
  document.querySelector("[data-shuffle]").addEventListener("click", () => {
    const chance = { kick: 0.3, clap: 0.2, hat: 0.55, bell: 0.35 };
    tracks.forEach(({ name, pads }) => pads.forEach((pad, step) => {
      toggle(pad, (name === "kick" && step === 0) || Math.random() < chance[name]);
    }));
  });

  // === KNOBS ===
  function setupKnob(knob, start, describe, onChange) {
    const hand = knob.querySelector(".knob-hand");
    const label = knob.parentElement.querySelector("[data-knob-value]");
    let value = start;
    let drag = null;

    function set(next) {
      value = Math.min(100, Math.max(0, next));
      onChange(value);
      hand.style.transform = `rotate(${-135 + value * 2.7}deg)`;
      knob.setAttribute("aria-valuenow", Math.round(value));
      knob.setAttribute("aria-valuetext", describe());
      label.textContent = describe();
    }

    knob.addEventListener("pointerdown", (event) => {
      if (event.button || drag) return;
      knob.setPointerCapture(event.pointerId);
      knob.classList.add("is-dragging");
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });

    // Up or right turns it up, 180px is the whole range
    knob.addEventListener("pointermove", (event) => {
      if (event.pointerId !== drag?.id) return;
      set(value + ((event.clientX - drag.x - (event.clientY - drag.y)) / 180) * 100);
      drag.x = event.clientX;
      drag.y = event.clientY;
    });

    const release = (event) => {
      if (event.pointerId !== drag?.id) return;
      drag = null;
      knob.classList.remove("is-dragging");
    };
    knob.addEventListener("pointerup", release);
    knob.addEventListener("pointercancel", release);
    knob.addEventListener("lostpointercapture", release);
    knob.addEventListener("dblclick", () => set(start));

    knob.addEventListener("keydown", (event) => {
      const next = {
        ArrowUp: value + 5,
        ArrowRight: value + 5,
        ArrowDown: value - 5,
        ArrowLeft: value - 5,
        PageUp: value + 20,
        PageDown: value - 20,
        Home: 0,
        End: 100
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      set(next);
    });

    set(start);
  }

  setupKnob(document.querySelector("#tone"), tone, () => {
    const hz = toneHz();
    return hz < 1000 ? `${Math.round(hz / 10) * 10} Hz` : `${(hz / 1000).toFixed(1)} kHz`;
  }, (value) => {
    tone = value;
    if (run?.chain) run.chain.filter.frequency.setTargetAtTime(toneHz(), context.currentTime, 0.02);
  });

  setupKnob(document.querySelector("#space"), space, () => `${Math.round(space)}%`, (value) => {
    space = value;
    if (run?.chain) run.chain.send.gain.setTargetAtTime(space / 170, context.currentTime, 0.02);
  });

  // === LEAVING ===
  // Never keeps playing unseen, and never starts again by itself
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop("Stopped while the tab was hidden. Press play to go on.");
  });
  window.addEventListener("pagehide", () => stop());
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) stop("Stopped while the console was off screen. Press play to go on.");
  }).observe(panel);
})();
