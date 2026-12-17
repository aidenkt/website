function isiOS() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const themeColor = document.querySelector('meta[name="theme-color"]');
const paletteColors = {
  base: { theme: "#ffad63", root: "#fa65b4" },
  blue: { theme: "#08C6BE", root: "#08C6BE" },
  night: { theme: "#25134d", root: "#25134d" },
};


const loadingColors = {
  base: "#ffad63,#ffe282,#ff9381,#fa65b4",
  blue: "#08c6be,#57dd84,#348ae9",
  night: "#25134d,#6835a1,#291952",
};
let lastPaint;
function rememberPalette(colors) {
  const paint = JSON.stringify({search:location.search, colors});
  if (paint === lastPaint) return;
  lastPaint = paint;
  try { sessionStorage.setItem("aidenkt:first-paint", paint); } catch { /* Optional. */ }
}

function setBrowserColors({ theme, root }) {
  if (themeColor) {
    themeColor.content = theme;
  }

  document.documentElement.style.setProperty("--root-background-color", root);
}

// iOS 26+ Safari only composites real page pixels behind its translucent top
// and bottom chrome when the document rests at a non-zero scroll offset; at
// scrollY 0 it paints a flat sampled color instead. So the page carries a
// "runway" of extra WebGL canvas above and below, and rests scrolled down by
// the top runway amount. The root is overflow-y:hidden, so this scroll
// distance exists for Safari's compositor but is not user-scrollable, leaving
// the page a single screen with native overscroll intact.
const edgeRunway = isiOS() ? { top: 140, bottom: 140 } : null;

function setupEdgeRunway() {
  if (!edgeRunway) {
    return;
  }

  const root = document.documentElement;
  root.style.setProperty("--edge-runway-top", `${edgeRunway.top}px`);
  root.style.setProperty("--edge-runway-bottom", `${edgeRunway.bottom}px`);
  root.classList.add("edge-extend");

  const restoreRest = () => {
    if (window.scrollY >= 0 && window.scrollY !== edgeRunway.top) {
      window.scrollTo(0, edgeRunway.top);
    }
  };

  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }

  window.scrollTo(0, edgeRunway.top);
  window.addEventListener("load", restoreRest);
  window.addEventListener("pageshow", restoreRest);
  window.addEventListener("resize", restoreRest);
  window.addEventListener("scroll", restoreRest, { passive: true });
}

setupEdgeRunway();

function Background() {
  if (window.location.search == "?start") {
    var conf = {
      nx: 50,
      ny: 100,
      cscale: chroma
        .scale([
          "#1C3249",
          "#252452",
          "#15DD7D",
          "#08C6BE",
          "#0A864C",
          "#14452F",
        ])
        .mode("lch"),
      darken: -1.1,
      angle: Math.PI * 1.4,
      timeCoef: 0.035,
    };
  } else {
    var conf = {
      nx: 60,
      ny: 90,
      cscale: chroma
        .scale([
          "#B5121B",
          "#FF7D25",
          "#d0b64f",
          "#F76D53",
          "#E46BF4",
          "#FC2F99",
        ])
        .mode("lch"),
      darken: -1.1,
      angle: Math.PI * 1.4,
      timeCoef: 0.035,
    };
  }

  const saturationBoost = isiOS() ? 0.3 : 0;

  // "#f9442c",
  // "#fc9f58",
  // "#EBCF6B",
  // "#f9695e",
  // "#e46bf4",
  // "#fc2f99",

  let renderer, scene, camera;
  let width, height;
  let animationFrameId = null;
  let animationElapsed = 0;
  let lastAnimationTime = null;
  const pointerTarget = new THREE.Vector2();
  const pointerPosition = new THREE.Vector2();
  const parallaxStrength = 0.02;
  const { randFloat: rnd } = THREE.Math;

  const uTime = { value: 0 },
    uTimeCoef = { value: conf.timeCoef };
  // The ribbons are laid out in clip space, so a tall, narrow screen used to squeeze
  // them sideways and tilt them steeply. uFit keeps the angle they have on a wide screen.
  const referenceAspect = 1.6;
  const uFit = { value: new THREE.Vector2(1, 1) };
  const polylines = [];

  init();

  function init() {
    renderer = new THREE.WebGLRenderer({
      canvas: document.getElementById("canvas"),
      antialias: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    camera = new THREE.PerspectiveCamera();

    updateSize();
    window.addEventListener("resize", updateSize, false);
    window.addEventListener("pointermove", updatePointer, { passive: true });
    document.documentElement.addEventListener("pointerleave", resetPointer);

    initScene();
    document.addEventListener("visibilitychange", syncAnimationState);
    motionPreference.addEventListener("change", syncAnimationState);
    syncAnimationState();
  }

  function initScene() {
    scene = new THREE.Scene();
    const vertexShader = `
      uniform float uTime, uTimeCoef;
      uniform float uSize;
      uniform float uParallaxDepth;
      uniform mat2 uMat2;
      uniform vec2 uFit;
      uniform vec2 uParallax;
      uniform vec3 uRnd1;
      uniform vec3 uRnd2;
      uniform vec3 uRnd3;
      uniform vec3 uRnd4;
      uniform vec3 uRnd5;
      attribute vec3 next, prev; 
      attribute float side;
      varying vec2 vUv;

      vec2 dp(vec2 sv) {
        return (1.5 * sv * uMat2);
      }

      void main() {
        vUv = uv;

        vec2 pos = dp(position.xy);

        // Well... I know I should update geometry instead...
        // Computing normal here is not needed
        // vec2 sprev = dp(prev.xy);
        // vec2 snext = dp(next.xy);
        // vec2 tangent = normalize(snext - sprev);
        // vec2 normal = vec2(-tangent.y, tangent.x);
        // float dist = length(snext - sprev);
        // normal *= smoothstep(0.0, 0.02, dist);

        vec2 normal = dp(vec2(1, 0));
        normal *= uSize;

        float time = uTime * uTimeCoef;
        vec3 rnd1 = vec3(cos(time * uRnd1.x + uRnd3.x), cos(time * uRnd1.y + uRnd3.y), cos(time * uRnd1.z + uRnd3.z));
        vec3 rnd2 = vec3(cos(time * uRnd2.x + uRnd4.x), cos(time * uRnd2.y + uRnd4.y), cos(time * uRnd2.z + uRnd4.z));
        normal *= 1.0
          + uRnd5.x * (cos((position.y + rnd1.x) * 20.0 * rnd1.y) + 1.0)
          + uRnd5.y * (sin((position.y + rnd2.x) * 20.0 * rnd2.y) + 1.0)
          + uRnd5.z * (cos((position.y + rnd1.z) * 20.0 * rnd2.z) + 1.0);
        pos.xy -= normal * side;

        // Slightly overscan the scene so the independently moving ribbons
        // continue to cover the viewport at the edges.
        pos *= 1.08;
        pos *= uFit;
        pos += uParallax * uParallaxDepth;

        gl_Position = vec4(pos, 0.0, 1.0);
      }
    `;

    const fragmentShader = `
      uniform vec3 uColor1;
      uniform vec3 uColor2;
      varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(mix(uColor1, uColor2, vUv.x), 1.0);
      }
    `;

    const dx = 2 / conf.nx,
      dy = -2 / (conf.ny - 1);
    const ox = -1 + dx / 2,
      oy = 1;
    const mat2 = Float32Array.from([
      Math.cos(conf.angle),
      -Math.sin(conf.angle),
      Math.sin(conf.angle),
      Math.cos(conf.angle),
    ]);
    for (let i = 0; i < conf.nx; i++) {
      const points = [];
      for (let j = 0; j < conf.ny; j++) {
        const x = ox + i * dx,
          y = oy + j * dy;
        points.push(new THREE.Vector3(x, y, 0));
      }
      const polyline = new Polyline({ points });
      polylines.push(polyline);

      const material = new THREE.ShaderMaterial({
        uniforms: {
          uTime,
          uTimeCoef,
          uMat2: { value: mat2 },
          uFit,
          uParallax: { value: pointerPosition },
          uParallaxDepth: {
            value: 0.75 + (i / Math.max(conf.nx - 1, 1)) * 0.3,
          },
          uSize: { value: 1.5 / conf.nx },
          uRnd1: {
            value: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)),
          },
          uRnd2: {
            value: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)),
          },
          uRnd3: {
            value: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)),
          },
          uRnd4: {
            value: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)),
          },
          uRnd5: {
            value: new THREE.Vector3(
              rnd(0.2, 0.5),
              rnd(0.3, 0.6),
              rnd(0.4, 0.7),
            ),
          },
          uColor1: {
            value: new THREE.Color(
              conf.cscale(i / conf.nx).saturate(saturationBoost).hex(),
            ),
          },
          uColor2: {
            value: new THREE.Color(
              conf
                .cscale(i / conf.nx)
                .darken(conf.darken)
                .saturate(saturationBoost)
                .hex(),
            ),
          },
        },

        vertexShader,
        fragmentShader,
      });

      const mesh = new THREE.Mesh(polyline.geometry, material);
      scene.add(mesh);
    }
  }

  /*
  function initRandomScene() {
    conf.nx = Math.floor(rnd(20, 200));
    conf.cscale = randomCScale();
    conf.darken = rnd(0, 1) > 0.5 ? rnd(-4, -0.5) : rnd(0.5, 4);
    conf.angle = rnd(0, 2 * Math.PI);
    uTimeCoef.value = rnd(0.05, 0.2);
    disposeScene();
    initScene();
  }
*/
  function disposeScene() {
    for (let i = 0; i < scene.children.length; i++) {
      const mesh = scene.children[i];
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    scene.dispose();
  }

  function randomCScale() {
    const colors = [],
      n = 2 + Math.floor(rnd(0, 4));
    for (let i = 0; i < n; i++) {
      colors.push(chroma.random());
    }
    return chroma.scale(colors).mode("lch");
  }

  function animate(t) {
    animationFrameId = null;

    if (motionPreference.matches || document.hidden) {
      lastAnimationTime = null;
      renderScene();
      return;
    }

    if (lastAnimationTime === null) {
      lastAnimationTime = t;
    }

    animationElapsed += Math.min(t - lastAnimationTime, 100);
    lastAnimationTime = t;
    uTime.value = animationElapsed * 0.001;
    pointerPosition.lerp(pointerTarget, 0.055);
    renderScene();
    animationFrameId = requestAnimationFrame(animate);
  }

  function syncAnimationState() {
    if (motionPreference.matches || document.hidden) {
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }

      lastAnimationTime = null;
      pointerTarget.set(0, 0);
      pointerPosition.set(0, 0);
      renderScene();
      return;
    }

    if (animationFrameId === null) {
      animationFrameId = requestAnimationFrame(animate);
    }
  }

  function updateSize() {
    width = window.innerWidth;
    height = edgeRunway
      ? Math.max(window.innerHeight, document.body.scrollHeight)
      : window.innerHeight;
    renderer.setSize(width, height);

    const aspect = width / Math.max(height, 1);
    if (aspect < referenceAspect) {
      const narrow = Math.min((referenceAspect - aspect) / (referenceAspect - 0.5), 1);
      const scale = 1 - 0.28 * narrow;
      uFit.value.set((referenceAspect / aspect) * scale, scale);
    } else {
      uFit.value.set(1, 1);
    }

    if (scene && (motionPreference.matches || document.hidden)) {
      renderScene();
    }
  }

  function renderScene() {
    renderer.render(scene, camera);
    document.documentElement.classList.add("webgl-ready");
  }

  function updatePointer(event) {
    if (motionPreference.matches || event.pointerType === "touch") {
      return;
    }

    const normalizedX = (event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    const normalizedY = (event.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;

    pointerTarget.set(
      normalizedX * parallaxStrength,
      -normalizedY * parallaxStrength,
    );
  }

  function resetPointer() {
    pointerTarget.set(0, 0);
  }
}

// adapted from https://github.com/oframe/ogl/blob/master/src/extras/Polyline.js
const Polyline = (function () {
  const tmp = new THREE.Vector3();

  class Polyline {
    constructor(params) {
      const { points } = params;
      this.points = points;
      this.count = points.length;
      this.init();
      this.updateGeometry();
    }

    init() {
      this.geometry = new THREE.BufferGeometry();
      this.position = new Float32Array(this.count * 3 * 2);
      this.prev = new Float32Array(this.count * 3 * 2);
      this.next = new Float32Array(this.count * 3 * 2);
      const side = new Float32Array(this.count * 1 * 2);
      const uv = new Float32Array(this.count * 2 * 2);
      const index = new Uint16Array((this.count - 1) * 3 * 2);

      for (let i = 0; i < this.count; i++) {
        const i2 = i * 2;
        side.set([-1, 1], i2);
        const v = i / (this.count - 1);
        uv.set([0, v, 1, v], i * 4);

        if (i === this.count - 1) continue;
        index.set([i2 + 0, i2 + 1, i2 + 2], (i2 + 0) * 3);
        index.set([i2 + 2, i2 + 1, i2 + 3], (i2 + 1) * 3);
      }

      this.geometry.setAttribute(
        "position",
        new THREE.BufferAttribute(this.position, 3),
      );
      this.geometry.setAttribute(
        "prev",
        new THREE.BufferAttribute(this.prev, 3),
      );
      this.geometry.setAttribute(
        "next",
        new THREE.BufferAttribute(this.next, 3),
      );
      this.geometry.setAttribute("side", new THREE.BufferAttribute(side, 1));
      this.geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    }

    updateGeometry() {
      this.points.forEach((p, i) => {
        p.toArray(this.position, i * 3 * 2);
        p.toArray(this.position, i * 3 * 2 + 3);

        if (!i) {
          tmp
            .copy(p)
            .sub(this.points[i + 1])
            .add(p);
          tmp.toArray(this.prev, i * 3 * 2);
          tmp.toArray(this.prev, i * 3 * 2 + 3);
        } else {
          p.toArray(this.next, (i - 1) * 3 * 2);
          p.toArray(this.next, (i - 1) * 3 * 2 + 3);
        }

        if (i === this.points.length - 1) {
          tmp
            .copy(p)
            .sub(this.points[i - 1])
            .add(p);
          tmp.toArray(this.next, i * 3 * 2);
          tmp.toArray(this.next, i * 3 * 2 + 3);
        } else {
          p.toArray(this.prev, (i + 1) * 3 * 2);
          p.toArray(this.prev, (i + 1) * 3 * 2 + 3);
        }
      });

      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.prev.needsUpdate = true;
      this.geometry.attributes.next.needsUpdate = true;
    }
  }
  return Polyline;
})();

const pacific = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});
const clock = document.querySelector("footer time");
let clockTimer;

function syncClock() {
  clearTimeout(clockTimer);
  if (document.hidden) return;
  const now = new Date();
  clock.dateTime = now.toISOString();
  clock.textContent = pacific.format(now);

  // Anchor the solar calculation to noon in Berkeley, even after UTC midnight.
  const parts = Object.fromEntries(pacific.formatToParts(now).map(p => [p.type, p.value]));
  const hour = Number(parts.hour) % 12 + (parts.dayPeriod === "PM" ? 12 : 0);
  const noon = new Date(now.getTime() + ((12 - hour) * 60 - Number(parts.minute)) * 60000);
  const { sunrise, sunset } = SunCalc.getTimes(noon, 37.87, -122.27);
  const palette = hour >= 22 || now < sunrise ? "night"
    : now.getTime() >= sunset.getTime() + 3600000 ? "blue" : "base";
  if (document.body.dataset.palette !== palette) {
    document.body.dataset.palette = palette;
    setBrowserColors(paletteColors[palette]);
    rememberPalette(loadingColors[palette]);
  }
  const nextMinute = 60000 - now.getTime() % 60000;
  const boundaries = [sunrise - now, sunset - now + 3600000].filter(ms => ms > 0);
  clockTimer = setTimeout(syncClock, Math.min(nextMinute, ...boundaries) + 20);
}

if (location.search === "?start") {
  document.querySelector(".overlay-container").hidden = true;
  setBrowserColors({ theme: "#252452", root: "#14452F" });
} else {
  syncClock();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.body.classList.add("palette-ready");
    document.documentElement.classList.remove("preparing");
  }));
  document.addEventListener("visibilitychange", syncClock);
  window.addEventListener("pageshow", syncClock);
}

function enableCardTilt(card, flip) {
  let flick = null;

  // Measure the last part of the gesture so a flick can follow a held tilt.
  function trackFlick(event) {
    if (flick?.id !== event.pointerId) return;
    const samples = flick.samples;
    while (samples.length && event.timeStamp - samples[0].timeStamp > 150) samples.shift();
    samples.push({ x: event.clientX, y: event.clientY, timeStamp: event.timeStamp });
  }

  const maxTilt = 9;
  const dragDistance = 140;
  let activePointer = null;
  let start = { x: 0, y: 0 };
  let current = start;
  let animationFrame = null;
  let linkPress = null;

  // a link the browser can drag cancels the press as soon as it moves a few px, so these links aren't draggable
  card.querySelectorAll(".icon-container a").forEach((a) => { a.draggable = false; });

  function setTilt(pitch, yaw) {
    card.style.setProperty("--pitch", pitch);
    card.style.setProperty("--yaw", yaw);
  }
  motionPreference.addEventListener("change", () => setTilt(0, 0));

  function renderTilt() {
    const clamp = (value) => Math.max(-maxTilt, Math.min(maxTilt, value));
    const rotateX = clamp((-(current.y - start.y) / dragDistance) * maxTilt);
    const rotateY = clamp(((current.x - start.x) / dragDistance) * maxTilt);

    setTilt(rotateX, rotateY);
    animationFrame = null;
  }

  function finishDrag(event) {
    if (event.pointerId !== activePointer) {
      return;
    }

    if (animationFrame !== null) {
      cancelAnimationFrame(animationFrame);
      animationFrame = null;
    }

    activePointer = null;
    card.classList.remove("is-dragging");
    setTilt(0, 0);
  }

  card.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button > 1) return;

    if (event.button === 0 && !event.ctrlKey) {
      flick = { id: event.pointerId, samples: [] };
      trackFlick(event);
    }
    const link = event.target.closest("a, button");
    linkPress = null;
    if (link) {
      // a finger rolls a little more than a mouse does, so touch gets more room before the press stops counting
      linkPress = { link, id: event.pointerId, x: event.clientX, y: event.clientY, slop: event.pointerType === "mouse" ? 6 : 10, canceled: false };
      link.setPointerCapture(event.pointerId);
      return;
    }

    // Ctrl-click on a Mac opens the context menu, which swallows the release, so it never starts a tilt
    if (event.button !== 0 || event.ctrlKey) return;

    activePointer = event.pointerId;
    start = { x: event.clientX, y: event.clientY };
    current = start;
    card.classList.add("is-dragging");
    card.setPointerCapture(event.pointerId);
  });

  card.addEventListener("pointerleave", () => {
    if (activePointer !== null) return;
    setTilt(0, 0);
  });

  card.addEventListener("pointermove", (event) => {
    if (!motionPreference.matches && event.pointerType === "mouse" && !event.buttons) {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      setTilt((0.5 - y) * 9, (x - 0.5) * 12);
    }
    trackLinkMovement(event);
    trackFlick(event);
    if (event.pointerId !== activePointer) {
      return;
    }

    // the button was let go somewhere this card never heard about (another window, a menu)
    if (event.pointerType === "mouse" && (event.buttons & 1) === 0) {
      finishDrag(event);
      return;
    }

    current = { x: event.clientX, y: event.clientY };

    if (!motionPreference.matches && animationFrame === null) {
      animationFrame = requestAnimationFrame(renderTilt);
    }
  });

  function trackLinkMovement(event) {
    if (linkPress?.id === event.pointerId) {
      linkPress.canceled ||= Math.hypot(event.clientX - linkPress.x, event.clientY - linkPress.y) > linkPress.slop;
    }
  }

  card.addEventListener("pointerup", (event) => {
    trackLinkMovement(event);
    if (linkPress?.id === event.pointerId) {
      const releasedOver = document.elementFromPoint(event.clientX, event.clientY);
      linkPress.canceled ||= !linkPress.link.contains(releasedOver);
      // the browser sends no click at all after some releases (a touch drag, a context menu); don't keep the press around
      const press = linkPress;
      setTimeout(() => { if (linkPress === press) linkPress = null; }, 0);
    }
    finishDrag(event);
    if (flick?.id !== event.pointerId) return;
    trackFlick(event);
    const first = flick.samples[0];
    flick = null;
    const dx = event.clientX - first.x;
    const dy = event.clientY - first.y;
    const distance = Math.abs(dx);
    if (distance >= 24 && distance > Math.abs(dy) * 1.4 &&
        distance >= (event.timeStamp - first.timeStamp) * 0.42) {
      flip(Math.sign(dx));
    }
  });

  card.addEventListener("lostpointercapture", (event) => {
    if (flick?.id === event.pointerId) flick = null;
    if (event.pointerId === activePointer) finishDrag(event);
  });
  card.addEventListener("contextmenu", () => { linkPress = null; flick = null; });

  card.addEventListener("pointercancel", (event) => {
    if (flick?.id === event.pointerId) flick = null;
    if (linkPress?.id === event.pointerId) linkPress = null;
    finishDrag(event);
  });
  card.addEventListener("dragstart", (event) => event.preventDefault());

  function guardLinkActivation(event) {
    if (event.detail === 0 || event.button === 2 || !linkPress || !linkPress.link.contains(event.target)) return;
    if (linkPress.canceled) {
      event.preventDefault();
      event.stopPropagation();
    }
    linkPress = null;
  }

  card.addEventListener("click", guardLinkActivation, true);
  card.addEventListener("auxclick", guardLinkActivation, true);
}

function enableContact() {
  const card = document.querySelector(".content-container");
  if (!card) return;
  const name = card.querySelector("h1");
  const icons = card.querySelector(".icon-container");
  const bio = card.querySelector(".bio");
  const signature = name.querySelector("button");
  const email = card.querySelector("#email");
  const feedback = card.querySelector("#feedback");
  let timeout;

  email.addEventListener("click", async event => {
    // Deter basic HTML harvesters. The address is still recoverable by a browser.
    if (!event.isTrusted) return;
    const address = atob("Y29udGFjdEBhaWRlbmt0LmNvbQ==");
    if (navigator.clipboard && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      try {
        await navigator.clipboard.writeText(address);
        clearTimeout(timeout);
        feedback.textContent = "Email copied ✓";
        timeout = setTimeout(() => { feedback.textContent = ""; }, 1800);
        return;
      } catch {
        // A denied clipboard permission falls back to the mail app.
      }
    }
    location.href = "mailto:" + address;
  });

  let flipping = false;
  async function flip(direction = bio.hidden ? 1 : -1) {
    if (flipping) return;
    flipping = true;
    const motion = !motionPreference.matches;
    const flat = { rotate: "y 0deg", scale: 1 };
    const edge = side => ({ rotate: "y " + side * 90 + "deg", scale: 0.97 });
    // Start with momentum and match angular speed through the face swap.
    if (motion) {
      await card.animate([flat, edge(direction)], {
        duration: 105, easing: "cubic-bezier(.28,.21,.65,.56)"
      }).finished;
    }
    name.inert = icons.inert = bio.hidden;
    card.classList.toggle("show-bio", bio.hidden);
    bio.hidden = !bio.hidden;
    (bio.hidden ? signature : bio).focus({ preventScroll: true });
    if (motion) {
      await card.animate([edge(-direction), flat], {
        duration: 175, easing: "cubic-bezier(.2,.42,.42,1.08)"
      }).finished;
    }
    flipping = false;
  }
  enableCardTilt(card, flip);
  signature.addEventListener("click", () => flip());
  bio.addEventListener("click", () => flip());
  card.addEventListener("keydown", event => {
    if (event.key === "Escape" && !bio.hidden) flip();
  });
}

enableContact();
try {
  Background();
} catch (error) {
  console.warn("Using the static gradient", error);
}
