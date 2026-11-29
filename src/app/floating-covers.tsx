import Image from "next/image";
import type { CSSProperties } from "react";

// Album covers from a mix of our Liked Songs, saved in public/covers/01-15.jpg.
// Hand-placed spots around the edges keep the middle clear for the headline.
// x/y are % of the hero, size in px, r = tilt in degrees, z = depth (0 far, 2 near).
// `wide` spots only show on larger screens.
const SLOTS = [
  { x: 4, y: 8, size: 120, r: -8, z: 2 },
  { x: 20, y: 2, size: 84, r: 6, z: 0, wide: true },
  { x: 36, y: 6, size: 64, r: -4, z: 0, wide: true },
  { x: 60, y: 4, size: 72, r: 5, z: 0, wide: true },
  { x: 76, y: 3, size: 96, r: -6, z: 1 },
  { x: 89, y: 16, size: 128, r: 9, z: 2 },
  { x: 1, y: 40, size: 92, r: 7, z: 1, wide: true },
  { x: 12, y: 58, size: 70, r: -10, z: 0, wide: true },
  { x: 91, y: 46, size: 88, r: -7, z: 1, wide: true },
  { x: 80, y: 62, size: 68, r: 4, z: 0, wide: true },
  { x: 6, y: 80, size: 132, r: 5, z: 2 },
  { x: 25, y: 88, size: 80, r: -5, z: 1, wide: true },
  { x: 47, y: 90, size: 66, r: 8, z: 0, wide: true },
  { x: 68, y: 86, size: 104, r: -9, z: 1 },
  { x: 87, y: 80, size: 118, r: 6, z: 2 },
] as const;

const DEPTH = [
  "opacity-35 blur-[1.5px]",
  "opacity-60",
  "opacity-90 shadow-2xl shadow-black/40",
];

export function FloatingCovers() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {SLOTS.map((slot, i) => {
        const style = {
          left: `${slot.x}%`,
          top: `${slot.y}%`,
          width: slot.size,
          height: slot.size,
          "--r": `${slot.r}deg`,
          // Nearer covers drift a little faster, like parallax.
          "--float-duration": `${14 - slot.z * 3 + (i % 3)}s`,
          "--float-delay": `${-(i * 1.7)}s`,
          "--fade-delay": `${i * 60}ms`,
        } as CSSProperties;
        return (
          <div
            key={i}
            style={style}
            className={`cover-float absolute overflow-hidden rounded-xl ${DEPTH[slot.z]} ${"wide" in slot ? "hidden md:block" : ""}`}
          >
            <Image
              src={`/covers/${String(i + 1).padStart(2, "0")}.jpg`}
              alt=""
              width={slot.size}
              height={slot.size}
              loading={slot.z === 2 ? "eager" : "lazy"}
              className="h-full w-full object-cover"
            />
          </div>
        );
      })}
      {/* Fade the covers out behind the text so it stays readable. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_center,var(--background)_45%,transparent_100%)]" />
    </div>
  );
}
