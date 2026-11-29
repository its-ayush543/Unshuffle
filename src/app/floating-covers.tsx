import Image from "next/image";
import { connection } from "next/server";
import type { CSSProperties } from "react";

// Album covers from a mix of our Liked Songs: public/covers/01.jpg … 60.jpg.
const COVER_COUNT = 60;

// One cover per spot. The spots ring the edges so the headline stays clear;
// each visit jitters them, so the layout is never quite the same.
// x/y are % of the hero, z = depth (0 far, 2 near). `wide` spots only show on larger screens.
const SPOTS = [
  { x: 4, y: 8, z: 2 },
  { x: 20, y: 2, z: 0, wide: true },
  { x: 36, y: 6, z: 0, wide: true },
  { x: 60, y: 4, z: 0, wide: true },
  { x: 76, y: 3, z: 1 },
  { x: 89, y: 16, z: 2 },
  { x: 1, y: 40, z: 1, wide: true },
  { x: 12, y: 58, z: 0, wide: true },
  { x: 91, y: 46, z: 1, wide: true },
  { x: 80, y: 62, z: 0, wide: true },
  { x: 6, y: 80, z: 2 },
  { x: 25, y: 88, z: 1, wide: true },
  { x: 47, y: 90, z: 0, wide: true },
  { x: 68, y: 86, z: 1 },
  { x: 87, y: 80, z: 2 },
  { x: 50, y: 0, z: 1, wide: true },
] as const;

const SIZE = [[60, 80], [80, 104], [108, 136]] as const;
const DEPTH = ["opacity-35 blur-[1.5px]", "opacity-60", "opacity-90 shadow-2xl shadow-black/40"];
/** How far a cover may wander from its spot, in px. Near ones travel further (parallax). */
const WANDER = [50, 80, 110];

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function shuffledCovers() {
  const ids = Array.from({ length: COVER_COUNT }, (_, i) => i + 1);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

/** A random layout: which cover goes where, its size, tilt and wandering path. */
function randomLayout() {
  const covers = shuffledCovers();
  return SPOTS.map((spot, i) => {
    const [min, max] = SIZE[spot.z];
    const size = Math.round(rand(min, max));
    const reach = WANDER[spot.z];
    const path: Record<string, string> = {};
    // Three random waypoints; the animation runs there and back.
    for (let p = 1; p <= 3; p++) {
      path[`--x${p}`] = `${Math.round(rand(-reach, reach))}px`;
      path[`--y${p}`] = `${Math.round(rand(-reach, reach))}px`;
      path[`--r${p}`] = `${Math.round(rand(-14, 14))}deg`;
    }
    return {
      key: i,
      src: `/covers/${String(covers[i]).padStart(2, "0")}.jpg`,
      z: spot.z,
      wide: "wide" in spot,
      size,
      style: {
        left: `${spot.x + rand(-3, 3)}%`,
        top: `${spot.y + rand(-3, 3)}%`,
        width: size,
        height: size,
        "--r0": `${Math.round(rand(-10, 10))}deg`,
        ...path,
        "--wander-duration": `${Math.round(rand(22, 40))}s`,
        // Start each one part-way along its path so they don't move in sync.
        "--wander-delay": `${-Math.round(rand(0, 40))}s`,
        "--fade-delay": `${i * 60}ms`,
      } as CSSProperties,
    };
  });
}

/** Different covers and paths on every visit, so it renders per request (streamed in). */
export async function FloatingCovers() {
  await connection();
  const layout = randomLayout();

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {layout.map((c) => (
        <div
          key={c.key}
          style={c.style}
          className={`cover-float absolute overflow-hidden rounded-xl ${DEPTH[c.z]} ${c.wide ? "hidden md:block" : ""}`}
        >
          <Image
            src={c.src}
            alt=""
            width={c.size}
            height={c.size}
            loading={c.z === 2 ? "eager" : "lazy"}
            className="h-full w-full object-cover"
          />
        </div>
      ))}
      {/* Fade the covers out behind the text so it stays readable. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_center,var(--background)_45%,transparent_100%)]" />
    </div>
  );
}
