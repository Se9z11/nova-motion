// Nova Motion: shared behaviour for every page.
// Everything animates transform and opacity only.

// === MOBILE MENU ===
const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");

function setMenu(open) {
  menuToggle.setAttribute("aria-expanded", open);
  menuToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  navLinks.classList.toggle("is-open", open);
  document.body.classList.toggle("menu-open", open);
}

menuToggle.addEventListener("click", () => {
  setMenu(menuToggle.getAttribute("aria-expanded") !== "true");
});

navLinks.addEventListener("click", (event) => {
  if (event.target.closest("a")) setMenu(false);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && navLinks.classList.contains("is-open")) {
    setMenu(false);
    menuToggle.focus();
  }
});

window.matchMedia("(min-width: 769px)").addEventListener("change", () => setMenu(false));

// === NAVBAR ===
// Solid once the page moves, out of the way while reading down
const navbar = document.querySelector(".navbar");
let lastScroll = window.scrollY;

function updateNavbar() {
  const now = Math.max(0, window.scrollY);
  navbar.classList.toggle("is-solid", now > 24);
  if (Math.abs(now - lastScroll) < 6) return;
  const menuOpen = navLinks.classList.contains("is-open");
  navbar.classList.toggle("is-away", now > lastScroll && now > 400 && !menuOpen);
  lastScroll = now;
}

window.addEventListener("scroll", updateNavbar, { passive: true });
updateNavbar();

// === FAST NEXT PAGE ===
// Chrome fetches a page when its link is hovered. Other browsers ignore this
if (HTMLScriptElement.supports?.("speculationrules")) {
  const rules = document.createElement("script");
  rules.type = "speculationrules";
  rules.textContent = JSON.stringify({ prefetch: [{ where: { href_matches: "/*" }, eagerness: "moderate" }] });
  document.head.append(rules);
}

// === IN VIEW HELPER ===
// Runs onEnter on screen and onLeave off screen, so hidden loops cost nothing
function whileInView(element, onEnter, onLeave) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => (entry.isIntersecting ? onEnter() : onLeave()));
  });
  observer.observe(element);
  return () => observer.disconnect();
}

// === VIDEO ===
// Only one video plays at a time: the one that fills most of the screen.
// A file is requested the first time its video wins
const videos = new Map();

function updateVideos() {
  let best = null;
  videos.forEach((area, video) => {
    if (area > 0 && !("covered" in video.dataset) && (!best || area > videos.get(best))) best = video;
  });
  videos.forEach((area, video) => {
    if (video !== best) return video.pause();
    if (!video.src) {
      const size = window.innerWidth <= 768 ? 640 : 1280;
      video.src = `/assets/videos/${video.dataset.video}-${size}.mp4`;
    }
    if (video.paused) video.play().catch(() => {});
  });
}

if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && !navigator.connection?.saveData) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const { width, height } = entry.intersectionRect;
      videos.set(entry.target, entry.intersectionRatio >= 0.2 ? width * height : 0);
    });
    updateVideos();
  }, { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] });
  document.querySelectorAll("video[data-video]").forEach((video) => observer.observe(video));
}

// === ANIMATIONS ===
// Lines can only be measured with the real font, so wait for it, but never long
const fontsReady = Promise.race([
  Promise.all([300, 600].map((weight) => document.fonts.load(`${weight} 1em "Space Grotesk"`)))
    .then(() => document.fonts.ready)
    .catch(() => {}),
  new Promise((resolve) => setTimeout(resolve, 1000))
]);

function startAnimations() {
  gsap.registerPlugin(ScrollTrigger, SplitText);

  gsap.matchMedia().add({
    motion: "(prefers-reduced-motion: no-preference)",
    phone: "(max-width: 768px)",
    mouse: "(hover: hover) and (pointer: fine)"
  }, ({ conditions }) => {
    if (!conditions.motion) return;

    const cleanups = [];
    const phone = conditions.phone;

    // --- Background light: moved by the scroll only, so it rests when you do ---
    function floatWithScroll(element, travel, turn) {
      gsap.fromTo(element, { y: travel, rotation: `-=${turn}` }, {
        y: -travel,
        rotation: `+=${turn * 2}`,
        ease: "none",
        scrollTrigger: { trigger: element.parentElement, start: "top bottom", end: "bottom top", scrub: 1 }
      });
    }

    document.querySelectorAll(".petal").forEach((petal, i) => {
      floatWithScroll(petal, (phone ? 50 : 110) * (1 + (i % 3) * 0.5), 60);
    });

    document.querySelectorAll(".blob").forEach((blob) => {
      gsap.from(blob, { x: gsap.utils.random(-160, 160), y: 120, duration: 5, ease: "power2.out" });
    });

    // --- Titles: every line rises out of its own mask, once ---
    function splitTitle(title, vars) {
      const split = SplitText.create(title, {
        type: "lines",
        mask: "lines",
        linesClass: "split-line",
        autoSplit: true,
        onSplit: (self) => gsap.from(self.lines, {
          yPercent: 115,
          rotation: 4,
          transformOrigin: "0% 100%",
          duration: 1.3,
          stagger: 0.12,
          ease: "expo.out",
          ...vars
        })
      });
      cleanups.push(() => split.revert());
    }

    const intro = document.querySelector("[data-intro]");
    document.querySelectorAll("[data-split]").forEach((title) => {
      const first = intro && intro.contains(title);
      splitTitle(title, first
        ? { delay: 0.15 }
        : { scrollTrigger: { trigger: title, start: "top 88%", once: true } });
    });

    // --- First screen: the rest of [data-intro] follows the title ---
    if (intro) {
      gsap.from(gsap.utils.toArray(intro.children).filter((child) => !child.matches("[data-split]")), {
        y: 28, opacity: 0, duration: 1.2, delay: 0.5, stagger: 0.1, ease: "power3.out"
      });
      gsap.to(intro, {
        y: -100,
        opacity: 0,
        ease: "none",
        scrollTrigger: {
          trigger: intro.parentElement,
          start: "top -30%",
          end: "bottom top",
          scrub: true
        }
      });
    }

    // --- Reveals: data-reveal, or data-reveal="right" ---
    // A block with a split title leaves the title alone and moves the rest
    document.querySelectorAll("[data-reveal]").forEach((element) => {
      const fromRight = element.dataset.reveal === "right";
      const parts = element.querySelector(":scope > [data-split]")
        ? gsap.utils.toArray(element.children).filter((child) => !child.matches("[data-split]"))
        : element;
      gsap.from(parts, {
        x: fromRight ? 50 : 0,
        y: fromRight ? 0 : 50,
        opacity: 0,
        duration: 1.2,
        stagger: 0.08,
        ease: "power3.out",
        scrollTrigger: { trigger: element, start: "top 85%", once: true }
      });
    });

    // --- Sentences that light up word by word with the scroll ---
    document.querySelectorAll("[data-words]").forEach((text) => {
      const split = SplitText.create(text, {
        type: "words",
        autoSplit: true,
        onSplit: (self) => gsap.fromTo(self.words, { opacity: 0.14 }, {
          opacity: 1,
          stagger: 0.1,
          ease: "none",
          scrollTrigger: { trigger: text, start: "top 78%", end: "bottom 48%", scrub: 0.4 }
        })
      });
      cleanups.push(() => split.revert());
    });

    // --- Footer name: letters stand up as the page ends ---
    document.querySelectorAll(".footer-mark").forEach((mark) => {
      const split = SplitText.create(mark, { type: "chars", mask: "chars", aria: "none" });
      gsap.from(split.chars, {
        yPercent: 110,
        stagger: 0.04,
        ease: "power2.out",
        scrollTrigger: { trigger: mark, start: "top 98%", end: "bottom 86%", scrub: 0.6 }
      });
      cleanups.push(() => split.revert());
    });

    // --- Mouse only: buttons lean toward the pointer, pictures get a label ---
    if (conditions.mouse) {
      const listeners = new AbortController();
      const { signal } = listeners;
      cleanups.push(() => listeners.abort());

      document.querySelectorAll(".btn").forEach((button) => {
        let box;
        button.addEventListener("pointerenter", () => {
          // Measured once and without the lean the button may still have
          const { left, top, width, height } = button.getBoundingClientRect();
          box = {
            x: left + width / 2 - Number(gsap.getProperty(button, "x")),
            y: top + height / 2 - Number(gsap.getProperty(button, "y"))
          };
        }, { signal });
        button.addEventListener("pointermove", (event) => {
          if (!box) return;
          gsap.to(button, {
            x: (event.clientX - box.x) * 0.18,
            y: (event.clientY - box.y) * 0.35,
            duration: 0.4,
            ease: "power3.out",
            overwrite: "auto"
          });
        }, { signal });
        button.addEventListener("pointerleave", () => {
          gsap.to(button, { x: 0, y: 0, duration: 0.9, ease: "elastic.out(1, 0.4)", overwrite: "auto" });
        }, { signal });
      });

      const targets = document.querySelectorAll("[data-cursor]");
      if (targets.length) {
        const cursor = document.createElement("div");
        cursor.className = "cursor";
        cursor.setAttribute("aria-hidden", "true");
        cursor.append(document.createElement("span"));
        document.body.append(cursor);
        const moveX = gsap.quickTo(cursor, "x", { duration: 0.35, ease: "power3" });
        const moveY = gsap.quickTo(cursor, "y", { duration: 0.35, ease: "power3" });
        window.addEventListener("pointermove", (event) => {
          const target = event.target.closest?.("[data-cursor]");
          if (target) cursor.firstChild.textContent = target.dataset.cursor;
          cursor.classList.toggle("is-on", Boolean(target));
          moveX(event.clientX);
          moveY(event.clientY);
        }, { signal, passive: true });
        document.documentElement.addEventListener("pointerleave", () => cursor.classList.remove("is-on"), { signal });
        cleanups.push(() => cursor.remove());
      }
    }

    // --- Staggered groups: direct children of data-stagger ---
    document.querySelectorAll("[data-stagger]").forEach((group) => {
      gsap.from(group.children, {
        y: 40,
        opacity: 0,
        duration: 1.2,
        stagger: 0.2,
        ease: "power2.out",
        scrollTrigger: { trigger: group, start: "top 85%", once: true }
      });
    });

    // --- Light lines: drawn with two opposite slides ---
    document.querySelectorAll(".line").forEach((line) => {
      const side = line.dataset.from === "right" ? 1 : -1;
      const scrollTrigger = {
        trigger: line.parentElement,
        start: "top 90%",
        end: "bottom 60%",
        scrub: true,
        invalidateOnRefresh: true
      };
      gsap.timeline({ scrollTrigger })
        .fromTo(line, { xPercent: 100 * side }, { xPercent: 0, ease: "none" }, 0)
        .fromTo(line.firstElementChild,
          { x: () => -side * line.offsetWidth },
          { x: 0, ease: "none" }, 0);
    });

    // --- Parallax: data-parallax is the travel in px, desktop only ---
    if (!phone) {
      document.querySelectorAll("[data-parallax]").forEach((element) => {
        const travel = Number(element.dataset.parallax);
        gsap.fromTo(element, { y: travel }, {
          y: -travel * 0.5,
          ease: "none",
          scrollTrigger: { trigger: element.parentElement, start: "top 90%", end: "bottom 10%", scrub: true }
        });
      });
    }

    // --- Particles: near ones travel further than far ones ---
    document.querySelectorAll(".particle-field").forEach((field) => {
      const particles = Array.from({ length: phone ? 16 : 36 }, () => {
        const particle = document.createElement("div");
        particle.className = "particle";
        particle.style.left = gsap.utils.random(0, 100) + "%";
        particle.style.top = gsap.utils.random(0, 120) + "%";
        particle.style.opacity = gsap.utils.random(0.2, 0.9);
        return particle;
      });
      field.append(...particles);
      gsap.to(particles, {
        y: () => gsap.utils.random(-260, -40),
        ease: "none",
        scrollTrigger: { trigger: field, start: "top bottom", end: "bottom top", scrub: 1 }
      });
      cleanups.push(() => field.replaceChildren());
    });

    return () => cleanups.forEach((cleanup) => cleanup());
  });

  // --- Recalculate positions once late content has its size ---
  let refreshTimer;
  const refresh = () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => ScrollTrigger.refresh(), 150);
  };
  document.querySelectorAll('img[loading="lazy"]').forEach((image) => {
    if (!image.complete) image.addEventListener("load", refresh, { once: true });
  });
  window.addEventListener("load", refresh);
  document.fonts?.ready.then(refresh);
}

// Without GSAP (blocked CDN, offline) the page stays fully readable
fontsReady.then(() => {
  // Class first: GSAP has to read the visible state, not the waiting one
  document.documentElement.classList.add("is-ready");
  if (window.gsap && window.ScrollTrigger && window.SplitText) startAnimations();
});
