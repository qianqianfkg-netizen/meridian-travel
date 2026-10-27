import type { PhotoRecord } from "@/types/schema";

/** Where a 「城市 · 行政区」 label came from, in degradation order. */
export type GeocodeSource = "dictionary" | "online" | "offline" | "cache" | "demo" | "none";

export type ScanStats = {
  /** Every candidate file that entered the scanner. */
  scanned: number;
  /** Photos with valid GPS that were accepted. */
  located: number;
  /** Photos parsed successfully but without GPS. */
  ignored: number;
  /** Decode / EXIF / size failures. */
  failed: number;
  /** Hidden files, macOS metadata and unsupported extensions. */
  skipped: number;
  added: number;
  updated: number;
};

export const EMPTY_SCAN_STATS: ScanStats = {
  scanned: 0,
  located: 0,
  ignored: 0,
  failed: 0,
  skipped: 0,
  added: 0,
  updated: 0,
};

/** Stage-1 output: a ~13 km spatial cell collapsed to its centre. */
export type SpatialCluster = {
  id: string;
  lat: number;
  lng: number;
  photos: PhotoRecord[];
  /** Offline dictionary hit at the cell centre, if any. */
  place?: ResolvedPlace;
};

export type ResolvedPlace = {
  country: string;
  countryCode?: string;
  city: string;
  district: string;
  source: GeocodeSource;
};

/**
 * A city/district album — the unit rendered on the globe and opened in the
 * right-hand drawer. The cover is always the earliest photo in the bucket.
 */
export type AlbumBucket = {
  id: string;
  key: string;
  country: string;
  countryCode?: string;
  city: string;
  district: string;
  /** 「伊斯坦布尔 · 法提赫区」 */
  label: string;
  /** 「土耳其 · 4 张」 */
  sublabel: string;
  lat: number;
  lng: number;
  photos: PhotoRecord[];
  count: number;
  cover?: string;
  dateFrom?: string;
  dateTo?: string;
  places: string[];
  geocodeSource: GeocodeSource;
};

/** A marker produced by Supercluster: either one album or a merged card. */
export type GlobeMarker =
  | {
      kind: "album";
      id: string;
      lat: number;
      lng: number;
      bucket: AlbumBucket;
    }
  | {
      kind: "cluster";
      id: string;
      lat: number;
      lng: number;
      title: string;
      sublabel: string;
      count: number;
      regions: number;
      countries: string[];
      cover?: string;
      /** Supercluster's suggested zoom for splitting this card. */
      expansionZoom: number;
    };

export type ClusterIndex = {
  getMarkers: (zoom: number) => GlobeMarker[];
};
