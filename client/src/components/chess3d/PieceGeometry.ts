import * as THREE from 'three';

function lathe(points: Array<[number, number]>, segments = 28): THREE.LatheGeometry {
  const vecs = points.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

export interface PieceMeshCache {
  pawn: THREE.LatheGeometry;
  rook: THREE.LatheGeometry;
  knightBase: THREE.LatheGeometry;
  knightHead: THREE.ExtrudeGeometry;
  bishop: THREE.LatheGeometry;
  queen: THREE.LatheGeometry;
  king: THREE.LatheGeometry;
  collar: THREE.TorusGeometry;
}

let cached: PieceMeshCache | null = null;

export function getPieceGeometries(): PieceMeshCache {
  if (cached) return cached;

  // Classic Staunton silhouettes sculpted cleanly with LatheGeometry
  const pawn = lathe([
    [0.01, 0], [0.27, 0], [0.27, 0.05], [0.23, 0.08], [0.20, 0.14],
    [0.14, 0.25], [0.11, 0.42], [0.16, 0.46], [0.13, 0.50],
    [0.09, 0.52], [0.145, 0.60], [0.15, 0.67], [0.11, 0.74], [0.001, 0.77],
  ]);

  const rook = lathe([
    [0.01, 0], [0.30, 0], [0.30, 0.06], [0.25, 0.10], [0.22, 0.18],
    [0.18, 0.36], [0.165, 0.58], [0.22, 0.64], [0.23, 0.74],
    [0.21, 0.76], [0.16, 0.76], [0.15, 0.68], [0.001, 0.68],
  ]);

  const knightBase = lathe([
    [0.01, 0], [0.30, 0], [0.30, 0.06], [0.25, 0.10], [0.22, 0.16],
    [0.18, 0.24], [0.001, 0.25],
  ]);

  // Sculpted stylized knight horse head silhouette
  const shape = new THREE.Shape();
  shape.moveTo(-0.14, 0.20);
  shape.lineTo(0.14, 0.20);
  shape.quadraticCurveTo(0.20, 0.38, 0.12, 0.54);
  shape.quadraticCurveTo(0.19, 0.66, 0.12, 0.80);
  shape.lineTo(0.06, 0.90); // ear tip
  shape.lineTo(-0.01, 0.81);
  shape.quadraticCurveTo(-0.12, 0.82, -0.22, 0.68); // forehead
  shape.lineTo(-0.27, 0.57); // snout
  shape.quadraticCurveTo(-0.24, 0.50, -0.14, 0.53); // jaw
  shape.quadraticCurveTo(-0.06, 0.48, -0.12, 0.34);
  shape.closePath();

  const knightHead = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.032,
    bevelSegments: 4,
    curveSegments: 16,
  });
  knightHead.center();
  knightHead.translate(0.01, 0.55, 0);

  const bishop = lathe([
    [0.01, 0], [0.29, 0], [0.29, 0.06], [0.24, 0.10], [0.21, 0.16],
    [0.15, 0.30], [0.12, 0.52], [0.18, 0.56], [0.13, 0.60],
    [0.175, 0.72], [0.165, 0.84], [0.095, 0.96], [0.045, 0.99],
    [0.065, 1.04], [0.001, 1.08],
  ]);

  const queen = lathe([
    [0.01, 0], [0.32, 0], [0.32, 0.07], [0.27, 0.11], [0.23, 0.18],
    [0.16, 0.34], [0.13, 0.62], [0.21, 0.68], [0.16, 0.74],
    [0.21, 0.88], [0.245, 1.02], [0.17, 1.04], [0.12, 1.12],
    [0.055, 1.17], [0.001, 1.21],
  ]);

  const king = lathe([
    [0.01, 0], [0.33, 0], [0.33, 0.07], [0.28, 0.12], [0.24, 0.20],
    [0.17, 0.38], [0.14, 0.68], [0.22, 0.74], [0.17, 0.80],
    [0.22, 0.95], [0.24, 1.08], [0.17, 1.14], [0.13, 1.20], [0.001, 1.22],
  ]);

  const collar = new THREE.TorusGeometry(0.18, 0.022, 10, 28);
  collar.rotateX(Math.PI / 2);

  cached = { pawn, rook, knightBase, knightHead, bishop, queen, king, collar };
  return cached;
}
