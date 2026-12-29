import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { Chess, type Square, type PieceSymbol, type Color } from 'chess.js';
import type { ThemeConfig } from '@shared/themes';
import type { PlayerColor } from '@shared/types';
import { getPieceGeometries } from './PieceGeometry';
import { createLabelTexture, createSquareTexture } from './textures';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function squareToWorld(sq: string): [number, number] {
  const f = sq.charCodeAt(0) - 97; // 0..7
  const r = Number(sq[1]) - 1;     // 0..7
  return [f - 3.5, 3.5 - r];
}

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
  onClick: () => void;
}

const Piece3D: React.FC<Piece3DProps> = ({
  type,
  color,
  targetPos,
  fromPos,
  theme,
  selected,
  animDuration,
  onClick,
}) => {
  const groupRef = useRef<THREE.Group>(null);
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
      clearcoatRoughness: 0.14,
      emissive: isW ? p.whiteEmissive : p.blackEmissive,
      emissiveIntensity: selected ? 0.35 : isW ? p.whiteEmissiveIntensity : p.blackEmissiveIntensity,
    });
  }, [theme, color, selected]);

  const accentMat = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: theme.pieces.collarColor,
      metalness: 0.85,
      roughness: 0.22,
    });
  }, [theme]);

  useEffect(() => {
    return () => {
      bodyMat.dispose();
      accentMat.dispose();
    };
  }, [bodyMat, accentMat]);

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const a = animRef.current;
    if (a.active) {
      a.progress = Math.min(1, a.progress + delta / Math.max(0.08, animDuration));
      const t = 1 - Math.pow(1 - a.progress, 3); // cubic ease-out
      const x = THREE.MathUtils.lerp(a.startX, targetPos[0], t);
      const z = THREE.MathUtils.lerp(a.startZ, targetPos[1], t);
      const hopHeight = type === 'n' ? 1.15 : 0.42;
      const y = Math.sin(t * Math.PI) * hopHeight;
      g.position.set(x, y + (selected ? 0.14 : 0), z);
      if (a.progress >= 1) a.active = false;
    } else {
      const targetY = selected ? 0.18 : 0;
      g.position.x = THREE.MathUtils.lerp(g.position.x, targetPos[0], 0.35);
      g.position.z = THREE.MathUtils.lerp(g.position.z, targetPos[1], 0.35);
      g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, 0.22);
    }
  });

  // Knights face toward opponent center
  const knightRotY = color === 'w' ? Math.PI / 2 : -Math.PI / 2;

  return (
    <group
      ref={groupRef}
      position={[targetPos[0], 0, targetPos[1]]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      {type === 'p' && (
        <>
          <mesh geometry={geos.pawn} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.46, 0]} scale={[0.72, 0.72, 0.72]} />
        </>
      )}

      {type === 'r' && (
        <group>
          <mesh geometry={geos.rook} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.62, 0]} scale={[1.05, 1.05, 1.05]} />
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const ang = (i / 6) * Math.PI * 2;
            return (
              <mesh
                key={i}
                position={[Math.cos(ang) * 0.19, 0.8, Math.sin(ang) * 0.19]}
                rotation={[0, -ang, 0]}
                material={bodyMat}
                castShadow
              >
                <boxGeometry args={[0.075, 0.11, 0.095]} />
              </mesh>
            );
          })}
        </group>
      )}

      {type === 'n' && (
        <group rotation={[0, knightRotY, 0]}>
          <mesh geometry={geos.knightBase} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.22, 0]} scale={[0.98, 0.98, 0.98]} />
          <mesh geometry={geos.knightHead} material={bodyMat} castShadow receiveShadow />
        </group>
      )}

      {type === 'b' && (
        <group>
          <mesh geometry={geos.bishop} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.56, 0]} scale={[0.92, 0.92, 0.92]} />
          <mesh position={[0, 1.06, 0]} material={accentMat} castShadow>
            <sphereGeometry args={[0.048, 12, 12]} />
          </mesh>
        </group>
      )}

      {type === 'q' && (
        <group>
          <mesh geometry={geos.queen} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.68, 0]} scale={[1.08, 1.08, 1.08]} />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 1.02, 0]} scale={[1.18, 1.18, 1.18]} />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const ang = (i / 8) * Math.PI * 2;
            return (
              <mesh
                key={i}
                position={[Math.cos(ang) * 0.2, 1.07, Math.sin(ang) * 0.2]}
                material={accentMat}
                castShadow
              >
                <sphereGeometry args={[0.032, 10, 10]} />
              </mesh>
            );
          })}
          <mesh position={[0, 1.24, 0]} material={accentMat} castShadow>
            <sphereGeometry args={[0.055, 14, 14]} />
          </mesh>
        </group>
      )}

      {type === 'k' && (
        <group>
          <mesh geometry={geos.king} material={bodyMat} castShadow receiveShadow />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 0.74, 0]} scale={[1.12, 1.12, 1.12]} />
          <mesh geometry={geos.collar} material={accentMat} position={[0, 1.10, 0]} scale={[1.16, 1.16, 1.16]} />
          {/* Royal cross finial */}
          <mesh position={[0, 1.32, 0]} material={accentMat} castShadow>
            <boxGeometry args={[0.055, 0.25, 0.055]} />
          </mesh>
          <mesh position={[0, 1.36, 0]} material={accentMat} castShadow>
            <boxGeometry args={[0.19, 0.052, 0.052]} />
          </mesh>
        </group>
      )}
    </group>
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
    pointsRef.current.rotation.y = t * (theme.environment.particleStyle === 'stars' ? 0.015 : 0.04);
    pointsRef.current.position.y = Math.sin(t * 0.4) * 0.22;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        color={theme.environment.particleColor}
        size={theme.environment.particleStyle === 'snow' || theme.environment.particleStyle === 'stars' ? 0.075 : 0.06}
        transparent
        opacity={0.55}
        depthWrite={false}
      />
    </points>
  );
};

// Animated capture burst ring
const CaptureBurst: React.FC<{ position: [number, number] | null; color: string }> = ({ position, color }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const progress = useRef(1);
  const prev = useRef<string>('');

  useEffect(() => {
    const key = position ? `${position[0]},${position[1]},${Date.now()}` : '';
    if (position && key !== prev.current) {
      prev.current = key;
      progress.current = 0;
    }
  }, [position?.[0], position?.[1]]);

  useFrame((_, delta) => {
    if (!meshRef.current || progress.current >= 1) return;
    progress.current = Math.min(1, progress.current + delta * 2.2);
    const s = 0.4 + progress.current * 1.45;
    meshRef.current.scale.set(s, s, 1);
    const mat = meshRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = (1 - progress.current) * 0.85;
  });

  if (!position) return null;
  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} position={[position[0], 0.04, position[1]]}>
      <ringGeometry args={[0.32, 0.45, 32]} />
      <meshBasicMaterial color={color} transparent opacity={0} />
    </mesh>
  );
};

// Smooth camera controller handling White / Black orientation + preset switches
const CameraRig: React.FC<{
  orientation: PlayerColor;
  preset: 'classic' | 'dramatic' | 'top';
  previewMode?: boolean;
}> = ({ orientation, preset, previewMode }) => {
  const { camera } = useThree();
  const controlsRef = useRef<any>(null);
  const targetGoal = useRef(new THREE.Vector3(0, 7.6, 8.8));
  const needsLerp = useRef(true);

  useEffect(() => {
    const dir = orientation === 'w' ? 1 : -1;
    if (previewMode) {
      targetGoal.current.set(6.5 * dir, 5.2, 6.8 * dir);
    } else if (preset === 'top') {
      targetGoal.current.set(0, 11.4, 1.3 * dir);
    } else if (preset === 'dramatic') {
      targetGoal.current.set(4.1 * dir, 5.2, 7.6 * dir);
    } else {
      targetGoal.current.set(0, 7.6, 8.8 * dir);
    }
    needsLerp.current = true;
  }, [orientation, preset, previewMode]);

  useFrame(({ clock }) => {
    if (previewMode) {
      const t = clock.getElapsedTime() * 0.25;
      camera.position.set(Math.sin(t) * 8.4, 5.4, Math.cos(t) * 8.4);
      camera.lookAt(0, 0.2, 0);
      return;
    }
    if (needsLerp.current) {
      camera.position.lerp(targetGoal.current, 0.08);
      if (controlsRef.current) {
        controlsRef.current.target.lerp(new THREE.Vector3(0, 0, 0), 0.12);
        controlsRef.current.update();
      }
      if (camera.position.distanceTo(targetGoal.current) < 0.06) {
        needsLerp.current = false;
      }
    }
  });

  if (previewMode) return null;
  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      minDistance={5.8}
      maxDistance={15}
      minPolarAngle={0.12}
      maxPolarAngle={Math.PI / 2.2}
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
  checkSquare: Square | null;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  cameraPreset: 'classic' | 'dramatic' | 'top';
  animationSpeed: 'fast' | 'normal' | 'cinematic';
  previewMode?: boolean;
  onSquareClick: (square: Square) => void;
}

const ChessScene: React.FC<InnerSceneProps> = ({
  fen,
  orientation,
  theme,
  selectedSquare,
  legalSquares,
  lastMove,
  checkSquare,
  showCoordinates,
  showLegalMoves,
  cameraPreset,
  animationSpeed,
  previewMode,
  onSquareClick,
}) => {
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

  const animDuration = animationSpeed === 'fast' ? 0.14 : animationSpeed === 'cinematic' ? 0.44 : 0.24;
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
      <fog attach="fog" args={[theme.environment.fogColor, theme.environment.fogNear, theme.environment.fogFar]} />

      {/* Three-point cinematic lighting per theme */}
      <ambientLight color={theme.environment.ambientColor} intensity={theme.environment.ambientIntensity} />
      <directionalLight
        position={[7, 13, 8]}
        color={theme.environment.keyLightColor}
        intensity={theme.environment.keyLightIntensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0004}
      />
      <directionalLight
        position={[-8, 6, -6]}
        color={theme.environment.fillLightColor}
        intensity={theme.environment.fillLightIntensity}
      />
      <pointLight
        position={[0, 5.5, -8]}
        color={theme.environment.rimLightColor}
        intensity={theme.environment.rimLightIntensity * 6}
        distance={22}
      />

      <CameraRig orientation={orientation} preset={cameraPreset} previewMode={previewMode} />
      <AmbientParticles theme={theme} />

      {/* Pedestal surface beneath board */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.52, 0]} receiveShadow>
        <circleGeometry args={[18, 48]} />
        <meshStandardMaterial color={theme.environment.tableColor} roughness={0.62} metalness={0.28} />
      </mesh>

      {/* Beveled Outer Board Frame */}
      <mesh position={[0, -0.26, 0]} receiveShadow castShadow>
        <boxGeometry args={[9.05, 0.44, 9.05]} />
        <meshStandardMaterial
          color={theme.board.frameColor}
          metalness={theme.board.frameMetalness * 0.4}
          roughness={theme.board.frameRoughness + 0.1}
        />
      </mesh>

      {/* Metallic Accent Trim Rail */}
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[8.22, 0.08, 8.22]} />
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
                onClick={(e) => {
                  e.stopPropagation();
                  onSquareClick(sq);
                }}
              >
                <boxGeometry args={[0.996, 0.08, 0.996]} />
                <meshStandardMaterial
                  map={isLight ? lightTex : darkTex}
                  roughness={isLight ? theme.board.lightRoughness : theme.board.darkRoughness}
                  metalness={isLight ? theme.board.lightMetalness : theme.board.darkMetalness}
                />
              </mesh>

              {/* Last move highlight overlay */}
              {isLast && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
                  <planeGeometry args={[0.96, 0.96]} />
                  <meshBasicMaterial color={theme.environment.highlightLastMove} transparent opacity={0.34} />
                </mesh>
              )}

              {/* Selected piece square highlight */}
              {isSelected && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
                  <ringGeometry args={[0.37, 0.46, 4]} />
                  <meshBasicMaterial color={theme.environment.highlightSelected} transparent opacity={0.95} />
                </mesh>
              )}

              {/* Check pulsing crimson spotlight */}
              {checkSquare === sq && (
                <mesh ref={checkPulseRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.014, 0]}>
                  <circleGeometry args={[0.48, 32]} />
                  <meshBasicMaterial color="#ef4444" transparent opacity={0.62} />
                </mesh>
              )}

              {/* Legal move destination dot or capture ring */}
              {isLegal && !hasPiece && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]} onClick={(e) => {
                  e.stopPropagation();
                  onSquareClick(sq);
                }}>
                  <circleGeometry args={[0.16, 20]} />
                  <meshBasicMaterial color={theme.environment.highlightLegal} transparent opacity={0.78} />
                </mesh>
              )}
              {isLegal && hasPiece && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]}>
                  <ringGeometry args={[0.36, 0.45, 28]} />
                  <meshBasicMaterial color="#fb7185" transparent opacity={0.88} />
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
                position={[idx - 3.5, -0.036, 4.26]}
              >
                <planeGeometry args={[0.32, 0.32]} />
                <meshBasicMaterial map={fileLabels[idx]} transparent opacity={0.8} />
              </mesh>
              <mesh
                rotation={[-Math.PI / 2, 0, orientation === 'w' ? 0 : Math.PI]}
                position={[idx - 3.5, -0.036, -4.26]}
              >
                <planeGeometry args={[0.32, 0.32]} />
                <meshBasicMaterial map={fileLabels[idx]} transparent opacity={0.8} />
              </mesh>
              <mesh
                rotation={[-Math.PI / 2, 0, orientation === 'w' ? 0 : Math.PI]}
                position={[-4.26, -0.036, 3.5 - idx]}
              >
                <planeGeometry args={[0.32, 0.32]} />
                <meshBasicMaterial map={rankLabels[idx]} transparent opacity={0.8} />
              </mesh>
              <mesh
                rotation={[-Math.PI / 2, 0, orientation === 'w' ? 0 : Math.PI]}
                position={[4.26, -0.036, 3.5 - idx]}
              >
                <planeGeometry args={[0.32, 0.32]} />
                <meshBasicMaterial map={rankLabels[idx]} transparent opacity={0.8} />
              </mesh>
            </React.Fragment>
          ))}
        </group>
      )}

      {/* Animated capture/landing ripple */}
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
            onClick={() => onSquareClick(p.square)}
          />
        );
      })}

      <ContactShadows position={[0, -0.01, 0]} opacity={0.35} scale={11} blur={1.8} far={3} />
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
  const dpr: [number, number] =
    graphicsQuality === 'low' ? [1, 1] : graphicsQuality === 'medium' ? [1, 1.5] : [1, 2];

  if (contextLost) {
    return (
      <div className={`board-fallback ${className}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}>
        <p>WebGL context paused. Click to restore 3D board.</p>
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
        background: `linear-gradient(180deg, ${theme.environment.backgroundTop} 0%, ${theme.environment.backgroundBottom} 100%)`,
      }}
    >
      <Canvas
        shadows={graphicsQuality !== 'low'}
        dpr={dpr}
        camera={{ fov: previewMode ? 38 : 40, position: [0, 7.6, orientation === 'w' ? 8.8 : -8.8], near: 0.1, far: 80 }}
        onCreated={({ gl }) => {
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
          checkSquare={checkSquare}
          showCoordinates={showCoordinates}
          showLegalMoves={showLegalMoves}
          cameraPreset={cameraPreset}
          animationSpeed={animationSpeed}
          previewMode={previewMode}
          onSquareClick={onSquareClick}
        />
      </Canvas>
    </div>
  );
};
