/** Scope resolution uses reference-directory records only, never inferred observations. */
export type AtlasReferencePoint = Readonly<{ id: string; name: string; lat: number; lon: number }>;
export type AtlasReferenceCity = AtlasReferencePoint & Readonly<{ country: string; region: string }>;
export type AtlasReferenceFacility = AtlasReferencePoint & Readonly<{ city: string; type: string }>;
export type AtlasScopeLevel = "global" | "national" | "facility";

export function resolveAtlasLocalScope<C extends AtlasReferenceCity, F extends AtlasReferenceFacility>(
  cities: readonly C[],
  facilities: readonly F[],
  selection: Readonly<{ country: string; region: string; city: string; facility: string; facilityType: string }>,
) {
  const countryCities = cities.filter(city => city.country === selection.country);
  const regions = [...new Set(countryCities.map(city => city.region))].sort((a, b) => a.localeCompare(b));
  const region = regions.includes(selection.region) ? selection.region : "";
  // An invalid nonempty region must not silently broaden the requested scope.
  const regionCities = selection.region && !region ? [] : region ? countryCities.filter(city => city.region === region) : countryCities;
  const city = regionCities.find(item => item.id === selection.city);
  const cityFacilities = city ? facilities.filter(item => item.city === city.id) : [];
  const matchingFacilities = cityFacilities.filter(item => selection.facilityType === "All" || item.type === selection.facilityType);
  const facility = matchingFacilities.find(item => item.id === selection.facility);
  return { countryCities, regions, region, cities: regionCities, city, facilities: matchingFacilities, facility, cityFacilities };
}

export function atlasReferenceCamera(level: AtlasScopeLevel, country: AtlasReferencePoint, city?: AtlasReferencePoint, facility?: AtlasReferencePoint) {
  if (level === "facility" && facility) return { point: facility, effectiveLevel: "facility" as const, zoom: 17, range: 1400, tilt: 55 };
  if (level !== "global" && city) return { point: city, effectiveLevel: "national" as const, zoom: 10, range: 750000, tilt: 0 };
  return { point: country, effectiveLevel: "global" as const, zoom: 5, range: 14000000, tilt: 0 };
}
