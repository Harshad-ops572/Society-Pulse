'use client';

import React, { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Text } from '@react-three/drei';
import { IComplaint } from '@/types';

export interface WingHealth {
  color: string;
  statusText: string;
  count: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  complaints: IComplaint[];
}

interface SocietyMap3DProps {
  selectedWing: string | null;
  onSelectWing: (wing: string | null) => void;
  onHoverWing: (wing: string | null) => void;
  getHealth: (wing: string) => WingHealth;
}

function InteractiveTower({
  wing,
  position,
  height,
  selected,
  onClick,
  onHover,
  health,
}: {
  wing: string;
  position: [number, number, number];
  height: number;
  selected: boolean;
  onClick: () => void;
  onHover: (hovered: boolean) => void;
  health: { color: string; count: number };
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        onHover(true);
      }}
      onPointerOut={() => {
        setHovered(false);
        onHover(false);
      }}
    >
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[1.8, height, 1.8]} />
        <meshStandardMaterial
          color={selected ? '#38bdf8' : hovered ? '#1e293b' : '#111827'}
          roughness={0.45}
          metalness={0.75}
        />
      </mesh>

      <mesh position={[0, height + 0.1, 0]}>
        <boxGeometry args={[1.9, 0.2, 1.9]} />
        <meshStandardMaterial
          color={health.color}
          emissive={health.color}
          emissiveIntensity={hovered || selected ? 1.8 : 0.9}
        />
      </mesh>

      <mesh position={[0, height + 0.45, 0]}>
        <cylinderGeometry args={[0.35, 0.35, 0.5, 12]} />
        <meshStandardMaterial color="#0284c7" />
      </mesh>

      <Text
        position={[0, height + 0.9, 0]}
        fontSize={0.4}
        color={selected ? '#38bdf8' : '#f8fafc'}
        anchorX="center"
        anchorY="middle"
      >
        {`Wing ${wing}`}
      </Text>

      {health.count > 0 && (
        <Text
          position={[0, height + 0.55, 1]}
          fontSize={0.25}
          color={health.color}
          anchorX="center"
          anchorY="middle"
        >
          {`${health.count} open`}
        </Text>
      )}

      <pointLight
        position={[0, height + 0.3, 0]}
        color={health.color}
        intensity={selected ? 1.6 : 0.6}
        distance={4}
      />
    </group>
  );
}

const TOWER_CONFIGS: { wing: string; position: [number, number, number]; height: number }[] = [
  { wing: 'A', position: [-2.4, 0, -1], height: 3.8 },
  { wing: 'B', position: [0, 0, -2.2], height: 5.2 },
  { wing: 'C', position: [2.4, 0, -1], height: 4.2 },
  { wing: 'D', position: [0, 0, 1.5], height: 3.2 },
];

export default function SocietyMap3D({
  selectedWing,
  onSelectWing,
  onHoverWing,
  getHealth,
}: SocietyMap3DProps) {
  return (
    <Canvas
      camera={{ position: [0, 6, 8], fov: 45 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true }}
    >
      <ambientLight intensity={0.35} color="#581c87" />
      <directionalLight position={[5, 10, 5]} intensity={1.6} color="#06b6d4" />
      <directionalLight position={[-5, 8, -5]} intensity={1.0} color="#ec4899" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color="#0d1424" roughness={0.85} />
      </mesh>

      {TOWER_CONFIGS.map((tower) => (
        <InteractiveTower
          key={tower.wing}
          wing={tower.wing}
          position={tower.position}
          height={tower.height}
          selected={selectedWing === tower.wing}
          onClick={() => onSelectWing(selectedWing === tower.wing ? null : tower.wing)}
          onHover={(isHovered) => onHoverWing(isHovered ? tower.wing : null)}
          health={getHealth(tower.wing)}
        />
      ))}

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        maxPolarAngle={Math.PI / 2.2}
        minPolarAngle={Math.PI / 5}
      />
    </Canvas>
  );
}
