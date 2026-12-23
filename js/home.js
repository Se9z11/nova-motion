// Home page: the pile of work panels and the three dots.
(() => {
  // === THREE DOTS ===
  // One second each. The curve is the only difference
  const feel = document.querySelector("[data-feel]");
  const button = document.querySelector("[data-feel-play]");
  const dots = feel.querySelectorAll(".lane-dot");
  const curves = ["none", "power3.inOut", "back.out(2.4)"];
  let right = false;

  function send() {
    right = !right;
    button.textContent = right ? "send them back" : "send them again";
    dots.forEach((dot, i) => {
      if (window.gsap) gsap.to(dot, { xPercent: right ? 100 : 0, duration: 1, ease: curves[i], overwrite: true });
      else dot.style.transform = right ? "translateX(100%)" : "none";
    });
  }

  button.addEventListener("click", send);
  if (!window.gsap || !window.ScrollTrigger) return;

  gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
    ScrollTrigger.create({
      trigger: feel,
      start: "top 60%",
      once: true,
      onEnter: () => { if (!right) send(); }
    });
  });

  // === WORK PANELS ===
  // Each panel steps back while the next one slides over it
  gsap.matchMedia().add("(prefers-reduced-motion: no-preference) and (min-width: 769px) and (min-height: 600px)", () => {
    const panels = gsap.utils.toArray(".panel");
    panels.slice(0, -1).forEach((panel, i) => {
      const scrollTrigger = { trigger: panels[i + 1], start: "top bottom", end: "top top", scrub: true };
      gsap.timeline({ scrollTrigger, defaults: { ease: "none" } })
        .to(panel.querySelector(".panel-inner"), { scale: 0.9 }, 0)
        .to(panel.querySelector(".panel-shade"), { opacity: 0.75 }, 0);

      // A covered video is still "in view" for the browser, so mark it by hand
      const video = panel.querySelector("video");
      const cover = (covered) => {
        if (covered) video.dataset.covered = "";
        else delete video.dataset.covered;
        updateVideos();
      };
      ScrollTrigger.create({
        trigger: panels[i + 1],
        start: "top 45%",
        onEnter: () => cover(true),
        onLeaveBack: () => cover(false)
      });
    });
  });
})();
