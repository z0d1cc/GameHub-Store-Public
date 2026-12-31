import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";

function Core() {
  const group = useRef<THREE.Group>(null);
  const ringA = useRef<THREE.Mesh>(null);
  const ringB = useRef<THREE.Mesh>(null);
  const shard = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (group.current) {
      group.current.rotation.y += delta * 0.22;
      group.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.35) * 0.12;
    }
    if (ringA.current) ringA.current.rotation.z += delta * 0.4;
    if (ringB.current) ringB.current.rotation.z -= delta * 0.26;
    if (shard.current) {
      shard.current.rotation.x += delta * 0.14;
      shard.current.rotation.z += delta * 0.1;
    }
  });

  return (
    <group ref={group}>
      {/* Obsidian shard core */}
      <mesh ref={shard}>
        <icosahedronGeometry args={[1.05, 0]} />
        <meshPhysicalMaterial
          color="#2a1450"
          roughness={0.18}
          metalness={0.85}
          emissive="#7c3aed"
          emissiveIntensity={0.32}
          flatShading
          clearcoat={0.6}
          clearcoatRoughness={0.25}
        />
      </mesh>
      {/* Wire shell */}
      <mesh scale={1.18}>
        <icosahedronGeometry args={[1.05, 0]} />
        <meshBasicMaterial color="#e879f9" wireframe transparent opacity={0.22} />
      </mesh>
      {/* Concentric orbit rings */}
      <mesh ref={ringA} rotation={[Math.PI / 2.3, 0, 0]}>
        <torusGeometry args={[1.85, 0.032, 16, 120]} />
        <meshStandardMaterial color="#f0abfc" emissive="#d946ef" emissiveIntensity={1.5} roughness={0.3} />
      </mesh>
      <mesh ref={ringB} rotation={[Math.PI / 1.8, 0.5, 0]}>
        <torusGeometry args={[2.3, 0.02, 16, 120]} />
        <meshStandardMaterial color="#93c5fd" emissive="#5b7cff" emissiveIntensity={1.1} roughness={0.3} />
      </mesh>
      {/* Orbiting satellites */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const angle = (i / 8) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(angle) * 2.62, Math.sin(angle * 1.7) * 0.85, Math.sin(angle) * 2.62]}>
            <sphereGeometry args={[0.05, 12, 12]} />
            <meshStandardMaterial
              color={i % 2 ? "#f0abfc" : "#a5b4fc"}
              emissive={i % 2 ? "#d946ef" : "#6366f1"}
              emissiveIntensity={1.7}
            />
          </mesh>
        );
      })}
    </group>
  );
}

function StageFloor() {
  return (
    <group position={[0, -2.05, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[3.4, 64]} />
        <meshStandardMaterial color="#0b0718" metalness={0.7} roughness={0.35} transparent opacity={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[1.9, 1.94, 96]} />
        <meshBasicMaterial color="#d946ef" transparent opacity={0.55} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[2.8, 2.82, 96]} />
        <meshBasicMaterial color="#7c3aed" transparent opacity={0.35} />
      </mesh>
    </group>
  );
}

function Rig() {
  useFrame((state) => {
    state.camera.position.x += (state.pointer.x * 0.65 - state.camera.position.x) * 0.04;
    state.camera.position.y += (0.4 + state.pointer.y * 0.35 - state.camera.position.y) * 0.04;
    state.camera.lookAt(0, -0.1, 0);
  });
  return null;
}

/** Lightweight Three.js stage: obsidian shard, orbit rings, satellites and a lit floor disc. */
export default function HeroScene() {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0.4, 6.2], fov: 42 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
    >
      <ambientLight intensity={0.5} />
      <spotLight position={[0, 6, 3]} angle={0.5} penumbra={0.9} intensity={120} color="#f0abfc" />
      <pointLight position={[4, 3, 5]} intensity={65} color="#d946ef" />
      <pointLight position={[-5, -2, 4]} intensity={45} color="#7c3aed" />
      <pointLight position={[0, 4, -5]} intensity={35} color="#5b7cff" />
      <Core />
      <StageFloor />
      <Rig />
    </Canvas>
  );
}
