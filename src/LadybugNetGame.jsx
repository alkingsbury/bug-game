import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Sky, Text, RoundedBox, Sparkles, Environment } from "@react-three/drei";
import * as THREE from "three";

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

function playTone(type = "good") {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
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

    setTimeout(() => ctx.close(), 350);
  } catch {
    // ignore audio failures
  }
}

function Bug({ bug, level, onSelect }) {
  const ref = useRef();
  const phase = useRef(Math.random() * Math.PI * 2);
  const velocity = useRef(
    new THREE.Vector3(randomRange(-1.1, 1.1), randomRange(-0.12, 0.12), randomRange(-1.1, 1.1))
  );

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
    }

    if (bug.behavior === "hover") {
      velocity.current.x *= 0.995;
      velocity.current.z *= 0.995;
      pos.y += Math.sin(t * 4.5) * 0.014;
    }

    velocity.current.clamp(
      new THREE.Vector3(-1.9, -0.3, -1.9),
      new THREE.Vector3(1.9, 0.3, 1.9)
    );

    pos.x += velocity.current.x * delta * speedMult;
    pos.z += velocity.current.z * delta * speedMult;
    pos.y += velocity.current.y * delta;
    pos.y += Math.sin(t * 6) * 0.01;

    if (pos.x > PLAY_AREA || pos.x < -PLAY_AREA) velocity.current.x *= -1;
    if (pos.z > PLAY_AREA || pos.z < -PLAY_AREA) velocity.current.z *= -1;
    if (pos.y > 4.2 || pos.y < 1.0) velocity.current.y *= -1;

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
      onClick={(e) => {
        e.stopPropagation();
        onSelect(bug.id, bug.type);
      }}
    >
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

      <pointLight distance={2.8} intensity={0.6} color={glowColor} />
    </group>
  );
}

function Player({ swinging, onNetPosition, level }) {
  const group = useRef();
  const netRef = useRef();
  const keys = useRef({});
  const velocity = useRef(new THREE.Vector3());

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

    const move = new THREE.Vector3();
    if (keys.current["w"] || keys.current["arrowup"]) move.z -= 1;
    if (keys.current["s"] || keys.current["arrowdown"]) move.z += 1;
    if (keys.current["a"] || keys.current["arrowleft"]) move.x -= 1;
    if (keys.current["d"] || keys.current["arrowright"]) move.x += 1;

    move.normalize();
    const playerSpeed = 6 + level * 0.25;
    velocity.current.lerp(move.multiplyScalar(playerSpeed), 0.12);

    group.current.position.x = clamp(group.current.position.x + velocity.current.x * delta, -PLAY_AREA + 0.8, PLAY_AREA - 0.8);
    group.current.position.z = clamp(group.current.position.z + velocity.current.z * delta, -PLAY_AREA + 0.8, PLAY_AREA - 0.8);

    if (velocity.current.length() > 0.08) {
      const targetRot = Math.atan2(velocity.current.x, velocity.current.z);
      group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, targetRot, 0.12);
    }

    const swingAngle = swinging ? -1.7 + Math.sin(state.clock.elapsedTime * 24) * 0.18 : -0.35;
    netRef.current.rotation.z = THREE.MathUtils.lerp(netRef.current.rotation.z, swingAngle, 0.2);

    const worldPos = new THREE.Vector3();
    netRef.current.getWorldPosition(worldPos);
    onNetPosition(worldPos);

    const camTarget = new THREE.Vector3(group.current.position.x, 9.5, group.current.position.z + 10.5);
    state.camera.position.lerp(camTarget, 0.08);
    state.camera.lookAt(group.current.position.x, 1.6, group.current.position.z - 1);
  });

  return (
    <group ref={group} position={[0, 0, 10]}>
      <mesh position={[0, 0.95, 0]} castShadow>
        <capsuleGeometry args={[0.45, 1.3, 8, 16]} />
        <meshStandardMaterial color="#2563eb" roughness={0.55} metalness={0.1} />
      </mesh>
      <mesh position={[0, 1.95, 0]} castShadow>
        <sphereGeometry args={[0.34, 22, 22]} />
        <meshStandardMaterial color="#f3c796" />
      </mesh>

      <group ref={netRef} position={[0.82, 1.3, 0.65]}>
        <mesh rotation={[0, 0, 0.45]} castShadow>
          <cylinderGeometry args={[0.05, 0.06, 1.55, 12]} />
          <meshStandardMaterial color="#9a6b39" roughness={0.85} />
        </mesh>
        <mesh position={[0.46, 0.7, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.55, 0.05, 18, 40]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.28} />
        </mesh>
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
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[58, 58]} />
        <meshStandardMaterial color="#7fc96b" roughness={1} />
      </mesh>
      <RoundedBox args={[44, 0.5, 44]} radius={0.18} position={[0, -0.25, 0]} receiveShadow>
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

function Scene({ bugs, onCaught, swinging, setNetWorldPosition, level }) {
  return (
    <>
      <Sky sunPosition={[120, 35, 40]} turbidity={6} rayleigh={2.8} />
      <Environment preset="park" />
      <fog attach="fog" args={["#bfe6ff", 28, 70]} />
      <ambientLight intensity={0.9} />
      <directionalLight
        castShadow
        intensity={1.5}
        position={[10, 15, 8]}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
      />
      <Sparkles count={90} scale={[45, 10, 45]} size={3} speed={0.4} />
      <Ground />
      <GrassTufts />
      <Flowers />
      <Trees />
      <Fence />
      <FloatingRules />
      <Player swinging={swinging} onNetPosition={setNetWorldPosition} level={level} />
      {bugs.filter((b) => !b.caught).map((bug) => (
        <Bug key={bug.id} bug={bug} level={level} onSelect={onCaught} />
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
    position: [randomRange(-14.5, 14.5), randomRange(1.2, 3.6), randomRange(-14.5, 14.5)],
  };
}

function buildLevelBugs(level) {
  const count = BASE_BUG_COUNT + (level - 1) * 4;
  return Array.from({ length: count }, (_, i) => createBug(`${level}-${i}-${Math.random()}`, level));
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
  const netWorldPosition = useRef(new THREE.Vector3());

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

  useEffect(() => {
    if (!swinging || gameOver) return;

    const hitInterval = setInterval(() => {
      setBugs((prev) => {
        let hitSomething = false;
        const next = prev.map((bug) => {
          if (bug.caught) return bug;
          const bugPos = new THREE.Vector3(...bug.position);
          const distance = bugPos.distanceTo(netWorldPosition.current);
          if (distance < 1.15) {
            hitSomething = true;
            if (bug.type === "good") {
              setCombo((c) => {
                const newCombo = c + 1;
                const bonus = newCombo >= 3 ? 4 : 0;
                setScore((s) => s + GOOD_POINTS + bonus);
                setMessage(bonus ? `Combo x${newCombo}! Red ladybug +${GOOD_POINTS + bonus}` : `Nice catch! Red ladybug +${GOOD_POINTS}`);
                return newCombo;
              });
              playTone("good");
            } else {
              setScore((s) => s + BAD_POINTS);
              setCombo(0);
              setMessage(`Oops! Orange ladybug ${BAD_POINTS}`);
              playTone("bad");
            }
            return { ...bug, caught: true };
          }
          return bug;
        });
        return hitSomething ? next : prev;
      });
    }, 80);

    return () => clearInterval(hitInterval);
  }, [swinging, gameOver]);

  const handleCaughtFromClick = (id, type) => {
    if (gameOver) return;
    setBugs((prev) => prev.map((bug) => (bug.id === id ? { ...bug, caught: true } : bug)));
    if (type === "good") {
      setCombo((c) => c + 1);
      setScore((s) => s + GOOD_POINTS);
      setMessage(`Direct hit! Red ladybug +${GOOD_POINTS}`);
      playTone("good");
    } else {
      setCombo(0);
      setScore((s) => s + BAD_POINTS);
      setMessage(`Wrong bug! Orange ladybug ${BAD_POINTS}`);
      playTone("bad");
    }
  };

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
    <div className="w-full h-screen bg-gradient-to-b from-sky-200 via-cyan-100 to-green-100 text-slate-900 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.65),_transparent_45%)] pointer-events-none" />

      <div className="absolute top-4 left-4 z-10 rounded-3xl bg-white/82 shadow-2xl backdrop-blur-md p-5 w-[360px] border border-white/80">
        <h1 className="text-3xl font-black tracking-tight">Ladybug Net Catcher</h1>
        <p className="text-sm mt-2 text-slate-700 leading-6">
          Catch <span className="font-semibold text-red-600">red</span> ladybugs for points. Catching
          <span className="font-semibold text-orange-500"> orange</span> ones makes you lose points.
        </p>

        <div className="grid grid-cols-2 gap-3 mt-4 text-sm">
          <div className="rounded-2xl bg-slate-100 p-3 shadow-inner">
            <div className="text-slate-500">Score</div>
            <div className="text-3xl font-black">{score}</div>
          </div>
          <div className="rounded-2xl bg-slate-100 p-3 shadow-inner">
            <div className="text-slate-500">Time</div>
            <div className="text-3xl font-black">{timeLeft}s</div>
          </div>
          <div className="rounded-2xl bg-slate-100 p-3 shadow-inner">
            <div className="text-slate-500">Level</div>
            <div className="text-3xl font-black">{level}</div>
          </div>
          <div className="rounded-2xl bg-slate-100 p-3 shadow-inner">
            <div className="text-slate-500">Combo</div>
            <div className="text-3xl font-black">x{combo}</div>
          </div>
        </div>

        <div className="mt-3 rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm min-h-[86px] flex items-center shadow-inner">
          {message}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-sm text-slate-700">
          <div className="rounded-xl bg-red-50 p-2 border border-red-100">Red bug: +10</div>
          <div className="rounded-xl bg-orange-50 p-2 border border-orange-100">Orange bug: -8</div>
          <div className="rounded-xl bg-blue-50 p-2 border border-blue-100">Level clear: +12 sec</div>
          <div className="rounded-xl bg-emerald-50 p-2 border border-emerald-100">3+ combo: bonus points</div>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            onClick={restartGame}
            className="px-4 py-2 rounded-2xl bg-slate-900 text-white font-semibold shadow hover:opacity-90"
          >
            Restart
          </button>
          <div className="px-4 py-2 rounded-2xl bg-white border text-sm flex items-center shadow-sm">
            WASD / Arrows + Space
          </div>
        </div>
      </div>

      {gameOver && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/35 backdrop-blur-sm">
          <div className="rounded-[2rem] bg-white shadow-2xl p-8 text-center max-w-md mx-4 border border-white/70">
            <h2 className="text-4xl font-black">Game Over</h2>
            <p className="mt-3 text-xl">Final score: <span className="font-black">{score}</span></p>
            <p className="mt-2 text-slate-600">Highest level reached: <span className="font-bold">{level}</span></p>
            <p className="mt-2 text-slate-600">Try building longer red-bug combos while avoiding orange traps.</p>
            <button
              onClick={restartGame}
              className="mt-5 px-5 py-3 rounded-2xl bg-red-600 text-white font-semibold hover:opacity-90 shadow-lg"
            >
              Play Again
            </button>
          </div>
        </div>
      )}

      <Canvas shadows camera={{ position: [0, 10, 14], fov: 55 }}>
        <Suspense fallback={null}>
          <Scene
            bugs={bugs}
            onCaught={handleCaughtFromClick}
            swinging={swinging}
            level={level}
            setNetWorldPosition={(pos) => {
              netWorldPosition.current.copy(pos);
            }}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
