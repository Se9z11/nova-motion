// Notes: the live figures inside the articles.
// Every figure is readable as plain HTML. This file only makes it move.
(() => {
  const note = document.querySelector(".note");
  if (!note || !window.gsap) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  note.classList.add("is-live");

  // Plays a figure once when it is properly on screen, never with less motion
  function playOnce(figure, play) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      if (!reduced.matches) play();
    }, { threshold: 0.45 });
    observer.observe(figure);
    return () => observer.disconnect();
  }

  // === DISCS ===
  // --at is the position of the disc, 0 to 1. The CSS turns it into a transform
  note.querySelectorAll(".js-play").forEach((button) => {
    const figure = button.closest("figure");
    const graph = figure.querySelector(".graph");
    const dots = graph ? [...graph.querySelectorAll(".dot")] : [];
    const lanes = [...figure.querySelectorAll(".lane")].map((lane) => ({
      lane,
      ghosts: [...lane.querySelectorAll("i")],
      seconds: lane.dataset.ms / 1000,
      ease: gsap.parseEase(lane.dataset.ease)
    }));
    let run;

    function play() {
      run?.kill();
      run = gsap.timeline({ delay: 0.35 });
      lanes.forEach(({ lane, ghosts, seconds, ease }, index) => {
        const clock = { t: 0 };
        const draw = () => {
          const at = ease(clock.t);
          lane.style.setProperty("--at", at);
          ghosts.forEach((ghost, i) => {
            ghost.classList.toggle("is-ahead", i * 0.05 > clock.t * seconds);
          });
          dots[index]?.style.setProperty("--t", clock.t);
          dots[index]?.style.setProperty("--v", at);
        };
        draw();
        run.to(clock, { t: 1, duration: seconds, ease: "none", onUpdate: draw }, 0);
      });
    }

    const cancel = playOnce(figure.querySelector(".stage"), play);
    button.addEventListener("click", () => {
      cancel();
      play();
    });
  });

  // === PANELS ===
  // The curves and lengths of this site's own page change
  const IN = { duration: 600, easing: "cubic-bezier(0.16, 1, 0.3, 1)" };
  const OUT = { duration: 280, easing: "cubic-bezier(0.5, 0, 0.75, 0)" };

  note.querySelectorAll(".js-panels").forEach((button) => {
    const stages = button.closest("figure").querySelectorAll("[data-curves]");
    let open = true;

    button.addEventListener("click", () => {
      open = !open;
      button.textContent = open ? "close both" : "open both";
      stages.forEach((stage) => {
        const panel = stage.firstElementChild;
        // Start from wherever the panel is now, so fast clicks never jump
        const from = getComputedStyle(panel).transform;
        const to = open ? "translateY(0)" : "translateY(120%)";
        const timing = open === (stage.dataset.curves === "ours") ? IN : OUT;
        panel.getAnimations().forEach((animation) => animation.cancel());
        panel.style.transform = to;
        panel.animate([{ transform: from === "none" ? "translateY(0)" : from }, { transform: to }], timing);
      });
    });
  });

  // === X-RAY ===
  note.querySelectorAll(".figure-xray").forEach((figure) => {
    const stage = figure.querySelector(".stage");
    const range = figure.querySelector("input");
    const button = figure.querySelector(".js-xray");
    let intro;

    const show = () => {
      stage.style.setProperty("--p", range.value / 100);
      range.setAttribute("aria-valuetext", `${Math.round(range.value)} percent drawn`);
    };

    function setXray(on, seconds) {
      button.setAttribute("aria-pressed", on);
      stage.classList.toggle("is-xray", on);
      gsap.to(stage, { "--zoom": on ? 1 : 0, duration: seconds, ease: "power4.inOut", overwrite: true });
    }

    setXray(false, 0);
    show();
    const cancel = playOnce(stage, () => {
      const clock = { value: 0 };
      intro = gsap.to(clock, {
        value: 72,
        duration: 2,
        ease: "power2.inOut",
        onUpdate: () => { range.value = clock.value; show(); }
      });
    });
    const takeOver = () => { cancel(); intro?.kill(); };

    range.addEventListener("pointerdown", takeOver);
    range.addEventListener("input", () => { takeOver(); show(); });
    button.addEventListener("click", () => {
      setXray(button.getAttribute("aria-pressed") !== "true", reduced.matches ? 0 : 1);
    });
  });

  // === ONE SLIDE AGAINST TWO ===
  note.querySelectorAll(".js-pair").forEach((button) => {
    const figure = button.closest("figure");
    const stages = figure.querySelectorAll(".stage");
    const play = () => gsap.fromTo(stages, { "--p": 0 }, { "--p": 1, duration: 2.2, delay: 0.2, ease: "power1.inOut", overwrite: true });
    const cancel = playOnce(figure.querySelector(".panels"), play);
    button.addEventListener("click", () => { cancel(); play(); });
  });

  // === SMALL PAGE, WITH AND WITHOUT MOTION ===
  note.querySelectorAll(".js-mini").forEach((button) => {
    const figure = button.closest("figure");
    const page = figure.querySelector(".mini-live");
    const find = gsap.utils.selector(page);
    let show;
    let onScreen = false;
    let wanted = !reduced.matches;

    // Three rounds, then the page rests in its finished state
    function setMovement(on) {
      button.setAttribute("aria-pressed", on);
      button.textContent = on ? "movement: on" : "movement: off";
      show?.revert();
      show = null;
      if (!on) return;
      show = gsap.timeline({ paused: !onScreen, repeat: 2, repeatDelay: 1.6, onComplete: () => setMovement(false) })
        .fromTo(find(".mini-light"), { xPercent: -7, scale: 1.25 }, { xPercent: 0, scale: 1, duration: 5.4, ease: "sine.inOut" }, 0)
        .from(find(".mini-title span"), { yPercent: 115, duration: 1.3, stagger: 0.12, ease: "expo.out" }, 0.3)
        .from(find(".mini-text, .mini-btn"), { y: 24, opacity: 0, duration: 1.2, stagger: 0.1, ease: "power3.out" }, 0.7)
        .from(find(".mini-pics > div"), { y: 60, opacity: 0, duration: 1.2, stagger: 0.2, ease: "power3.out" }, 1.1);
    }

    button.addEventListener("click", () => {
      wanted = !show;
      setMovement(wanted);
    });
    setMovement(wanted);
    reduced.addEventListener("change", () => {
      wanted = !reduced.matches;
      setMovement(wanted);
    });
    whileInView(page, () => {
      onScreen = true;
      if (show) show.resume();
      else if (wanted) setMovement(true);
    }, () => {
      onScreen = false;
      show?.pause();
    });
  });
})();
