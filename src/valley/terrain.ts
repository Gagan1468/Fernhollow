import * as THREE from 'three';

export interface ValleyPathData {
  curve: THREE.CatmullRomCurve3;
  samples: THREE.Vector3[];
}

// Builds a closed, gently winding nocturnal valley flight path
export function createValleyPath(): ValleyPathData {
  const controlPoints: THREE.Vector3[] = [];
  const count = 24;
  const baseRadius = 110;

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const radialWave =
      Math.sin(theta * 3.0) * 20 +
      Math.cos(theta * 5.0 + 0.7) * 9;
    const r = baseRadius + radialWave;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r * 1.15;
    // Gentle elevation undulation through the valley
    const y = 3.2 + Math.sin(theta * 4.0 + 0.4) * 1.3 + Math.cos(theta * 2.0) * 0.8;
    controlPoints.push(new THREE.Vector3(x, y, z));
  }

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
  const samples = curve.getSpacedPoints(360);
  return { curve, samples };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Deterministic multi-octave organic valley topography
export function getTerrainHeight(
  x: number,
  z: number,
  pathSamples: THREE.Vector3[]
): { groundY: number; distToPath: number; pathBaseY: number } {
  let minSq = Infinity;
  let nearestY = 3.0;

  for (let i = 0; i < pathSamples.length; i += 2) {
    const p = pathSamples[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const sq = dx * dx + dz * dz;
    if (sq < minSq) {
      minSq = sq;
      nearestY = p.y;
    }
  }

  const dist = Math.sqrt(minSq);

  // Sunken meadow floor near the path, rising into flanking ridges on either side
  const slopeRise = smoothstep(3.0, 44.0, dist) * 14.5;
  const outerRidge = smoothstep(36.0, 78.0, dist) * 12.0;

  const undulation =
    Math.sin(x * 0.055 + z * 0.04) * 1.4 +
    Math.cos(z * 0.08 - x * 0.05) * 0.9 +
    Math.sin((x + z) * 0.14) * 0.38;

  // Keep the meadow floor right under the camera smoothly cleared below eye level
  const floorBase = nearestY - 2.45;
  const groundY = floorBase + slopeRise + outerRidge + undulation * smoothstep(1.8, 12.0, dist);

  return { groundY, distToPath: dist, pathBaseY: nearestY };
}
