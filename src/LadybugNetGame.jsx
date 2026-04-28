import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Sky, Text, RoundedBox, Sparkles, Environment } from "@react-three/drei";
import * as THREE from "three";

const globalParticleGeo = new THREE.PlaneGeometry(1, 1);
const BASE_BUG_COUNT = 16;
const PLAY_AREA = 18;
const GAME_TIME = 75;
const GOOD_POINTS = 10;
const BAD_POINTS = -8;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function randomRange(min, max) {
  return Math.random() * (max - min) + min;
}

// 1. ADD THE GLOBAL AUDIO ENGINE HERE
let globalAudioCtx = null;

function getAudioContext() {
  if (!globalAudioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) globalAudioCtx = new AudioContextClass();
  }
  // This wakes the audio engine up if the browser puts it to sleep
  if (globalAudioCtx && globalAudioCtx.state === "suspended") {
    globalAudioCtx.resume();
  }
  return globalAudioCtx;
}

// 2. REPLACE YOUR OLD playTone FUNCTION WITH THIS ONE
function playTone(type = "good") {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === "good") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    } else if (type === "bad") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.16);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } else {
      osc.type = "square";
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    }

    // THE MAGIC: Notice there is NO ctx.close() here anymore!
    // We leave the engine running so the next sound plays instantly and without lag.
  } catch {
    // ignore audio failures
  }
}

function Bug({ bug, level, bugRefs }) { 
  const ref = useRef();
  const phase = useRef(Math.random() * Math.PI * 2);
  const velocity = useRef(
    new THREE.Vector3(randomRange(-1.1, 1.1), randomRange(-0.12, 0.12), randomRange(-1.1, 1.1))
  );

  useEffect(() => {
    if (bugRefs && ref.current) {
      bugRefs.current[bug.id] = ref.current;
    }
    // Cleanup when the bug is caught and unmounts
    return () => {
      if (bugRefs) delete bugRefs.current[bug.id];
    };
  }, [bug.id, bugRefs]);

  useFrame((state, delta) => {
    if (!ref.current || bug.caught) return;

    const t = state.clock.elapsedTime + phase.current;
    const pos = ref.current.position;
    const speedMult = 1 + level * 0.12 + (bug.behavior === "dart" ? 0.45 : 0);

    if (bug.behavior === "wander") {
      velocity.current.x += Math.sin(t * 0.9) * 0.006;
      velocity.current.z += Math.cos(t * 1.2) * 0.006;
    }

    if (bug.behavior === "dart") {
      velocity.current.x += Math.sin(t * 3.5) * 0.025;
      velocity.current.z += Math.cos(t * 3.1) * 0.025;
      // NEW: Prevent darting bugs from gaining too much upward lift
      velocity.current.y *= 0.95; 
    }

    if (bug.behavior === "hover") {
      velocity.current.x *= 0.995;
      velocity.current.z *= 0.995;
      pos.y += Math.sin(t * 4.5) * 0.01; 
    }

    // UPDATED CLAMP: This strictly limits the raw vertical speed
    velocity.current.clamp(
      new THREE.Vector3(-1.9, -0.2, -1.9), // Lowered max Y speed
      new THREE.Vector3(1.9, 0.2, 1.9)    // to prevent "skyrocketing"
    );

    pos.x += velocity.current.x * delta * speedMult;
    pos.z += velocity.current.z * delta * speedMult;
    pos.y += velocity.current.y * delta;
    pos.y += Math.sin(t * 6) * 0.01;

    // BOUNDARY CHECKS
    if (pos.x > PLAY_AREA || pos.x < -PLAY_AREA) velocity.current.x *= -1;
    if (pos.z > PLAY_AREA || pos.z < -PLAY_AREA) velocity.current.z *= -1;

    // UPDATED Y BOUNDARY: 
    // Lowered top from 4.2 to 2.8 so they are always catchable
    // Raised bottom from 1.3 to 1.5 to keep them out of the grass
    if (pos.y > 2.8) {
      pos.y = 2.8;
      velocity.current.y *= -1;
    }
    if (pos.y < 1.5) {
      pos.y = 1.5;
      velocity.current.y *= -1;
    }

    ref.current.rotation.y += delta * 5.5;
    ref.current.rotation.z = Math.sin(t * 12) * 0.3;
    ref.current.rotation.x = Math.cos(t * 10) * 0.12;
  });

  const shellColor = bug.type === "good" ? "#d91e28" : "#ff8c1a";
  const dotColor = bug.type === "good" ? "#111111" : "#7a2e00";
  const glowColor = bug.type === "good" ? "#ff6b6b" : "#ffcf7d";

  return (
    <group
      ref={ref}
      position={bug.position}
    >
      {/* 1. Wrap the physical meshes in a group that disappears when caught */}
      <group visible={!bug.caught}>
        <mesh castShadow>
          <sphereGeometry args={[0.32, 24, 24]} />
          <meshStandardMaterial color={shellColor} roughness={0.38} metalness={0.18} emissive={glowColor} emissiveIntensity={0.18} />
        </mesh>

        <mesh position={[0, 0, 0.22]} castShadow>
          <sphereGeometry args={[0.11, 18, 18]} />
          <meshStandardMaterial color="#111111" roughness={0.8} />
        </mesh>

        <mesh position={[0, 0, 0.01]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, 0.62, 8]} />
          <meshStandardMaterial color="#111111" />
        </mesh>

        {[-0.12, 0.12].map((x, i) => (
          <mesh key={i} position={[x, 0.08, 0.26]}>
            <sphereGeometry args={[0.045, 10, 10]} />
            <meshStandardMaterial color={dotColor} />
          </mesh>
        ))}
        {[-0.16, 0.16].map((x, i) => (
          <mesh key={`b${i}`} position={[x, -0.06, 0.19]}>
            <sphereGeometry args={[0.04, 10, 10]} />
            <meshStandardMaterial color={dotColor} />
          </mesh>
        ))}

        <mesh position={[-0.33, 0.05, 0]} rotation={[0, 0, 0.35]} castShadow>
          <sphereGeometry args={[0.15, 12, 12]} />
          <meshStandardMaterial transparent opacity={0.52} color="#e4f3ff" emissive="#c3e6ff" emissiveIntensity={0.2} />
        </mesh>
        <mesh position={[0.33, 0.05, 0]} rotation={[0, 0, -0.35]} castShadow>
          <sphereGeometry args={[0.15, 12, 12]} />
          <meshStandardMaterial transparent opacity={0.52} color="#e4f3ff" emissive="#c3e6ff" emissiveIntensity={0.2} />
        </mesh>
      </group>

      {/* 2. THE SECRET: Keep the light rendered, but turn it off! */}
      <pointLight 
        distance={2.8} 
        intensity={bug.caught ? 0 : 0.6} 
        color={glowColor} 
      />
    </group>
  );
}

function Player({ swinging, onNetPosition, level, shakeTrigger }) {
  const group = useRef();
  const netRef = useRef();
  const hoopRef = useRef(); 
  const keys = useRef({});
  const velocity = useRef(new THREE.Vector3());
  
  const shakeIntensity = useRef(0);

  // THE FIX: Listen to the timestamp instead of the text!
  useEffect(() => {
    if (shakeTrigger > 0) {
      shakeIntensity.current = 0.8; 
    }
  }, [shakeTrigger]);

  useEffect(() => {
    const down = (e) => {
      keys.current[e.key.toLowerCase()] = true;
    };
    const up = (e) => {
      keys.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useFrame((state, delta) => {
    if (!group.current || !netRef.current) return;

    // 1. Safety Cap: Prevents the player from teleporting if the browser lags or the tab is minimized
    const safeDelta = Math.min(delta, 0.1);

    // 2. Input Calculation
    const move = new THREE.Vector3();
    if (keys.current["w"] || keys.current["arrowup"]) move.z -= 1;
    if (keys.current["s"] || keys.current["arrowdown"]) move.z += 1;
    if (keys.current["a"] || keys.current["arrowleft"]) move.x -= 1;
    if (keys.current["d"] || keys.current["arrowright"]) move.x += 1;

    // Normalize prevents the player from moving twice as fast when moving diagonally
    if (move.lengthSq() > 0) move.normalize();
    const playerSpeed = 6 + level * 0.25;

    // 3. BUTTERY SMOOTH VELOCITY
    // We multiply our smoothing factor by safeDelta so it scales perfectly with the monitor's refresh rate
    velocity.current.lerp(move.multiplyScalar(playerSpeed), 12 * safeDelta);

    // 4. Apply Position
    group.current.position.x = clamp(group.current.position.x + velocity.current.x * safeDelta, -PLAY_AREA + 0.8, PLAY_AREA - 0.8);
    group.current.position.z = clamp(group.current.position.z + velocity.current.z * safeDelta, -PLAY_AREA + 0.8, PLAY_AREA - 0.8);

    // 5. Smooth Rotation
    if (velocity.current.length() > 0.1) {
      const targetRot = Math.atan2(velocity.current.x, velocity.current.z);
      group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, targetRot, 15 * safeDelta);
    }

    // 6. Smooth Net Swing
    const swingAngle = swinging ? -1.2 + Math.sin(state.clock.elapsedTime * 24) * 0.18 : -0.2;
    netRef.current.rotation.z = THREE.MathUtils.lerp(netRef.current.rotation.z, swingAngle, 15 * safeDelta);

    // FIX: Force a matrix update so the diagonal rotation is included in the world position
    const worldPos = new THREE.Vector3();
    if (hoopRef.current) {
      hoopRef.current.updateWorldMatrix(true, false); // Forces the hoop to "realize" it's rotated
      hoopRef.current.getWorldPosition(worldPos);
    }
    onNetPosition(worldPos);

    // 7. SMOOTH CAMERA TRACKING WITH SHAKE
    const camTarget = new THREE.Vector3(
      group.current.position.x, 
      10.0, 
      group.current.position.z + 12.0
    );
    
    // Move the camera to the player smoothly
    state.camera.position.lerp(camTarget, 4 * safeDelta); 

    // 3. APPLY THE DECAYING SHAKE
    if (shakeIntensity.current > 0) {
      // Add random chaotic movement to X and Y
      state.camera.position.x += (Math.random() - 0.5) * shakeIntensity.current;
      state.camera.position.y += (Math.random() - 0.5) * shakeIntensity.current;
      
      // Decrease the intensity so it smoothly stops over half a second
      shakeIntensity.current -= delta * 2.5; 
    }

    // Always look at the player
    state.camera.lookAt(group.current.position.x, 0.5, group.current.position.z);
  });

  return (
    <group ref={group} position={[0, 0, 10]}>
      {/* Body and Head meshes stay the same */}
      <mesh position={[0, 0.95, 0]} castShadow>
        <capsuleGeometry args={[0.45, 1.3, 8, 16]} />
        <meshStandardMaterial color="#2563eb" roughness={0.55} metalness={0.1} />
      </mesh>
      <mesh position={[0, 1.95, 0]} castShadow>
        <sphereGeometry args={[0.34, 22, 22]} />
        <meshStandardMaterial color="#f3c796" />
      </mesh>

      <group ref={netRef} position={[0.82, 1.7, 0.2]} rotation={[0, -Math.PI / 2, 0]}>
        
        {/* The Pole (Original rotation is perfect now that the group is turned) */}
        <mesh rotation={[0, 0, 0.45]} castShadow>
          <cylinderGeometry args={[0.05, 0.06, 1.55, 12]} />
          <meshStandardMaterial color="#9a6b39" roughness={0.85} />
        </mesh>

        {/* The Hoop */}
        <mesh 
          ref={hoopRef} 
          position={[0.46, 0.7, 0]} 
          rotation={[Math.PI / 2, 0, 0]} 
          castShadow
        >
          <torusGeometry args={[0.55, 0.05, 18, 40]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.28} />
        </mesh>

        {/* The Blue Netting */}
        <mesh position={[0.46, 0.7, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.46, 0.018, 12, 32]} />
          <meshStandardMaterial transparent opacity={0.45} color="#a5d8ff" emissive="#7dd3fc" emissiveIntensity={0.3} />
        </mesh>
      </group>
    </group>
  );
}

function GrassTufts() {
  const tufts = useMemo(() => {
    return Array.from({ length: 140 }, (_, i) => ({
      id: i,
      position: [randomRange(-PLAY_AREA - 4, PLAY_AREA + 4), 0.18, randomRange(-PLAY_AREA - 4, PLAY_AREA + 4)],
      rotation: randomRange(0, Math.PI),
      scale: randomRange(0.7, 1.5),
    }));
  }, []);

  return (
    <group>
      {tufts.map((t) => (
        <mesh key={t.id} position={t.position} rotation={[0, t.rotation, 0]} scale={t.scale} castShadow>
          <coneGeometry args={[0.14, 0.55, 5]} />
          <meshStandardMaterial color="#4c9a42" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

function Flowers() {
  const flowers = useMemo(() => {
    return Array.from({ length: 38 }, (_, i) => ({
      id: i,
      position: [randomRange(-PLAY_AREA - 2, PLAY_AREA + 2), 0.05, randomRange(-PLAY_AREA - 2, PLAY_AREA + 2)],
      petal: ["#ffd6e7", "#fff1a6", "#d8c6ff"][i % 3],
    }));
  }, []);

  return (
    <group>
      {flowers.map((f) => (
        <group key={f.id} position={f.position}>
          <mesh position={[0, 0.18, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.35, 6]} />
            <meshStandardMaterial color="#3f8f3f" />
          </mesh>
          <mesh position={[0, 0.38, 0]}>
            <sphereGeometry args={[0.08, 10, 10]} />
            <meshStandardMaterial color={f.petal} emissive={f.petal} emissiveIntensity={0.12} />
          </mesh>
          <mesh position={[0, 0.38, 0]}>
            <sphereGeometry args={[0.03, 8, 8]} />
            <meshStandardMaterial color="#ffd54f" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Trees() {
  const trees = useMemo(() => {
    const out = [];
    for (let i = 0; i < 18; i += 1) {
      const side = i % 4;
      const offset = randomRange(-PLAY_AREA - 6, PLAY_AREA + 6);
      let x = offset;
      let z = offset;
      if (side === 0) z = -PLAY_AREA - 7;
      if (side === 1) z = PLAY_AREA + 7;
      if (side === 2) x = -PLAY_AREA - 7;
      if (side === 3) x = PLAY_AREA + 7;
      out.push({ id: i, position: [x, 0, z], scale: randomRange(1.2, 2.1) });
    }
    return out;
  }, []);

  return (
    <group>
      {trees.map((tree) => (
        <group key={tree.id} position={tree.position} scale={tree.scale}>
          <mesh position={[0, 1.3, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.26, 2.6, 10]} />
            <meshStandardMaterial color="#7a5230" roughness={1} />
          </mesh>
          <mesh position={[0, 2.9, 0]} castShadow>
            <sphereGeometry args={[1.1, 18, 18]} />
            <meshStandardMaterial color="#3c8c3c" roughness={0.95} />
          </mesh>
          <mesh position={[0.45, 3.25, 0.2]} castShadow>
            <sphereGeometry args={[0.8, 14, 14]} />
            <meshStandardMaterial color="#4ca34c" roughness={0.95} />
          </mesh>
          <mesh position={[-0.55, 3.05, -0.25]} castShadow>
            <sphereGeometry args={[0.76, 14, 14]} />
            <meshStandardMaterial color="#4a9b4a" roughness={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Ground() {
  return (
    <>
      {/* 1. The Main Flat Ground (The 'infinity' plane) */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[58, 58]} />
        <meshStandardMaterial color="#7fc96b" roughness={1} />
      </mesh>

      {/* 2. The Play Area Slab (The RoundedBox) */}
      {/* CHANGE: Move this slightly DOWN to y={-0.26} so it doesn't fight with the plane */}
      <RoundedBox 
        args={[44, 0.5, 44]} 
        radius={0.18} 
        position={[0, -0.26, 0]} 
        receiveShadow
      >
        <meshStandardMaterial color="#6db45d" roughness={0.95} />
      </RoundedBox>
    </>
  );
}

function Fence() {
  const posts = useMemo(() => {
    const items = [];
    for (let i = -22; i <= 22; i += 2) {
      items.push([i, 0.9, -22.8]);
      items.push([i, 0.9, 22.8]);
      items.push([-22.8, 0.9, i]);
      items.push([22.8, 0.9, i]);
    }
    return items;
  }, []);

  return (
    <group>
      {posts.map((pos, i) => (
        <mesh key={i} position={pos} castShadow>
          <boxGeometry args={[0.18, 1.8, 0.18]} />
          <meshStandardMaterial color="#d9bd91" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 1.5, -22.8]}>
        <boxGeometry args={[46, 0.12, 0.08]} />
        <meshStandardMaterial color="#e4c69b" />
      </mesh>
      <mesh position={[0, 0.85, -22.8]}>
        <boxGeometry args={[46, 0.12, 0.08]} />
        <meshStandardMaterial color="#e4c69b" />
      </mesh>
      <mesh position={[0, 1.5, 22.8]}>
        <boxGeometry args={[46, 0.12, 0.08]} />
        <meshStandardMaterial color="#e4c69b" />
      </mesh>
      <mesh position={[0, 0.85, 22.8]}>
        <boxGeometry args={[46, 0.12, 0.08]} />
        <meshStandardMaterial color="#e4c69b" />
      </mesh>
      <mesh position={[-22.8, 1.5, 0]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[46, 0.12, 0.08]} />
        <meshStandardMaterial color="#e4c69b" />
      </mesh>
      <mesh position={[-22.8, 0.85, 0]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[46, 0.12, 0.08]} />
        <meshStandardMaterial color="#e4c69b" />
      </mesh>
      <mesh position={[22.8, 1.5, 0]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[46, 0.12, 0.08]} />
        <meshStandardMaterial color="#e4c69b" />
      </mesh>
      <mesh position={[22.8, 0.85, 0]} rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[46, 0.12, 0.08]} />
        <meshStandardMaterial color="#e4c69b" />
      </mesh>
    </group>
  );
}

function FloatingRules() {
  return (
    <group position={[0, 7.2, -10]}>
      <Text fontSize={0.54} color="#1f2937" anchorX="center" anchorY="middle" maxWidth={16}>
        Catch red ladybugs for +10. Orange ladybugs cost you 8 points.
      </Text>
      <Text fontSize={0.34} color="#334155" position={[0, -0.9, 0]} anchorX="center" anchorY="middle" maxWidth={16}>
        Move with WASD or arrow keys. Swing the net with Space.
      </Text>
    </group>
  );
}

function Scene({ bugs, swinging, setNetWorldPosition, level, bugRefs, effects, message, shakeTrigger }) {
  return (
    <>
      <Sky sunPosition={[120, 35, 40]} turbidity={6} rayleigh={2.8} />
      <Environment preset="park" />
      <fog attach="fog" args={["#bfe6ff", 28, 70]} />
      <ambientLight intensity={0.9} />
      <directionalLight
        castShadow
        intensity={1.5}
        // 1. Move the sun way up and back (maintains the same angle, just further away)
        position={[30, 45, 24]} 
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        // Prevents ugly "shadow stripes" (acne) from appearing on flat surfaces
        shadow-bias={-0.0005} 
      >
        {/* 2. The bulletproof R3F way to define a shadow box */}
        {/* args={[left, right, top, bottom, near, far]} */}
        <orthographicCamera 
          attach="shadow-camera" 
          args={[-40, 40, 40, -40, 0.1, 150]} 
        />
      </directionalLight>
      <Sparkles count={90} scale={[45, 10, 45]} size={3} speed={0.4} />
      <Ground />
      {/* SHADER WARM-UP: Now with exact colors and shared geometry */}
      <mesh position={[0, -50, 0]} geometry={globalParticleGeo}>
        <meshBasicMaterial color="#ff6b6b" transparent opacity={1} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, -50, 0]} geometry={globalParticleGeo}>
        <meshBasicMaterial color="#ffcf7d" transparent opacity={1} depthWrite={false} toneMapped={false} />
      </mesh>
      <GrassTufts />
      <Flowers />
      <Trees />
      <Fence />
      <FloatingRules />
      {/* Pass shakeTrigger instead of message */}
      <Player swinging={swinging} onNetPosition={setNetWorldPosition} level={level} shakeTrigger={shakeTrigger} />
      
      {bugs.map((bug) => (
        <Bug key={bug.id} bug={bug} level={level} bugRefs={bugRefs} /> 
      ))}

      {/* THE FIX: Actually render the particles into the 3D world! */}
      {effects && effects.map((effect) => (
        <CatchEffect key={effect.id} position={effect.pos} color={effect.color} />
      ))}
    </>
  );
}

function createBug(id, level = 1) {
  const behaviors = ["wander", "hover", level >= 2 ? "dart" : "wander"];
  return {
    id,
    type: Math.random() > Math.max(0.22, 0.38 - level * 0.03) ? "good" : "bad",
    behavior: behaviors[Math.floor(Math.random() * behaviors.length)],
    caught: false,
    // FIX: Match the new ceiling. Spawn between 1.6 and 2.6
    position: [randomRange(-14.5, 14.5), randomRange(1.6, 2.6), randomRange(-14.5, 14.5)],
  };
}

function buildLevelBugs(level) {
  const count = BASE_BUG_COUNT + (level - 1) * 4;
  return Array.from({ length: count }, (_, i) => createBug(`${level}-${i}-${Math.random()}`, level));
}

function CatchEffect({ position, color }) {
  const groupRef = useRef();
  const [visible, setVisible] = useState(true);

  // Generate 16 random tiny pixels that will burst outward
  const particles = useMemo(() => {
    return Array.from({ length: 16 }, () => ({
      // Random direction and speed for the explosion
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 6, 
        (Math.random() - 0.5) * 6, 
        (Math.random() - 0.5) * 6
      ),
      // Keep them small and pixel-like!
      scale: Math.random() * 0.15 + 0.08 
    }));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setVisible(false), 400);
    return () => clearTimeout(t);
  }, []);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    
    groupRef.current.children.forEach((pixel, i) => {
      const v = particles[i].velocity;
      
      // 1. Move the pixel outward
      pixel.position.x += v.x * delta;
      pixel.position.y += v.y * delta;
      pixel.position.z += v.z * delta;

      // 2. THE 2D MAGIC (BILLBOARDING): 
      // Force the flat plane to permanently face the camera
      pixel.quaternion.copy(state.camera.quaternion);

      // 3. Fade out quickly
      if (pixel.material) {
        pixel.material.opacity = Math.max(0, pixel.material.opacity - delta * 2.5);
      }
    });
  });

  if (!visible) return null;

  return (
    <group ref={groupRef} position={position}>
      {particles.map((p, i) => (
        <mesh key={i} scale={p.scale} geometry={globalParticleGeo}>
          <meshBasicMaterial 
            color={color} 
            transparent 
            opacity={1} 
            depthWrite={false} 
            toneMapped={false} 
          />
        </mesh>
      ))}
    </group>
  );
}

export default function LadybugNetGame() {
  const [level, setLevel] = useState(1);
  const [bugs, setBugs] = useState(() => buildLevelBugs(1));
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_TIME);
  const [swinging, setSwinging] = useState(false);
  const [message, setMessage] = useState("Catch the red ladybugs!");
  const [gameOver, setGameOver] = useState(false);
  const [combo, setCombo] = useState(0);
  const [effects, setEffects] = useState([]);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const netWorldPosition = useRef(new THREE.Vector3());
  const bugRefs = useRef({});

  useEffect(() => {
    if (gameOver) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setGameOver(true);
          playTone("end");
          setMessage("Time's up! Press Restart to play again.");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [gameOver]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code === "Space" && !gameOver) {
        e.preventDefault();
        // THE FIX: Wake up the audio engine instantly on their first swing
        getAudioContext(); 
        setSwinging(true);
      }
    };
    const onKeyUp = (e) => {
      if (e.code === "Space") setSwinging(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [gameOver]);

  useEffect(() => {
    if (bugs.length === 0 || gameOver) return;
    const remaining = bugs.filter((b) => !b.caught).length;
    if (remaining === 0) {
      const nextLevel = level + 1;
      setLevel(nextLevel);
      setBugs(buildLevelBugs(nextLevel));
      setTimeLeft((t) => t + 12);
      setMessage(`Level ${nextLevel}! Bugs are faster now.`);
      playTone("good");
    }
  }, [bugs, level, gameOver]);

  // RETRO BACKGROUND MUSIC
  useEffect(() => {
    if (gameOver) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const playNote = (freq, time) => {
      try {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "square"; // 8-bit NES sound
        osc.frequency.setValueAtTime(freq, time);
        g.gain.setValueAtTime(0.015, time); // Kept quiet so it doesn't overpower catches
        g.gain.exponentialRampToValueAtTime(0.0001, time + 0.4);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(time);
        osc.stop(time + 0.4);
      } catch (e) {
        // ignore audio failures
      }
    };

    const interval = setInterval(() => {
      const now = ctx.currentTime;
      // A simple, mysterious 4-beat loop
      [130, 196, 220, 174].forEach((f, i) => playNote(f, now + i * 0.5));
    }, 2000);

    return () => clearInterval(interval);
  }, [gameOver]);

  useEffect(() => {
    if (!swinging || gameOver) return;

    // Use a single timeout instead of an interval to prevent "stacking" lag
    const checkHit = () => {
      setBugs((prev) => {
        let caughtGood = false;
        let caughtBad = false;
        let hitSomething = false;

        // 1. Just check the math in the loop, no sounds yet!
        const next = prev.map((bug) => {
          if (bug.caught) return bug;
          
          const mesh = bugRefs.current[bug.id];
          if (!mesh) return bug;

          const bugPos = new THREE.Vector3();
          mesh.getWorldPosition(bugPos);
          
          const distance = bugPos.distanceTo(netWorldPosition.current);
          
          if (distance < 1.3) {
            hitSomething = true;
            
            // THE FIX: Define the color right here based on the bug type
            const effectColor = bug.type === "good" ? "#ff6b6b" : "#ffcf7d";
            // Add some randomness to the ID so multiple bugs caught at once don't share an ID
            setEffects(prev => [...prev, { id: Date.now() + Math.random(), pos: bugPos.toArray(), color: effectColor }]);
            
            if (bug.type === "good") caughtGood = true;
            if (bug.type === "bad") caughtBad = true;
            return { ...bug, caught: true };
          }
          return bug;
        });

        // 2. Process Scoring and Audio SAFELY outside the loop
        if (hitSomething) {
          // setTimeout safely delays the side-effects until after React finishes updating the bugs
          setTimeout(() => {
            // PRIORITY: The bad bug "poisons" the net and ruins the swing!
            if (caughtBad) {
              setScore((s) => s + BAD_POINTS);
              setCombo(0);
              setMessage(`Oops! Orange ladybug in the net! ${BAD_POINTS}`);

              setShakeTrigger(Date.now());

              playTone("bad");
            } 
            // Only play good if the net is clean
            else if (caughtGood) {
              setCombo((c) => {
                const newCombo = c + 1;
                const bonus = newCombo >= 3 ? 4 : 0;
                setScore((s) => s + GOOD_POINTS + bonus);
                setMessage(bonus ? `Combo x${newCombo}! +${GOOD_POINTS + bonus}` : `Nice catch! +${GOOD_POINTS}`);
                return newCombo;
              });
              playTone("good");
            }
          }, 0);
        }

        return hitSomething ? next : prev;
      });
    };

    // Check once at start and once in middle of swing for better accuracy
    checkHit();
    const t = setInterval(checkHit, 40);
    return () => clearInterval(t);
  }, [swinging, gameOver]);

  const restartGame = () => {
    setLevel(1);
    setBugs(buildLevelBugs(1));
    setScore(0);
    setTimeLeft(GAME_TIME);
    setSwinging(false);
    setMessage("Catch the red ladybugs!");
    setGameOver(false);
    setCombo(0);
  };

 return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative', overflow: 'hidden' }}>
      
      {/* GLOSSY HUD OVERLAY */}
      <div className="game-hud" style={{
        position: "absolute", 
        top: 20, 
        left: 20, 
        zIndex: 100,
        background: "rgba(15, 23, 42, 0.85)", 
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        padding: "24px", 
        borderRadius: "24px", 
        border: "1px solid rgba(255, 255, 255, 0.2)",
        color: "white", 
        fontFamily: "sans-serif",
        boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.4)",
        pointerEvents: "none",
        minWidth: "240px"
      }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: '900', margin: '0 0 10px 0' }}>
          Ladybug Catcher
        </h1>
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div>
            <div style={{ opacity: 0.7, fontSize: '0.7rem', fontWeight: 'bold' }}>SCORE</div>
            <div style={{ fontSize: '1.8rem', fontWeight: '900' }}>{score}</div>
          </div>
          <div>
            <div style={{ opacity: 0.7, fontSize: '0.7rem', fontWeight: 'bold' }}>TIME</div>
            <div style={{ fontSize: '1.8rem', fontWeight: '900' }}>{timeLeft}s</div>
          </div>
          <div>
            <div style={{ opacity: 0.7, fontSize: '0.7rem', fontWeight: 'bold' }}>LEVEL</div>
            <div style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>{level}</div>
          </div>
          <div>
            <div style={{ opacity: 0.7, fontSize: '0.7rem', fontWeight: 'bold' }}>COMBO</div>
            <div style={{ fontSize: '1.2rem', fontWeight: 'bold', color: combo > 2 ? '#ffcf7d' : 'white' }}>
              x{combo}
            </div>
          </div>
        </div>

        <div style={{ 
          marginTop: '15px', 
          padding: '12px', 
          background: 'rgba(255,255,255,0.1)', 
          borderRadius: '12px',
          fontSize: '0.9rem',
          borderLeft: '4px solid #aa3bff'
        }}>
          {message}
        </div>

        <button
          onClick={restartGame}
          style={{
            marginTop: '15px',
            width: '100%',
            padding: '12px',
            borderRadius: '12px',
            border: 'none',
            background: 'white',
            color: '#0f172a',
            fontWeight: 'bold',
            cursor: 'pointer',
            pointerEvents: 'auto' // Critical: lets you click the button!
          }}
        >
          Restart Game
        </button>
      </div>

      {/* GAME OVER SCREEN */}
      {gameOver && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 200,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)'
        }}>
          <div style={{
            background: 'white', padding: '40px', borderRadius: '32px',
            textAlign: 'center', color: '#111', maxWidth: '400px', boxShadow: '0 20px 50px rgba(0,0,0,0.5)'
          }}>
            <h2 style={{ fontSize: '2.5rem', fontWeight: '900', margin: 0 }}>Game Over</h2>
            <p style={{ fontSize: '1.2rem', margin: '15px 0', color: '#444' }}>
              Final Score: <strong style={{ fontSize: '2rem', color: '#d91e28' }}>{score}</strong>
            </p>
            <button
              onClick={restartGame}
              style={{
                marginTop: '20px', padding: '15px 40px', borderRadius: '15px',
                border: 'none', background: '#d91e28', color: 'white',
                fontWeight: 'bold', fontSize: '1.1rem', cursor: 'pointer'
              }}
            >
              Play Again
            </button>
          </div>
        </div>
      )}

      {/* 3D CANVAS */}
      <Canvas shadows camera={{ position: [0, 10, 14], fov: 55 }}>
        <Suspense fallback={null}>
          <Scene
            bugs={bugs}
            swinging={swinging}
            level={level}
            setNetWorldPosition={(pos) => {
              netWorldPosition.current.copy(pos);
            }}
            bugRefs={bugRefs} 
            effects={effects} 
            message={message} 
            shakeTrigger={shakeTrigger} // THE FINAL LINK: Add this line!
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
