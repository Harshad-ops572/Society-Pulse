'use client';

import React, { useRef, useMemo, useState, useEffect, useLayoutEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';

// Deterministic pseudo-random helper (pure across renders)
function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// Low-poly Building Tower with a single instancedMesh for all windows
function Tower({
  position,
  height,
  width,
  depth,
  glowColor = '#06b6d4',
}: {
  position: [number, number, number];
  height: number;
  width: number;
  depth: number;
  glowColor?: string;
}) {
  const floors = Math.floor(height / 0.8);
  const windowCount = floors * 2;
  const instancedRef = useRef<THREE.InstancedMesh>(null);

  const windowData = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number; isLit: boolean }> = [];
    for (let f = 0; f < floors; f++) {
      for (let side = 0; side < 2; side++) {
        const seed = (position[0] + 10) * 31 + (position[2] + 10) * 17 + f * 7 + side;
        arr.push({
          y: -height / 2 + 0.5 + f * 0.75,
          x: side === 0 ? -width / 2 + 0.35 : width / 2 - 0.35,
          z: depth / 2 + 0.02,
          isLit: seededUnit(seed) > 0.35,
        });
      }
    }
    return arr;
  }, [floors, height, width, depth, position]);

  useLayoutEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const litColor = new THREE.Color(glowColor);
    const dimColor = new THREE.Color('#1e293b');

    windowData.forEach((w, idx) => {
      dummy.position.set(w.x, w.y, w.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      mesh.setColorAt(idx, w.isLit ? litColor : dimColor);
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [windowData, glowColor]);

  return (
    <group position={position}>
      {/* Tower Body */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#151d30" roughness={0.4} metalness={0.7} />
      </mesh>

      {/* Rooftop Parapet / Terrace */}
      <mesh position={[0, height / 2 + 0.1, 0]}>
        <boxGeometry args={[width + 0.1, 0.2, depth + 0.1]} />
        <meshStandardMaterial color="#1e293b" metalness={0.8} />
      </mesh>

      {/* Rooftop Water Tank */}
      <mesh position={[0, height / 2 + 0.55, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 0.7, 12]} />
        <meshStandardMaterial color="#0284c7" roughness={0.3} metalness={0.6} />
      </mesh>

      {/* Single InstancedMesh for all glowing/dim windows */}
      {windowCount > 0 && (
        <instancedMesh ref={instancedRef} args={[undefined, undefined, windowCount]}>
          <planeGeometry args={[0.3, 0.4]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  );
}

// Animated Elevator Shaft and Moving Lift Cabin (lightweight transparent material)
function AnimatedLiftShaft({ position }: { position: [number, number, number] }) {
  const liftCabinRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (liftCabinRef.current) {
      const t = state.clock.getElapsedTime();
      liftCabinRef.current.position.y = Math.sin(t * 0.8) * 2.2 + 2.5;
    }
  });

  return (
    <group position={position}>
      <mesh position={[0, 2.5, 0]}>
        <boxGeometry args={[0.9, 5.2, 0.9]} />
        <meshStandardMaterial
          color="#06b6d4"
          transparent
          opacity={0.28}
          roughness={0.2}
          metalness={0.6}
        />
      </mesh>

      <mesh ref={liftCabinRef} position={[0, 1, 0]}>
        <boxGeometry args={[0.7, 0.8, 0.7]} />
        <meshStandardMaterial
          color="#f8fafc"
          emissive="#06b6d4"
          emissiveIntensity={1.1}
          roughness={0.2}
        />
      </mesh>
    </group>
  );
}

// Floating Dust Particles in Zero-G
function ZeroGParticles({ count = 56 }: { count?: number }) {
  const points = useMemo(() => {
    const coords = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      coords[i * 3] = (seededUnit(i * 3 + 1) - 0.5) * 20;
      coords[i * 3 + 1] = seededUnit(i * 3 + 2) * 12;
      coords[i * 3 + 2] = (seededUnit(i * 3 + 3) - 0.5) * 20;
    }
    return coords;
  }, [count]);

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[points, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.08} color="#38bdf8" transparent opacity={0.55} sizeAttenuation />
    </points>
  );
}

// Ground Plane with Parking Bays and Road (no shadows)
function SocietyGround() {
  return (
    <group position={[0, -0.05, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[26, 26]} />
        <meshStandardMaterial color="#0b0f19" roughness={0.9} metalness={0.1} />
      </mesh>

      {[-3, -1.8, -0.6, 0.6, 1.8, 3].map((x, idx) => (
        <mesh key={idx} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.01, 3.8]}>
          <planeGeometry args={[0.9, 1.8]} />
          <meshBasicMaterial color="#06b6d4" opacity={0.15} transparent />
        </mesh>
      ))}

      <mesh position={[-1.8, 0.25, 3.8]}>
        <boxGeometry args={[0.7, 0.45, 1.2]} />
        <meshStandardMaterial color="#38bdf8" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[1.8, 0.25, 3.8]}>
        <boxGeometry args={[0.7, 0.45, 1.2]} />
        <meshStandardMaterial color="#8b5cf6" metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  );
}

// Scene Root with lightweight rim/fill directional + ambient lighting
function Scene() {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (groupRef.current) {
      const t = state.clock.getElapsedTime();
      groupRef.current.rotation.y = Math.sin(t * 0.14) * 0.18;
    }
  });

  return (
    <group ref={groupRef}>
      <directionalLight position={[6, 12, -8]} intensity={2.0} color="#06b6d4" />
      <directionalLight position={[-6, 10, -8]} intensity={1.4} color="#ec4899" />
      <ambientLight intensity={0.4} color="#94a3b8" />

      <Float speed={1.2} rotationIntensity={0.12} floatIntensity={0.25}>
        <Tower position={[-3.6, 2.8, -1]} height={5.6} width={2.2} depth={2} glowColor="#06b6d4" />
        <Tower position={[-0.8, 3.6, -3.2]} height={7.2} width={2.4} depth={2.2} glowColor="#8b5cf6" />
        <Tower position={[3.4, 3.1, -1.2]} height={6.2} width={2.2} depth={2} glowColor="#10b981" />
        <Tower position={[1.5, 2.2, 1.2]} height={4.4} width={2} depth={1.8} glowColor="#f59e0b" />

        <AnimatedLiftShaft position={[-2.1, 0, -1]} />
        <SocietyGround />
        <ZeroGParticles count={56} />
      </Float>
    </group>
  );
}

export default function HeroScene({ onLoaded }: { onLoaded?: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : !document.hidden
  );

  useEffect(() => {
    const el = containerRef.current;
    const observer =
      el && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            ([entry]) => {
              setInView(entry.isIntersecting);
            },
            { threshold: 0.05 }
          )
        : null;

    if (observer && el) observer.observe(el);

    const handleVisibility = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const active = inView && tabVisible;

  return (
    <div ref={containerRef} className="w-full h-full relative pointer-events-none">
      <Canvas
        frameloop={active ? 'always' : 'never'}
        camera={{ position: [0, 5, 12], fov: 42 }}
        dpr={[1, 1.25]}
        gl={{ antialias: false, alpha: true, powerPreference: 'low-power' }}
        onCreated={() => {
          if (onLoaded) {
            window.setTimeout(onLoaded, 50);
          }
        }}
      >
        <Scene />
      </Canvas>
    </div>
  );
}
