import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Sky, Text, RoundedBox } from "@react-three/drei";
import * as THREE from "three";

const BUG_COUNT = 14;
const PLAY_AREA = 11;
const GAME_TIME = 60;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function randomRange(min, max) {
  return Math.random() * (max - min) + min;
}

function Bug({ bug, onCaught }) {
  const ref = useRef();
  const velocity = useRef(
    new THREE.Vector3(randomRange(-1.3, 1.3), randomRange(-0.15, 0.15), randomRange(-1.3, 1.3))
  );
  const flutterOffset = useRef(Math.random() * Math.PI * 2);

  useFrame((state, delta) => {
    if (!ref.current || bug.caught) return;

    const t = state.clock.elapsedTime + flutterOffset.current;
    const pos = ref.current.position;

    pos.x += velocity.current.x * delta;
    pos.z += velocity.current.z * delta;
    pos.y += velocity.current.y * delta;

    pos.y += Math.sin(t * 4) * 0.01;

    if (pos.x > PLAY_AREA || pos.x < -PLAY_AREA) velocity.current.x *= -1;
    if (pos.z > PLAY_AREA || pos.z < -PLAY_AREA) velocity.current.z *= -1;
    if (pos.y > 3.3 || pos.y < 0.8) velocity.current.y *= -1;

    ref.current.rotation.y += delta * 4;
    ref.current.rotation.z = Math.sin(t * 10) * 0.25;
  });

  return (
    <group
      ref={ref}
      position={bug.position}
      onClick={(e) => {
        e.stopPropagation();
        if (!bug.caught) onCaught(bug.id, bug.type);
      }}
    >
      <mesh castShadow>
        <sphereGeometry args={[0.23, 20, 20]} />
        <meshStandardMaterial color={bug.type === "good" ? "#d62828" : "#f77f00"} />
      </mesh>

      <mesh position={[0, 0, 0.19]} castShadow>
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshStandardMaterial color="#111111" />
      </mesh>

      <mesh position={[-0.26, 0.03, 0]} rotation={[0, 0, 0.35]} castShadow>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial transparent opacity={0.7} color="#d9edff" />
      </mesh>
      <mesh position={[0.26, 0.03, 0]} rotation={[0, 0, -0.35]} castShadow>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial transparent opacity={0.7} color="#d9edff" />
      </mesh>
    </group>
  );
}

function Player({ swinging, onNetPosition }) {
  const group = useRef();
  const keys = useRef({});
  const netRef = useRef();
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
    velocity.current.lerp(move.multiplyScalar(4.8), 0.12);

    group.current.position.x = clamp(group.current.position.x + velocity.current.x * delta, -PLAY_AREA, PLAY_AREA);
    group.current.position.z = clamp(group.current.position.z + velocity.current.z * delta, -PLAY_AREA, PLAY_AREA);

    if (velocity.current.length() > 0.08) {
      const targetRot = Math.atan2(velocity.current.x, velocity.current.z);
      group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, targetRot, 0.12);
    }

    const swingAngle = swinging ? -1.4 + Math.sin(state.clock.elapsedTime * 20) * 0.28 : -0.35;
    netRef.current.rotation.z = THREE.MathUtils.lerp(netRef.current.rotation.z, swingAngle, 0.18);

    const worldPos = new THREE.Vector3();
    netRef.current.getWorldPosition(worldPos);
    onNetPosition(worldPos);

    state.camera.position.lerp(
      new THREE.Vector3(group.current.position.x, 7.4, group.current.position.z + 7.8),
      0.08
    );
    state.camera.lookAt(group.current.position.x, 1.1, group.current.position.z);
  });

  return (
    <group ref={group} position={[0, 0, 5]}>
      <mesh position={[0, 0.8, 0]} castShadow>
        <capsuleGeometry args={[0.35, 0.9, 6, 12]} />
        <meshStandardMaterial color="#2a9d8f" />
      </mesh>
      <mesh position={[0, 1.65, 0]} castShadow>
        <sphereGeometry args={[0.3, 20, 20]} />
        <meshStandardMaterial color="#f1c27d" />
      </mesh>

      <group ref={netRef} position={[0.6, 1.1, 0.45]}>
        <mesh rotation={[0, 0, 0.45]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 1.2, 10]} />
          <meshStandardMaterial color="#8d6e63" />
        </mesh>
        <mesh position={[0.35, 0.52, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.38, 0.04, 12, 32]} />
          <meshStandardMaterial color="#cfd8dc" />
        </mesh>
        <mesh position={[0.35, 0.52, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.32, 0.015, 10, 24]} />
          <meshStandardMaterial transparent opacity={0.4} color="#90caf9" />
        </mesh>
      </group>
    </group>
  );
}

function Ground() {
  return (
    <>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[32, 32]} />
        <meshStandardMaterial color="#78c26d" />
      </mesh>

      <RoundedBox args={[24, 0.4, 24]} radius={0.1} position={[0, -0.2, 0]} receiveShadow>
        <meshStandardMaterial color="#6aa95f" />
      </RoundedBox>
    </>
  );
}

function Fence() {
  const posts = useMemo(() => {
    const items = [];
    for (let i = -12; i <= 12; i += 2) {
      items.push([i, 0.75, -12.5]);
      items.push([i, 0.75, 12.5]);
      items.push([-12.5, 0.75, i]);
      items.push([12.5, 0.75, i]);
    }
    return items;
  }, []);

  return (
    <group>
      {posts.map((pos, i) => (
        <mesh key={i} position={pos} castShadow>
          <boxGeometry args={[0.15, 1.5, 0.15]} />
          <meshStandardMaterial color="#d7b98e" />
        </mesh>
      ))}
    </group>
  );
}

function FloatingRules() {
  return (
    <group position={[0, 5.6, -7]}>
      <Text fontSize={0.42} color="#1f2937" anchorX="center" anchorY="middle" maxWidth={10}>
        Catch red ladybugs for +10. Orange ladybugs are traps for -8.
      </Text>
      <Text fontSize={0.28} color="#374151" position={[0, -0.7, 0]} anchorX="center" anchorY="middle" maxWidth={10}>
        Move: WASD or arrows • Swing net: Space
      </Text>
    </group>
  );
}

function Scene({ bugs, onCaught, swinging, setNetWorldPosition }) {
  return (
    <>
      <Sky sunPosition={[100, 30, 50]} />
      <ambientLight intensity={0.8} />
      <directionalLight
        castShadow
        intensity={1.3}
        position={[8, 12, 6]}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
      />
      <Ground />
      <Fence />
      <FloatingRules />
      <Player swinging={swinging} onNetPosition={setNetWorldPosition} />
      {bugs.filter((b) => !b.caught).map((bug) => (
        <Bug key={bug.id} bug={bug} onCaught={onCaught} />
      ))}
      <OrbitControls enablePan={false} enableZoom={false} enableRotate={false} />
    </>
  );
}

function createBug(id) {
  return {
    id,
    type: Math.random() > 0.35 ? "good" : "bad",
    caught: false,
    position: [randomRange(-8.5, 8.5), randomRange(1.1, 2.8), randomRange(-8.5, 8.5)],
  };
}

export default function LadybugNetGame() {
  const [bugs, setBugs] = useState(() => Array.from({ length: BUG_COUNT }, (_, i) => createBug(i)));
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_TIME);
  const [swinging, setSwinging] = useState(false);
  const [message, setMessage] = useState("Catch the red ladybugs!");
  const [gameOver, setGameOver] = useState(false);
  const netWorldPosition = useRef(new THREE.Vector3());

  useEffect(() => {
    if (gameOver) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setGameOver(true);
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
    if (!swinging || gameOver) return;

    const hitInterval = setInterval(() => {
      setBugs((prev) => {
        let changed = false;
        const next = prev.map((bug) => {
          if (bug.caught) return bug;
          const bugPos = new THREE.Vector3(...bug.position);
          const distance = bugPos.distanceTo(netWorldPosition.current);
          if (distance < 0.95) {
            changed = true;
            if (bug.type === "good") {
              setScore((s) => s + 10);
              setMessage("Nice catch! Red ladybug +10");
            } else {
              setScore((s) => s - 8);
              setMessage("Oops! Orange ladybug -8");
            }
            return { ...bug, caught: true };
          }
          return bug;
        });

        const remaining = next.filter((b) => !b.caught).length;
        if (changed && remaining < 5) {
          const replenished = [...next];
          for (let i = 0; i < BUG_COUNT - remaining; i += 1) {
            replenished.push(createBug(Date.now() + i + Math.floor(Math.random() * 1000)));
          }
          return replenished;
        }
        return next;
      });
    }, 80);

    return () => clearInterval(hitInterval);
  }, [swinging, gameOver]);

  const handleCaughtFromClick = (id, type) => {
    if (gameOver) return;
    setBugs((prev) => prev.map((bug) => (bug.id === id ? { ...bug, caught: true } : bug)));
    if (type === "good") {
      setScore((s) => s + 10);
      setMessage("Direct hit! Red ladybug +10");
    } else {
      setScore((s) => s - 8);
      setMessage("Wrong bug! Orange ladybug -8");
    }
  };

  const restartGame = () => {
    setBugs(Array.from({ length: BUG_COUNT }, (_, i) => createBug(i)));
    setScore(0);
    setTimeLeft(GAME_TIME);
    setSwinging(false);
    setMessage("Catch the red ladybugs!");
    setGameOver(false);
  };

  return (
    <div className="w-full h-screen bg-gradient-to-b from-sky-200 to-green-100 text-slate-900 relative overflow-hidden">
      <div className="absolute top-4 left-4 z-10 rounded-2xl bg-white/85 shadow-xl backdrop-blur p-4 w-[320px] border border-white/70">
        <h1 className="text-2xl font-bold">Ladybug Net Catcher</h1>
        <p className="text-sm mt-1 text-slate-700">
          Catch <span className="font-semibold text-red-600">red</span> ladybugs for points. Catching
          <span className="font-semibold text-orange-500"> orange</span> ones makes you lose points.
        </p>
        <div className="grid grid-cols-2 gap-3 mt-4 text-sm">
          <div className="rounded-xl bg-slate-100 p-3">
            <div className="text-slate-500">Score</div>
            <div className="text-2xl font-bold">{score}</div>
          </div>
          <div className="rounded-xl bg-slate-100 p-3">
            <div className="text-slate-500">Time</div>
            <div className="text-2xl font-bold">{timeLeft}s</div>
          </div>
        </div>
        <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm min-h-[74px] flex items-center">
          {message}
        </div>
        <div className="mt-4 flex gap-2">
          <button
            onClick={restartGame}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white font-medium shadow hover:opacity-90"
          >
            Restart
          </button>
          <div className="px-4 py-2 rounded-xl bg-white border text-sm flex items-center">
            WASD / Arrows + Space
          </div>
        </div>
      </div>

      {gameOver && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/30 backdrop-blur-sm">
          <div className="rounded-3xl bg-white shadow-2xl p-8 text-center max-w-md mx-4">
            <h2 className="text-3xl font-bold">Game Over</h2>
            <p className="mt-3 text-lg">Final score: <span className="font-bold">{score}</span></p>
            <p className="mt-2 text-slate-600">Catch more red ladybugs than orange ones next round.</p>
            <button
              onClick={restartGame}
              className="mt-5 px-5 py-3 rounded-2xl bg-red-600 text-white font-semibold hover:opacity-90"
            >
              Play Again
            </button>
          </div>
        </div>
      )}

      <Canvas shadows camera={{ position: [0, 8, 10], fov: 55 }}>
        <Suspense fallback={null}>
          <Scene
            bugs={bugs}
            onCaught={handleCaughtFromClick}
            swinging={swinging}
            setNetWorldPosition={(pos) => {
              netWorldPosition.current.copy(pos);
            }}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
