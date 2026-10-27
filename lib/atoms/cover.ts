import { hashString, type AtomVisualTheme } from "@/lib/atoms/atom-utils";

/**
 * In-house art covers.
 *
 * Every atom card renders `images[]` first and swaps to this SVG on `onError`
 * (or when the CDN is unreachable). The cover carries the name, the city, the
 * lat/lng grid and a theme-specific silhouette, so a blocked network degrades
 * into an editorial placeholder instead of a broken-image icon.
 */

type CoverArgs = {
  name: string;
  city?: string;
  country?: string;
  lat?: number;
  lng?: number;
  kind?: "attraction" | "restaurant";
  theme?: AtomVisualTheme;
  /** Render a compact variant for 64–96px thumbnails. */
  compact?: boolean;
};

const PALETTES: Record<
  AtomVisualTheme,
  { accent: string; ink: string; paper: string; tint: string }
> = {
  sacred: { accent: "#c25a3e", ink: "#20231f", paper: "#f4ede2", tint: "#e8d3bc" },
  temple: { accent: "#7a7c46", ink: "#1f241f", paper: "#f1eee0", tint: "#dcd8b8" },
  safari: { accent: "#b98234", ink: "#221f18", paper: "#f5efe0", tint: "#e6d3ae" },
  kyoto: { accent: "#b4472f", ink: "#20211d", paper: "#f4eee3", tint: "#e3cdbd" },
  city: { accent: "#53616d", ink: "#1d2226", paper: "#eef0ee", tint: "#ccd6d6" },
  food: { accent: "#a9573c", ink: "#221d19", paper: "#f6eee2", tint: "#e8cfb7" },
  coffee: { accent: "#7a5a3a", ink: "#211c17", paper: "#f3ecdf", tint: "#ddc7a9" },
  market: { accent: "#7b5a6d", ink: "#211d21", paper: "#f2ece6", tint: "#ddc9d3" },
  nature: { accent: "#5c7359", ink: "#1d241f", paper: "#eff1e7", tint: "#cfd9bf" },
};

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function coordLabel(lat?: number, lng?: number) {
  if (typeof lat !== "number" || typeof lng !== "number") {
    return "COORDINATES PENDING";
  }
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(4)}°${ns} · ${Math.abs(lng).toFixed(4)}°${ew}`;
}

function silhouette(theme: AtomVisualTheme, accent: string) {
  switch (theme) {
    case "sacred":
      return `
        <g fill="${accent}" opacity="0.16">
          <path d="M96 332V232h10v100zM90 232l11-18 11 18z" />
          <path d="M534 332V236h10v96zM528 236l11-18 11 18z" />
          <path d="M176 332v-84c0-44 34-70 72-70s72 26 72 70v84z" />
          <path d="M248 178c-7-8-7-16 0-24 7 8 7 16 0 24z" />
          <rect x="184" y="300" width="128" height="32" rx="16" />
          <path d="M352 332v-62c0-30 22-48 48-48s48 18 48 48v62z" />
        </g>
        <g fill="${accent}" opacity="0.09">
          <rect x="330" y="312" width="150" height="20" rx="10" />
          <rect x="146" y="316" width="120" height="16" rx="8" />
        </g>`;
    case "temple":
      return `
        <g fill="${accent}" opacity="0.16">
          <path d="M150 332v-42l36-24 36 24v42zM222 332v-58l30-20 30 20v58zM282 332v-44l26-18 26 18v44z" />
          <path d="M330 332v-70l34-24 34 24v70zM398 332v-50l28-20 28 20v50zM454 332v-36l22-16 22 16v36z" />
          <rect x="128" y="330" width="388" height="6" rx="3" />
        </g>
        <g fill="${accent}" opacity="0.08">
          <path d="M96 336c32-20 60-20 88 0zM520 336c28-18 52-18 76 0z" />
        </g>`;
    case "safari":
      return `
        <g fill="${accent}" opacity="0.14">
          <path d="M470 318V206c0-10 8-18 18-18h4v130z" />
          <path d="M470 214c-56-30-104-12-134 20 46-14 90-8 134 12zM492 210c52-32 98-16 124 14-42-14-84-10-124 10z" />
          <path d="M92 318c18-46 52-66 96-66s78 20 96 66z" />
          <circle cx="160" cy="176" r="34" />
        </g>
        <g fill="${accent}" opacity="0.08">
          <rect x="56" y="318" width="528" height="10" rx="5" />
        </g>`;
    case "kyoto":
      return `
        <g fill="${accent}" opacity="0.16">
          <path d="M226 332v-26h22v26zM248 306v-16h20v-12l14-10 14 10v12h20v16z" />
          <path d="M292 306v-20h16v-14l12-9 12 9v14h16v20z" />
          <path d="M356 332v-26h20v24h22v-44h16v-14l12-9 12 9v14h16v44h20v16z" />
          <rect x="196" y="330" width="252" height="6" rx="3" />
        </g>
        <g fill="${accent}" opacity="0.08">
          <path d="M120 336c20-14 40-14 60 0zM470 336c22-16 44-16 66 0z" />
          <circle cx="500" cy="196" r="26" />
        </g>`;
    case "food":
      return `
        <g fill="${accent}" opacity="0.15">
          <ellipse cx="320" cy="300" rx="190" ry="34" />
          <ellipse cx="320" cy="292" rx="132" ry="22" opacity="0.5" />
          <path d="M292 258c-14-16 14-24 0-42 22 8 22 26 0 42zM320 252c-14-18 16-26 0-46 24 10 24 30 0 46zM348 258c-14-16 14-24 0-42 22 8 22 26 0 42z" />
        </g>
        <g stroke="${accent}" stroke-width="3" opacity="0.12" fill="none">
          <path d="M180 332V240M172 240h16M180 332l-10-8M180 332l10-8" />
          <path d="M460 332V240M460 240v40c0 8 12 8 12 0v-40" />
        </g>`;
    case "coffee":
      return `
        <g fill="${accent}" opacity="0.15">
          <path d="M220 250h160v46c0 26-20 40-48 40h-64c-28 0-48-14-48-40z" />
          <path d="M380 258h26c16 0 26 12 26 26s-10 26-26 26h-26z" />
          <ellipse cx="300" cy="250" rx="80" ry="12" opacity="0.5" />
        </g>
        <g stroke="${accent}" stroke-width="3" opacity="0.12" fill="none">
          <path d="M276 226c-12-14 12-22 0-38M308 226c-12-14 12-22 0-38M340 226c-12-14 12-22 0-38" />
        </g>`;
    case "market":
      return `
        <g fill="${accent}" opacity="0.15">
          <path d="M120 240h400l-24 54H144z" />
          <path d="M144 294h352v38H144z" />
          <path d="M160 240v-18h320v18z" />
          <path d="M120 240l24-18h352l24 18z" opacity="0.6" />
        </g>
        <g stroke="${accent}" stroke-width="3" opacity="0.1" fill="none">
          <path d="M200 332v-38M280 332v-38M360 332v-38M440 332v-38" />
        </g>`;
    case "nature":
      return `
        <g fill="${accent}" opacity="0.14">
          <path d="M96 332l124-150 92 150zM316 332l112-126 112 126z" />
          <path d="M420 332l58-74 54 74z" opacity="0.6" />
          <circle cx="506" cy="150" r="34" opacity="0.5" />
        </g>`;
    default:
      return `
        <g fill="${accent}" opacity="0.14">
          <path d="M112 332v-78h42v78zM158 332v-124h54v124zM218 332v-92h40v92zM264 332v-150h58v150zM328 332v-104h46v104zM380 332v-70h38v70zM424 332v-132h52v132zM482 332v-88h46v88z" />
        </g>
        <g fill="${accent}" opacity="0.08">
          <rect x="80" y="330" width="480" height="6" rx="3" />
        </g>`;
  }
}

export function buildAtomCoverSvg(args: CoverArgs) {
  const theme = args.theme ?? (args.kind === "restaurant" ? "food" : "city");
  const palette = PALETTES[theme];
  const accent = palette.accent;
  const compact = Boolean(args.compact);
  const seed = hashString(`${args.name}|${args.city ?? ""}|${theme}`);
  const crossX = 96 + (seed % 420);
  const crossY = 110 + (seed % 160);
  const name = escapeXml(args.name);
  const city = escapeXml(
    [args.city, args.country].filter(Boolean).join(" · ") || "DESTINATION",
  );
  const coords = escapeXml(coordLabel(args.lat, args.lng));
  const nameSize = args.name.length > 16 ? 28 : args.name.length > 10 ? 33 : 40;
  const kicker = args.kind === "restaurant" ? "TABLE NOTE" : "FIELD NOTE";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="640" height="400" role="img" aria-label="${name}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.paper}" />
      <stop offset="58%" stop-color="${palette.paper}" />
      <stop offset="100%" stop-color="${palette.tint}" />
    </linearGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M40 0H0v40" fill="none" stroke="${palette.ink}" stroke-opacity="0.13" stroke-width="1" />
    </pattern>
    <radialGradient id="glow" cx="78%" cy="18%" r="55%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.24" />
      <stop offset="100%" stop-color="${accent}" stop-opacity="0" />
    </radialGradient>
    <clipPath id="frame"><rect x="1" y="1" width="638" height="398" rx="18" /></clipPath>
  </defs>
  <g clip-path="url(#frame)">
    <rect width="640" height="400" fill="url(#sky)" />
    <rect width="640" height="400" fill="url(#grid)" />
    <rect width="640" height="400" fill="url(#glow)" />
    ${silhouette(theme, accent)}
    <g stroke="${accent}" stroke-opacity="0.4" stroke-width="1">
      <path d="M${crossX} ${crossY - 9}v18M${crossX - 9} ${crossY}h18" />
      <circle cx="${crossX}" cy="${crossY}" r="3" fill="none" />
    </g>
    <path d="M40 326h560" stroke="${palette.ink}" stroke-opacity="0.22" />
    <text x="40" y="64" fill="${accent}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="12" letter-spacing="4">${kicker} · MERIDIAN</text>
    <text x="40" y="212" fill="${palette.ink}" font-family="Iowan Old Style,Palatino,serif" font-size="${nameSize}" font-weight="600">${name}</text>
    <text x="40" y="248" fill="${palette.ink}" fill-opacity="0.62" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="13" letter-spacing="2.4">${city}</text>
    <text x="40" y="374" fill="${palette.ink}" fill-opacity="0.55" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="12" letter-spacing="1.6">${coords}</text>
    <text x="600" y="374" text-anchor="end" fill="${accent}" fill-opacity="0.8" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="11" letter-spacing="2">ATOM / ${String(seed % 999).padStart(3, "0")}</text>
    ${
      compact
        ? ""
        : `<text x="40" y="298" fill="${palette.ink}" fill-opacity="0.4" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="10" letter-spacing="2">NO SIGNAL · IN-HOUSE ART COVER</text>`
    }
  </g>
  <rect x="1" y="1" width="638" height="398" rx="18" fill="none" stroke="${palette.ink}" stroke-opacity="0.16" />
</svg>`;
}

export function atomCoverDataUri(args: CoverArgs) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    buildAtomCoverSvg(args),
  )}`;
}
