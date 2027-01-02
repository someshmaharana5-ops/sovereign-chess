import * as THREE from 'three';

function lathe(points: Array<[number, number]>, segments = 48): THREE.LatheGeometry {
  const vecs = points.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

export interface PieceMeshCache {
  feltPad: THREE.CylinderGeometry;
  pawn: THREE.LatheGeometry;
  rook: THREE.LatheGeometry;
  knightBase: THREE.LatheGeometry;
  knightHead: THREE.ExtrudeGeometry;
  knightMane: THREE.ExtrudeGeometry;
  bishop: THREE.LatheGeometry;
  queen: THREE.LatheGeometry;
  king: THREE.LatheGeometry;
  collar: THREE.TorusGeometry;
  hitCylinder: THREE.CylinderGeometry;
}

let cached: PieceMeshCache | null = null;

export function getPieceGeometries(): PieceMeshCache {
  if (cached) return cached;

  // Classic weighted green tournament felt base pad underneath every piece
  const feltPad = new THREE.CylinderGeometry(0.305, 0.31, 0.018, 36);

  // Invisible generous touch hitbox cylinder so slender pieces tap effortlessly on mobile
  const hitCylinder = new THREE.CylinderGeometry(0.42, 0.42, 1.35, 16);

  // Tournament Staunton Pawn — silky 48-segment curve with double-stepped weighted base
  const pawn = lathe([
    [0.01, 0.016], [0.295, 0.016], [0.295, 0.055], [0.275, 0.075], [0.24, 0.092],
    [0.25, 0.118], [0.225, 0.145], [0.185, 0.21], [0.145, 0.31], [0.118, 0.42],
    [0.105, 0.475], [0.172, 0.502], [0.172, 0.525], [0.125, 0.545], [0.105, 0.575],
    [0.155, 0.65], [0.165, 0.725], [0.142, 0.79], [0.092, 0.835], [0.001, 0.852],
  ]);

  // Tournament Staunton Rook — flared turret tower with recessed parapet top
  const rook = lathe([
    [0.01, 0.016], [0.325, 0.016], [0.325, 0.06], [0.30, 0.085], [0.258, 0.105],
    [0.272, 0.138], [0.242, 0.17], [0.212, 0.28], [0.188, 0.46], [0.178, 0.59],
    [0.218, 0.63], [0.248, 0.68], [0.258, 0.74], [0.258, 0.81], [0.222, 0.81],
    [0.195, 0.72], [0.001, 0.72],
  ]);

  // Knight turned weighted Staunton pedestal
  const knightBase = lathe([
    [0.01, 0.016], [0.325, 0.016], [0.325, 0.06], [0.298, 0.085], [0.255, 0.105],
    [0.27, 0.138], [0.238, 0.172], [0.212, 0.22], [0.228, 0.246], [0.182, 0.268],
    [0.001, 0.275],
  ]);

  // Realistic sculpted Staunton Knight head & arched neck profile
  const headShape = new THREE.Shape();
  headShape.moveTo(-0.145, 0.21);
  headShape.lineTo(0.155, 0.21);
  headShape.quadraticCurveTo(0.245, 0.36, 0.205, 0.56); // powerful chest/neck curve
  headShape.quadraticCurveTo(0.215, 0.74, 0.135, 0.88); // arched upper crest
  headShape.lineTo(0.085, 0.99); // sculpted pointed ear
  headShape.lineTo(0.02, 0.905); // ear notch
  headShape.quadraticCurveTo(-0.04, 0.915, -0.105, 0.85); // crown brow
  headShape.quadraticCurveTo(-0.195, 0.76, -0.25, 0.66); // bridge of nose
  headShape.lineTo(-0.305, 0.565); // tapering snout
  headShape.quadraticCurveTo(-0.295, 0.495, -0.225, 0.49); // nostrils/lip
  headShape.lineTo(-0.145, 0.525); // clean mouth line
  headShape.quadraticCurveTo(-0.085, 0.50, -0.065, 0.43); // jaw muscle
  headShape.quadraticCurveTo(-0.105, 0.36, -0.145, 0.21);
  headShape.closePath();

  const knightHead = new THREE.ExtrudeGeometry(headShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.048,
    bevelSize: 0.036,
    bevelSegments: 6,
    curveSegments: 24,
  });
  knightHead.center();
  knightHead.translate(-0.015, 0.60, 0);

  // Sculpted ridged mane crest along the back of the Knight's neck
  const maneShape = new THREE.Shape();
  maneShape.moveTo(0.115, 0.26);
  maneShape.quadraticCurveTo(0.23, 0.44, 0.185, 0.66);
  maneShape.quadraticCurveTo(0.19, 0.79, 0.11, 0.90);
  maneShape.lineTo(0.055, 0.88);
  maneShape.quadraticCurveTo(0.125, 0.76, 0.12, 0.64);
  maneShape.quadraticCurveTo(0.155, 0.44, 0.075, 0.26);
  maneShape.closePath();

  const knightMane = new THREE.ExtrudeGeometry(maneShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 4,
    curveSegments: 16,
  });
  knightMane.center();
  knightMane.translate(0.145, 0.59, 0);

  // Tournament Staunton Bishop — tall graceful silhouette with collar and mitered dome
  const bishop = lathe([
    [0.01, 0.016], [0.315, 0.016], [0.315, 0.06], [0.285, 0.088], [0.242, 0.11],
    [0.258, 0.142], [0.225, 0.175], [0.165, 0.30], [0.128, 0.48], [0.118, 0.57],
    [0.205, 0.605], [0.205, 0.635], [0.142, 0.655], [0.188, 0.74], [0.195, 0.84],
    [0.165, 0.95], [0.105, 1.045], [0.055, 1.085], [0.072, 1.125], [0.048, 1.168],
    [0.001, 1.182],
  ]);

  // Tournament Staunton Queen — regal concave body with flaring scalloped diadem
  const queen = lathe([
    [0.01, 0.016], [0.34, 0.016], [0.34, 0.065], [0.308, 0.095], [0.262, 0.118],
    [0.28, 0.155], [0.245, 0.192], [0.178, 0.34], [0.138, 0.56], [0.132, 0.68],
    [0.228, 0.718], [0.228, 0.752], [0.162, 0.778], [0.192, 0.90], [0.258, 1.055],
    [0.242, 1.088], [0.195, 1.06], [0.165, 1.135], [0.112, 1.205], [0.058, 1.242],
    [0.001, 1.268],
  ]);

  // Tournament Staunton King — tallest sovereign profile with imperial dome crown
  const king = lathe([
    [0.01, 0.016], [0.355, 0.016], [0.355, 0.068], [0.32, 0.10], [0.272, 0.125],
    [0.292, 0.165], [0.258, 0.205], [0.188, 0.37], [0.148, 0.62], [0.142, 0.73],
    [0.242, 0.772], [0.242, 0.808], [0.172, 0.835], [0.202, 0.96], [0.262, 1.125],
    [0.248, 1.17], [0.195, 1.205], [0.135, 1.242], [0.065, 1.268], [0.001, 1.28],
  ]);

  const collar = new THREE.TorusGeometry(0.185, 0.02, 12, 36);
  collar.rotateX(Math.PI / 2);

  cached = { feltPad, pawn, rook, knightBase, knightHead, knightMane, bishop, queen, king, collar, hitCylinder };
  return cached;
}
