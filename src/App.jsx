import Lenis from "lenis";
import { useEffect, useMemo, useRef, useState } from "react";

const START_FRAME = 3;
const END_FRAME = 217;
const TOTAL_FRAMES = END_FRAME - START_FRAME + 1;
const SERVICE_FRAME_WINDOW = 10;
const FADE = 0.06;

// Services gets a larger share of scroll so the first items are not skipped.
// About still clears out early enough to preserve a short blank pause.
const ABOUT_END = 0.86;
const SERVICES_TINT_START = 0.89;
const SERVICES_START = 0.92;
const SERVICES_ENTRY_GAP = 0.6; // heavy lock-on: first service stays pinned through most of the services phase
const SERVICES_TEXT_REVEAL = 0.025; // reduce the fade so the first item appears more decisively
const SERVICES_PROGRESS_POWER = 1.9; // slower early progression so services advance more one-by-one

const sections = [
  { id: "hero", label: "hero", from: 0, to: 0.34 },
  { id: "about", label: "about us", from: 0.34, to: ABOUT_END },
  { id: "services", label: "services", from: SERVICES_START, to: 1 },
];

const services = [
  "Web Development",
  "AI Implementation",
  "Automation",
  "Mobile Apps",
  "Custom CRMs",
  "Chatbots",
];

const serviceTracks = [
  { number: "01", label: "Direction" },
  { number: "02", label: "Digitalise" },
  { number: "03", label: "Scale" },
];

const testimonials = [
  {
    quote: "DayBreak automated my companies systems so amazingly.",
    author: "Ari M., Founder",
  },
  {
    quote: "They integrated everything with almost zero friction.",
    author: "Selena R., Operations Lead",
  },
  {
    quote: "Minimal, elegant, and deeply practical execution.",
    author: "J. Carter, Product Director",
  },
  {
    quote: "Our workflow finally feels calm, connected, and fast.",
    author: "Noah P., CEO",
  },
];

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function easeInOutSine(value) {
  return -(Math.cos(Math.PI * value) - 1) / 2;
}

function panelOpacity(progress, from, to) {
  if (progress < from || progress > to) return 0;

  if (from > 0 && progress < from + FADE) {
    return (progress - from) / FADE;
  }

  if (to < 1 && progress > to - FADE) {
    return Math.max(0, (to - progress) / FADE);
  }

  return 1;
}

function subtitleOpacity(progress) {
  if (progress <= 0.06) return 1;
  if (progress >= 0.2) return 0;
  return 1 - (progress - 0.06) / 0.14;
}

function formatFrameSrc(index) {
  return `/images/ezgif-frame-${String(START_FRAME + index).padStart(3, "0")}.jpg`;
}

function getFrameIndex(progress, servicesFrom) {
  const servicesStartFrame = TOTAL_FRAMES - SERVICE_FRAME_WINDOW;

  if (progress < servicesFrom) {
    const preServicesProgress = clamp(progress / servicesFrom, 0, 1);
    return clamp(Math.round(preServicesProgress * servicesStartFrame), 0, TOTAL_FRAMES - 1);
  }

  const lateProgress = clamp((progress - servicesFrom) / (1 - servicesFrom), 0, 1);
  const easedLate = easeInOutSine(lateProgress);

  return clamp(
    Math.round(servicesStartFrame + easedLate * (TOTAL_FRAMES - 1 - servicesStartFrame)),
    0,
    TOTAL_FRAMES - 1,
  );
}

function getActiveSectionIndex(progress) {
  let active = 0;

  sections.forEach((section, index) => {
    if (progress >= section.from && progress <= section.to) {
      active = index;
    }
  });

  return active;
}

function paintCanvasFrame(canvas, ctx, img, dark) {
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const canvasRatio = cw / ch;

  let drawW;
  let drawH;
  let offsetX;
  let offsetY;

  if (imgRatio > canvasRatio) {
    drawH = ch;
    drawW = ch * imgRatio;
    offsetX = (cw - drawW) / 2;
    offsetY = 0;
  } else {
    drawW = cw;
    drawH = cw / imgRatio;
    offsetX = 0;
    offsetY = (ch - drawH) / 2;
  }

  ctx.clearRect(0, 0, cw, ch);
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

  const overlay = ctx.createLinearGradient(0, 0, 0, ch);
  overlay.addColorStop(0, `rgba(38, 20, 30, ${0.2 + dark * 0.26})`);
  overlay.addColorStop(1, `rgba(27, 12, 20, ${0.48 + dark * 0.46})`);
  ctx.fillStyle = overlay;
  ctx.fillRect(0, 0, cw, ch);
}

export default function App() {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  const [progress, setProgress] = useState(0);
  const [activeSection, setActiveSection] = useState(0);
  const [loadedCount, setLoadedCount] = useState(0);
  const [testimonialIndex, setTestimonialIndex] = useState(0);
  const [isTestimonialLeaving, setIsTestimonialLeaving] = useState(false);

  const framesRef = useRef([]);
  const currentFrameRef = useRef(0);
  const darkTintRef = useRef(0);
  const lenisRef = useRef(null);
  const targetProgressRef = useRef(0);
  const renderedProgressRef = useRef(0);

  const sectionStyles = useMemo(
    () =>
      sections.map((section) => ({
        opacity: panelOpacity(progress, section.from, section.to),
      })),
    [progress],
  );

  const servicesFrom = sections[2].from;
  const servicesTo = sections[2].to;
  const tintProgress = clamp(
    (progress - SERVICES_TINT_START) / (servicesTo - SERVICES_TINT_START),
    0,
    1,
  );
  // Raw 0→1 across the whole services phase
  const servicesProgress = clamp((progress - servicesFrom) / (servicesTo - servicesFrom), 0, 1);
  const servicesTextOpacity = clamp(servicesProgress / SERVICES_TEXT_REVEAL, 0, 1);
  // Delayed inner progress — starts only after SERVICES_ENTRY_GAP so
  // the first service (Web Development) has time to sit visible before scrolling
  const innerProgress = clamp(
    (servicesProgress - SERVICES_ENTRY_GAP) / (1 - SERVICES_ENTRY_GAP),
    0,
    1,
  );
  const easedServicesProgress = easeInOutSine(innerProgress ** SERVICES_PROGRESS_POWER);
  const activeServiceFloat = easedServicesProgress * (services.length - 1);

  // Stronger zoom during services
  const canvasScale = 1 + servicesProgress * 0.22;
  const canvasLift = servicesProgress * -2.8;

  const serviceLayerStyle = (index) => {
    const delta = index - activeServiceFloat;
    const abs = Math.abs(delta);
    const focus = clamp(1 - abs * 0.7, 0, 1);
    // Reduced spread so motion is gentler and cheaper
    const translateY = Math.round(delta * 48 - easedServicesProgress * 28);
    const baseOpacity = 0.24;
    const activeBoost = 0.74;
    const opacity = baseOpacity + focus * activeBoost;
    return {
      transform: `translate3d(0, ${translateY}px, 0)`,
      opacity: opacity * servicesTextOpacity,
    };
  };

  useEffect(() => {
    let mounted = true;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return undefined;

    const drawFrame = (index) => {
      const img = framesRef.current[index];
      if (!img || !img.complete) return;

      paintCanvasFrame(canvas, ctx, img, darkTintRef.current);
    };

    const resizeCanvas = () => {
      const ratio = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;

      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(height * ratio);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(ratio, ratio);
      drawFrame(currentFrameRef.current);
    };

    const images = Array.from({ length: TOTAL_FRAMES }, (_, index) => {
      const img = new Image();
      img.src = formatFrameSrc(index);
      img.onload = () => {
        if (!mounted) return;
        setLoadedCount((value) => {
          const next = value + 1;
          if (next === 1) {
            resizeCanvas();
            drawFrame(0);
          }
          return next;
        });
      };
      return img;
    });

    framesRef.current = images;

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    return () => {
      mounted = false;
      window.removeEventListener("resize", resizeCanvas);
    };
  }, []);

  useEffect(() => {
    const lenis = new Lenis({
      lerp: 0.12,
      smoothWheel: true,
      wheelMultiplier: 0.9,
      touchMultiplier: 1,
    });

    lenisRef.current = lenis;

    let lenisRafId = 0;
    let progressRafId = 0;

    const syncTargetProgress = () => {
      const container = containerRef.current;
      if (!container) return 0;

      const maxScroll = container.offsetHeight - window.innerHeight;
      const nextProgress = maxScroll <= 0 ? 0 : clamp(window.scrollY / maxScroll, 0, 1);
      targetProgressRef.current = nextProgress;

      return nextProgress;
    };

    const drawCurrentFrame = (frameIndex) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      const img = framesRef.current[frameIndex];

      if (!canvas || !ctx || !img || !img.complete) return;

      paintCanvasFrame(canvas, ctx, img, darkTintRef.current);
    };

    const updateVisualState = (nextProgress) => {
      setProgress((current) => (Math.abs(current - nextProgress) < 0.0005 ? current : nextProgress));

      const previousDarkTint = darkTintRef.current;
      const nextTintProgress = clamp(
        (nextProgress - SERVICES_TINT_START) / (servicesTo - SERVICES_TINT_START),
        0,
        1,
      );
      darkTintRef.current = nextTintProgress;

      const frameIndex = getFrameIndex(nextProgress, servicesFrom);
      const frameChanged = frameIndex !== currentFrameRef.current;
      const tintChanged = Math.abs(previousDarkTint - nextTintProgress) > 0.008;

      if (frameChanged || tintChanged) {
        currentFrameRef.current = frameIndex;
        drawCurrentFrame(frameIndex);
      }

      const active = getActiveSectionIndex(nextProgress);
      setActiveSection((current) => (current === active ? current : active));
    };

    const animateProgress = () => {
      progressRafId = 0;

      const target = targetProgressRef.current;
      const current = renderedProgressRef.current;
      const delta = target - current;
      const nextProgress = Math.abs(delta) < 0.0005 ? target : current + delta * 0.18;

      renderedProgressRef.current = nextProgress;
      updateVisualState(nextProgress);

      if (Math.abs(target - nextProgress) > 0.0005) {
        progressRafId = window.requestAnimationFrame(animateProgress);
      }
    };

    const requestProgressUpdate = () => {
      syncTargetProgress();

      if (progressRafId) return;
      progressRafId = window.requestAnimationFrame(animateProgress);
    };

    const handleResize = () => {
      const nextProgress = syncTargetProgress();
      renderedProgressRef.current = nextProgress;
      updateVisualState(nextProgress);
    };

    const handleLenisScroll = () => {
      requestProgressUpdate();
    };

    const runLenisFrame = (time) => {
      lenis.raf(time);
      lenisRafId = window.requestAnimationFrame(runLenisFrame);
    };

    const initialProgress = syncTargetProgress();
    renderedProgressRef.current = initialProgress;
    updateVisualState(initialProgress);

    lenis.on("scroll", handleLenisScroll);
    lenisRafId = window.requestAnimationFrame(runLenisFrame);
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", requestProgressUpdate, { passive: true });

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", requestProgressUpdate);
      lenis.off("scroll", handleLenisScroll);
      lenis.destroy();
      lenisRef.current = null;

      if (lenisRafId) window.cancelAnimationFrame(lenisRafId);
      if (progressRafId) window.cancelAnimationFrame(progressRafId);
    };
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setIsTestimonialLeaving(true);

      window.setTimeout(() => {
        setTestimonialIndex((current) => (current + 1) % testimonials.length);
        setIsTestimonialLeaving(false);
      }, 280);
    }, 3000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const loadedPct = Math.round((loadedCount / TOTAL_FRAMES) * 100);

  const scrollToSection = (idx) => {
    const container = containerRef.current;
    if (!container) return;

    const maxScroll = container.offsetHeight - window.innerHeight;
    const section = sections[idx];
    if (!section) return;

    const target = ((section.from + section.to) / 2) * maxScroll;
    const lenis = lenisRef.current;

    if (lenis) {
      lenis.scrollTo(target, { duration: 1.1 });
      return;
    }

    window.scrollTo({ top: target, behavior: "smooth" });
  };

  return (
    <div className="site" ref={containerRef}>
      <canvas
        id="hero-canvas"
        ref={canvasRef}
        aria-hidden="true"
        style={{ transform: `translateY(${canvasLift}px) scale(${canvasScale})` }}
      />

      <header className={`navbar ${progress > 0.04 ? "is-solid" : ""}`}>
        <a className="brand" href="#hero">
          DayBreak
        </a>
        <nav>
          {sections.map((item, idx) => (
            <button
              key={item.id}
              className={activeSection === idx ? "is-active" : ""}
              onClick={() => scrollToSection(idx)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <aside className="scroll-rail" aria-label="Scroll progress">
        {sections.map((item, idx) => (
          <button
            key={`rail-${item.id}`}
            type="button"
            className={`rail-item ${activeSection === idx ? "is-active" : ""}`}
            onClick={() => scrollToSection(idx)}
          >
            <span className="rail-dot" aria-hidden="true" />
            <span className="rail-index">{String(idx + 1).padStart(2, "0")}</span>
            <span className="rail-label">{item.label}</span>
          </button>
        ))}
      </aside>

      {loadedPct < 100 && (
        <div className="loader" role="status" aria-live="polite">
          <span>Loading {loadedPct}%</span>
          <div className="loader-track">
            <div className="loader-fill" style={{ width: `${loadedPct}%` }} />
          </div>
        </div>
      )}

      <div className="overlay-stage">
        <section
          id="hero"
          className="subtitle-shell"
          style={{ opacity: subtitleOpacity(progress) }}
          aria-hidden={subtitleOpacity(progress) < 0.05}
        >
          <p className="hero-trust-copy">Trusted by 40+ teams</p>
          <p>Crafting momentum from first light.</p>
        </section>

        <section
          className="hero-proof"
          style={{ opacity: subtitleOpacity(progress) }}
          aria-hidden={subtitleOpacity(progress) < 0.05}
        >
          <div
            className={`hero-testimonial ${isTestimonialLeaving ? "is-leaving" : ""}`}
            aria-label="Client testimonial"
          >
            <p>{testimonials[testimonialIndex].quote}</p>
            <span>{testimonials[testimonialIndex].author}</span>
          </div>
        </section>

        <section
          id="about"
          className="panel panel-about centered-about"
          style={sectionStyles[1]}
        >
          <h2>About Us</h2>
          <p>
            We craft work that defines the now and shapes what is next.
          </p>
          <p className="about-subtext">
            Driven by curiosity, not formula. We explore where creativity and technology collide across
            brand, film, immersive spaces, and whatever medium the work demands next.
          </p>
        </section>

        <section
          id="services"
          className="panel services-cinematic"
          style={sectionStyles[2]}
          aria-hidden={sectionStyles[2].opacity < 0.03}
        >
          <div className="services-atmosphere" style={{ opacity: 0.22 + tintProgress * 0.67 }} />
          <div className="services-grain" style={{ opacity: 0.05 * servicesTextOpacity }} />

          <div className="services-micro" style={{ opacity: servicesTextOpacity }}>
            <p className="services-micro-kicker">what we do</p>
            {serviceTracks.map((track) => (
              <div key={track.number} className="services-micro-row">
                <span>{track.number}</span>
                <span>{track.label}</span>
              </div>
            ))}
          </div>

          <div className="services-stack services-stack-front">
            {services.map((item, index) => (
              <p key={item} style={serviceLayerStyle(index)}>{item}</p>
            ))}
          </div>
        </section>

        {/* <div className="scroll-cue" style={{ opacity: progress < 0.12 ? 1 : 0 }}>
          Scroll
        </div> */}
      </div>
    </div>
  );
}
