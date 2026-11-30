import type { MultiPolygon, Polygon } from 'geojson'

export function fetchPolygon(url: string): Promise<Polygon | MultiPolygon | undefined> {
  return fetch(url)
    .then(async (r) => {
      if (r.ok) {
        return await r.json() as Polygon | MultiPolygon
      }
      return undefined
    })
    .catch(() => undefined)
}
