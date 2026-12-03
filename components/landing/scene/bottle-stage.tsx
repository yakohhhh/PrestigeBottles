"use client";

import { useEffect, useRef, useState } from "react";
import type { MotionValue } from "framer-motion";
import { cn } from "@/lib/utils";
import { useStill } from "@/components/landing/use-still";
import type { BottleScene } from "./bottle-scene";

function hasWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Silhouette de repli : même bouteille, dessinée en SVG, quand WebGL n'est pas disponible. */
function BottleSilhouette() {
  return (
    <svg viewBox="0 0 120 380" className="h-[82%] w-auto" aria-hidden>
      <defs>
        <linearGradient id="bottle-glass" x1="0" x2="1">
          <stop offset="0" stopColor="#c2a056" stopOpacity="0.5" />
          <stop offset="0.12" stopColor="#16241b" />
          <stop offset="0.8" stopColor="#0b1711" />
          <stop offset="1" stopColor="#7a1e2c" stopOpacity="0.7" />
        </linearGradient>
      </defs>
      <path
        d="M44 6h32v14h-3v48c0 22 35 34 35 70v214c0 12-8 20-20 20H32c-12 0-20-8-20-20V138c0-36 35-48 35-70V20h-3z"
        fill="url(#bottle-glass)"
      />
      <rect x="44" y="6" width="32" height="60" fill="#6d1a27" />
      <rect x="14" y="196" width="92" height="112" fill="#f6f0e2" />
      <rect x="20" y="202" width="80" height="100" fill="none" stroke="#b08f45" />
      <text x="60" y="246" textAnchor="middle" fontSize="13" fontStyle="italic" fill="#17120f" style={{ fontFamily: "var(--font-fraunces)" }}>
        Château
      </text>
      <text x="60" y="262" textAnchor="middle" fontSize="13" fill="#17120f" style={{ fontFamily: "var(--font-fraunces)" }}>
        Exemple
      </text>
      <text x="60" y="286" textAnchor="middle" fontSize="13" fill="#7a1e2c" style={{ fontFamily: "var(--font-fraunces)" }}>
        2015
      </text>
    </svg>
  );
}

/**
 * Boîte de la bouteille : la mise en page lui donne sa place, la scène s'y ajuste.
 * Le module three.js est chargé à part, après le premier rendu.
 */
export function BottleStage({ progress, className }: { progress: MotionValue<number>; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const reducedMotion = useStill();
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let scene: BottleScene | undefined;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const start = async () => {
      if (!hasWebGL()) {
        setFallback(true);
        return;
      }
      try {
        const { mountBottleScene } = await import("./bottle-scene");
        if (cancelled) return;
        const styles = getComputedStyle(document.body);
        scene = mountBottleScene(element, {
          displayFont: styles.getPropertyValue("--font-fraunces").trim() || "Georgia, serif",
          monoFont: styles.getPropertyValue("--font-geist-mono").trim() || "monospace",
          reducedMotion: Boolean(reducedMotion),
        });
        scene.setProgress(progress.get());
        unsubscribe = progress.on("change", (value) => scene?.setProgress(value));
      } catch {
        setFallback(true);
      }
    };
    // Lancé à la prochaine image : aucune mise à jour d'état pendant l'effet.
    const frame = requestAnimationFrame(() => void start());

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      unsubscribe?.();
      scene?.dispose();
    };
  }, [progress, reducedMotion]);

  return (
    <div ref={host} aria-hidden className={cn("relative grid place-items-center", className)}>
      {fallback && <BottleSilhouette />}
    </div>
  );
}
