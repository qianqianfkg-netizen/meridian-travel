import type { Coordinates, GeoEntity } from "@/types/schema";

const EARTH_RADIUS_KM = 6371.0088;

export function toRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance in kilometres. */
export function haversineKm(a: Coordinates, b: Coordinates) {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Straight-line distance with a 1.3 road winding factor. */
export function roadDistanceKm(a: Coordinates, b: Coordinates) {
  return haversineKm(a, b) * 1.3;
}

export function estimateMinutes(km: number, speedKmh = 35) {
  return Math.max(1, Math.round((km / speedKmh) * 60));
}

export function bboxOf(points: Coordinates[]): [[number, number], [number, number]] {
  const lngs = points.map((point) => point.lng);
  const lats = points.map((point) => point.lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

export function centerOf(points: Coordinates[]): Coordinates {
  const count = points.length || 1;
  return {
    lng: points.reduce((sum, point) => sum + point.lng, 0) / count,
    lat: points.reduce((sum, point) => sum + point.lat, 0) / count,
  };
}

export function routeStats(points: Coordinates[]) {
  let distanceKm = 0;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    if (previous && current) distanceKm += roadDistanceKm(previous, current);
  }
  return { distanceKm, durationMin: estimateMinutes(distanceKm) };
}

export function entityToFeature(entity: GeoEntity) {
  return {
    type: "Feature" as const,
    geometry: {
      type: "Point" as const,
      coordinates: [entity.coordinates.lng, entity.coordinates.lat] as [
        number,
        number,
      ],
    },
    properties: {
      id: entity.id,
      name: entity.name,
      category: entity.category,
    },
  };
}
