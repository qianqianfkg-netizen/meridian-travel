import { z } from "zod";

/**
 * Real hero photography for countries that are not in the ten curated
 * dossiers. We never trust an LLM with a URL: the model only supplies the
 * English country name, and this module resolves a real Wikimedia Commons
 * image with a short, bounded search.
 */
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const BAD_TITLE =
  /(map|flag|coat[_\s-]?of[_\s-]?arms|logo|diagram|locator|seal|emblem|satellite|chart|graph|banner|screenshot|icon)/i;
const GOOD_TITLE =
  /(landscape|skyline|panorama|view|temple|mountain|city|sunset|sunrise|beach|river|nature|street|reflection|lake|desert|coast|park|valley)/i;

const CommonsResponseSchema = z.object({
  query: z
    .object({
      pages: z
        .array(
          z.object({
            title: z.string(),
            imageinfo: z
              .array(
                z.object({
                  thumburl: z.string().optional(),
                  url: z.string().optional(),
                  width: z.number().optional(),
                  height: z.number().optional(),
                  mime: z.string().optional(),
                }),
              )
              .optional(),
          }),
        )
        .optional(),
    })
    .optional(),
});

export type CountryImage = {
  url: string;
  credit: string;
  title: string;
};

function cleanUrl(value: string) {
  try {
    const url = new URL(value);
    url.search = "";
    return url.toString();
  } catch {
    return value;
  }
}

function score(
  title: string,
  width: number,
  height: number,
  nameEn: string,
  index: number,
) {
  const ratio = width / height;
  let value = 100 - index * 4;
  if (GOOD_TITLE.test(title)) value += 12;
  const token = (nameEn.split(/\s+/)[0] ?? "").replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
  if (token && new RegExp(token, "i").test(title)) value += 8;
  if (ratio >= 1.5) value += 6;
  if (ratio >= 1.9) value += 3;
  value += Math.min(10, Math.floor(width / 800));
  return value;
}

async function searchCommons(
  term: string,
  nameEn: string,
): Promise<CountryImage | null> {
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: `filetype:bitmap ${term}`,
    gsrnamespace: "6",
    gsrlimit: "10",
    prop: "imageinfo",
    iiprop: "url|size|mime",
    iiurlwidth: "1920",
    format: "json",
    formatversion: "2",
  });

  const response = await fetch(`${COMMONS_API}?${params.toString()}`, {
    signal: AbortSignal.timeout(3500),
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "User-Agent": "Meridian/1.0 (country briefing image resolver)",
    },
  });
  if (!response.ok) return null;
  const parsed = CommonsResponseSchema.parse(await response.json());
  const pages = parsed.query?.pages ?? [];
  const candidates = pages
    .flatMap((page, index) => {
      const info = page.imageinfo?.[0];
      if (!info) return [];
      const width = info.width ?? 0;
      const height = info.height ?? 0;
      if (width < 1200 || height <= 0) return [];
      if (width / height < 1.15) return [];
      if (info.mime && !/^image\/(jpeg|png|webp)$/i.test(info.mime)) return [];
      if (BAD_TITLE.test(page.title)) return [];
      const url = info.thumburl ?? info.url;
      if (!url || !/^https:\/\//i.test(url)) return [];
      return [
        {
          url: cleanUrl(url),
          title: page.title,
          width,
          height,
          score: score(page.title, width, height, nameEn, index),
        },
      ];
    })
    .sort((a, b) => b.score - a.score);

  const best = candidates[0];
  if (!best) return null;
  return { url: best.url, credit: "Wikimedia Commons", title: best.title };
}

export async function resolveCountryImage(
  nameEn: string | undefined,
  countryName: string,
): Promise<CountryImage | null> {
  const english = (nameEn ?? "").trim();
  const terms = english
    ? [`${english} landscape`, `${english} skyline`, `${english} landmark`]
    : [`${countryName} landscape`];

  for (const term of terms) {
    try {
      const found = await searchCommons(term, english || countryName);
      if (found) return found;
    } catch (error) {
      console.warn(`[briefing] image search failed for ${term}`, error);
    }
  }
  return null;
}

export function isUsableImageUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}
