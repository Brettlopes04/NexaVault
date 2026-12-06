import { NoteDrawingPoint, NoteVectorShape, ShapeType } from '@/types/notes';

// Calculate Euclidean distance between two points
function dist(p1: NoteDrawingPoint, p2: NoteDrawingPoint): number {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

// Perpendicular distance from point p to line segment (a, b)
function distToSegment(p: NoteDrawingPoint, a: NoteDrawingPoint, b: NoteDrawingPoint): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (l2 === 0) return dist(p, a);
  let t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)));
}

export function detectShapeFromPoints(
  points: NoteDrawingPoint[],
  color: string,
  strokeWidth: number
): NoteVectorShape | null {
  if (points.length < 5) return null;

  const start = points[0];
  const end = points[points.length - 1];

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;

  let totalLength = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) totalLength += dist(points[i - 1], p);
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const diagonal = Math.hypot(width, height);

  // If too tiny, skip
  if (diagonal < 15) return null;

  const endToStartDist = dist(start, end);
  const isClosed = endToStartDist < diagonal * 0.35;

  // 1. STRAIGHT LINE DETECTION
  // Check if all points lie within a small perpendicular threshold to the chord (start, end)
  if (!isClosed) {
    let maxDistFromLine = 0;
    for (const p of points) {
      const d = distToSegment(p, start, end);
      if (d > maxDistFromLine) maxDistFromLine = d;
    }

    // Straight line tolerance (max deviation < 12% of length)
    if (maxDistFromLine < diagonal * 0.12 && totalLength < diagonal * 1.3) {
      return {
        id: `shape_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        type: 'line',
        startX: start.x,
        startY: start.y,
        endX: end.x,
        endY: end.y,
        color,
        strokeWidth,
      };
    }
  }

  // 2. CLOSED SHAPES: CIRCLE / RECTANGLE / TRIANGLE
  if (isClosed) {
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const avgRadius = (width + height) / 4;

    // Radius variance test for Circle
    let radiusDiffSum = 0;
    for (const p of points) {
      const r = Math.hypot(p.x - centerX, p.y - centerY);
      radiusDiffSum += Math.abs(r - avgRadius);
    }
    const avgRadiusDiff = radiusDiffSum / points.length;
    const aspectRatio = width / (height || 1);

    // If radius variation is small and aspect ratio is reasonably square -> Circle
    if (avgRadiusDiff < avgRadius * 0.22 && aspectRatio > 0.65 && aspectRatio < 1.55) {
      return {
        id: `shape_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        type: 'circle',
        startX: minX,
        startY: minY,
        endX: maxX,
        endY: maxY,
        color,
        strokeWidth,
        fill: 'transparent',
      };
    }

    // Corner count detection for Rectangle (4 corners) vs Triangle (3 corners)
    // Find significant angle changes along simplified path
    const corners: NoteDrawingPoint[] = [];
    const step = Math.max(2, Math.floor(points.length / 20));

    for (let i = step; i < points.length - step; i += step) {
      const pPrev = points[i - step];
      const pCurr = points[i];
      const pNext = points[i + step];

      const angle1 = Math.atan2(pCurr.y - pPrev.y, pCurr.x - pPrev.x);
      const angle2 = Math.atan2(pNext.y - pCurr.y, pNext.x - pCurr.x);
      let diff = Math.abs(angle2 - angle1);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;

      if (diff > 0.8 && diff < 2.4) {
        // Significant corner
        if (corners.length === 0 || dist(pCurr, corners[corners.length - 1]) > diagonal * 0.2) {
          corners.push(pCurr);
        }
      }
    }

    if (corners.length === 3) {
      return {
        id: `shape_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        type: 'triangle',
        startX: minX,
        startY: minY,
        endX: maxX,
        endY: maxY,
        color,
        strokeWidth,
        fill: 'transparent',
      };
    }

    // Default closed shape fallback: clean Rectangle
    return {
      id: `shape_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'rectangle',
      startX: minX,
      startY: minY,
      endX: maxX,
      endY: maxY,
      color,
      strokeWidth,
      fill: 'transparent',
    };
  }

  return null;
}
