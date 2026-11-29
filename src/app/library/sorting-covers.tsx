"use client";

import Image from "next/image";
import { useEffect, useState, type CSSProperties } from "react";

// Shown while the library is analysed: album covers scatter, then glide into three tidy piles,
// over and over. Covers come from public/covers/01.jpg … 60.jpg (the landing page's set).
const COVER_COUNT = 60;
const CARDS = 12;
const PILES = 3;
const PILE_EMOJI = ["🌧️", "💃", "🚗"];
/** Time spent in each state (scattered, then sorted). */
const TICK_MS = 1600;

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function pickCovers() {
  const ids = Array.from({ length: COVER_COUNT }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
  return ids.slice(0, CARDS).map((n) => `/covers/${String(n).padStart(2, "0")}.jpg`);
}

/** A messy layout: each card in a random cell of a 6×2 grid, nudged and tilted. */
function scatter() {
  const cells = Array.from({ length: CARDS }, (_, i) => i).sort(() => Math.random() - 0.5);
  return cells.map((cell) => ({
    left: `calc(${((cell % 6) + 0.5) * (100 / 6)}% + ${Math.round(rand(-10, 10))}px)`,
    top: `calc(${cell < 6 ? 30 : 70}% + ${Math.round(rand(-8, 8))}px)`,
    transform: `rotate(${Math.round(rand(-20, 20))}deg)`,
    transitionDelay: `${Math.round(rand(0, 180))}ms`,
  }));
}

/** The tidy layout: card i goes to pile i % 3, stacked with a slight fan. */
function sort() {
  return Array.from({ length: CARDS }, (_, i) => {
    const pile = i % PILES;
    const k = Math.floor(i / PILES); // position in its pile
    return {
      left: `calc(${(pile * 2 + 1) * (100 / 6)}% + ${k * 6 - 9}px)`,
      top: `calc(42% - ${k * 5}px)`,
      transform: `rotate(${(k - 1.5) * 4}deg)`,
      transitionDelay: `${k * 90 + pile * 50}ms`,
    };
  });
}

export function SortingCovers() {
  const [covers] = useState(pickCovers);
  const [{ sorted, layout }, setState] = useState(() => ({ sorted: false, layout: scatter() }));

  useEffect(() => {
    const id = setInterval(() => {
      setState((s) => (s.sorted ? { sorted: false, layout: scatter() } : { sorted: true, layout: sort() }));
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);

  return (
    <div aria-hidden className="relative mb-6 h-44 overflow-hidden rounded-xl bg-background/60">
      {covers.map((src, i) => (
        <div
          key={src}
          style={{ ...layout[i], zIndex: sorted ? Math.floor(i / PILES) : i } as CSSProperties}
          className="absolute -ml-6 -mt-6 size-12 overflow-hidden rounded-md shadow-md shadow-black/30 transition-[left,top,transform] duration-700 ease-[cubic-bezier(0.65,0,0.35,1)] motion-reduce:transition-none"
        >
          <Image src={src} alt="" width={48} height={48} className="size-full object-cover" />
        </div>
      ))}
      {PILE_EMOJI.map((emoji, p) => (
        <span
          key={emoji}
          style={{ left: `${(p * 2 + 1) * (100 / 6)}%`, transitionDelay: sorted ? "500ms" : "0ms" }}
          className={`absolute bottom-3 -translate-x-1/2 text-xl transition-opacity duration-300 ${sorted ? "opacity-100" : "opacity-0"}`}
        >
          {emoji}
        </span>
      ))}
    </div>
  );
}
