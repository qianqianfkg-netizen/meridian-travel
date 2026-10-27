import type { PhotoRecord } from "@/types/schema";

type Scene =
  | "aurora"
  | "polar"
  | "harbor"
  | "arctic"
  | "snow"
  | "mosque"
  | "bazaar"
  | "strait"
  | "balloon"
  | "cappadocia"
  | "cave"
  | "castle"
  | "valley"
  | "angkor"
  | "jungle"
  | "faces"
  | "jacaranda"
  | "savanna"
  | "tokyo"
  | "alley"
  | "skyline";

type Palette = {
  sky: [string, string, string];
  glow: string;
  land: string;
  landDeep: string;
  accent: string;
};

const PALETTES: Record<string, Palette> = {
  polar: {
    sky: ["#071520", "#0d2a39", "#1d4c55"],
    glow: "#9fe3d0",
    land: "#0b1b22",
    landDeep: "#061016",
    accent: "#d9765b",
  },
  aurora: {
    sky: ["#040b14", "#071f25", "#0c3630"],
    glow: "#67f0c0",
    land: "#07141a",
    landDeep: "#040b0f",
    accent: "#7fb7ff",
  },
  bosphorus: {
    sky: ["#261529", "#61333c", "#d9845c"],
    glow: "#ffc48f",
    land: "#1a1016",
    landDeep: "#0c070b",
    accent: "#e07a5f",
  },
  bazaar: {
    sky: ["#1c0f0a", "#3d1d13", "#8f3f22"],
    glow: "#f2b35c",
    land: "#160b07",
    landDeep: "#0a0503",
    accent: "#ffcf7a",
  },
  dawn: {
    sky: ["#1b1a30", "#6b4a60", "#e6a077"],
    glow: "#ffe0b5",
    land: "#170f1b",
    landDeep: "#09060b",
    accent: "#e07a5f",
  },
  dusk: {
    sky: ["#171426", "#4b3452", "#c87a5e"],
    glow: "#ffd6a5",
    land: "#120d18",
    landDeep: "#08050b",
    accent: "#f0a06a",
  },
  cappadocia: {
    sky: ["#241a2d", "#5b3c51", "#e0a073", ],
    glow: "#ffd6a0",
    land: "#241720",
    landDeep: "#0d080d",
    accent: "#d9604c",
  },
  angkor: {
    sky: ["#0d1b1d", "#28413c", "#c98b4e"],
    glow: "#ffd39a",
    land: "#0c1817",
    landDeep: "#050b0b",
    accent: "#d9a05b",
  },
  jungle: {
    sky: ["#07140f", "#15352a", "#486b45"],
    glow: "#b7d68a",
    land: "#07110d",
    landDeep: "#030806",
    accent: "#8fb36b",
  },
  nairobi: {
    sky: ["#1b2a23", "#4b5d3e", "#c9a05b"],
    glow: "#f2d495",
    land: "#122019",
    landDeep: "#07100c",
    accent: "#9a6bb5",
  },
  tokyo: {
    sky: ["#070a18", "#15102e", "#38204a"],
    glow: "#ff4d8d",
    land: "#080912",
    landDeep: "#04040a",
    accent: "#4de1ff",
  },
};

function mulberry32(seed: number) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stars(random: () => number, count: number): string {
  let out = "";
  for (let index = 0; index < count; index += 1) {
    const x = (random() * 800).toFixed(1);
    const y = (random() * 340).toFixed(1);
    const radius = (0.5 + random() * 1.3).toFixed(2);
    const opacity = (0.25 + random() * 0.65).toFixed(2);
    out += `<circle cx="${x}" cy="${y}" r="${radius}" fill="#fff" opacity="${opacity}"/>`;
  }
  return out;
}

function mountainRange(
  random: () => number,
  baseY: number,
  color: string,
  height: number,
  points = 7,
): string {
  const step = 800 / points;
  let path = `M0 ${baseY}`;
  for (let index = 0; index < points; index += 1) {
    const x = index * step + step / 2;
    const y = baseY - height * (0.35 + random() * 0.65);
    path += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  path += ` L800 ${baseY} L800 600 L0 600 Z`;
  return `<path d="${path}" fill="${color}"/>`;
}

function balloon(x: number, y: number, scale: number, color: string, accent: string): string {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path d="M0 -34 C20 -34 30 -18 30 0 C30 18 16 30 0 38 C-16 30 -30 18 -30 0 C-30 -18 -20 -34 0 -34 Z" fill="${color}"/>
    <path d="M0 -34 C8 -34 12 -16 12 2 C12 20 6 32 0 38 C-6 32 -12 20 -12 2 C-12 -16 -8 -34 0 -34 Z" fill="${accent}" opacity=".75"/>
    <path d="M-7 38 L-5 48 L5 48 L7 38" stroke="#2a1a16" stroke-width="1.4" fill="none"/>
    <rect x="-4" y="46" width="8" height="6" rx="1" fill="#2a1a16"/>
  </g>`;
}

function sceneLayer(scene: Scene, random: () => number, palette: Palette): string {
  const { land, landDeep, accent, glow } = palette;
  switch (scene) {
    case "aurora":
      return `<path d="M-40 170 C150 60 330 250 520 120 C640 40 740 120 860 60" stroke="${glow}" stroke-width="26" fill="none" opacity=".32" filter="url(#soft)"/>
        <path d="M-40 210 C170 110 360 280 560 150 C690 70 780 150 880 100" stroke="${accent}" stroke-width="10" fill="none" opacity=".35" filter="url(#soft)"/>
        ${mountainRange(random, 430, landDeep, 110, 6)}
        ${mountainRange(random, 470, land, 70, 9)}
        <path d="M0 470 Q200 450 400 472 T800 462 L800 600 L0 600 Z" fill="#dbe9ea" opacity=".9"/>
        <path d="M0 500 Q240 480 480 502 T800 494" stroke="#8fb3b1" stroke-width="1.2" fill="none" opacity=".5"/>`;
    case "polar":
    case "harbor":
      return `${mountainRange(random, 400, landDeep, 90, 6)}
        <rect y="400" width="800" height="200" fill="#081a22"/>
        <path d="M0 410 Q120 398 240 412 T480 408 T800 414 L800 600 L0 600 Z" fill="#0d2731"/>
        <g stroke="${accent}" stroke-width="3" fill="none" opacity=".8">
          <path d="M120 420 L120 320 L200 320 L200 420"/>
          <path d="M150 320 L150 285 L190 300"/>
          <path d="M600 420 L600 350 L660 350 L660 420"/>
          <path d="M640 350 L640 310"/>
        </g>
        <g fill="${glow}" opacity=".85">
          <circle cx="120" cy="435" r="2.4"/><circle cx="600" cy="445" r="2.4"/>
          <circle cx="680" cy="430" r="1.8"/><circle cx="220" cy="450" r="1.6"/>
        </g>
        <path d="M0 470 Q200 462 400 476 T800 468" stroke="${glow}" stroke-width="1" fill="none" opacity=".25"/>`;
    case "arctic":
      return `${mountainRange(random, 390, landDeep, 70, 5)}
        <rect y="390" width="800" height="210" fill="#0b222c"/>
        <path d="M0 430 Q160 410 320 432 T640 424 T800 436 L800 600 L0 600 Z" fill="#d7e6e6" opacity=".18"/>
        <path d="M0 500 Q180 480 360 510 T800 496 L800 600 L0 600 Z" fill="#e7f0ee" opacity=".75"/>
        <path d="M0 540 Q220 520 420 548 T800 538" stroke="#7fa5a3" stroke-width="1.4" fill="none" opacity=".6"/>
        <circle cx="640" cy="200" r="42" fill="${glow}" opacity=".9"/>
        <circle cx="640" cy="200" r="80" fill="${glow}" opacity=".12"/>`;
    case "snow":
      return `${mountainRange(random, 400, landDeep, 80, 6)}
        <path d="M0 430 Q200 410 400 436 T800 428 L800 600 L0 600 Z" fill="#dbe8e5" opacity=".55"/>
        <g stroke="#0c1a1d" stroke-width="3" fill="none" opacity=".9">
          <path d="M180 500 Q240 410 330 420"/>
          <path d="M330 420 Q390 400 430 470"/>
          <path d="M230 500 Q270 440 330 450"/>
        </g>
        ${stars(random, 18)}`;
    case "mosque":
      return `<circle cx="610" cy="150" r="48" fill="${glow}" opacity=".55"/>
        <g fill="${landDeep}">
          <path d="M0 470 L800 470 L800 600 L0 600 Z"/>
          <path d="M280 470 L280 360 Q400 250 520 360 L520 470 Z"/>
          <circle cx="400" cy="338" r="46"/>
          <rect x="252" y="330" width="16" height="140" rx="6"/>
          <rect x="532" y="330" width="16" height="140" rx="6"/>
          <path d="M244 330 L260 300 L276 330 Z"/>
          <path d="M524 330 L540 300 L556 330 Z"/>
          <rect x="330" y="412" width="22" height="58" rx="11"/>
          <rect x="448" y="412" width="22" height="58" rx="11"/>
        </g>
        <g stroke="${accent}" stroke-width="2" fill="none" opacity=".8">
          <path d="M300 470 Q400 420 500 470"/>
          <path d="M320 470 Q400 432 480 470"/>
        </g>
        <path d="M0 500 Q200 490 400 502 T800 496" stroke="${glow}" stroke-width="1.2" fill="none" opacity=".3"/>`;
    case "bazaar":
      return `<rect y="430" width="800" height="170" fill="${landDeep}"/>
        ${[140, 400, 660]
          .map(
            (x, index) =>
              `<path d="M${x - 90} 430 L${x - 90} 240 Q${x} 160 ${x + 90} 240 L${x + 90} 430 Z" fill="${index % 2 ? land : landDeep}" stroke="${accent}" stroke-width="1.6" opacity=".95"/>`,
          )
          .join("")}
        <g fill="${glow}">
          ${[180, 260, 420, 500, 680, 740]
            .map(
              (x, index) =>
                `<circle cx="${x}" cy="${300 + (index % 3) * 34}" r="7" opacity=".8"/><rect x="${x - 0.8}" y="${270 + (index % 3) * 34}" width="1.6" height="24" fill="${accent}" opacity=".5"/>`,
            )
            .join("")}
        </g>
        <path d="M0 500 Q200 486 400 500 T800 492 L800 600 L0 600 Z" fill="#090504"/>`;
    case "strait":
      return `${mountainRange(random, 360, landDeep, 50, 5)}
        <rect y="370" width="800" height="230" fill="#10232c"/>
        <path d="M0 390 Q140 380 280 392 T560 388 T800 394 L800 600 L0 600 Z" fill="#173540" opacity=".9"/>
        <g stroke="${glow}" stroke-width="2.2" fill="none" opacity=".6">
          <path d="M0 420 Q200 412 400 422 T800 418"/>
          <path d="M0 452 Q180 444 360 456 T800 450"/>
        </g>
        <g fill="${landDeep}">
          <rect x="120" y="300" width="14" height="110"/>
          <rect x="680" y="286" width="14" height="124"/>
          <path d="M120 300 Q400 210 680 286" stroke="${landDeep}" stroke-width="5" fill="none"/>
          <path d="M80 410 L200 410 L180 430 L100 430 Z"/>
          <path d="M620 412 L760 412 L740 434 L640 434 Z"/>
        </g>`;
    case "balloon":
      return `${mountainRange(random, 420, land, 70, 7)}
        ${[
          [170, 190, 0.7, "#d9604c"],
          [300, 250, 0.5, "#f4c27a"],
          [520, 160, 0.9, "#e07a5f"],
          [660, 260, 0.6, "#f2b35c"],
          [430, 120, 0.42, "#c65b7c"],
        ]
          .map(([x, y, scale, color]) =>
            balloon(Number(x), Number(y), Number(scale), String(color), glow),
          )
          .join("")}
        <path d="M0 470 L800 470 L800 600 L0 600 Z" fill="${landDeep}"/>
        <g fill="${land}" opacity=".9">
          <path d="M80 470 L120 380 L150 470 Z"/><path d="M180 470 L210 400 L240 470 Z"/>
          <path d="M560 470 L600 370 L640 470 Z"/><path d="M660 470 L700 410 L740 470 Z"/>
        </g>`;
    case "cappadocia":
      return `${mountainRange(random, 430, landDeep, 60, 6)}
        ${[80, 220, 360, 520, 660, 760]
          .map((x, index) => {
            const height = 150 + random() * 120;
            return `<g fill="${index % 2 ? land : "#2c1c24"}">
              <path d="M${x} 470 L${x + 22} ${470 - height} Q${x + 34} ${470 - height - 24} ${x + 46} ${470 - height} L${x + 70} 470 Z"/>
              <rect x="${x + 26}" y="${440 - height * 0.5}" width="10" height="14" rx="4" fill="${glow}" opacity=".3"/>
            </g>`;
          })
          .join("")}
        <path d="M0 500 Q200 486 400 500 T800 492 L800 600 L0 600 Z" fill="${landDeep}"/>`;
    case "cave":
      return `<path d="M0 480 Q200 300 400 300 Q600 300 800 480 L800 600 L0 600 Z" fill="${landDeep}"/>
        <path d="M120 600 Q260 380 400 380 Q540 380 680 600 Z" fill="${land}"/>
        <g fill="${glow}" opacity=".75">
          <circle cx="300" cy="450" r="5"/><circle cx="380" cy="420" r="4"/>
          <circle cx="470" cy="440" r="6"/><circle cx="540" cy="480" r="4"/>
        </g>
        <g stroke="${accent}" stroke-width="2" opacity=".7">
          <path d="M250 500 Q400 440 560 500"/>
        </g>`;
    case "castle":
      return `${mountainRange(random, 420, landDeep, 60, 5)}
        <path d="M240 470 L280 300 L520 300 L560 470 Z" fill="${land}"/>
        <g fill="${landDeep}">
          <rect x="330" y="220" width="26" height="100"/>
          <rect x="440" y="200" width="30" height="120"/>
          <rect x="360" y="250" width="80" height="70"/>
          <path d="M322 220 L343 190 L364 220 Z"/>
          <path d="M430 200 L455 164 L480 200 Z"/>
          <path d="M360 250 L400 220 L440 250 Z"/>
        </g>
        <circle cx="620" cy="160" r="46" fill="${glow}" opacity=".8"/>
        <path d="M0 500 Q200 486 400 500 T800 492 L800 600 L0 600 Z" fill="${landDeep}"/>`;
    case "valley":
      return `${mountainRange(random, 360, landDeep, 90, 6)}
        ${mountainRange(random, 440, land, 60, 8)}
        <path d="M0 500 Q200 480 400 500 T800 492 L800 600 L0 600 Z" fill="${landDeep}"/>
        ${balloon(650, 170, 0.42, accent, glow)}
        <g stroke="${glow}" stroke-width="1.4" fill="none" opacity=".5">
          <path d="M0 470 Q160 458 320 472 T640 466 T800 474"/>
        </g>`;
    case "angkor":
      return `<circle cx="620" cy="210" r="54" fill="${glow}" opacity=".72"/>
        <g fill="${landDeep}">
          <path d="M0 470 L800 470 L800 600 L0 600 Z"/>
          ${[250, 400, 550]
            .map(
              (x, index) =>
                `<path d="M${x - 48} 470 L${x - 40} 330 Q${x} 270 ${x + 40} 330 L${x + 48} 470 Z"/>
                 <path d="M${x - 40} 360 L${x - 28} 330 L${x - 16} 360 Z" opacity=".8"/>`,
            )
            .join("")}
        </g>
        <path d="M0 500 Q200 486 400 500 T800 492 L800 600 L0 600 Z" fill="#07100f"/>
        <g stroke="${accent}" stroke-width="1.2" fill="none" opacity=".45">
          <path d="M260 500 Q400 470 540 500"/>
        </g>`;
    case "jungle":
    case "faces":
      return `<g fill="${landDeep}">
          <path d="M0 470 L800 470 L800 600 L0 600 Z"/>
          <path d="M170 470 L190 250 Q200 210 220 250 L240 470 Z"/>
          <path d="M540 470 L560 220 Q580 180 600 220 L630 470 Z"/>
          <path d="M250 470 L270 300 Q290 260 310 300 L330 470 Z"/>
        </g>
        <g stroke="${accent}" stroke-width="2" fill="none" opacity=".6">
          <path d="M210 300 Q400 260 580 300"/>
          <path d="M230 360 Q400 330 560 360"/>
        </g>
        ${stars(random, 10)}`;
    case "jacaranda":
      return `<circle cx="600" cy="180" r="70" fill="${glow}" opacity=".55"/>
        ${mountainRange(random, 440, landDeep, 50, 5)}
        <g>
          <rect x="190" y="340" width="18" height="130" fill="${landDeep}"/>
          <circle cx="200" cy="320" r="70" fill="${accent}" opacity=".55"/>
          <circle cx="155" cy="350" r="52" fill="${accent}" opacity=".45"/>
          <circle cx="250" cy="350" r="58" fill="#7d5799" opacity=".55"/>
          <circle cx="205" cy="285" r="42" fill="#b087cd" opacity=".4"/>
        </g>
        <path d="M0 470 Q200 456 400 472 T800 462 L800 600 L0 600 Z" fill="${land}"/>`;
    case "savanna":
      return `<circle cx="610" cy="190" r="62" fill="${glow}" opacity=".8"/>
        <path d="M0 460 Q200 440 400 462 T800 452 L800 600 L0 600 Z" fill="${land}"/>
        <g fill="${landDeep}">
          <rect x="230" y="300" width="10" height="160"/>
          <path d="M235 300 Q160 260 120 320 Q200 300 235 330 Q280 250 340 300 Q290 310 235 330 Z"/>
        </g>
        <g fill="${landDeep}" opacity=".9">
          <rect x="560" y="420" width="8" height="60"/>
          <path d="M564 420 Q520 400 500 430 Q550 420 564 435 Q590 395 620 420 Q590 430 564 435 Z"/>
        </g>
        <g stroke="${accent}" stroke-width="1" fill="none" opacity=".35">
          <path d="M0 500 Q160 486 320 500 T640 494 T800 500"/>
        </g>`;
    case "tokyo":
      return `<rect y="380" width="800" height="220" fill="${landDeep}"/>
        <g fill="${land}">
          ${[
            [40, 300, 80, 300],
            [130, 250, 70, 350],
            [210, 330, 60, 270],
            [280, 210, 90, 390],
            [380, 280, 74, 320],
            [464, 180, 96, 420],
            [570, 300, 70, 300],
            [650, 240, 86, 360],
            [746, 320, 54, 280],
          ]
            .map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>`)
            .join("")}
        </g>
        <g fill="${accent}" opacity=".85">
          ${[
            [60, 330], [150, 280], [230, 360], [310, 240], [410, 310],
            [490, 210], [600, 330], [680, 270], [760, 350],
          ]
            .map(([x, y]) => `<rect x="${x}" y="${y}" width="8" height="26" rx="1"/>`)
            .join("")}
        </g>
        <g stroke="${glow}" stroke-width="1.2" opacity=".35">
          ${Array.from({ length: 18 }, (_, index) => {
            const x = 30 + index * 44;
            return `<path d="M${x} 0 L${x - 40} 600"/>`;
          }).join("")}
        </g>`;
    case "alley":
      return `<rect y="380" width="800" height="220" fill="${landDeep}"/>
        <g fill="${land}">
          <path d="M0 600 L270 380 L330 380 L120 600 Z"/>
          <path d="M800 600 L530 380 L470 380 L680 600 Z"/>
          <rect x="270" y="250" width="260" height="180"/>
        </g>
        <g fill="${accent}">
          ${([
            [300, 300], [360, 280], [420, 310], [480, 286],
          ] as const)
            .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="16"/><rect x="${x - 1}" y="${y - 34}" width="2" height="18" fill="${glow}" opacity=".7"/>`)
            .join("")}
        </g>
        <path d="M380 600 L390 430 L410 430 L420 600 Z" fill="${glow}" opacity=".16"/>`;
    case "skyline":
      return `<rect y="390" width="800" height="210" fill="${landDeep}"/>
        <g fill="${land}">
          ${[
            [20, 280, 60, 320], [90, 220, 54, 380], [155, 310, 70, 290],
            [236, 180, 80, 420], [326, 260, 60, 340], [396, 140, 86, 460],
            [492, 240, 64, 360], [566, 190, 72, 410], [648, 300, 60, 300],
            [718, 230, 62, 370],
          ]
            .map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>`)
            .join("")}
        </g>
        <g fill="${accent}" opacity=".7">
          ${Array.from({ length: 34 }, (_, index) => {
            const x = 30 + (index * 47) % 740;
            const y = 220 + ((index * 73) % 300);
            return `<rect x="${x}" y="${y}" width="4" height="5"/>`;
          }).join("")}
        </g>
        <circle cx="680" cy="110" r="34" fill="${glow}" opacity=".85"/>`;
    default:
      return mountainRange(random, 440, land, 90, 7);
  }
}

export function demoPhotoArt(
  scene: Scene,
  paletteName: keyof typeof PALETTES,
  seed: number,
  caption: string,
): string {
  const palette = PALETTES[paletteName] ?? PALETTES.dawn!;
  const random = mulberry32(seed);
  const [top, mid, bottom] = palette.sky;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${top}"/>
        <stop offset=".55" stop-color="${mid}"/>
        <stop offset="1" stop-color="${bottom}"/>
      </linearGradient>
      <filter id="soft"><feGaussianBlur stdDeviation="7"/></filter>
      <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
      <radialGradient id="vignette" cx=".5" cy=".45" r=".75">
        <stop offset=".55" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity=".45"/>
      </radialGradient>
    </defs>
    <rect width="800" height="600" fill="url(#sky)"/>
    <circle cx="${(140 + random() * 520).toFixed(0)}" cy="${(120 + random() * 130).toFixed(0)}" r="${(24 + random() * 40).toFixed(0)}" fill="${palette.glow}" opacity=".18" filter="url(#soft)"/>
    ${stars(random, scene === "tokyo" || scene === "skyline" || scene === "alley" ? 26 : 46)}
    ${sceneLayer(scene, random, palette)}
    <rect width="800" height="600" fill="url(#vignette)"/>
    <rect width="800" height="600" filter="url(#grain)" opacity=".055"/>
    <g font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="#fff" opacity=".72">
      <text x="38" y="556" font-size="13" letter-spacing="3">${caption.toUpperCase()}</text>
      <text x="38" y="576" font-size="9" letter-spacing="2" opacity=".55">TERRAMIND · LOCAL DEMO FRAME</text>
    </g>
    <rect x="14" y="14" width="772" height="572" fill="none" stroke="#fff" stroke-opacity=".12"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

type DemoSeed = {
  scene: Scene;
  palette: keyof typeof PALETTES;
  fileName: string;
  lat: number;
  lng: number;
  takenAt: string;
  country: string;
  countryCode: string;
  city: string;
  district: string;
  place: string;
  camera: string;
};

/**
 * 24 demo frames across 8 administrative albums / 5 countries.
 * Every image is generated locally as an SVG data URL — the demo works with
 * the network completely off, and never touches IndexedDB or a server.
 */
const SEEDS: DemoSeed[] = [
  /* 俄罗斯 · 摩尔曼斯克 · 列宁区 */
  { scene: "aurora", palette: "aurora", fileName: "murmansk-alyosha.jpg", lat: 68.9706, lng: 33.0748, takenAt: "2026-02-20T09:12:00+03:00", country: "俄罗斯", countryCode: "RU", city: "摩尔曼斯克", district: "列宁区", place: "阿廖沙纪念碑", camera: "SONY A7C · 24mm" },
  { scene: "harbor", palette: "polar", fileName: "murmansk-harbor.jpg", lat: 68.972, lng: 33.08, takenAt: "2026-02-20T19:44:00+03:00", country: "俄罗斯", countryCode: "RU", city: "摩尔曼斯克", district: "列宁区", place: "摩尔曼斯克港", camera: "SONY A7C · 35mm" },
  { scene: "aurora", palette: "aurora", fileName: "murmansk-aurora.jpg", lat: 68.958, lng: 33.06, takenAt: "2026-02-21T23:18:00+03:00", country: "俄罗斯", countryCode: "RU", city: "摩尔曼斯克", district: "列宁区", place: "城郊观测点", camera: "FUJIFILM X-T5 · 16mm" },
  /* 俄罗斯 · 捷里别尔卡 */
  { scene: "arctic", palette: "polar", fileName: "teriberka-beach.jpg", lat: 69.1606, lng: 33.0553, takenAt: "2026-02-22T12:05:00+03:00", country: "俄罗斯", countryCode: "RU", city: "捷里别尔卡", district: "北冰洋岸", place: "捷里别尔卡海滩", camera: "SONY A7C · 24mm" },
  { scene: "snow", palette: "polar", fileName: "teriberka-whale.jpg", lat: 69.163, lng: 33.07, takenAt: "2026-02-22T15:30:00+03:00", country: "俄罗斯", countryCode: "RU", city: "捷里别尔卡", district: "北冰洋岸", place: "鲸骨遗迹", camera: "FUJIFILM X-T5 · 23mm" },
  { scene: "arctic", palette: "bosphorus", fileName: "teriberka-dragon-egg.jpg", lat: 69.15, lng: 33.08, takenAt: "2026-02-22T17:40:00+03:00", country: "俄罗斯", countryCode: "RU", city: "捷里别尔卡", district: "北冰洋岸", place: "龙蛋沙滩", camera: "SONY A7C · 35mm" },
  /* 土耳其 · 伊斯坦布尔 · 法提赫区 */
  { scene: "mosque", palette: "dawn", fileName: "istanbul-hagia-sophia.jpg", lat: 41.0086, lng: 28.9802, takenAt: "2026-02-24T08:20:00+03:00", country: "土耳其", countryCode: "TR", city: "伊斯坦布尔", district: "法提赫区", place: "圣索菲亚", camera: "SONY A7C · 35mm" },
  { scene: "bazaar", palette: "bazaar", fileName: "istanbul-grand-bazaar.jpg", lat: 41.0108, lng: 28.968, takenAt: "2026-02-24T11:40:00+03:00", country: "土耳其", countryCode: "TR", city: "伊斯坦布尔", district: "法提赫区", place: "大巴扎", camera: "FUJIFILM X-T5 · 23mm" },
  { scene: "mosque", palette: "dusk", fileName: "istanbul-suleymaniye.jpg", lat: 41.0162, lng: 28.9641, takenAt: "2026-02-24T17:55:00+03:00", country: "土耳其", countryCode: "TR", city: "伊斯坦布尔", district: "法提赫区", place: "苏莱曼尼耶清真寺", camera: "SONY A7C · 24mm" },
  { scene: "strait", palette: "bosphorus", fileName: "istanbul-bosphorus.jpg", lat: 41.018, lng: 28.973, takenAt: "2026-02-25T09:10:00+03:00", country: "土耳其", countryCode: "TR", city: "伊斯坦布尔", district: "法提赫区", place: "博斯普鲁斯海峡", camera: "iPhone 16 Pro" },
  /* 土耳其 · 卡帕多奇亚 · 格雷梅 */
  { scene: "balloon", palette: "dawn", fileName: "cappadocia-balloons.jpg", lat: 38.6431, lng: 34.8289, takenAt: "2026-02-27T06:05:00+03:00", country: "土耳其", countryCode: "TR", city: "卡帕多奇亚", district: "格雷梅", place: "格雷梅观景台", camera: "SONY A7C · 24mm" },
  { scene: "cappadocia", palette: "cappadocia", fileName: "cappadocia-love-valley.jpg", lat: 38.638, lng: 34.842, takenAt: "2026-02-27T14:30:00+03:00", country: "土耳其", countryCode: "TR", city: "卡帕多奇亚", district: "格雷梅", place: "爱情谷", camera: "FUJIFILM X-T5 · 16mm" },
  { scene: "cave", palette: "dusk", fileName: "cappadocia-cave-hotel.jpg", lat: 38.641, lng: 34.83, takenAt: "2026-02-27T20:10:00+03:00", country: "土耳其", countryCode: "TR", city: "卡帕多奇亚", district: "格雷梅", place: "格雷梅洞穴酒店", camera: "iPhone 16 Pro" },
  /* 土耳其 · 卡帕多奇亚 · 乌奇希萨尔 */
  { scene: "castle", palette: "dusk", fileName: "cappadocia-uchisar-castle.jpg", lat: 38.63, lng: 34.806, takenAt: "2026-02-28T18:12:00+03:00", country: "土耳其", countryCode: "TR", city: "卡帕多奇亚", district: "乌奇希萨尔", place: "乌奇希萨尔城堡", camera: "SONY A7C · 35mm" },
  { scene: "valley", palette: "dawn", fileName: "cappadocia-pigeon-valley.jpg", lat: 38.633, lng: 34.812, takenAt: "2026-02-28T07:25:00+03:00", country: "土耳其", countryCode: "TR", city: "卡帕多奇亚", district: "乌奇希萨尔", place: "鸽子谷", camera: "FUJIFILM X-T5 · 23mm" },
  /* 柬埔寨 · 暹粒 · 吴哥古迹区 */
  { scene: "angkor", palette: "angkor", fileName: "siem-reap-angkor-wat.jpg", lat: 13.4125, lng: 103.867, takenAt: "2026-03-02T05:50:00+07:00", country: "柬埔寨", countryCode: "KH", city: "暹粒", district: "吴哥古迹区", place: "吴哥寺", camera: "SONY A7C · 24mm" },
  { scene: "jungle", palette: "jungle", fileName: "siem-reap-ta-prohm.jpg", lat: 13.4348, lng: 103.889, takenAt: "2026-03-02T10:25:00+07:00", country: "柬埔寨", countryCode: "KH", city: "暹粒", district: "吴哥古迹区", place: "塔布茏寺", camera: "FUJIFILM X-T5 · 16mm" },
  { scene: "faces", palette: "angkor", fileName: "siem-reap-bayon.jpg", lat: 13.4413, lng: 103.859, takenAt: "2026-03-02T16:40:00+07:00", country: "柬埔寨", countryCode: "KH", city: "暹粒", district: "吴哥古迹区", place: "巴戎寺", camera: "SONY A7C · 35mm" },
  /* 肯尼亚 · 内罗毕 · 韦斯特兰兹区 */
  { scene: "jacaranda", palette: "nairobi", fileName: "nairobi-jacaranda.jpg", lat: -1.2635, lng: 36.8035, takenAt: "2026-03-05T09:15:00+03:00", country: "肯尼亚", countryCode: "KE", city: "内罗毕", district: "韦斯特兰兹区", place: "韦斯特兰兹蓝花楹", camera: "SONY A7C · 35mm" },
  { scene: "savanna", palette: "nairobi", fileName: "nairobi-museum.jpg", lat: -1.273, lng: 36.815, takenAt: "2026-03-05T13:40:00+03:00", country: "肯尼亚", countryCode: "KE", city: "内罗毕", district: "韦斯特兰兹区", place: "内罗毕国家博物馆", camera: "FUJIFILM X-T5 · 23mm" },
  { scene: "savanna", palette: "nairobi", fileName: "nairobi-maasai-market.jpg", lat: -1.267, lng: 36.807, takenAt: "2026-03-05T17:05:00+03:00", country: "肯尼亚", countryCode: "KE", city: "内罗毕", district: "韦斯特兰兹区", place: "马赛市场", camera: "iPhone 16 Pro" },
  /* 日本 · 东京 · 新宿区 */
  { scene: "tokyo", palette: "tokyo", fileName: "tokyo-shinjuku-neon.jpg", lat: 35.6938, lng: 139.7034, takenAt: "2026-03-09T21:10:00+09:00", country: "日本", countryCode: "JP", city: "东京", district: "新宿区", place: "歌舞伎町", camera: "SONY A7C · 24mm" },
  { scene: "alley", palette: "tokyo", fileName: "tokyo-omoide-yokocho.jpg", lat: 35.693, lng: 139.699, takenAt: "2026-03-09T22:05:00+09:00", country: "日本", countryCode: "JP", city: "东京", district: "新宿区", place: "思出横丁", camera: "FUJIFILM X-T5 · 23mm" },
  { scene: "skyline", palette: "tokyo", fileName: "tokyo-tocho-night.jpg", lat: 35.689, lng: 139.692, takenAt: "2026-03-10T20:30:00+09:00", country: "日本", countryCode: "JP", city: "东京", district: "新宿区", place: "东京都厅", camera: "SONY A7C · 35mm" },
];

export const demoPhotos: PhotoRecord[] = SEEDS.map((seed, index) => ({
  id: `demo-${String(index + 1).padStart(2, "0")}`,
  fileName: seed.fileName,
  lat: seed.lat,
  lng: seed.lng,
  takenAt: seed.takenAt,
  country: seed.country,
  countryCode: seed.countryCode,
  city: seed.city,
  district: seed.district,
  admin: seed.district,
  place: seed.place,
  camera: seed.camera,
  width: 800,
  height: 600,
  remoteSrc: demoPhotoArt(seed.scene, seed.palette, index * 977 + 13, seed.place),
  geocodeSource: "demo",
  source: "demo",
  demo: true,
}));

export const DEMO_COUNTRY_COUNT = new Set(demoPhotos.map((photo) => photo.country))
  .size;
export const DEMO_DISTRICT_COUNT = new Set(
  demoPhotos.map((photo) => `${photo.city}|${photo.district}`),
).size;
