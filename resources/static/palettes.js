// Each stop sets a band across the waves. Evening uses a color overlay on the day waves.
const waveStops = {
  night: ["#218790","#289da9","#40afb9","#4ab4ba","#3453ac","#5122bb","#6828ef","#5300ce","#8320b4","#ff1388","#951073","#500b76","#280950","#10062d"],
  eve: ["#100829","#361076","#8335e9","#c79aff","#9964ff","#6731d1","#401790","#160a38"],
  earth: ["#1C3249","#252452","#15DD7D","#08C6BE","#0A864C","#14452F"],
  sizdah: ["#1C3249","#252452","#15DD7D","#08C6BE","#0A864C","#14452F"],
  spring: ["#872541","#d86c78","#ffba88","#fbe3a9","#c2ce77","#599355","#105841"],
  morning: ["#1257cd","#148ae5","#32bcf1","#817de2","#ec6291","#ff8e46","#ffbd47"],
  thanksgiving: ["#2a1607","#54300f","#834c16","#ad7422","#c8963a","#a26a1f","#784513","#4d2b0d","#2a1608"],
  "black-friday": ["#000000","#090909","#222222","#050505","#000000","#151515","#070707","#000000"],
  winter: ["#480616","#a00724","#ee1231","#ff362b","#be0025","#f71628","#650719","#320410"],
  ember: ["#100e1a","#251125","#a42c0b","#ff7209","#ffab28","#fa5405","#581629","#100b19"],
  dusk: ["#281040","#51208c","#9d49c5","#d2427a","#ff5920","#ffa637","#e5550d"],
  valentine: ["#ad0026","#ec173e","#ff596b","#ff899c","#f92968","#ad003a"],
  // Sunset loops (yellow, orange, red, crimson and back) so it can keep flowing down the screen.
  sunset: ["#ffd45e","#ffab2e","#ff7a1a","#f4471d","#cf1f2c","#8f1233","#cf1f2c","#f4471d","#ff7a1a","#ffab2e","#ffd45e"],
  gold: ["#e08e00","#f5a70a","#ffba10","#ffd465","#ffbf18","#f5a50a"],
  clover: ["#034c38","#007447","#00a455","#39bc47","#95cd32","#f2dd47"],
  cal: ["#002676","#0a3a9c","#2d3f98","#5d4674","#a26042","#e08a1c","#FDB515","#ffd45c","#FDB515","#e08a1c","#a26042","#5d4674","#2d3f98","#0a3a9c","#002676"],
  birthday: ["#170e4b","#4130b5","#117eea","#18e8da","#b998ff","#fa58b3","#5924ab","#19144f"],
};
// Gold fades to blue through copper and dusk violet stops, which keeps the blend from going grey.
const calDomain = [0,.08,.13,.18,.23,.28,.36,.5,.64,.72,.77,.82,.87,.92,1];
const loadingColors = {
  base: "#ffad63,#ffe282,#ff9381,#fa65b4",
  blue: "#08c6be,#57dd84,#348ae9",
};
const pacific = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit",
});
const calendar = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles", month:"2-digit", day:"2-digit",
});
const weekday = new Intl.DateTimeFormat("en-US", {
  timeZone:"America/Los_Angeles", weekday:"short",
});
const persian = new Intl.DateTimeFormat("en-US-u-ca-persian", {
  timeZone:"America/Los_Angeles", month:"2-digit", day:"2-digit",
});
const labels = {
  eve:"New Year’s Eve", earth:"Earth Day", fools:"April Fools’ Day", leap:"Leap Day", cal:"April 17th",
  gold:"New Year’s Day", valentine:"Valentine’s Day", clover:"St. Patrick’s Day",
  spring:"Persian New Year", sizdah:"Sizdah Bedar", birthday:"My Birthday", winter:"Holidays",
  ember:"Halloween", dusk:"Halloween",
  thanksgiving:"Thanksgiving", "black-friday":"Black Friday",
};
const monthName = new Intl.DateTimeFormat("en-US", { timeZone:"America/Los_Angeles", month:"long" });
// "December 16th", shown under the clock on ordinary days.
function dayLabel(date) {
  const day = Number(calendar.format(date).slice(3));
  const suffix = day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th";
  return `${monthName.format(date)} ${day}${suffix}`;
}
const pacificWall = new Intl.DateTimeFormat("en-US", {
  timeZone:"America/Los_Angeles", year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23",
});
// Pen paths for the New Year text, traced over Caveat at 300px from each character's start on the baseline.
const penStrokes = {"0":["M140 106 Q92 100 66 155 Q44 210 66 234 Q88 248 112 225 Q138 195 144 150 Q146 112 128 106"],"1":["M58 150 Q100 120 140 95 Q112 170 92 245"],"2":["M68 125 Q105 95 132 118 Q140 150 95 190 L48 236 Q95 222 150 222"],"3":["M68 110 Q110 90 142 110 Q148 145 78 165 Q140 165 138 210 Q120 245 48 235"],"4":["M100 80 Q72 140 62 180 Q100 175 134 170","M155 100 Q120 175 102 248"],"5":["M88 95 Q75 120 62 155 Q125 140 128 195 Q126 235 85 244 Q55 244 45 225","M88 94 Q115 90 142 92"],"6":["M138 103 Q75 120 52 190 Q44 235 80 236 Q132 230 140 185 Q138 148 98 152 Q66 160 55 182"],"7":["M75 102 Q110 92 145 98 Q100 170 68 248","M58 165 Q90 160 125 178"],"8":["M150 98 Q128 78 95 86 Q66 98 78 126 Q96 150 116 168 Q128 200 108 238 Q92 258 66 250 Q44 238 56 210 Q72 175 112 158 Q152 138 158 114 Q160 94 142 90"],"9":["M145 100 Q120 75 85 92 Q60 120 80 150 Q110 160 140 120 Q148 100 145 95 Q108 165 92 248"],"!":["M112 42 Q82 120 58 190","M30 232 L42 230"]};
const svgNS = "http://www.w3.org/2000/svg";
function writeYear(text) {
  const year = document.querySelector(".signature .year");
  const pen = document.querySelector("#pen-year g");
  year.textContent = text;
  pen.replaceChildren();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    year.removeAttribute("mask");
    return;
  }
  year.setAttribute("mask", "url(#pen-year)");
  const paths = [];
  [...text].forEach((char, i) => {
    const x = year.getStartPositionOfChar(i).x;
    for (const d of penStrokes[char] || []) {
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", d);
      path.setAttribute("transform", `translate(${x} 0)`);
      pen.append(path);
      paths.push(path);
    }
  });
  const lengths = paths.map(path => path.getTotalLength());
  const total = lengths.reduce((a, b) => a + b, 0);
  // A countdown number has to finish well inside its second; the year takes about as long as the signature.
  const duration = text.length <= 2 ? 520 : 1300;
  let start = 0;
  const strokes = paths.map((path, i) => {
    const time = duration * lengths[i] / total;
    path.setAttribute("pathLength", "1");
    path.style.strokeDasharray = "1 1";
    const stroke = path.animate([{strokeDashoffset:1}, {strokeDashoffset:0}], {duration:time, delay:start, fill:"both"});
    start += time + 10;
    return stroke.finished;
  });
  // The paths cover the letters but not every hairline, so show the plain text once the pen is done.
  Promise.all(strokes).then(() => {
    if (year.textContent === text) year.removeAttribute("mask");
  }, () => {});
}
function rewriteSignature() {
  for (const path of document.querySelectorAll("#pen path")) {
    for (const stroke of path.getAnimations()) {
      stroke.cancel();
      stroke.play();
    }
  }
}
const notes = { cal:"The day I got into Berkeley" };
function specialPalette(date) {
  const day = calendar.format(date);
  // Persian dates only matter around Nowruz (1 Farvardin is March 19–21, its 13th day April 1–2), so skip the slow
  // Persian calendar lookup the rest of the year.
  const persianDay = day >= "03/18" && day <= "04/06" ? persian.format(date) : "";
  if (persianDay === "01/01") return "spring";
  if (day >= "10/25" && day < "10/31") return "dusk";
  if (day === "10/31" || day === "11/01") return "ember";
  // The fourth Thursday falls on Nov 22–28. Its Friday can be the 29th.
  if (day >= "11/22" && day <= "11/29") {
    const dow = weekday.format(date);
    if (dow === "Thu" && day <= "11/28") return "thanksgiving";
    if (dow === "Fri" && day >= "11/23") return "black-friday";
  }
  if (day === "12/31") return "eve";
  if (day >= "12/25") return "winter";
  return { "01/01":"gold", "02/14":"valentine", "02/29":"leap", "03/17":"clover", "04/01":"fools", "04/17":"cal", "04/22":"earth", "06/22":"birthday" }[day]
    // The 13th day of Nowruz. April Fools’ wins when they share a day.
    || (persianDay === "01/13" ? "sizdah" : undefined);
}
// Compute progress from Pacific wall time so a reload or resumed tab lands mid-fade.
const halfFade = 10 * 60000, dailyHalf = halfFade;
// New Year's gold comes down in five passes, one every 7 seconds, each taking 6 seconds to run down the screen.
// Gold sweeps down the waves like a wave rolling through, top to bottom in two seconds, every two and a half seconds.
// The first sweeps flash gold and leave the purple behind; the last one stays.
const newYearWashes = {count:5, every:2500, travel:2000, fill:500, jitter:250, glitter:1800, rise:150, hold:300, fall:220};
newYearWashes.length = (newYearWashes.count - 1) * newYearWashes.every + newYearWashes.travel + newYearWashes.fill
  + newYearWashes.jitter / 2 + newYearWashes.glitter;
// Palette changes roll down the waves like a tide, top wave first. Each wave carries its new colour in from the
// left over about a minute, the waves' own pace, and the next wave starts soon after, so the edge of the new colour
// lies along the waves. Every change is 20 minutes, so the minute is 60 / (1200 - 60) of the fade.
const tide = 60 / (1200 - 60);
let currentBlend;
function dailyBlend(now, hour, minute, sunrise, sunset) {
  const elapsed = ((hour * 60 + minute) * 60 + now.getSeconds()) * 1000 + now.getMilliseconds();
  const changes = [
    [sunrise - now, "morning"],
    [10 * 3600000 - elapsed, "base"],
    [sunset - now - 3600000, "sunset"],
    [sunset - now + 3600000, "blue"],
    [22 * 3600000 - elapsed, "night"],
  ];
  let from = "night";
  for (const [until, to] of changes) {
    // The daily changes take twenty minutes, centred on the time; into and out of Sunset take thirty seconds.
    const half = from === "sunset" || to === "sunset" ? 15000 : dailyHalf;
    if (until > half) break;
    if (until > -half) return { from, to, mix:(half - until) / (2 * half), sweep:tide };
    from = to;
  }
  return {from, to:from, mix:0};
}

function paletteAt(now, selection) {
  // Anchor the solar calculation to noon in Berkeley, even after UTC midnight.
  const parts = Object.fromEntries(pacific.formatToParts(now).map(p => [p.type, p.value]));
  const hour = Number(parts.hour) % 12 + (parts.dayPeriod === "PM" ? 12 : 0);
  const noon = new Date(now.getTime() + ((12 - hour) * 60 - Number(parts.minute)) * 60000);
  const { sunrise, sunset } = SunCalc.getTimes(noon, 37.87, -122.27);
  const fixed = selection || specialPalette(now);
  if (!selection) {
    // Special days fade in by midnight and fade back to normal across midnight.
    const elapsed = ((hour * 60 + Number(parts.minute)) * 60 + now.getSeconds()) * 1000 + now.getMilliseconds();
    const colorsOn = date => {
      const key = specialPalette(date);
      return key && key !== "fools" && key !== "leap" ? key : "night";
    };
    for (const until of [86400000 - elapsed, -elapsed]) {
      const midnight = now.getTime() + until;
      const from = colorsOn(new Date(midnight - 3600000));
      const to = colorsOn(new Date(midnight + 3600000));
      if (from === to) continue;
      if (from === "eve" && to === "gold") {
        if (Math.abs(until) >= halfFade) continue;
        // Midnight on New Year's: the disco builds for ten seconds, then gold comes down over the purple in stripes.
        const blend = {from, to, sweep:1, front:true, pulses:true, since:-until,
          mix:until > 0 ? 0 : Math.min(1, -until / newYearWashes.length),
          build:until > 0 && until < 10000 ? 1 - until / 10000 : 0};
        return {blend, sunrise, sunset, fools:false, leap:false};
      }
      const [start, end] = to === "night" ? [halfFade, -halfFade] : [2 * halfFade, 0];
      if (until < start && until > end) {
        return {blend:{from, to, mix:(start - until) / (start - end), sweep:tide}, sunrise, sunset, fools:fixed === "fools", leap:fixed === "leap"};
      }
    }
  }
  const blend = fixed && fixed !== "fools" && fixed !== "leap" ? {from:fixed, to:fixed, mix:0}
    : dailyBlend(now, hour, Number(parts.minute), sunrise, sunset);
  return {blend, sunrise, sunset, fools:fixed === "fools", leap:fixed === "leap"};
}

function selectedPalette() {
  // aidenkt.com always follows the Pacific clock; picking a palette is a preview-only tool.
  return "";
  const key = new URLSearchParams(location.search).get("palette");
  if (key === "fools" || key === "leap") return key;
  if (key === "nowruz") return "spring";
  if (key === "halloween") return "dusk";
  return Object.hasOwn(loadingColors, key) || Object.hasOwn(waveStops, key) ? key : "";
}

function paintGradient({from, to, mix}) {
  const key = mix < .5 ? from : to;
  const colors = loadingColors[key] || waveStops[key].join(",");
  document.documentElement.style.setProperty("--first-paint", "linear-gradient(195deg," + colors + ")");
  document.querySelector('meta[name="theme-color"]').content = colors.split(",")[0];
}

// Use the same URL and Pacific clock before first paint and after WebGL starts.
paintGradient(paletteAt(new Date(), selectedPalette()).blend);
