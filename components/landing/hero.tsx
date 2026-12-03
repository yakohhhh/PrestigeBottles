"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getImageProps } from "next/image";
import { motion, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import { Arrow, EASE_OUT, btnLight, shell } from "@/components/landing/LandingComponents";
import { cn } from "@/lib/utils";
import { useStill } from "@/components/landing/use-still";

const VIDEO = "/bg-vineyard.mp4";

// Ligne de titre dévoilée par un masque : elle monte de derrière sa propre ligne de base.
function MaskedLine({ children, delay }: { children: React.ReactNode; delay: number }) {
  return (
    <span className="block overflow-hidden pb-[0.12em] -mb-[0.12em]">
      <motion.span
        data-reveal=""
        className="block"
        initial={{ transform: "translateY(108%)" }}
        animate={{ transform: "translateY(0%)" }}
        transition={{ duration: 1.1, ease: EASE_OUT, delay }}
      >
        {children}
      </motion.span>
    </span>
  );
}

/**
 * Premier écran : la vidéo du vin qui coule, plein cadre, le titre ancré en bas.
 * Le hero reste collé en haut pendant que la cave (section suivante) monte par-dessus.
 */
export function Hero() {
  const video = useRef<HTMLVideoElement>(null);
  const reducedMotion = useStill();
  const { scrollY } = useScroll();
  const [viewport, setViewport] = useState(900);

  useEffect(() => {
    const measure = () => setViewport(window.innerHeight);
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Pendant que la cave recouvre le hero : le texte s'efface, l'image recule légèrement.
  const copyOpacity = useTransform(scrollY, [0, viewport * 0.55], [1, 0]);
  const copyY = useTransform(scrollY, [0, viewport], [0, -90]);
  const mediaScale = useTransform(scrollY, [0, viewport], [1, 1.12]);

  // La vidéo (~10 Mo) n'est branchée qu'après le load, et jamais si le visiteur demande
  // moins de mouvement : l'image fixe suffit.
  const [source, setSource] = useState<string>();
  useEffect(() => {
    // Lue directement : la préférence doit être connue avant de brancher la vidéo.
    if (reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = () => setSource(VIDEO);
    if (document.readyState === "complete") {
      const frame = requestAnimationFrame(start);
      return () => cancelAnimationFrame(frame);
    }
    window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, [reducedMotion]);

  useEffect(() => {
    const element = video.current;
    if (!element || !source) return;
    element.muted = true;
    element.play()?.catch(() => undefined);
  }, [source]);

  // Recouverte par la suite de la page, la vidéo n'a plus à tourner.
  useMotionValueEvent(scrollY, "change", (value) => {
    const element = video.current;
    if (!element || !source) return;
    const covered = value > viewport * 1.05;
    if (covered && !element.paused) element.pause();
    else if (!covered && element.paused) element.play()?.catch(() => undefined);
  });

  const poster = getImageProps({ src: "/hero-poster.jpg", alt: "", width: 1920, height: 1080, quality: 70 }).props.src;
  const still = Boolean(reducedMotion);

  return (
    <section data-tone="hero" className="sticky top-0 z-0 h-svh overflow-hidden bg-night text-white">
      <motion.div className="absolute inset-0" style={still ? undefined : { scale: mediaScale }}>
        <video
          ref={video}
          src={source}
          muted
          loop
          playsInline
          preload="metadata"
          poster={poster}
          aria-hidden
          className="h-full w-full object-cover"
        />
      </motion.div>
      {/* Deux voiles : un en haut pour la navigation, un en bas pour le titre. */}
      <div aria-hidden className="absolute inset-x-0 top-0 h-44 bg-linear-to-b from-night/70 to-transparent" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[70%] bg-linear-to-t from-night/90 via-night/45 to-transparent" />

      <motion.div
        style={still ? undefined : { opacity: copyOpacity, y: copyY }}
        className={cn(shell, "relative flex h-full flex-col justify-end pb-8 sm:pb-10")}
      >
        <div className="grid items-end gap-8 lg:grid-cols-12 lg:gap-6">
          <h1 className="display text-[clamp(3.4rem,10.4vw,10.5rem)] leading-[0.88] lg:col-span-8">
            <MaskedLine delay={0.15}>Combien vaut</MaskedLine>{" "}
            <MaskedLine delay={0.27}>
              <em className="text-gold">votre cave ?</em>
            </MaskedLine>
          </h1>

          <motion.div
            data-reveal=""
            initial={{ opacity: 0, transform: "translateY(24px)" }}
            animate={{ opacity: 1, transform: "translateY(0px)" }}
            transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.75 }}
            className="lg:col-span-4 lg:pb-4"
          >
            <p className="max-w-[34ch] text-lg leading-snug text-white/85 text-pretty">
              Une estimation fondée sur des ventes réellement conclues. Pas sur des prix affichés.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Link href="/dashboard" className={btnLight}>
                Estimer ma cave <Arrow />
              </Link>
              <Link
                href="#recit"
                className="label border-b border-white/40 pb-1.5 text-white transition-colors duration-300 hover:border-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
              >
                Voir comment
              </Link>
            </div>
          </motion.div>
        </div>

        <motion.ul
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.9, ease: EASE_OUT, delay: 1.1 }}
          className="label mt-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t border-white/20 pt-5 text-white/70 sm:mt-12"
        >
          <li>Vins &amp; champagnes de prestige</li>
          <li className="hidden sm:block">Fourchette · confiance · liquidité</li>
          <li className="hidden md:block">Rapport pour succession &amp; assurance</li>
          <li className="flex items-center gap-3">
            Défiler
            <span aria-hidden className="relative h-px w-10 overflow-hidden bg-white/25">
              <span className="absolute inset-y-0 left-0 w-1/2 bg-white motion-safe:animate-[scroll-cue_2.2s_cubic-bezier(0.76,0,0.24,1)_infinite]" />
            </span>
          </li>
        </motion.ul>
      </motion.div>
    </section>
  );
}
