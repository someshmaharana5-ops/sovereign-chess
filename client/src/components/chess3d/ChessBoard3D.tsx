import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, ContactShadows, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { Chess, type Square, type PieceSymbol, type Color } from 'chess.js';
import type { ThemeConfig } from '@shared/themes';
import type { PlayerColor } from '@shared/types';
import type { MoveClassification } from '@shared/analysis';
import { getPieceGeometries } from './PieceGeometry';
import { createLabelTexture, createSquareTexture } from './textures';
import { drawMoveBadgeCanvas } from '../ui/MoveBadge';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function squareToWorld(sq: string): [number, number] {
  const f = sq.charCodeAt(0) - 97; // 0..7
  const r = Number(sq[1]) - 1;     // 0..7
  return [f - 3.5, 3.5 - r];
}

const PIECE_BADGE_HEIGHT: Record<PieceSymbol, number> = {
  p: 1.28,
  n: 1.46,
  b: 1.62,
  r: 1.32,
  q: 1.72,
  k: 1.88,
};

interface BoardPieceInstance {
  key: string;
  square: Square;
  type: PieceSymbol;
  color: Color;
}

interface Piece3DProps {
  type: PieceSymbol;
  color: Color;
  targetPos: [number, number];
  fromPos?: [number, number];
  theme: ThemeConfig;
  selected: boolean;
  animDuration: number;
  onTap: () => void;
}

const Piece3D: React.FC<Piece3DProps> = ({
  type,
  color,
  targetPos,
  fromPos,
  theme,
  selected,
  animDuration,
  onTap,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const downRef = useRef<{ x: number; y: number } | null>(null);
  const animRef = useRef({
    active: Boolean(fromPos && (fromPos[0] !== targetPos[0] || fromPos[1] !== targetPos[1])),
    progress: 0,
    startX: fromPos ? fromPos[0] : targetPos[0],
    startZ: fromPos ? fromPos[1] : targetPos[1],
  });

  useEffect(() => {
    if (fromPos && (fromPos[0] !== targetPos[0] || fromPos[1] !== targetPos[1])) {
      animRef.current = {
        active: true,
        progress: 0,
        startX: fromPos[0],
        startZ: fromPos[1],
      };
    } else {
      animRef.current.active = false;
    }
  }, [fromPos?.[0], fromPos?.[1], targetPos[0], targetPos[1]]);

  const geos = useMemo(() => getPieceGeometries(), []);

  const bodyMat = useMemo(() => {
    const p = theme.pieces;
    const isW = color === 'w';
    return new THREE.MeshPhysicalMaterial({
      color: isW ? p.whiteColor : p.blackColor,
      metalness: isW ? p.whiteMetalness : p.blackMetalness,
      roughness: isW ? p.whiteRoughness : p.blackRoughness,
      clearcoat: isW ? p.whiteClearcoat : p.blackClearcoat,
      clearcoatRoughness: 0.16,
      reflectivity: 0.72,
      emissive: isW ? p.whiteEmissive : p.blackEmissive,
      emissiveIntensity: selected ? 0.28 : isW ? p.whiteEmissiveIntensity : p.blackEmissiveIntensity,
    });
  }, [theme, color, selected]);

  const accentMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: theme.pieces.collarColor,
      metalness: 0.78,
      roughness: 0.26,
    });
  }, [theme]);

  const feltMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: '#2c5a3f',
      roughness: 0.96,
      metalness: 0.0,
    });
  }, []);

  const eyeMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: color === 'w' ? '#4a3829' : '#d8c5a8',
      roughness: 0.4,
      metalness: 0.15,
    });
  }, [color]);

  useEffect(() => {
    return () => {
      bodyMat.dispose();
      accentMat.dispose();
      feltMat.dispose();
      eyeMat.dispose();
    };
  }, [bodyMat, accentMat, feltMat, eyeMat]);

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const a = animRef.current;
    if (a.active) {
      a.progress = Math.min(1, a.progress + delta / Math.max(0.08, animDuration));
      const t = 1 - Math.pow(1 - a.progress, 3);
      const x = THREE.MathUtils.lerp(a.startX, targetPos[0], t);
      const z = THREE.MathUtils.lerp(a.startZ, targetPos[1], t);
      const hopHeight = type === 'n' ? 1.18 : 0.42;
      const y = Math.sin(t * Math.PI) * hopHeight;
      g.position.set(x, y + (selected ? 0.16 : 0), z);
      if (a.progress >= 1) a.active = false;
    } else {
      const targetY = selected ? 0.18 : 0;
      g.position.x = THREE.MathUtils.lerp(g.position.x, targetPos[0], 0.36);
      g.position.z = THREE.MathUtils.lerp(g.position.z, targetPos[1], 0.36);
      g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, 0.24);
    }
  });

  // Knights face toward opponent center
  const knightRotY = color === 'w' ? Math.PI / 2 : -Math.PI / 2;

  const handlePointerDown = (e: any) => {
    e.stopPropagation();
    downRef.current = { x: e.clientX ?? 0, y: e.clientY ?? 0 };
  };

  const handlePointerUp = (e: any) => {
    e.stopPropagation();
    if (!downRef.current) return;
    const dx = (e.clientX ?? 0) - downRef.current.x;
    const dy = (e.clientY ?? 0) - downRef.current.y;
    downRef.current = null;
    if (Math.hypot(dx, dy) <= 16) {
      onTap();
    }
  };

  return (
    <group
      ref={groupRef}
      position={[targetPos[0], 0, targetPos[1]]}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Generous invisible touch hitbox so pawns/bishops tap effortlessly on mobile */}
      <mesh geometry={geos.hitCylinder} position={[0, 0.65, 0]}>
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Authentic green tournament felt pad beneath every piece */}
      <mesh geometry={geos.feltPad} material={feltMat} position={[0, 0.009, 0]} receiveShadow />

      {type === 'p' && (
        <>
          <mesh geometry={geos.pawn} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.515, 0]} scale={[0.74, 0.74, 0.74]} />
        </>
      )}

      {type === 'r' && (
        <group>
          <mesh geometry={geos.rook} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.63, 0]} scale={[1.1, 1.1, 1.1]} />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const ang = (i / 8) * Math.PI * 2;
            return (
              <mesh
                key={i}
                position={[Math.cos(ang) * 0.215, 0.855, Math.sin(ang) * 0.215]}
                rotation={[0, -ang, 0]}
                material={bodyMat}
                castShadow
              >
                <boxGeometry args={[0.078, 0.115, 0.088]} />
              </mesh>
            );
          })}
        </group>
      )}

      {type === 'n' && (
        <group rotation={[0, knightRotY, 0]}>
          <mesh geometry={geos.knightBase} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.24, 0]} scale={[1.06, 1.06, 1.06]} />
          <mesh geometry={geos.knightHead} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.knightMane} material={bodyMat} castShadow receiveShadow />
          {/* Subtle sculpted eyes */}
          <mesh material={eyeMat} position={[-0.125, 0.74, 0.115]}>
            <sphereGeometry args={[0.02, 10, 10]} />
          </mesh>
          <mesh material={eyeMat} position={[-0.125, 0.74, -0.115]}>
            <sphereGeometry args={[0.02, 10, 10]} />
          </mesh>
        </group>
      )}

      {type === 'b' && (
        <group>
          <mesh geometry={geos.bishop} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.618, 0]} scale={[0.98, 0.98, 0.98]} />
          {/* Classic miter diagonal cleft notch */}
          <mesh position={[0.08, 0.94, 0]} rotation={[0, 0, -0.58]} material={eyeMat}>
            <boxGeometry args={[0.13, 0.028, 0.21]} />
          </mesh>
          <mesh position={[0, 1.155, 0]} material={accentMat} castShadow>
            <sphereGeometry args={[0.052, 14, 14]} />
          </mesh>
        </group>
      )}

      {type === 'q' && (
        <group>
          <mesh geometry={geos.queen} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.735, 0]} scale={[1.14, 1.14, 1.14]} />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 1.065, 0]} scale={[1.25, 1.25, 1.25]} />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const ang = (i / 8) * Math.PI * 2;
            return (
              <mesh
                key={i}
                position={[Math.cos(ang) * 0.225, 1.125, Math.sin(ang) * 0.225]}
                material={accentMat}
                castShadow
              >
                <sphereGeometry args={[0.036, 12, 12]} />
              </mesh>
            );
          })}
          <mesh position={[0, 1.295, 0]} material={accentMat} castShadow>
            <sphereGeometry args={[0.058, 16, 16]} />
          </mesh>
        </group>
      )}

      {type === 'k' && (
        <group>
          <mesh geometry={geos.king} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.79, 0]} scale={[1.18, 1.18, 1.18]} />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 1.155, 0]} scale={[1.22, 1.22, 1.22]} />
          {/* Royal cross finial */}
          <mesh position={[0, 1.30, 0]} material={accentMat} castShadow>
            <sphereGeometry args={[0.052, 12, 12]} />
          </mesh>
          <mesh position={[0, 1.43, 0]} material={accentMat} castShadow>
            <boxGeometry args={[0.062, 0.25, 0.062]} />
          </mesh>
          <mesh position={[0, 1.465, 0]} material={accentMat} castShadow>
            <boxGeometry args={[0.20, 0.058, 0.058]} />
          </mesh>
        </group>
      )}
    </group>
  );
};

// Chess.com-style floating circular evaluation icon directly above the moved piece!
const MoveBadgeSprite3D: React.FC<{
  position: [number, number, number];
  classification: MoveClassification;
}> = ({ position, classification }) => {
  const spriteRef = useRef<THREE.Sprite>(null);
  const popRef = useRef(0);

  const texture = useMemo(() => {
    const canvas = drawMoveBadgeCanvas(classification);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [classification]);

  useEffect(() => {
    popRef.current = 0;
    return () => {
      texture.dispose();
    };
  }, [texture, position[0], position[2]]);

  useFrame((_, delta) => {
    if (!spriteRef.current) return;
    if (popRef.current < 1) {
      popRef.current = Math.min(1, popRef.current + delta * 5.2);
      const t = popRef.current;
      // Crisp elastic pop-in scale
      const s = t < 0.7 ? (t / 0.7) * 1.16 : 1.16 - ((t - 0.7) / 0.3) * 0.16;
      const base = 0.76 * s;
      spriteRef.current.scale.set(base, base, 1);
    }
  });

  return (
    <sprite
      ref={spriteRef}
      position={position}
      scale={[0.76, 0.76, 1]}
      renderOrder={20}
      raycast={() => null}
    >
      <spriteMaterial map={texture} transparent depthTest={false} sizeAttenuation />
    </sprite>
  );
};

// Floating theme-aware ambient particles
const AmbientParticles: React.FC<{ theme: ThemeConfig }> = ({ theme }) => {
  const count = theme.environment.particleCount;
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 18;
      arr[i * 3 + 1] = Math.random() * 8 - 0.5;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    return arr;
  }, [count, theme.id]);

  useFrame(({ clock }) => {
    if (!pointsRef.current) return;
    const t = clock.getElapsedTime();
    pointsRef.current.rotation.y = t * (theme.environment.particleStyle === 'stars' ? 0.015 : 0.032);
    pointsRef.current.position.y = Math.sin(t * 0.4) * 0.18;
  });

  return (
    <points ref={pointsRef} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial
        color={theme.environment.particleColor}
        size={theme.environment.particleStyle === 'snow' || theme.environment.particleStyle === 'stars' ? 0.07 : 0.05}
        transparent
        opacity={0.36}
        depthWrite={false}
      />
    </points>
  );
};

// Animated capture/landing ripple (never intercepts clicks!)
const CaptureBurst: React.FC<{ position: [number, number] | null; color: string }> = ({ position, color }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const progress = useRef(1);
  const prev = useRef<string>('');

  useEffect(() => {
    const key = position ? `${position[0]},${position[1]}` : '';
    if (position && key !== prev.current) {
      prev.current = key;
      progress.current = 0;
    }
  }, [position?.[0], position?.[1]]);

  useFrame((_, delta) => {
    if (!meshRef.current || progress.current >= 1) return;
    progress.current = Math.min(1, progress.current + delta * 2.4);
    const s = 0.4 + progress.current * 1.38;
    meshRef.current.scale.set(s, s, 1);
    const mat = meshRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = (1 - progress.current) * 0.72;
  });

  if (!position) return null;
  return (
    <mesh
      ref={meshRef}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[position[0], 0.035, position[1]]}
      raycast={() => null}
    >
      <ringGeometry args={[0.32, 0.44, 32]} />
      <meshBasicMaterial color={color} transparent opacity={0} />
    </mesh>
  );
};

// Aspect-aware responsive camera controller: GUARANTEES full board fits on every phone, tablet & desktop!
const CameraRig: React.FC<{
  orientation: PlayerColor;
  preset: 'classic' | 'dramatic' | 'top';
  previewMode?: boolean;
}> = ({ orientation, preset, previewMode }) => {
  const { camera, size } = useThree();
  const controlsRef = useRef<any>(null);
  const targetGoal = useRef(new THREE.Vector3(0, 8.2, 9.2));
  const needsLerp = useRef(true);

  const aspect = size.width / Math.max(1, size.height);

  useEffect(() => {
    const dir = orientation === 'w' ? 1 : -1;
    // Scale camera distance up smoothly when viewport is narrow (portrait mobile/tablet)
    const boardWorldHalf = 5.15;
    const fovRad = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov || 40);
    const hFov = 2 * Math.atan(Math.tan(fovRad / 2) * Math.max(0.45, aspect));
    const minDistForWidth = boardWorldHalf / Math.tan(hFov / 2);
    const minDistForHeight = boardWorldHalf / Math.tan(fovRad / 2);
    const fitFactor = aspect < 0.9 ? Math.max(1.06, Math.min(2.1, minDistForWidth / 10.6)) : Math.max(1.0, minDistForHeight / 12.2);

    if (previewMode) {
      targetGoal.current.set(6.5 * dir * fitFactor, 5.2 * fitFactor, 6.8 * dir * fitFactor);
    } else if (aspect < 0.85) {
      // Portrait mobile: crisp elevated angle so every square & piece is easy to see and tap
      targetGoal.current.set(0, 12.2 * fitFactor * 0.96, 8.6 * fitFactor * dir);
    } else if (preset === 'top') {
      targetGoal.current.set(0, 12.2 * fitFactor, 1.4 * dir);
    } else if (preset === 'dramatic') {
      targetGoal.current.set(4.1 * dir * fitFactor, 5.5 * fitFactor, 7.8 * dir * fitFactor);
    } else {
      targetGoal.current.set(0, 8.0 * fitFactor, 8.9 * fitFactor * dir);
    }
    needsLerp.current = true;
  }, [orientation, preset, previewMode, aspect, camera]);

  useFrame(({ clock }) => {
    if (previewMode) {
      const t = clock.getElapsedTime() * 0.25;
      const dist = aspect < 0.9 ? 11.2 : 8.6;
      camera.position.set(Math.sin(t) * dist, aspect < 0.9 ? 7.2 : 5.4, Math.cos(t) * dist);
      camera.lookAt(0, 0.2, 0);
      return;
    }
    if (needsLerp.current) {
      camera.position.lerp(targetGoal.current, 0.14);
      if (controlsRef.current) {
        controlsRef.current.target.lerp(new THREE.Vector3(0, 0, 0), 0.18);
        controlsRef.current.update();
      }
      if (camera.position.distanceTo(targetGoal.current) < 0.08) {
        needsLerp.current = false;
      }
    }
  });

  if (previewMode) return null;
  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={false}
      minDistance={5.5}
      maxDistance={26}
      minPolarAngle={0.08}
      maxPolarAngle={Math.PI / 2.25}
      onStart={() => {
        needsLerp.current = false;
      }}
    />
  );
};

interface InnerSceneProps {
  fen: string;
  orientation: PlayerColor;
  theme: ThemeConfig;
  selectedSquare: Square | null;
  legalSquares: Square[];
  lastMove: { from: string; to: string } | null;
  moveBadge: { square: Square; classification: MoveClassification } | null;
  checkSquare: Square | null;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  cameraPreset: 'classic' | 'dramatic' | 'top';
  animationSpeed: 'fast' | 'normal' | 'cinematic';
  previewMode?: boolean;
  onSquareTap: (square: Square) => void;
}

const ChessScene: React.FC<InnerSceneProps> = ({
  fen,
  orientation,
  theme,
  selectedSquare,
  legalSquares,
  lastMove,
  moveBadge,
  checkSquare,
  showCoordinates,
  showLegalMoves,
  cameraPreset,
  animationSpeed,
  previewMode,
  onSquareTap,
}) => {
  const sqDownRef = useRef<{ sq: Square; x: number; y: number } | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const pieces = useMemo<BoardPieceInstance[]>(() => {
    const out: BoardPieceInstance[] = [];
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = board[r][c];
        if (!cell) continue;
        const sq = `${FILES[c]}${8 - r}` as Square;
        out.push({ key: `${sq}-${cell.color}-${cell.type}`, square: sq, type: cell.type, color: cell.color });
      }
    }
    return out;
  }, [chess]);

  const badgePosition = useMemo<[number, number, number] | null>(() => {
    if (!moveBadge) return null;
    const p = chess.get(moveBadge.square);
    const [wx, wz] = squareToWorld(moveBadge.square);
    const h = p ? PIECE_BADGE_HEIGHT[p.type] : 1.15;
    const sideOffset = orientation === 'w' ? 0.34 : -0.34;
    return [wx + sideOffset, h, wz - sideOffset * 0.45];
  }, [moveBadge, chess, orientation]);

  const lightTex = useMemo(
    () => createSquareTexture(theme.board.lightSquare, theme.board.textureStyle, true),
    [theme.id]
  );
  const darkTex = useMemo(
    () => createSquareTexture(theme.board.darkSquare, theme.board.textureStyle, false),
    [theme.id]
  );

  useEffect(() => {
    return () => {
      lightTex.dispose();
      darkTex.dispose();
    };
  }, [lightTex, darkTex]);

  const fileLabels = useMemo(
    () => FILES.map((f) => createLabelTexture(f.toUpperCase(), theme.board.frameAccent)),
    [theme.id]
  );
  const rankLabels = useMemo(
    () => ['1', '2', '3', '4', '5', '6', '7', '8'].map((r) => createLabelTexture(r, theme.board.frameAccent)),
    [theme.id]
  );

  useEffect(() => {
    return () => {
      fileLabels.forEach((t) => t.dispose());
      rankLabels.forEach((t) => t.dispose());
    };
  }, [fileLabels, rankLabels]);

  const animDuration = animationSpeed === 'fast' ? 0.14 : animationSpeed === 'cinematic' ? 0.42 : 0.24;
  const legalSet = useMemo(() => new Set(legalSquares), [legalSquares]);

  const lastMoveFromPos = useMemo<[number, number] | undefined>(
    () => (lastMove ? squareToWorld(lastMove.from) : undefined),
    [lastMove?.from, lastMove?.to]
  );

  const capturePos = useMemo<[number, number] | null>(() => {
    if (!lastMove) return null;
    return squareToWorld(lastMove.to);
  }, [lastMove?.from, lastMove?.to]);

  const checkPulseRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (checkPulseRef.current && checkSquare) {
      const s = 0.55 + Math.sin(clock.getElapsedTime() * 6) * 0.15;
      (checkPulseRef.current.material as THREE.MeshBasicMaterial).opacity = s;
    }
  });

  return (
    <>
      <color attach="background" args={[theme.environment.backgroundBottom]} />
      <fog attach="fog" args={[theme.environment.fogColor, theme.environment.fogNear + 8, theme.environment.fogFar + 12]} />

      {/* Studio softbox environment reflections (zero external HDRI dependencies) */}
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={1.8} position={[0, 10, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[14, 14, 1]} color="#fffaf0" />
        <Lightformer intensity={1.2} position={[8, 6, 8]} scale={[8, 8, 1]} color="#fff1dc" />
        <Lightformer intensity={0.9} position={[-8, 5, -6]} scale={[8, 8, 1]} color="#d6e6ff" />
        <Lightformer intensity={0.6} position={[0, 3, -10]} scale={[10, 4, 1]} color="#e8f0ff" />
      </Environment>

      {/* Balanced studio three-point lighting */}
      <ambientLight color={theme.environment.ambientColor} intensity={theme.environment.ambientIntensity + 0.14} />
      <directionalLight
        position={[7, 13, 8]}
        color={theme.environment.keyLightColor}
        intensity={theme.environment.keyLightIntensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-6.5}
        shadow-camera-right={6.5}
        shadow-camera-top={6.5}
        shadow-camera-bottom={-6.5}
        shadow-bias={-0.0004}
      />
      <directionalLight
        position={[-8, 6, -6]}
        color={theme.environment.fillLightColor}
        intensity={theme.environment.fillLightIntensity + 0.25}
      />
      <pointLight
        position={[0, 5.5, -8]}
        color={theme.environment.rimLightColor}
        intensity={theme.environment.rimLightIntensity * 4.5}
        distance={26}
      />

      <CameraRig orientation={orientation} preset={cameraPreset} previewMode={previewMode} />
      <AmbientParticles theme={theme} />

      {/* Pedestal surface beneath board */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.52, 0]} receiveShadow raycast={() => null}>
        <circleGeometry args={[22, 48]} />
        <meshStandardMaterial color={theme.environment.tableColor} roughness={0.65} metalness={0.18} />
      </mesh>

      {/* Beveled Outer Board Frame */}
      <mesh position={[0, -0.26, 0]} receiveShadow castShadow raycast={() => null}>
        <boxGeometry args={[9.08, 0.44, 9.08]} />
        <meshStandardMaterial
          color={theme.board.frameColor}
          metalness={theme.board.frameMetalness * 0.25}
          roughness={theme.board.frameRoughness + 0.1}
        />
      </mesh>

      {/* Metallic Accent Trim Rail */}
      <mesh position={[0, -0.05, 0]} receiveShadow raycast={() => null}>
        <boxGeometry args={[8.2, 0.08, 8.2]} />
        <meshStandardMaterial
          color={theme.board.frameAccent}
          metalness={theme.board.frameMetalness}
          roughness={theme.board.frameRoughness}
        />
      </mesh>

      {/* 64 Textured 3D Squares */}
      {Array.from({ length: 8 }).map((_, r) =>
        Array.from({ length: 8 }).map((__, c) => {
          const sq = `${FILES[c]}${r + 1}` as Square;
          const isLight = (r + c) % 2 === 1;
          const [wx, wz] = squareToWorld(sq);
          const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
          const isSelected = selectedSquare === sq;
          const isLegal = showLegalMoves && legalSet.has(sq);
          const hasPiece = Boolean(chess.get(sq));

          return (
            <group key={sq} position={[wx, 0, wz]}>
              <mesh
                position={[0, -0.04, 0]}
                receiveShadow
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sqDownRef.current = { sq, x: e.clientX ?? 0, y: e.clientY ?? 0 };
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  const d = sqDownRef.current;
                  sqDownRef.current = null;
                  if (d && d.sq === sq && Math.hypot((e.clientX ?? 0) - d.x, (e.clientY ?? 0) - d.y) <= 16) {
                    onSquareTap(sq);
                  }
                }}
              >
                <boxGeometry args={[0.996, 0.08, 0.996]} />
                <meshStandardMaterial
                  map={isLight ? lightTex : darkTex}
                  roughness={isLight ? theme.board.lightRoughness : theme.board.darkRoughness}
                  metalness={isLight ? theme.board.lightMetalness : theme.board.darkMetalness}
                />
              </mesh>

              {/* Decorative overlays ALL ignore raycasts so taps never get swallowed! */}
              {isLast && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} raycast={() => null}>
                  <planeGeometry args={[0.97, 0.97]} />
                  <meshBasicMaterial color={theme.environment.highlightLastMove} transparent opacity={0.36} />
                </mesh>
              )}

              {isSelected && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.011, 0]} raycast={() => null}>
                  <ringGeometry args={[0.37, 0.46, 4]} />
                  <meshBasicMaterial color={theme.environment.highlightSelected} transparent opacity={0.95} />
                </mesh>
              )}

              {checkSquare === sq && (
                <mesh ref={checkPulseRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.013, 0]} raycast={() => null}>
                  <circleGeometry args={[0.48, 32]} />
                  <meshBasicMaterial color="#ef4444" transparent opacity={0.62} />
                </mesh>
              )}

              {isLegal && !hasPiece && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.017, 0]} raycast={() => null}>
                  <circleGeometry args={[0.16, 20]} />
                  <meshBasicMaterial color={theme.environment.highlightLegal} transparent opacity={0.82} />
                </mesh>
              )}
              {isLegal && hasPiece && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.017, 0]} raycast={() => null}>
                  <ringGeometry args={[0.36, 0.45, 28]} />
                  <meshBasicMaterial color="#ef4444" transparent opacity={0.85} />
                </mesh>
              )}
            </group>
          );
        })
      )}

      {/* Coordinate labels etched onto board frame */}
      {showCoordinates && !previewMode && (
        <group>
          {FILES.map((_, idx) => (
            <React.Fragment key={`coord-f-${idx}`}>
              <mesh
                rotation={[-Math.PI / 2, 0, orientation === 'w' ? 0 : Math.PI]}
                position={[idx - 3.5, -0.036, 4.28]}
                raycast={() => null}
              >
                <planeGeometry args={[0.32, 0.32]} />
                <meshBasicMaterial map={fileLabels[idx]} transparent opacity={0.85} />
              </mesh>
              <mesh
                rotation={[-Math.PI / 2, 0, orientation === 'w' ? 0 : Math.PI]}
                position={[idx - 3.5, -0.036, -4.28]}
                raycast={() => null}
              >
                <planeGeometry args={[0.32, 0.32]} />
                <meshBasicMaterial map={fileLabels[idx]} transparent opacity={0.85} />
              </mesh>
              <mesh
                rotation={[-Math.PI / 2, 0, orientation === 'w' ? 0 : Math.PI]}
                position={[-4.28, -0.036, 3.5 - idx]}
                raycast={() => null}
              >
                <planeGeometry args={[0.32, 0.32]} />
                <meshBasicMaterial map={rankLabels[idx]} transparent opacity={0.85} />
              </mesh>
              <mesh
                rotation={[-Math.PI / 2, 0, orientation === 'w' ? 0 : Math.PI]}
                position={[4.28, -0.036, 3.5 - idx]}
                raycast={() => null}
              >
                <planeGeometry args={[0.32, 0.32]} />
                <meshBasicMaterial map={rankLabels[idx]} transparent opacity={0.85} />
              </mesh>
            </React.Fragment>
          ))}
        </group>
      )}

      <CaptureBurst position={capturePos} color={theme.environment.highlightLastMove} />

      {/* Pieces */}
      {pieces.map((p) => {
        const isJustMoved = lastMove && lastMove.to === p.square;
        return (
          <Piece3D
            key={p.key}
            type={p.type}
            color={p.color}
            targetPos={squareToWorld(p.square)}
            fromPos={isJustMoved ? lastMoveFromPos : undefined}
            theme={theme}
            selected={selectedSquare === p.square}
            animDuration={animDuration}
            onTap={() => onSquareTap(p.square)}
          />
        );
      })}

      {/* Floating Chess.com-style circular evaluation icon on top side of moved piece */}
      {moveBadge && badgePosition && (
        <MoveBadgeSprite3D position={badgePosition} classification={moveBadge.classification} />
      )}

      <ContactShadows position={[0, -0.01, 0]} opacity={0.34} scale={11} blur={1.8} far={3} />
    </>
  );
};

export interface ChessBoard3DProps {
  fen: string;
  orientation: PlayerColor;
  theme: ThemeConfig;
  selectedSquare?: Square | null;
  legalSquares?: Square[];
  lastMove?: { from: string; to: string } | null;
  moveBadge?: { square: Square; classification: MoveClassification } | null;
  checkSquare?: Square | null;
  showCoordinates?: boolean;
  showLegalMoves?: boolean;
  cameraPreset?: 'classic' | 'dramatic' | 'top';
  animationSpeed?: 'fast' | 'normal' | 'cinematic';
  graphicsQuality?: 'low' | 'medium' | 'high';
  previewMode?: boolean;
  onSquareClick?: (square: Square) => void;
  className?: string;
}

export const ChessBoard3D: React.FC<ChessBoard3DProps> = ({
  fen,
  orientation,
  theme,
  selectedSquare = null,
  legalSquares = [],
  lastMove = null,
  moveBadge = null,
  checkSquare = null,
  showCoordinates = true,
  showLegalMoves = true,
  cameraPreset = 'classic',
  animationSpeed = 'normal',
  graphicsQuality = 'high',
  previewMode = false,
  onSquareClick = () => {},
  className = '',
}) => {
  const [contextLost, setContextLost] = useState(false);
  const lastTapRef = useRef<{ sq: Square; at: number } | null>(null);

  const handleSquareTap = useCallback(
    (sq: Square) => {
      const now = performance.now();
      if (lastTapRef.current && lastTapRef.current.sq === sq && now - lastTapRef.current.at < 80) {
        return; // Ignore duplicate pointerUp propagation
      }
      lastTapRef.current = { sq, at: now };
      onSquareClick(sq);
    },
    [onSquareClick]
  );

  const dpr: [number, number] =
    graphicsQuality === 'low' ? [1, 1] : graphicsQuality === 'medium' ? [1, 1.5] : [1, 2];

  if (contextLost) {
    return (
      <div className={`board-fallback ${className}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}>
        <p>WebGL context paused. Tap to restore 3D board.</p>
      </div>
    );
  }

  return (
    <div
      className={`chessboard-3d-wrap ${className}`}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        background: `linear-gradient(180deg, ${theme.environment.backgroundTop} 0%, ${theme.environment.backgroundBottom} 100%)`,
      }}
    >
      <Canvas
        shadows={graphicsQuality !== 'low'}
        dpr={dpr}
        camera={{ fov: previewMode ? 38 : 40, position: [0, 8.2, orientation === 'w' ? 9.2 : -9.2], near: 0.1, far: 90 }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.08;
          gl.domElement.style.touchAction = 'none';
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
        }}
      >
        <ChessScene
          fen={fen}
          orientation={orientation}
          theme={theme}
          selectedSquare={selectedSquare}
          legalSquares={legalSquares}
          lastMove={lastMove}
          moveBadge={moveBadge}
          checkSquare={checkSquare}
          showCoordinates={showCoordinates}
          showLegalMoves={showLegalMoves}
          cameraPreset={cameraPreset}
          animationSpeed={animationSpeed}
          previewMode={previewMode}
          onSquareTap={handleSquareTap}
        />
      </Canvas>
    </div>
  );
};
