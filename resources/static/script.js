function isiOS() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const themeColor = document.querySelector('meta[name="theme-color"]');
let updateWaves;
const paletteColors = {
  base: { theme: "#ffad63", root: "#fa65b4" },
  blue: { theme: "#08C6BE", root: "#08C6BE" },
  sunset: { theme: "#ff7a1a", root: "#cf1f2c" },
};


// Once the waves are drawn, the browser bar takes its color from the top of the canvas itself
// (see sampleThemeColor); until then it uses the palette's first color.
let themeFromCanvas = false;
function setBrowserColors({ theme, root }) {
  if (themeColor && !themeFromCanvas) {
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
        .scale(waveStops.earth).mode("lch"),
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
  let webglReady = false;
  let lastAnimationTime = null;
  const pointerTarget = new THREE.Vector2();
  const pointerPosition = new THREE.Vector2();
  const parallaxStrength = 0.02;
  const { randFloat: rnd } = THREE.Math;

  const shimmer = { value: 0 };
  const disco = { value: 0 };
  const nightFrom = { value: 0 }, nightTo = { value: 0 };
  const discoFrom = { value: 0 }, discoTo = { value: 0 };
  const frontOn = { value: 0 };
  const eveningFrom = { value: 0 }, eveningTo = { value: 0 };
  const screenSize = { value: new THREE.Vector2(1, 1) };
  const glint = { value: new THREE.Color() };
  const streak = { value: 0 };
  const uTime = { value: 0 },
    uTimeCoef = { value: conf.timeCoef };
  // The ribbons are laid out in clip space, so a tall, narrow screen used to squeeze
  // them sideways and tilt them steeply. uFit keeps the angle they have on a wide screen.
  const referenceAspect = 1.6;
  const uFit = { value: new THREE.Vector2(1, 1) };
  const polylines = [];
  // The wave meshes in creation order (top wave first); the same objects as scene.children.
  const ribbons = [];

  init();

  function init() {
    renderer = new THREE.WebGLRenderer({
      canvas: document.getElementById("canvas"),
      antialias: true,
      // Nothing uses a stencil buffer.
      stencil: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    camera = new THREE.PerspectiveCamera();

    updateSize();
    window.addEventListener("resize", updateSize, false);
    window.addEventListener("pointermove", updatePointer, { passive: true });
    document.documentElement.addEventListener("pointerleave", resetPointer);

    initScene();
    const cache = new Map();
    // Sunset's colours drift down the waves: one trip down the screen takes 64 seconds.
    const flowSteps = 240, flowSeconds = 64;
    let flowTable = null, flowPairs = null;
    function sunsetColors() {
      if (!flowTable) {
        const scale = chroma.scale(waveStops.sunset).mode("lab");
        flowTable = Array.from({length:flowSteps}, (_, k) => {
          const color = scale(k / flowSteps);
          // The light yellows and oranges need deeper bottoms than the reds, or their waves wash out flat.
          const light = Math.min(1, Math.max(0, (color.luminance() - .15) / .45));
          return [color.darken(.15 + .55 * light), color.darken(-.48)].map(c => new THREE.Color(c.saturate(saturationBoost).hex()));
        });
        flowPairs = ribbons.map(() => [new THREE.Color(), new THREE.Color()]);
      }
      const shift = animationElapsed / 1000 / flowSeconds;
      for (let i = 0; i < flowPairs.length; i++) {
        const pair = flowPairs[i];
        const at = ((i / conf.nx - shift) % 1 + 1) % 1 * flowSteps;
        const k = Math.floor(at), next = (k + 1) % flowSteps, f = at - k;
        pair[0].copy(flowTable[k][0]).lerp(flowTable[next][0], f);
        pair[1].copy(flowTable[k][1]).lerp(flowTable[next][1], f);
      }
      return flowPairs;
    }
    function colors(key) {
      if (key === "sunset") return sunsetColors();
      if (!cache.has(key)) {
        const stops = waveStops[key];
        const scale = stops ? key === "cal" ? chroma.scale(stops).domain(calDomain) : chroma.scale(stops).mode(key === "earth" || key === "sizdah" ? "lch" : "lab") : conf.cscale;
        const shade = key === "valentine" ? -0.58 : key === "morning" ? 0.66 : stops ? -0.48 : conf.darken;
        cache.set(key, ribbons.map((_, i) => {
          const color = scale(i / (conf.nx - 1));
          if (key === "night") {
            // Below the pink the bands darken fast, so shade each one harder or its crest reads as shadow.
            const falling = i > 0.69 * (conf.nx - 1);
            const depth = i < 18 || falling ? 1.4 : .65;
            return [color.darken(depth), falling ? color.brighten(.3) : color].map(c => new THREE.Color(c.hex()));
          }
          // Brightening gold pushes it toward lemon, which turns olive in shadow. Shade it down toward amber.
          if (key === "gold") return [chroma.mix(color, "#c85a00", .5, "lab"), color].map(c => new THREE.Color(c.hex()));
          // Lower half of the screen, eased in over the middle waves so no single wave jumps.
          const lower = Math.min(1, Math.max(0, (i / (conf.nx - 1) - .4) / .2));
          if (key === "black-friday") return [color, color.brighten(.23 + .15 * lower)].map(c => new THREE.Color(c.hex()));
          // UV x runs from the lower edge to the crest.
          // Morning's pink and yellow waves, below the purple, take a lighter shadow than the rest.
          const warm = Math.min(1, Math.max(0, (i / (conf.nx - 1) - .5) / .17));
          const edges = key === "morning" ? [color.darken(shade - .2 * warm), color] : [key === "valentine" ? color.darken(.15)
            : ["earth", "spring", "thanksgiving"].includes(key) ? color.darken(.15 * lower) : color, color.darken(shade)];
          return edges.map(c => new THREE.Color(c.saturate(key === "thanksgiving" ? 0 : saturationBoost).hex()));
        }));
      }
      return cache.get(key);
    }
    // New Year's: wave i belongs to clump g and turns gold during pass order[g % 5], when that pass reaches its
    // height b (0 top, 1 bottom).
    // A small fixed nudge per wave so a sweep's edge isn't a ruler line; it plays the same each year.
    const nudge = i => (Math.sin(i * 91.7 + 3.1) * 43758.5453 % 1 + 1) % 1 - .5;
    function washesAt(i, b, since) {
      const {count, every, travel, fill, jitter, glitter, rise, hold, fall} = newYearWashes;
      const reach = k => k * every + travel * b + nudge(i) * jitter;
      // Passing sweeps: a quick flash of gold that falls back to purple.
      let flash = 0;
      for (let k = 0; k < count - 1; k++) {
        const t = since - reach(k);
        // Quick in, a moment of full gold, quick out, so little time is spent half purple, half gold.
        if (t > 0) flash = Math.max(flash, t < rise ? t / rise : t < rise + hold ? 1 : Math.exp(-(t - rise - hold) / fall));
      }
      // The last sweep slides the gold in for good, and the wave glitters for a moment after.
      const t = since - reach(count - 1);
      const local = Math.min(1, Math.max(0, t / fill));
      const after = t - fill;
      const gleam = Math.max(.8 * flash, after > 0 ? Math.exp(-after / (glitter / 3)) : 0);
      return {local, low:flash, high:1, gleam};
    }
    const sweep1 = 1;
    // Which way a wave's bumps are drifting right now: 1 to the right, -1 to the left. Same width formula as the
    // vertex shader, sampled along the wave a moment apart.
    function driftOf(mesh) {
      const u = mesh.material.uniforms, r1 = u.uRnd1.value, r2 = u.uRnd2.value, r3 = u.uRnd3.value, r4 = u.uRnd4.value, r5 = u.uRnd5.value;
      const time = uTime.value * uTimeCoef.value, later = time + 0.02, h = 0.002;
      // The width's time terms don't depend on y, so work them out once. Keep the arithmetic in the same order
      // ((y + a) * 20 * b, not (y + a) * (20 * b)) so the result matches bit for bit.
      const a0 = Math.cos(time * r1.x + r3.x), a1 = Math.cos(time * r1.y + r3.y), a2 = Math.cos(time * r1.z + r3.z);
      const b0 = Math.cos(time * r2.x + r4.x), b1 = Math.cos(time * r2.y + r4.y), b2 = Math.cos(time * r2.z + r4.z);
      const la0 = Math.cos(later * r1.x + r3.x), la1 = Math.cos(later * r1.y + r3.y), la2 = Math.cos(later * r1.z + r3.z);
      const lb0 = Math.cos(later * r2.x + r4.x), lb1 = Math.cos(later * r2.y + r4.y), lb2 = Math.cos(later * r2.z + r4.z);
      const width = (y, a0, a1, a2, b0, b1, b2) => r5.x * (Math.cos((y + a0) * 20 * a1) + 1) + r5.y * (Math.sin((y + b0) * 20 * b1) + 1)
        + r5.z * (Math.cos((y + a2) * 20 * b2) + 1);
      let flow = 0, slope = 0;
      for (let k = 0; k <= 80; k++) {
        const y = -1 + k / 40;
        const fy = (width(y + h, a0, a1, a2, b0, b1, b2) - width(y - h, a0, a1, a2, b0, b1, b2)) / (2 * h),
          ft = width(y, la0, la1, la2, lb0, lb1, lb2) - width(y, a0, a1, a2, b0, b1, b2);
        flow -= ft * fy;
        slope += fy * fy;
      }
      // Position y runs toward the right of the screen.
      return flow / Math.max(slope, 1e-9) >= 0 ? 1 : -1;
    }
    updateWaves = ({from, to, mix, sweep, front, build = 0, pulses, since}) => {
      const lead = mix < .5 ? from : to;
      const shimmers = { birthday:1, winter:1, gold:.25, eve:.8 };
      shimmer.value = (shimmers[from] || 0) * (1 - mix) + (shimmers[to] || 0) * mix;
      disco.value = from === "eve" || to === "eve" ? 1 + 1.5 * build : 0;
      frontOn.value = front ? 1 : 0;
      glint.value.set({ winter:0xff2429, gold:0xffefad, eve:0xf5dcff }[lead] || 0xc7f0ff);
      const isNight = key => key === "night" ? 1 : 0, isEve = key => key === "eve" ? 1 : 0;
      // In a sweep the night glow and the disco follow each wave's own change; in a crossfade they fade together.
      nightFrom.value = sweep ? isNight(from) : isNight(from) * (1 - mix) + isNight(to) * mix;
      nightTo.value = sweep ? isNight(to) : nightFrom.value;
      discoFrom.value = sweep ? isEve(from) : isEve(from) * (1 - mix) + isEve(to) * mix;
      discoTo.value = sweep ? isEve(to) : discoFrom.value;
      const isEvening = key => key === "blue" ? 1 : 0;
      eveningFrom.value = sweep ? isEvening(from) : isEvening(from) * (1 - mix) + isEvening(to) * mix;
      eveningTo.value = sweep ? isEvening(to) : eveningFrom.value;
      const a = colors(from), b = colors(to);
      const last = ribbons.length - 1;
      for (let i = 0; i < ribbons.length; i++) {
        const mesh = ribbons[i];
        const { uColor1, uColor2, uColor3, uColor4, uLocal, uLow, uHigh, uDir, uGleam } = mesh.material.uniforms;
        if (pulses || sweep) {
          let local, low = 0, high = 1, gleam = 0;
          if (pulses) {
            const wash = washesAt(i, i / last, since);
            local = wash.local;
            gleam = wash.gleam;
            low = wash.low;
            high = wash.high;
          } else {
            // Top wave first, bottom wave last; within a wave the new colour slides in along it.
            local = Math.min(1, Math.max(0, (mix * (1 + sweep) - i / last) / sweep));
          }
          // A wave picks its direction just as its colour starts to move, then keeps it. uDir only shows while
          // 0 < uLocal < 1, so it is worked out only when a wave enters that range.
          if ((uLocal.value <= 0 || uLocal.value >= 1) && local > 0 && local < 1) uDir.value = driftOf(mesh);
          uLocal.value = local;
          uGleam.value = gleam;
          uLow.value = low;
          uHigh.value = high;
          uColor1.value.copy(a[i][0]);
          uColor2.value.copy(a[i][1]);
          uColor3.value.copy(b[i][0]);
          uColor4.value.copy(b[i][1]);
        } else {
          uLocal.value = 0;
          uLow.value = 0;
          uHigh.value = 1;
          uGleam.value = 0;
          if (mix === 0 || from === to) {
            uColor1.value.copy(a[i][0]);
            uColor2.value.copy(a[i][1]);
          } else {
            uColor1.value.copy(a[i][0]).lerp(b[i][0], mix);
            uColor2.value.copy(a[i][1]).lerp(b[i][1], mix);
          }
          uColor3.value.copy(uColor1.value);
          uColor4.value.copy(uColor2.value);
        }
      }
      if (motionPreference.matches) renderScene();
    };
    if (currentBlend) updateWaves(currentBlend);
    document.addEventListener("visibilitychange", syncAnimationState);
    motionPreference.addEventListener("change", syncAnimationState);
    syncAnimationState();
  }

  function initScene() {
    scene = new THREE.Scene();
    // The waves never move as objects (the shaders place them), so skip recomputing 60 world matrices every frame.
    scene.autoUpdate = false;
    const vertexShader = `
      uniform float uTime, uTimeCoef;
      uniform float uSize;
      uniform float uParallaxDepth;
      uniform float uDepth;
      uniform mat2 uMat2;
      uniform vec2 uFit;
      uniform vec2 uParallax;
      uniform vec3 uRnd1;
      uniform vec3 uRnd2;
      uniform vec3 uRnd3;
      uniform vec3 uRnd4;
      uniform vec3 uRnd5;
      attribute float side;
      varying vec2 vUv;

      vec2 dp(vec2 sv) {
        return (1.5 * sv * uMat2);
      }

      void main() {
        vUv = uv;

        vec2 pos = dp(position.xy);

        vec2 normal = dp(vec2(1, 0));
        normal *= uSize;

        float time = uTime * uTimeCoef;
        vec3 rnd1 = cos(time * uRnd1 + uRnd3);
        vec3 rnd2 = cos(time * uRnd2 + uRnd4);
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

        // Each wave sits at its own depth (lower waves nearer) so hidden parts of the waves behind are skipped.
        gl_Position = vec4(pos, uDepth, 1.0);
      }
    `;

    const fragmentShader = `
      uniform float uTime, uBand, uShimmer, uDisco, uStreak, uLocal, uFrontOn, uLow, uHigh, uDir, uGleam;
      uniform float uDiscoFrom, uDiscoTo, uNightFrom, uNightTo, uEveningFrom, uEveningTo;
      uniform vec2 uScreen;
      uniform vec3 uGlint;
      uniform vec3 uColor1, uColor2, uColor3, uColor4;
      varying vec2 vUv;
      void main() {
        // During a change the new colours (3, 4) slide in along this wave as its turn comes (uLocal 0 to 1).
        // A crisp edge for the carried colour; New Year's washes keep a wide, soft glow.
        float soft = mix(0.08, 0.22, uFrontOn);
        float edge = uLocal * (1.0 + 2.0 * soft) - soft;
        // vUv.y runs from the right end of a wave to the left. uDir is 1 when this wave drifts right
        // (the colour rides in from the left) and -1 when it drifts left.
        float along = uDir > 0.0 ? 1.0 - vUv.y : vUv.y;
        float w = 1.0 - smoothstep(edge - soft, edge + soft, along);
        // How far toward the new colours: uLow ahead of the edge, uHigh behind it (0 and 1 except on New Year's).
        w = mix(uLow, uHigh, w);
        vec3 color = mix(mix(uColor1, uColor2, vUv.x), mix(uColor3, uColor4, vUv.x), w);
        float uNight = mix(uNightFrom, uNightTo, w);
        float discoOn = uDisco * mix(uDiscoFrom, uDiscoTo, w);
        if (uNight > 0.0) {
          // Round the cyan crests and warm the pink.
          float cyan = 1.0 - smoothstep(13.0, 19.0, uBand);
          color += vec3(0.12, 0.21, 0.22) * cyan * uNight * pow(vUv.x, 3.0);
          // A warm glow over a few pink ribbons, strongest on the crests at one end.
          float near = exp(-pow((uBand - 41.0) / 2.4, 2.0));
          float along = 1.0 - smoothstep(0.05, 0.7, vUv.y);
          float glow = near * along * smoothstep(0.2, 1.0, vUv.x);
          color = mix(color, vec3(1.0, 0.718, 0.063), uNight * glow * 0.9);
        }
        if (uShimmer > 0.0) {
          // A slow sweep across the ribbons, with finer glints on the exposed lip.
          float phase = vUv.y * 15.0 + uBand * 0.43 + uTime * 0.21;
          float sweep = 0.5 + 0.5 * sin(phase + 0.75 * sin(uBand * 1.7 + uTime * 0.11));
          float gleam = pow(sweep, 3.0);
          float lip = pow(vUv.x, 26.0);
          vec3 seed = fract(gl_FragCoord.xyx * vec3(0.1031, 0.1030, 0.0973));
          seed += dot(seed, seed.yzx + 33.33);
          float grain = fract((seed.x + seed.y) * seed.z) - 0.5;
          float light = 0.24 + 0.36 * vUv.x + 0.54 * gleam;
          light += grain * (0.16 + 0.32 * gleam);
          vec3 lit = color * light + uGlint * lip * (0.05 + 0.50 * gleam);
          color = mix(color, lit, uShimmer);
          if (discoOn > 0.0) {
            // Stagger mirror facets along the ribbons and sweep light across them.
            float tile = vUv.y * 54.0 + uBand * 0.47;
            float angle = floor(tile) * 0.67 + uBand * 2.13;
            float flash = pow(0.5 + 0.5 * cos(angle + uTime * 0.55), 12.0);
            float facet = smoothstep(0.0, 0.13, min(fract(tile), 1.0 - fract(tile)));
            color += mix(vec3(0.46,0.73,1.0), uGlint, gleam)
              * facet * flash * (0.12 + 0.58 * gleam) * (0.32 + 0.68 * vUv.x) * discoOn;
          }
        }
        // On New Year's a glow rides the edge of the gold as it washes in. uFrontOn is 0 or 1, and at 0 the
        // beam below is never above 0, so other days skip it.
        if (uFrontOn > 0.0) {
          float front = exp(-pow((along - edge) / (soft * 0.7), 2.0)) * clamp(6.0 * uLocal * (1.0 - uLocal), 0.0, 1.0);
          // The gold arrives as a glittering flash that lingers a moment (uGleam) after the wave has turned.
          float beam = uFrontOn * (front + 0.9 * uGleam);
          if (beam > 0.0) {
            vec2 cell = floor(gl_FragCoord.xy / 2.0) + floor(uTime * 18.0) * vec2(7.0, 13.0);
            float sparkle = step(0.78, fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453));
            color += vec3(1.0, 0.88, 0.58) * beam * (0.35 + 0.9 * sparkle) * (0.15 + 0.85 * pow(vUv.x, 2.0)) * 0.7;
          }
        }
        // pow(vUv.x, 10) is under 0.0001 below 0.4, so the low part of each wave can skip the streak.
        if (uStreak > 0.0 && vUv.x > 0.4) {
          // White streaks racing along the crests, with a tail behind each head.
          // Each wave gets its own speed and spacing, and each pass is skipped at random, so they never line up.
          float speed = 0.22 + 0.4 * fract(sin(uBand * 12.9898) * 43758.5453);
          float spacing = 1.1 + 1.4 * fract(sin(uBand * 78.233) * 12543.73);
          float run = (1.0 - vUv.y) * spacing - uTime * speed + fract(uBand * 0.618);
          float lane = fract(run);
          // The head and tail sit in the last 40% of the lane, and skipped passes add nothing.
          if (lane > 0.6 && fract(sin((floor(run) + uBand * 17.0) * 91.17) * 47453.21) >= 0.55) {
            float comet = smoothstep(0.6, 0.985, lane) * (1.0 - smoothstep(0.985, 1.0, lane));
            color = mix(color, vec3(1.0), comet * pow(vUv.x, 10.0) * uStreak * 0.95);
          }
        }
        float evening = mix(uEveningFrom, uEveningTo, w);
        if (evening > 0.0) {
          // Evening: the hue of a green-to-blue screen gradient at 50deg, keeping the wave's own lightness
          // (the same as a CSS "color" blend).
          vec2 dir = vec2(sin(radians(50.0)), cos(radians(50.0)));
          float span = uScreen.x * dir.x + uScreen.y * dir.y;
          float t = clamp(dot(gl_FragCoord.xy - 0.5 * uScreen, dir) / span + 0.5, 0.0, 1.0);
          vec3 tint = mix(vec3(0.373, 0.886, 0.114), vec3(0.412, 0.651, 0.992), t);
          vec3 lw = vec3(0.3, 0.59, 0.11);
          float l = dot(color, lw);
          vec3 c = tint + (l - dot(tint, lw));
          float lc = dot(c, lw), lo = min(c.r, min(c.g, c.b)), hi = max(c.r, max(c.g, c.b));
          if (lo < 0.0) c = lc + (c - lc) * lc / (lc - lo);
          if (hi > 1.0) c = lc + (c - lc) * (1.0 - lc) / (hi - lc);
          color = mix(color, c, evening);
        }
        gl_FragColor = vec4(color, 1.0);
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
          uShimmer: shimmer,
          uDisco: disco,
          uNightFrom: nightFrom,
          uNightTo: nightTo,
          uDiscoFrom: discoFrom,
          uDiscoTo: discoTo,
          uFrontOn: frontOn,
          uEveningFrom: eveningFrom,
          uEveningTo: eveningTo,
          uScreen: screenSize,
          uGlint: glint,
          uBand: { value: i },
          uLocal: { value: 0 },
          uDepth: { value: 0.9 - 1.8 * i / Math.max(conf.nx - 1, 1) },
          uDir: { value: 1 },
          uLow: { value: 0 },
          uGleam: { value: 0 },
          uHigh: { value: 1 },
          uStreak: streak,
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
          uColor3: { value: new THREE.Color() },
          uColor4: { value: new THREE.Color() },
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
      // Draw the front waves first; the depth test then skips everything they cover.
      mesh.renderOrder = conf.nx - i;
      // The shader places every wave in clip space and nothing moves the meshes, so skip culling and matrix updates.
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      ribbons.push(mesh);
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

    // On leap day the waves run backwards.
    streak.value += ((window.birthdayMoment ? 1 : 0) - streak.value) * .04;
    if (!window.birthdayMoment && streak.value < .001) streak.value = 0;
    animationElapsed += Math.min(t - lastAnimationTime, 100) * (window.wavesBackwards ? -1 : 1) * (1 + .5 * streak.value);
    lastAnimationTime = t;
    uTime.value = animationElapsed * 0.001;
    // The clock timer only ticks once a second, which shows as hops while new colours slide in. Work out where a
    // change has got to on every frame instead.
    if (currentBlend && currentBlend.from !== currentBlend.to) {
      updateWaves(paletteAt(window.testTime ? new Date(window.testTime) : new Date(), picker.value).blend);
    } else if (currentBlend?.from === "sunset") updateWaves(currentBlend);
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
    window.markThemeDirty?.();
    if (typeof screenSize !== "undefined") screenSize.value.set(width, height).multiplyScalar(renderer.getPixelRatio());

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

  // The browser bar (theme-color) matches the waves' top edge: average one row of the frame just
  // drawn, read back before it is shown. A palette change or resize reads on the next frame;
  // otherwise every second, or four times a second while a transition pours in.
  let themeDirty = true, themeReadAt = -Infinity, themeRow = null, themeHex = "";
  function sampleThemeColor() {
    const now = performance.now();
    const pouring = currentBlend && currentBlend.from !== currentBlend.to;
    if (!themeDirty && now - themeReadAt < (pouring ? 250 : 1000)) return;
    themeDirty = false;
    themeReadAt = now;
    const gl = renderer.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (!w || !h || !themeColor) return;
    // Two CSS pixels below the visible top (on iOS the canvas runs on above the screen).
    const pr = renderer.getPixelRatio();
    const fromTop = Math.round(((edgeRunway ? edgeRunway.top : 0) + 2) * pr);
    const y = Math.max(0, h - 1 - fromTop);
    if (!themeRow || themeRow.length !== w * 4) themeRow = new Uint8Array(w * 4);
    gl.readPixels(0, y, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, themeRow);
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < w; i += Math.max(1, w >> 5)) {
      r += themeRow[i * 4]; g += themeRow[i * 4 + 1]; b += themeRow[i * 4 + 2]; n++;
    }
    const hex = "#" + [r, g, b].map(v => Math.round(v / n).toString(16).padStart(2, "0")).join("");
    themeFromCanvas = true;
    if (hex !== themeHex) themeColor.content = themeHex = hex;
  }
  window.markThemeDirty = () => { themeDirty = true; };

  function renderScene() {
    renderer.render(scene, camera);
    sampleThemeColor();
    // The class never comes off, so add it once instead of every frame.
    if (!webglReady) {
      webglReady = true;
      document.documentElement.classList.add("webgl-ready");
    }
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
      this.geometry.setAttribute("side", new THREE.BufferAttribute(side, 1));
      this.geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    }

    updateGeometry() {
      // Only positions are used; the shader never reads neighbouring points.
      for (let i = 0; i < this.points.length; i++) {
        const p = this.points[i];
        p.toArray(this.position, i * 6);
        p.toArray(this.position, i * 6 + 3);
      }
      this.geometry.attributes.position.needsUpdate = true;
    }
  }
  return Polyline;
})();

const clock = document.querySelector("footer time");
const clockButton = document.querySelector("#clock-button");
const clockArea = clockButton.parentElement;
const tip = document.querySelector("#zone-tip");
const bubble = tip.firstElementChild;
function showZone(open) {
  tip.hidden = !open;
  tip.classList.remove("reveal");
  clockButton.setAttribute("aria-expanded", String(open));
}
clockArea.addEventListener("pointerenter", e => {
  if (e.pointerType === "mouse") showZone(true);
});
clockArea.addEventListener("pointerleave", e => {
  if (e.pointerType === "mouse") showZone(false);
});
bubble.addEventListener("pointerenter", e => {
  if (e.pointerType === "mouse") tip.classList.add("reveal");
});
bubble.addEventListener("pointerleave", e => {
  if (e.pointerType === "mouse") tip.classList.remove("reveal");
});
bubble.addEventListener("mousedown", e => e.preventDefault());
bubble.addEventListener("click", e => {
  if (e.pointerType !== "mouse") tip.classList.toggle("reveal");
});
clockButton.addEventListener("focus", () => {
  if (clockButton.matches(":focus-visible")) showZone(true);
});
clockButton.addEventListener("click", e => {
  if (tip.hidden) showZone(true);
  else if (e.detail === 0) tip.classList.toggle("reveal");
  else if (e.pointerType !== "mouse") showZone(false);
});
clockButton.addEventListener("blur", () => showZone(false));
document.addEventListener("pointerdown", e => {
  if (!tip.hidden && !clockArea.contains(e.target)) showZone(false);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") showZone(false);
});
let clockTimer;
const zoneNameFormat = new Intl.DateTimeFormat("en-US", { timeZone:"America/Los_Angeles", timeZoneName:"long" });

// aidenkt.com always follows the Pacific clock (the preview's palette picker is not shipped).
const picker = { value:"" };
const blueOverlayEl = document.querySelector(".blue-overlay");
const cardEl = document.querySelector(".content-container");
const fallbackStops = key => waveStops[key] || ["#B5121B","#FF7D25","#d0b64f","#F76D53","#E46BF4","#FC2F99"];
const fallbackScales = new Map();
const fallbackScale = key => {
  if (!fallbackScales.has(key)) fallbackScales.set(key, chroma.scale(fallbackStops(key)));
  return fallbackScales.get(key);
};
const glassTints = {
  morning:["#12367359","#2817566b"], night:["#ffffff32","#24164622"],
  base:["#8c19596b","#700f5575"], blue:["#20183555","#1c123e68"],
};
// Special days keep their glass tint in the stylesheet; read the two colours from there once.
function glassTint(key) {
  if (glassTints[key]) return glassTints[key];
  for (const sheet of document.styleSheets) {
    // Font sheets from other sites can't be read; skip them.
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of rules) {
      if (rule.selectorText !== `body[data-palette="${key}"] .content-container`) continue;
      const found = rule.style.background.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/gi);
      if (found && found.length === 2) return glassTints[key] = found;
    }
  }
  return glassTints.blue;
}
function applyBlend(blend) {
  const {from, to, mix} = blend;
  if (currentBlend && currentBlend.from === from && currentBlend.to === to && currentBlend.mix === mix) return;
  currentBlend = blend;
  const weight = key => (from === key ? 1 - mix : 0) + (to === key ? mix : 0);
  const palette = mix < .5 ? from : to;
  if (!document.documentElement.classList.contains("webgl-ready")) paintGradient(blend);
  if (document.body.dataset.palette !== palette) document.body.dataset.palette = palette;
  blueOverlayEl.style.opacity = weight("blue");

  const stops = fallbackStops;
  const edges = key => paletteColors[key] || {theme:stops(key)[0], root:stops(key).at(-1)};
  const interpolate = (a,b) => chroma.mix(a,b,mix,"rgb").hex();
  setBrowserColors({
    theme:interpolate(edges(from).theme, edges(to).theme),
    root:interpolate(edges(from).root, edges(to).root),
  });
  const a = fallbackScale(from), b = fallbackScale(to);
  const fallback = Array.from({length:8}, (_, i) => interpolate(a(i/7), b(i/7)));
  document.body.style.background = "linear-gradient(205deg," + fallback.join(",") + ")";
  const a2 = glassTint(from), b2 = glassTint(to);
  cardEl.style.background = from === to || !a2 || !b2 ? "" :
    "linear-gradient(140deg," + a2.map((c,i) => chroma.mix(c,b2[i],mix,"rgb").css()).join(",") + ")";
  updateWaves?.(blend);
  window.markThemeDirty?.();
}

const prankCard = document.querySelector(".content-container");
const joke = document.querySelector("#prank");
let prankActive = false;
function setPrank(active) {
  if (active === prankActive) return;
  prankActive = active;
  let away = false;
  let destination;
  function finish() {
    joke.hidden = true;
    prankCard.style.removeProperty("translate");
    prankCard.removeEventListener("pointermove", dodge);
    prankCard.removeEventListener("focusin", finish);
    window.removeEventListener("resize", finish);
    motionPreference.removeEventListener("change", finish);
    stopPrank = null;
  }
  function dodge(event) {
    if (event.pointerType !== "mouse" || event.buttons) return;
    if (away) {
      // Only count a chase at the destination, never during the escape.
      if (Math.abs(event.clientX - destination.x) < destination.w / 2 &&
          Math.abs(event.clientY - destination.y) < destination.h / 2) finish();
      return;
    }
    const {width:w, height:h, left, top} = prankCard.getBoundingClientRect();
    const cx = left + w/2, cy = top + h/2;
    const roomX = Math.max(0, (innerWidth - w)/2 - 28);
    const roomY = Math.max(0, (innerHeight - h)/2 - 90);
    if (roomX < w/2 + 60 && roomY < h/2 + 24) return;
    const dx = (event.clientX < cx ? 1 : -1) * roomX * .92;
    const dy = (event.clientY < cy ? 1 : -1) * roomY * .92;
    destination = {x:cx + dx, y:cy + dy, w, h};
    away = true;
    window.addEventListener("resize", finish);
    joke.hidden = false;
    prankCard.style.translate = dx + "px " + dy + "px";
  }
  stopPrank?.();
  if (!active || motionPreference.matches || prankCard.matches(":focus-within")) return;
  stopPrank = finish;
  prankCard.addEventListener("pointermove", dodge);
  prankCard.addEventListener("focusin", finish);
  motionPreference.addEventListener("change", finish);
}
let stopPrank;

function syncClock() {
  clearTimeout(clockTimer);
  if (document.hidden) return;
  const now = window.testTime ? new Date(window.testTime) : new Date();
  clock.dateTime = now.toISOString();
  clock.textContent = pacific.format(now);

  const {blend, sunrise, sunset, fools, leap} = paletteAt(now, picker.value);
  window.wavesBackwards = leap;
  const wall = Object.fromEntries(pacificWall.formatToParts(now).map(x => [x.type, Number(x.value)]));
  const firstMinutes = wall.month === 1 && wall.day === 1 && wall.hour === 0 && wall.minute < 10;
  const countdown = wall.month === 12 && wall.day === 31 && wall.hour === 23 && wall.minute === 59
    && now.getSeconds() >= 50 ? 60 - now.getSeconds() : 0;
  const year = document.querySelector(".signature .year");
  const yearText = countdown ? String(countdown) : `${wall.year}!`;
  const showYear = (firstMinutes || countdown > 0) && location.search !== "?start";
  const wasShowing = document.body.classList.contains("new-year");
  document.body.classList.toggle("new-year", showYear);
  if (showYear && (year.textContent !== yearText || !wasShowing)) writeYear(yearText);
  if (!showYear && wasShowing) rewriteSignature();
  // A little shake on the stroke of midnight, once.
  const strike = firstMinutes && wall.minute === 0 && now.getSeconds() < 2;
  if (strike && !syncClock.shook) {
    // Pops up a little bigger, jitters excitedly for about two seconds with a couple of
    // happy hops, then settles back with a small bounce.
    const frames = [], beats = 30;
    for (let k = 0; k <= beats; k++) {
      const t = k / beats;
      const grow = t < .08 ? t / .08 : t < .7 ? 1 : t < .86 ? 1 - (t - .7) / .16 * 1.25 : -.25 * (1 - (t - .86) / .14);
      const fade = t < .7 ? 1 : Math.max(0, 1 - (t - .7) / .25);
      const side = k % 2 ? 1 : -1, wobble = .7 + .3 * Math.sin(k * 2.3);
      const hop = t < .6 ? Math.abs(Math.sin(t / .6 * Math.PI * 2)) * 6 : 0;
      frames.push({offset:t, transform: k === 0 || k === beats ? "none" :
        `translate(${(side * 5 * wobble * fade).toFixed(2)}px,${(-hop + side * 1.5 * fade).toFixed(2)}px) ` +
        `rotate(${(side * 2 * wobble * fade).toFixed(2)}deg) scale(${(1 + .07 * grow).toFixed(4)})`});
    }
    cardEl.animate(frames, {duration:2100, easing:"linear", composite:"add"});
  }
  syncClock.shook = strike;
  // 6:32 PM Central (4:32 PM Pacific) on June 22.
  window.birthdayMoment = wall.month === 6 && wall.day === 22 && wall.hour === 16 && wall.minute === 32;
  document.querySelector("#zone-tip .zone").textContent =
    zoneNameFormat.formatToParts(now).find(part => part.type === "timeZoneName").value;
  // Names follow the calendar, so a fade that starts before midnight doesn't rename the day early.
  const dayKey = picker.value || specialPalette(now);
  document.querySelector("#zone-tip .note").textContent = notes[dayKey] || "";
  document.querySelector("#holiday").textContent = labels[fools ? "fools" : leap ? "leap" : dayKey] || dayLabel(now);
  setPrank(fools);
  applyBlend(blend);
  const nextMinute = 60000 - now.getTime() % 60000;
  const untilFade = [sunrise - now - halfFade, sunset - now + 3600000 - halfFade].filter(ms => ms > 0);
  const pouring = blend.front && blend.mix < 1 && (blend.mix > 0 || blend.build > 0);
  const interval = pouring ? 33 : blend.from === blend.to ? nextMinute : 1000;
  clockTimer = setTimeout(syncClock, Math.min(nextMinute, interval, ...untilFade) + 20);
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
  let tap = null;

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

    // a press on the card itself (not a link or button) flips it, unless it turns into a drag
    tap = { id: event.pointerId, x: event.clientX, y: event.clientY, slop: event.pointerType === "mouse" ? 6 : 10, moved: false };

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
    if (tap?.id === event.pointerId) {
      tap.moved ||= Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > tap.slop;
    }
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
  card.addEventListener("contextmenu", () => { linkPress = null; flick = null; tap = null; });
  card.addEventListener("click", (event) => {
    const press = tap;
    tap = null;
    if (event.button !== 0 || event.target.closest("a, button")) return;
    if (event.detail !== 0 && (!press || press.moved)) return;
    flip();
  });

  card.addEventListener("pointercancel", (event) => {
    if (flick?.id === event.pointerId) flick = null;
    if (tap?.id === event.pointerId) tap = null;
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

  // After a click or tap the flipped face gets focus with no ring (Safari draws one for focus set
  // by script); after a key press the ring stays so keyboard users can see where they are.
  let lastInputWasKey = false;
  document.addEventListener("keydown", () => (lastInputWasKey = true), true);
  document.addEventListener("pointerdown", () => (lastInputWasKey = false), true);
  const unquiet = ev => ev.currentTarget.removeAttribute("data-quiet");
  function focusBack(el) {
    if (lastInputWasKey) { el.removeAttribute("data-quiet"); el.focus({ preventScroll: true }); return; }
    el.setAttribute("data-quiet", "");
    el.addEventListener("blur", unquiet, { once: true });
    el.addEventListener("keydown", unquiet, { once: true });
    el.focus({ preventScroll: true, focusVisible: false });
  }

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
    focusBack(bio.hidden ? signature : bio);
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
