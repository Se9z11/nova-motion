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

// === IN VIEW HELPER ===
// Runs onEnter near the viewport and onLeave off screen, so hidden loops cost nothing
function whileInView(element, onEnter, onLeave) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => (entry.isIntersecting ? onEnter() : onLeave()));
  }, { rootMargin: "200px" });
  observer.observe(element);
  return () => observer.disconnect();
}

// === LAZY VIDEO ===
if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.querySelectorAll("video[data-video]").forEach((video) => {
    whileInView(video, () => {
      if (!video.src) {
        const size = window.innerWidth <= 768 ? 640 : 1280;
        video.src = `/assets/videos/${video.dataset.video}-${size}.mp4`;
      }
      video.play().catch(() => {});
    }, () => video.pause());
  });
}

// === ANIMATIONS ===
// Without GSAP (blocked CDN, offline) the page stays fully readable
if (window.gsap && window.ScrollTrigger) {
  gsap.registerPlugin(ScrollTrigger);

  gsap.matchMedia().add({
    motion: "(prefers-reduced-motion: no-preference)",
    phone: "(max-width: 768px)"
  }, ({ conditions }) => {
    if (!conditions.motion) return;

    const cleanups = [];
    const phone = conditions.phone;

    // --- Blobs and petals: endless drift, paused off screen ---
    function drift(element, range, vars) {
      let tween;
      const move = () => {
        tween = gsap.to(element, {
          x: gsap.utils.random(-range, range),
          y: gsap.utils.random(-range, range),
          ease: "sine.inOut",
          onComplete: move,
          ...vars()
        });
      };
      move();
      cleanups.push(whileInView(element.parentElement, () => tween.resume(), () => tween.pause()));
      cleanups.push(() => tween.kill());
    }

    document.querySelectorAll(".blob").forEach((blob) => {
      drift(blob, phone ? 80 : 200, () => ({ duration: gsap.utils.random(3, 6) }));
    });

    document.querySelectorAll(".petal").forEach((petal) => {
      drift(petal, phone ? 80 : 200, () => ({
        duration: gsap.utils.random(3, 10),
        rotation: gsap.utils.random(-360, 0)
      }));
    });

    // --- Hero intro: children of [data-intro] arrive one by one ---
    const intro = document.querySelector("[data-intro]");
    if (intro) {
      gsap.from(intro.querySelectorAll("h1"), {
        y: 40, opacity: 0, duration: 1.2, delay: 0.3, ease: "power3.out"
      });
      gsap.from(intro.querySelectorAll("h1 ~ *"), {
        y: 20, opacity: 0, duration: 1.2, delay: 0.7, stagger: 0.2, ease: "power2.out"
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
    document.querySelectorAll("[data-reveal]").forEach((element) => {
      const fromRight = element.dataset.reveal === "right";
      gsap.from(element, {
        x: fromRight ? 50 : 0,
        y: fromRight ? 0 : 50,
        opacity: 0,
        duration: 1.2,
        ease: "power3.out",
        scrollTrigger: { trigger: element, start: "top 85%", once: true }
      });
    });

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

    // --- Shine: a light wave that travels across the words ---
    document.querySelectorAll(".shine").forEach((title) => {
      const original = title.textContent;
      title.innerHTML = original.trim().split(/\s+/).map((word) => `<span>${word}</span>`).join(" ");
      const wave = gsap.timeline({ repeat: -1, repeatDelay: 4 })
        .to(title.children, { opacity: 0.45, duration: 0.9, stagger: 0.18, ease: "sine.inOut" })
        .to(title.children, { opacity: 1, duration: 0.9, stagger: 0.18, ease: "sine.inOut" }, 0.7);
      cleanups.push(whileInView(title, () => wave.resume(), () => wave.pause()));
      cleanups.push(() => { wave.kill(); title.textContent = original; });
    });

    // --- Soft pulse ---
    document.querySelectorAll("[data-pulse]").forEach((element) => {
      const pulse = gsap.to(element, { opacity: 0.7, duration: 2, ease: "sine.inOut", repeat: -1, yoyo: true });
      cleanups.push(whileInView(element, () => pulse.resume(), () => pulse.pause()));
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

    // --- Particles ---
    document.querySelectorAll(".particle-field").forEach((field) => {
      const tweens = [];
      for (let i = 0; i < (phone ? 30 : 100); i++) {
        const particle = document.createElement("div");
        particle.className = "particle";
        particle.style.left = gsap.utils.random(0, 100) + "%";
        particle.style.top = gsap.utils.random(0, 100) + "%";
        field.appendChild(particle);
        tweens.push(gsap.to(particle, {
          x: gsap.utils.random(-40, 40),
          y: gsap.utils.random(-40, 40),
          opacity: gsap.utils.random(0, 0.5),
          duration: gsap.utils.random(2, 6),
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut"
        }));
      }
      cleanups.push(whileInView(field,
        () => tweens.forEach((tween) => tween.resume()),
        () => tweens.forEach((tween) => tween.pause())));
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
