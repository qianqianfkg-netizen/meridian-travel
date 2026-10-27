/**
 * Curated, hot-linkable hero photography for the ten built-in dossiers.
 *
 * All files live on Wikimedia Commons (free licences, real photographs).
 * The frontend always treats these as best-effort: an `onError` falls back
 * to the local topographic SVG in `public/art`.
 */
export const CURATED_COUNTRY_IMAGES: Record<string, string> = {
  JP: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/Yasaka-dori_early_morning_with_street_lanterns_and_the_Tower_of_Yasaka_%28Hokan-ji_Temple%29%2C_Kyoto%2C_Japan.jpg/1920px-Yasaka-dori_early_morning_with_street_lanterns_and_the_Tower_of_Yasaka_%28Hokan-ji_Temple%29%2C_Kyoto%2C_Japan.jpg",
  TR: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6b/Modern_Istanbul_skyline_at_sunset.jpg/1920px-Modern_Istanbul_skyline_at_sunset.jpg",
  KH: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/25/Angkor_Wat_with_its_reflection_%28cropped%29.jpg/1920px-Angkor_Wat_with_its_reflection_%28cropped%29.jpg",
  KE: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/Maasai_Mara_savanna_landscape%2C_Kenya.jpg/1920px-Maasai_Mara_savanna_landscape%2C_Kenya.jpg",
  LA: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/Temple_Wat_Xieng_Thong_-_Luang_Prabang_-_Laos.jpg/1920px-Temple_Wat_Xieng_Thong_-_Luang_Prabang_-_Laos.jpg",
  PE: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Machu_Picchu%2C_Per%C3%BA%2C_2015-07-30%2C_DD_47.JPG/1920px-Machu_Picchu%2C_Per%C3%BA%2C_2015-07-30%2C_DD_47.JPG",
  IS: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Kirkjufell%2C_Iceland%2C_20240714_1631_0713.jpg/1920px-Kirkjufell%2C_Iceland%2C_20240714_1631_0713.jpg",
  FR: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/Eiffel_tower_from_trocadero.jpg/1920px-Eiffel_tower_from_trocadero.jpg",
  IT: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Colosseum_of_Rome_and_Roman_forum.jpg/1920px-Colosseum_of_Rome_and_Roman_forum.jpg",
  MA: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/MEDINA_MARRAKECH_MOROCCO_APRIL_2013_%288894270642%29.jpg/1920px-MEDINA_MARRAKECH_MOROCCO_APRIL_2013_%288894270642%29.jpg",
};

export function curatedCountryImage(code: string): string | undefined {
  return CURATED_COUNTRY_IMAGES[code.toUpperCase()];
}

export function isWikimediaImage(url?: string) {
  if (!url) return false;
  return /(^|\.)wikimedia\.org\//i.test(url);
}
