import type { Geometry, Position } from 'geojson';
import type { LngLat } from '../map/cutout';
import type { ObjectKind } from './model';

export function kindOfGeometry(g: Geometry): Exclude<ObjectKind, 'label'> {
  switch (g.type) {
    case 'Point':
    case 'MultiPoint':
      return 'point';
    case 'LineString':
    case 'MultiLineString':
      return 'line';
    default:
      return 'area';
  }
}

function ringArea(ring: Position[]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const p = ring[i] as Position;
    const q = ring[j] as Position;
    a += (q[0] as number) * (p[1] as number) - (p[0] as number) * (q[1] as number);
  }
  return a / 2;
}

function ringCentroid(ring: Position[]): LngLat {
  let cx = 0;
  let cy = 0;
  const a = ringArea(ring);
  if (Math.abs(a) < 1e-12) {
    const first = ring[0] ?? [0, 0];
    return [first[0] as number, first[1] as number];
  }
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const p = ring[i] as Position;
    const q = ring[j] as Position;
    const f = (q[0] as number) * (p[1] as number) - (p[0] as number) * (q[1] as number);
    cx += ((q[0] as number) + (p[0] as number)) * f;
    cy += ((q[1] as number) + (p[1] as number)) * f;
  }
  return [cx / (6 * a), cy / (6 * a)];
}

function lineLength(line: Position[]): number {
  let len = 0;
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1] as Position;
    const q = line[i] as Position;
    len += Math.hypot((q[0] as number) - (p[0] as number), (q[1] as number) - (p[1] as number));
  }
  return len;
}

/** Where an object's point symbol or label goes: the point, the middle of the longest line,
 * or the centroid of the largest polygon. */
export function anchorOf(g: Geometry): LngLat {
  switch (g.type) {
    case 'Point':
      return [g.coordinates[0] as number, g.coordinates[1] as number];
    case 'MultiPoint': {
      const p = g.coordinates[0] ?? [0, 0];
      return [p[0] as number, p[1] as number];
    }
    case 'LineString':
    case 'MultiLineString': {
      const lines = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
      const longest = lines.reduce((a, b) => (lineLength(b) > lineLength(a) ? b : a));
      const mid = longest[Math.floor(longest.length / 2)] ?? [0, 0];
      return [mid[0] as number, mid[1] as number];
    }
    case 'Polygon':
    case 'MultiPolygon': {
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      const outer = polys
        .map((p) => p[0] ?? [])
        .reduce((a, b) => (Math.abs(ringArea(b)) > Math.abs(ringArea(a)) ? b : a));
      return ringCentroid(outer);
    }
    case 'GeometryCollection': {
      const first = g.geometries[0];
      return first ? anchorOf(first) : [0, 0];
    }
  }
}

export function bbox(g: Geometry): [number, number, number, number] {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const visit = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      const [x, y] = c as [number, number];
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    } else if (Array.isArray(c)) c.forEach(visit);
  };
  if (g.type === 'GeometryCollection') {
    for (const x of g.geometries) visit(bboxCoords(x));
  } else visit(g.coordinates);
  return [minX, minY, maxX, maxY];
}

function bboxCoords(g: Geometry): unknown {
  return g.type === 'GeometryCollection' ? g.geometries.map(bboxCoords) : g.coordinates;
}
