import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ThemeConfig } from '@shared/themes';
import { getPieceGeometries } from './PieceGeometry';

const RotatingCrownKing: React.FC<{ theme: ThemeConfig }> = ({ theme }) => {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const geos = useMemo(() => getPieceGeometries(), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (groupRef.current) {
      groupRef.current.rotation.y = t * 0.45;
      groupRef.current.position.y = Math.sin(t * 1.1) * 0.08 - 0.65;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.2;
    }
  });

  return (
    <>
      <ambientLight intensity={0.45} color={theme.environment.ambientColor} />
      <directionalLight position={[4, 6, 5]} intensity={2.6} color={theme.environment.keyLightColor} />
      <pointLight position={[-4, 2, -3]} intensity={14} color={theme.board.frameAccent} />

      <group ref={groupRef} scale={1.45}>
        <mesh geometry={geos.king} castShadow>
          <meshPhysicalMaterial
            color="#20222e"
            metalness={0.82}
            roughness={0.18}
            clearcoat={0.9}
          />
        </mesh>
        <mesh geometry={geos.collar} position={[0, 0.74, 0]} scale={[1.12, 1.12, 1.12]}>
          <meshStandardMaterial color={theme.board.frameAccent} metalness={0.95} roughness={0.16} />
        </mesh>
        <mesh geometry={geos.collar} position={[0, 1.1, 0]} scale={[1.16, 1.16, 1.16]}>
          <meshStandardMaterial color={theme.board.frameAccent} metalness={0.95} roughness={0.16} />
        </mesh>
        <mesh position={[0, 1.32, 0]}>
          <boxGeometry args={[0.06, 0.26, 0.06]} />
          <meshStandardMaterial color={theme.board.frameAccent} metalness={0.95} roughness={0.14} />
        </mesh>
        <mesh position={[0, 1.36, 0]}>
          <boxGeometry args={[0.2, 0.055, 0.055]} />
          <meshStandardMaterial color={theme.board.frameAccent} metalness={0.95} roughness={0.14} />
        </mesh>
      </group>

      <mesh ref={ringRef} rotation={[-Math.PI / 2.2, 0, 0]} position={[0, -0.82, 0]}>
        <ringGeometry args={[1.25, 1.32, 64]} />
        <meshBasicMaterial color={theme.board.frameAccent} transparent opacity={0.45} side={THREE.DoubleSide} />
      </mesh>
    </>
  );
};

export const HeroPiece3D: React.FC<{ theme: ThemeConfig }> = ({ theme }) => {
  return (
    <div style={{ width: '100%', height: '100%' }}>
      <Canvas camera={{ fov: 36, position: [0, 0.55, 4.4] }} dpr={[1, 2]}>
        <RotatingCrownKing theme={theme} />
      </Canvas>
    </div>
  );
};
