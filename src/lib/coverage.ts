import map from "../data/portugal-mainland.json";
import locations from "../data/coverage-locations.json";

// Localities confirmed by the client on 13 December 2026.
// Coordinates represent approximate locality centres, never addresses of works.
export const coverageLocations = locations;
export const coverageAreas = [
  { id: "norte", name: "Norte" },
  { id: "centro", name: "Centro" },
  { id: "lisboa", name: "Lisboa" },
  { id: "alentejo", name: "Alentejo" },
].map((area) => ({
  ...area,
  count: locations.filter((place) => place.region === area.id).length,
}));

export function projectMapPoint(coordinates: number[]) {
  const p = map.projection;
  return {
    x: p.offsetX + (coordinates[0] - p.minLon) * p.cos * p.scale,
    y: p.offsetY + (p.maxLat - coordinates[1]) * p.scale,
  };
}
