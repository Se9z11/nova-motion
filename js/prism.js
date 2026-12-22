// Prism demo: the scroll moves one beam of light through the stage.
// CSS holds the stage (sticky) and already shows the finished frame,
// so this file only plays the way there. Transform and opacity only.
(() => {
  const track = document.querySelector(".demo-track");
  if (!track || !window.gsap || !window.ScrollTrigger) return;

  const stage = track.querySelector(".stage");
  const all = (selector) => stage.querySelectorAll(selector);

  // Short screens (a phone on its side) keep the finished frame
  gsap.matchMedia().add("(prefers-reduced-motion: no-preference) and (min-height: 480px)", () => {
    track.classList.add("is-live");

    const [captionBeam, captionColors] = all(".stage-caption");
    const origin = { svgOrigin: "0 0" };

    // The timeline is 100 long, so every number is a percent of the scroll
    const timeline = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: track,
        start: () => "top " + parseFloat(getComputedStyle(stage).top),
        end: () => "+=" + (track.offsetHeight - stage.offsetHeight),
        scrub: 0.6,
        invalidateOnRefresh: true
      }
    });

    timeline
      .fromTo(all(".stage-progress"), { scaleX: 0 }, { scaleX: 1, duration: 100 }, 0)

      // The white beam reaches the glass and the glass answers
      .fromTo(all(".beam"), { scaleX: 0.66, ...origin }, { scaleX: 1, duration: 18 }, 0)
      .fromTo(all(".spark"), { x: -420 * 0.34 }, { x: 0, duration: 18 }, 0)
      .fromTo(all(".prism-light"), { opacity: 0 }, { opacity: 1, duration: 10 }, 17)
      .fromTo(all(".inner"), { scale: 0, ...origin }, { scale: 1, duration: 7 }, 18)
      .to(captionBeam, { opacity: 0, y: -24, duration: 5 }, 18)

      // Second caption and the room light, while the rays travel
      .fromTo(captionColors, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 6, ease: "power2.out" }, 25)
      .fromTo(all(".stage-light"), { opacity: 0 }, { opacity: 1, duration: 30 }, 32)
      .to(captionColors, { opacity: 0, y: -24, duration: 5 }, 56)

      // The lamp turns white, then the words arrive
      .fromTo(all(".core"), { opacity: 0 }, { opacity: 1, duration: 8 }, 60)
      .fromTo(all(".stage-final p"), { opacity: 0, y: 20 },
        { opacity: 1, y: 0, duration: 10, ease: "power2.out" }, 78);

    // The four rays leave in order, and each one lights its part of the lamp
    all(".ray").forEach((ray, i) => {
      const start = 25 + i * 4;
      timeline
        .fromTo(ray, { scale: 0, ...origin }, { scale: 1, duration: 20, ease: "power2.out" }, start)
        .fromTo(all(".segment")[i], { opacity: 0 }, { opacity: 1, duration: 8 }, start + 14)
        .fromTo(all(".halo")[i], { opacity: 0 }, { opacity: 1, duration: 12 }, start + 14);
    });

    // The headline rises line by line
    all(".stage-final h3 span").forEach((line, i) => {
      timeline.fromTo(line, { opacity: 0, y: 40 },
        { opacity: 1, y: 0, duration: 12, ease: "power3.out" }, 64 + i * 3);
    });

    return () => track.classList.remove("is-live");
  });
})();
