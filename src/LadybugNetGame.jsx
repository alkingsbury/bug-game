import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Sky, Text } from "@react-three/drei";
import * as THREE from "three";

const PLAY_AREA = 16;
const GAME_TIME = 75;
const GOOD_POINTS = 10;
const BAD_POINTS = -8;
const NET_CATCH_RADIUS = 3.2;
const PLAYER_CATCH_RADIUS = 3.8;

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
      osc.frequency.exponentialRampToValueAtTime(960, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.15);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } else if (type === "bad") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(290, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(160, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.055, ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    }

    setTimeout(() => ctx.close(), 250);
  } catch {
    // ignore audio failures
  }
}

function CatchParticles({ burst }) {
  const group = useRef();
  const particles = useMemo(() => {
    return Array.from({ length: 10 }, (_, i) => ({
      id: i,
      velocity: new THREE.Vector3(randomRange(-1.2, 1.2), randomRange(0.4, 1.6), randomRange(-1.2, 1.2)),
      size: randomRange(0.08, 0.16),
    }));
  }, [burst.id]);

  useFrame((_, delta) => {
    if (!group.current) return;
    group.current.children.forEach((child, index) => {
      const p = particles[index];
      child.position.x += p.velocity.x * delta;
      child.position.y += p.velocity.y * delta;
      child.position.z += p.velocity.z * delta;
      child.scale.multiplyScalar(0.95);
      child.material.opacity = Math.max(0, child.material.opacity - delta * 2.2);
    });
  });

  return (
    <group ref={group} position={burst.position}>
      {particles.map((p) => (
        <mesh key={p.id}>
          <sphereGeometry args={[p.size, 8, 8]} />
          <meshBasicMaterial color={burst.color} transparent opacity={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function Bug({ bug, level, onSelect, registerBugRef }) {
  const ref = useRef();
  const phase = useRef(Math.random() * Math.PI * 2);
  const velocity = useRef(new THREE.Vector3(randomRange(-0.9, 0.9), randomRange(-0.05, 0.05), randomRange(-0.9, 0.9)));

  useEffect(() => {
    registerBugRef(bug.id, ref);
    return () => registerBugRef(bug.id, null);
  }, [bug.id, registerBugRef]);

  useFrame((state, delta) => {
    if (!ref.current || bug.caught) return;

    const t = state.clock.elapsedTime + phase.current;
    const pos = ref.current.position;
    const speedMult = 1 + level * 0.1 + (bug.behavior === "dart" ? 0.25 : 0);

    if (bug.behavior === "wander") {
      velocity.current.x += Math.sin(t * 0.9) * 0.004;
      velocity.current.z += Math.cos(t * 1.1) * 0.004;
    }

    if (bug.behavior === "dart") {
      velocity.current.x += Math.sin(t * 2.8) * 0.013;
      velocity.current.z += Math.cos(t * 2.6) * 0.013;
    }

    if (bug.behavior === "hover") {
      velocity.current.x *= 0.995;
      velocity.current.z *= 0.995;
    }

    velocity.current.clamp(new THREE.Vector3(-1.35, -0.12, -1.35), new THREE.Vector3(1.35, 0.12, 1.35));

    pos.x += velocity.current.x * delta * speedMult;
    pos.z += velocity.current.z * delta * speedMult;
    pos.y += velocity.current.y * delta;
    pos.y += Math.sin(t * 5) * 0.004;

    if (pos.x > PLAY_AREA || pos.x < -PLAY_AREA) velocity.current.x *= -1;
    if (pos.z > PLAY_AREA || pos.z < -PLAY_AREA) velocity.current.z *= -1;
    if (pos.y > 2.0 || pos.y < 0.75) velocity.current.y *= -1;
    pos.y = clamp(pos.y, 0.75, 2.0);

    ref.current.rotation.y += delta * 4;
    ref.current.rotation.z = Math.sin(t * 9) * 0.18;
  });

  const shellColor = bug.type === "good" ? "#dc2626" : "#f97316";
  const dotColor = bug.type === "good" ? "#111111" : "#7a2e00";

  return (
    <group
      ref={ref}
      position={bug.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(bug.id, bug.type, ref.current?.position);
      }}
    >
      <mesh visible={false}>
        <sphereGeometry args={[2.4, 8, 8]} />
        <meshBasicMaterial transparent opacity={0} />
      </mesh>

      <mesh castShadow={false}>
        <sphereGeometry args={[0.42, 16, 16]} />
        <meshStandardMaterial color={shellColor} roughness={0.45} />
      </mesh>

      <mesh position={[0, 0, 0.29]}>
        <sphereGeometry args={[0.13, 12, 12]} />
        <meshStandardMaterial color="#111111" />
      </mesh>

      <mesh position={[0, 0, 0.03]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, 0.78, 6]} />
        <meshStandardMaterial color="#111111" />
      </mesh>

      {[-0.16, 0.16].map((x, i) => (
        <mesh key={i} position={[x, 0.1, 0.32]}>
          <sphereGeometry args={[0.055, 8, 8]} />
          <meshStandardMaterial color={dotColor} />
        </mesh>
      ))}
      {[-0.2, 0.2].map((x, i) => (
        <mesh key={`b${i}`} position={[x, -0.08, 0.24]}>
          <sphereGeometry args={[0.05, 8, 8]} />
          <meshStandardMaterial color={dotColor} />
        </mesh>
      ))}

      <mesh position={[-0.43, 0.04, 0]} rotation={[0, 0, 0.35]}>
        <sphereGeometry args={[0.18, 8, 8]} />
        <meshBasicMaterial transparent opacity={0.45} color="#dff3ff" />
      </mesh>
      <mesh position={[0.43, 0.04, 0]} rotation={[0, 0, -0.35]}>
        <sphereGeometry args={[0.18, 8, 8]} />
        <meshBasicMaterial transparent opacity={0.45} color="#dff3ff" />
      </mesh>
    </group>
  );
}

function Player({ swinging, onNetPosition, onPlayerPosition, level }) {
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
    velocity.current.lerp(move.multiplyScalar(6.6 + level * 0.2), 0.12);

    group.current.position.x = clamp(group.current.position.x + velocity.current.x * delta, -PLAY_AREA + 0.8, PLAY_AREA - 0.8);
    group.current.position.z = clamp(group.current.position.z + velocity.current.z * delta, -PLAY_AREA + 0.8, PLAY_AREA - 0.8);

    if (velocity.current.length() > 0.08) {
      const targetRot = Math.atan2(velocity.current.x, velocity.current.z);
      group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, targetRot, 0.12);
    }

    const swingAngle = swinging ? -1.75 + Math.sin(state.clock.elapsedTime * 28) * 0.14 : -0.35;
    netRef.current.rotation.z = THREE.MathUtils.lerp(netRef.current.rotation.z, swingAngle, 0.24);

    const netPos = new THREE.Vector3();
    const playerPos = new THREE.Vector3();
    netRef.current.getWorldPosition(netPos);
    group.current.getWorldPosition(playerPos);
    onNetPosition(netPos);
    onPlayerPosition(playerPos);

    state.camera.position.lerp(new THREE.Vector3(group.current.position.x, 7.8, group.current.position.z + 10), 0.08);
    state.camera.lookAt(group.current.position.x, 1.2, group.current.position.z - 1);
  });

  return (
    <group ref={group} position={[0, 0, 10]}>
      <mesh position={[0, 0.95, 0]}>
        <capsuleGeometry args={[0.45, 1.3, 6, 12]} />
        <meshStandardMaterial color="#2563eb" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.95, 0]}>
        <sphereGeometry args={[0.34, 16, 16]} />
        <meshStandardMaterial color="#f3c796" />
      </mesh>

      <group ref={netRef} position={[1.0, 1.16, 0.8]}>
        <mesh rotation={[0, 0, 0.45]}>
          <cylinderGeometry args={[0.05, 0.06, 1.75, 8]} />
          <meshStandardMaterial color="#9a6b39" roughness={0.85} />
        </mesh>
        <mesh position={[0.62, 0.8, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.82, 0.06, 12, 32]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.25} />
        </mesh>
        <mesh position={[0.62, 0.8, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.65, 0.02, 8, 24]} />
          <meshBasicMaterial transparent opacity={0.35} color="#93c5fd" />
        </mesh>
        {swinging && (
          <mesh position={[0.62, 0.8, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <sphereGeometry args={[1.75, 12, 12]} />
            <meshBasicMaterial color="#60a5fa" transparent opacity={0.15} />
          </mesh>
        )}
      </group>
    </group>
  );
}

function Ground() {
  return (
    <>
      <mesh receiveShadow={false} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <planeGeometry args={[56, 56]} />
        <meshStandardMaterial color="#83c96f" roughness={1} />
      </mesh>
      <mesh receiveShadow={false} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[PLAY_AREA + 0.2, PLAY_AREA + 0.65, 96]} />
        <meshBasicMaterial color="#5fa653" side={THREE.DoubleSide} />
      </mesh>
    </>
  );
}

function SimpleScenery() {
  const flowers = useMemo(() => {
    return Array.from({ length: 32 }, (_, i) => ({
      id: i,
      position: [randomRange(-20, 20), 0.07, randomRange(-20, 20)],
      color: ["#ffd6e7", "#fff1a6", "#d8c6ff"][i % 3],
    })).filter((f) => Math.abs(f.position[0]) > 5 || Math.abs(f.position[2]) > 5);
  }, []);

  const trees = useMemo(() => {
    return Array.from({ length: 10 }, (_, i) => {
      const angle = (i / 10) * Math.PI * 2;
      return {
        id: i,
        position: [Math.cos(angle) * 22, 0, Math.sin(angle) * 22],
        scale: randomRange(1.2, 1.8),
      };
    });
  }, []);

  return (
    <group>
      {flowers.map((f) => (
        <mesh key={f.id} position={f.position}>
          <sphereGeometry args={[0.13, 8, 8]} />
          <meshBasicMaterial color={f.color} />
        </mesh>
      ))}
      {trees.map((tree) => (
        <group key={tree.id} position={tree.position} scale={tree.scale}>
          <mesh position={[0, 0.9, 0]}>
            <cylinderGeometry args={[0.16, 0.22, 1.8, 8]} />
            <meshStandardMaterial color="#7a5230" />
          </mesh>
          <mesh position={[0, 2.0, 0]}>
            <sphereGeometry args={[0.9, 12, 12]} />
            <meshStandardMaterial color="#3f9142" roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function FloatingRules() {
  return (
    <group position={[0, 4.7, -9]}>
      <Text fontSize={0.42} color="#1f2937" anchorX="center" anchorY="middle" maxWidth={16}>
        Catch all red ladybugs to clear the level. Orange bugs are traps.
      </Text>
      <Text fontSize={0.28} color="#334155" position={[0, -0.68, 0]} anchorX="center" anchorY="middle" maxWidth={16}>
        WASD / Arrow Keys to move • Space to swing
      </Text>
    </group>
  );
}

function Scene({ bugs, bursts, onCaught, swinging, setNetWorldPosition, setPlayerWorldPosition, level, registerBugRef }) {
  return (
    <>
      <Sky sunPosition={[80, 30, 40]} turbidity={5} rayleigh={2} />
      <ambientLight intensity={1.2} />
      <directionalLight intensity={1.15} position={[8, 12, 6]} />
      <Ground />
      <SimpleScenery />
      <FloatingRules />
      <Player
        swinging={swinging}
        onNetPosition={setNetWorldPosition}
        onPlayerPosition={setPlayerWorldPosition}
        level={level}
      />
      {bugs.filter((b) => !b.caught).map((bug) => (
        <Bug
          key={bug.id}
          bug={bug}
          level={level}
          onSelect={onCaught}
          registerBugRef={registerBugRef}
        />
      ))}
      {bursts.map((burst) => (
        <CatchParticles key={burst.id} burst={burst} />
      ))}
    </>
  );
}

function createBug(id, level = 1, forceType = null) {
  const behaviors = ["wander", "hover", level >= 2 ? "dart" : "wander"];
  return {
    id,
    type: forceType || (Math.random() > 0.34 ? "good" : "bad"),
    behavior: behaviors[Math.floor(Math.random() * behaviors.length)],
    caught: false,
    position: [randomRange(-13.5, 13.5), randomRange(0.8, 1.75), randomRange(-13.5, 13.5)],
  };
}

function buildLevelBugs(level) {
  const redCount = Math.min(7 + level * 2, 18);
  const orangeCount = Math.min(4 + Math.floor(level * 1.2), 14);
  const redBugs = Array.from({ length: redCount }, (_, i) => createBug(`red-${level}-${i}-${Math.random()}`, level, "good"));
  const orangeBugs = Array.from({ length: orangeCount }, (_, i) => createBug(`orange-${level}-${i}-${Math.random()}`, level, "bad"));
  return [...redBugs, ...orangeBugs].sort(() => Math.random() - 0.5);
}

export default function LadybugNetGame() {
  const [level, setLevel] = useState(1);
  const [bugs, setBugs] = useState(() => buildLevelBugs(1));
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_TIME);
  const [swinging, setSwinging] = useState(false);
  const [message, setMessage] = useState("Catch every red ladybug to clear the level!");
  const [gameOver, setGameOver] = useState(false);
  const [combo, setCombo] = useState(0);
  const [bursts, setBursts] = useState([]);

  const netWorldPosition = useRef(new THREE.Vector3());
  const playerWorldPosition = useRef(new THREE.Vector3());
  const bugRefs = useRef(new Map());
  const swingLock = useRef(false);

  const registerBugRef = (id, ref) => {
    if (ref) bugRefs.current.set(id, ref);
    else bugRefs.current.delete(id);
  };

  const redRemaining = bugs.filter((bug) => !bug.caught && bug.type === "good").length;
  const orangeRemaining = bugs.filter((bug) => !bug.caught && bug.type === "bad").length;
  const redTotal = bugs.filter((bug) => bug.type === "good").length || 1;
  const redCaught = redTotal - redRemaining;
  const progressPercent = Math.round((redCaught / redTotal) * 100);

  const addBurst = (position, type) => {
    const id = `${Date.now()}-${Math.random()}`;
    const color = type === "good" ? "#ef4444" : "#fb923c";
    setBursts((prev) => [...prev, { id, position: [position.x, position.y, position.z], color }]);
    setTimeout(() => {
      setBursts((prev) => prev.filter((burst) => burst.id !== id));
    }, 550);
  };

  const catchBug = (targetBug, position) => {
    addBurst(position, targetBug.type);
    setBugs((prev) => prev.map((bug) => (bug.id === targetBug.id ? { ...bug, caught: true } : bug)));

    if (targetBug.type === "good") {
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
      setMessage(`Orange trap! ${BAD_POINTS}. Focus on red ladybugs.`);
      playTone("bad");
    }
  };

  const attemptCatch = () => {
    if (gameOver || swingLock.current) return;
    swingLock.current = true;
    setTimeout(() => {
      swingLock.current = false;
    }, 180);

    const netPos = netWorldPosition.current;
    const playerPos = playerWorldPosition.current;
    let best = null;

    for (const bug of bugs) {
      if (bug.caught) continue;
      const ref = bugRefs.current.get(bug.id);
      const obj = ref?.current;
      if (!obj) continue;

      const bugPos = new THREE.Vector3();
      obj.getWorldPosition(bugPos);
      const netDistance = bugPos.distanceTo(netPos);
      const playerDistance = bugPos.distanceTo(playerPos);

      if (netDistance <= NET_CATCH_RADIUS || playerDistance <= PLAYER_CATCH_RADIUS) {
        const priority = bug.type === "good" ? -100 : 0;
        const scoreDistance = Math.min(netDistance, playerDistance) + priority;
        if (!best || scoreDistance < best.scoreDistance) {
          best = { bug, position: bugPos, scoreDistance };
        }
      }
    }

    if (best) catchBug(best.bug, best.position);
    else setMessage("Swing missed. Move closer and try again.");
  };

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
        attemptCatch();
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
  });

  useEffect(() => {
    if (gameOver) return;
    const remainingReds = bugs.filter((b) => !b.caught && b.type === "good").length;
    if (remainingReds === 0 && bugs.length > 0) {
      const nextLevel = level + 1;
      setLevel(nextLevel);
      setBugs(buildLevelBugs(nextLevel));
      setTimeLeft((t) => t + 12);
      setCombo(0);
      setMessage(`Level ${nextLevel}! Catch the red ladybugs to progress.`);
      playTone("good");
    }
  }, [bugs, level, gameOver]);

  const handleCaughtFromClick = (id, type, position) => {
    if (gameOver) return;
    const target = bugs.find((bug) => bug.id === id);
    if (!target || target.caught) return;
    catchBug(target, position || new THREE.Vector3(0, 1.2, 0));
  };

  const restartGame = () => {
    setLevel(1);
    setBugs(buildLevelBugs(1));
    setScore(0);
    setTimeLeft(GAME_TIME);
    setSwinging(false);
    setMessage("Catch every red ladybug to clear the level!");
    setGameOver(false);
    setCombo(0);
    setBursts([]);
    swingLock.current = false;
  };

  return (
    <div className="fixed inset-0 w-screen h-screen bg-gradient-to-b from-sky-200 via-cyan-100 to-green-100 text-slate-900 overflow-hidden">
      <div className="absolute top-4 left-4 right-4 z-10 flex justify-between gap-4 pointer-events-none">
        <div className="rounded-3xl bg-white/88 shadow-xl backdrop-blur p-4 w-[390px] max-w-[calc(100vw-2rem)] border border-white/80 pointer-events-auto">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl md:text-3xl font-black tracking-tight">Ladybug Net Catcher</h1>
              <p className="text-xs md:text-sm mt-1 text-slate-700 leading-5">
                Catch all <span className="font-bold text-red-600">red</span> ladybugs. Avoid orange traps.
              </p>
            </div>
            <button onClick={restartGame} className="px-3 py-2 rounded-2xl bg-slate-900 text-white text-sm font-semibold shadow hover:opacity-90">
              Restart
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2 mt-4 text-sm">
            <div className="rounded-2xl bg-slate-100 p-3 shadow-inner"><div className="text-slate-500 text-xs">Score</div><div className="text-2xl font-black">{score}</div></div>
            <div className="rounded-2xl bg-slate-100 p-3 shadow-inner"><div className="text-slate-500 text-xs">Time</div><div className="text-2xl font-black">{timeLeft}s</div></div>
            <div className="rounded-2xl bg-slate-100 p-3 shadow-inner"><div className="text-slate-500 text-xs">Level</div><div className="text-2xl font-black">{level}</div></div>
            <div className="rounded-2xl bg-slate-100 p-3 shadow-inner"><div className="text-slate-500 text-xs">Combo</div><div className="text-2xl font-black">x{combo}</div></div>
          </div>

          <div className="mt-4">
            <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1">
              <span>Red ladybugs caught</span>
              <span>{redCaught}/{redTotal}</span>
            </div>
            <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden shadow-inner">
              <div className="h-full rounded-full bg-gradient-to-r from-red-500 to-rose-400 transition-all duration-300" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>

          <div className="mt-3 rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm min-h-[58px] flex items-center shadow-inner">
            {message}
          </div>

          <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-700">
            <div className="rounded-xl bg-red-50 px-3 py-2 border border-red-100">Red left: {redRemaining}</div>
            <div className="rounded-xl bg-orange-50 px-3 py-2 border border-orange-100">Orange traps: {orangeRemaining}</div>
            <div className="rounded-xl bg-blue-50 px-3 py-2 border border-blue-100">Move: WASD / Arrows</div>
            <div className="rounded-xl bg-emerald-50 px-3 py-2 border border-emerald-100">Swing: Space</div>
          </div>
        </div>
      </div>

      {gameOver && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/35 backdrop-blur-sm">
          <div className="rounded-[2rem] bg-white shadow-2xl p-8 text-center max-w-md mx-4 border border-white/70">
            <h2 className="text-4xl font-black">Game Over</h2>
            <p className="mt-3 text-xl">Final score: <span className="font-black">{score}</span></p>
            <p className="mt-2 text-slate-600">Highest level reached: <span className="font-bold">{level}</span></p>
            <button onClick={restartGame} className="mt-5 px-5 py-3 rounded-2xl bg-red-600 text-white font-semibold hover:opacity-90 shadow-lg">
              Play Again
            </button>
          </div>
        </div>
      )}

      <Canvas
        camera={{ position: [0, 7.8, 14], fov: 55 }}
        gl={{ antialias: false, powerPreference: "high-performance" }}
        dpr={[1, 1.25]}
        style={{ width: "100vw", height: "100vh", display: "block" }}
      >
        <Suspense fallback={null}>
          <Scene
            bugs={bugs}
            bursts={bursts}
            onCaught={handleCaughtFromClick}
            swinging={swinging}
            level={level}
            registerBugRef={registerBugRef}
            setNetWorldPosition={(pos) => netWorldPosition.current.copy(pos)}
            setPlayerWorldPosition={(pos) => playerWorldPosition.current.copy(pos)}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
