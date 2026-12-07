"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Mail } from "lucide-react";
import { AnimatePresence, motion, useMotionValue, useScroll, useTransform, type MotionValue } from "framer-motion";
import { IconBrandInstagram, IconBrandLinkedin } from "@tabler/icons-react";
import { toast } from "sonner";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { BottleStage } from "@/components/landing/scene/bottle-stage";
import { cn } from "@/lib/utils";
import { useStill } from "@/components/landing/use-still";
import { isFeatureEnabled } from "@/lib/features";
import { LEGAL_PAGES } from "@/lib/legal";

/* ═══════════════════════════════════════════════════════════════
   Vocabulaire commun (DIRECTION.md)
   ═══════════════════════════════════════════════════════════════ */

// Mêmes courbes que --ease-out-strong / --ease-in-out-strong (globals.css).
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
const IN_VIEW = { once: true, margin: "0px 0px -80px 0px" } as const;

export const shell = "mx-auto w-full max-w-[1440px] px-[clamp(20px,4vw,56px)]";

// Fondu + légère montée, une seule fois. data-reveal : globals.css coupe le déplacement
// quand le visiteur demande moins de mouvement.
export const reveal = (delay = 0, distance = 20) => ({
  "data-reveal": "",
  initial: { opacity: 0, transform: `translateY(${distance}px)` },
  whileInView: { opacity: 1, transform: "translateY(0px)" },
  viewport: IN_VIEW,
  transition: { duration: 0.9, ease: EASE_OUT, delay },
});

const btnBase =
  "group/btn inline-flex h-12 items-center justify-center gap-3 rounded-md px-6 text-sm font-medium " +
  "transition-[color,background-color,border-color,scale] duration-300 ease-out-strong active:scale-[0.98] " +
  "focus-visible:outline-2 focus-visible:outline-offset-4";
export const btnPrimary = cn(btnBase, "bg-ink text-paper-hi hover:bg-wine focus-visible:outline-wine");
export const btnWine = cn(btnBase, "bg-wine text-paper-hi hover:bg-wine-hover focus-visible:outline-wine");
export const btnLight = cn(btnBase, "bg-paper text-ink hover:bg-gold focus-visible:outline-gold");
export const btnLine = cn(btnBase, "border border-ink/25 text-ink hover:border-ink focus-visible:outline-wine");

export function Arrow() {
  return (
    <ArrowRight
      aria-hidden
      className="size-4 transition-transform duration-300 ease-out-strong group-hover/btn:translate-x-1"
      strokeWidth={1.5}
    />
  );
}

/** Étiquette de chapitre : « 01 — Le problème ». */
function Eyebrow({ index, children, dark = false }: { index?: string; children: React.ReactNode; dark?: boolean }) {
  return (
    <p className={cn("label flex items-center gap-3", dark ? "text-gold" : "text-wine")}>
      {index && (
        <>
          <span>{index}</span>
          <span aria-hidden className="h-px w-8 bg-current opacity-50" />
        </>
      )}
      {children}
    </p>
  );
}

const h2 = "display text-[clamp(2.5rem,5.6vw,5.25rem)] text-balance";

/* ═══════════════════════════════════════════════════════════════
   2. LE RÉCIT ÉPINGLÉ : problème → solution → preuve, autour de la bouteille
   ═══════════════════════════════════════════════════════════════ */

const chapters = [
  {
    index: "01",
    label: "Le problème",
    title: "Une cave.",
    turn: "Aucun prix.",
    lines: ["Pas de facture, pas de cote.", "Un prix différent sur chaque site.", "Une expertise à organiser pour chaque dossier."],
    at: [0, 0.27, 0.33], opacity: [1, 1, 0], shift: [0, 0, -48],
  },
  {
    index: "02",
    label: "La solution",
    title: "Une photo.",
    turn: "Une fourchette.",
    lines: ["Scannez l'étiquette.", "Le vin est reconnu.", "Sa valeur s'affiche, avec deux scores."],
    at: [0.33, 0.38, 0.63, 0.68], opacity: [0, 1, 1, 0], shift: [48, 0, 0, -48],
  },
  {
    index: "03",
    label: "La preuve",
    title: "Chaque prix",
    turn: "a sa source.",
    lines: ["Trois ventes conclues comparables, au minimum.", "Les prix affichés ne comptent pas.", "Sinon : « données insuffisantes »."],
    at: [0.69, 0.74, 1], opacity: [0, 1, 1], shift: [48, 0, 0],
  },
] as const;

type Chapter = (typeof chapters)[number];

function ChapterCopy({ chapter }: { chapter: Chapter }) {
  return (
    <>
      <Eyebrow index={chapter.index} dark>
        {chapter.label}
      </Eyebrow>
      <h2 className={cn(h2, "mt-6 text-paper")}>
        {chapter.title}
        <br />
        <em className="text-gold">{chapter.turn}</em>
      </h2>
      <ul className="mt-8 max-w-md border-t border-paper/15 lg:mt-12">
        {chapter.lines.map((line) => (
          <li key={line} className="border-b border-paper/15 py-3 text-[0.95rem] text-paper/75 lg:py-4 lg:text-base">
            {line}
          </li>
        ))}
      </ul>
    </>
  );
}

function PinnedChapter({ chapter, progress }: { chapter: Chapter; progress: MotionValue<number> }) {
  // Bornes dans [0, 1] et croissantes : l'animation pilotée par le défilement l'exige.
  const opacity = useTransform(progress, [...chapter.at], [...chapter.opacity]);
  const y = useTransform(progress, [...chapter.at], [...chapter.shift]);
  return (
    <motion.div style={{ opacity, y }} className="col-start-1 row-start-1">
      <ChapterCopy chapter={chapter} />
    </motion.div>
  );
}

// Valeurs de démonstration, cohérentes entre elles et signalées comme telles à l'écran.
const comparables = [
  { source: "Enchères", date: "03.2026", price: "480 €" },
  { source: "Bourse", date: "01.2026", price: "455 €" },
  { source: "Plateforme", date: "11.2025", price: "505 €" },
];

/** Deux états au même endroit : l'inconnu (« — ») s'efface quand la valeur est lue. */
function Swap({ known, unknown, children }: { known: MotionValue<number>; unknown: string; children: React.ReactNode }) {
  const hidden = useTransform(known, [0, 1], [1, 0]);
  return (
    <span className="inline-grid">
      <motion.span aria-hidden style={{ opacity: hidden }} className="col-start-1 row-start-1 text-paper/40">
        {unknown}
      </motion.span>
      <motion.span style={{ opacity: known }} className="col-start-1 row-start-1">
        {children}
      </motion.span>
    </span>
  );
}

function Score({ label, value, known }: { label: string; value: number; known: MotionValue<number> }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <dt className="label text-paper/55">{label}</dt>
        <dd className="font-mono text-xs tabular-nums text-paper">
          <Swap known={known} unknown="—">
            {value}
          </Swap>
          <span className="text-paper/45">/100</span>
        </dd>
      </div>
      <div className="mt-2 h-px bg-paper/15">
        <motion.div className="h-px origin-left bg-gold" style={{ width: `${value}%`, scaleX: known }} />
      </div>
    </div>
  );
}

/**
 * Relevé à côté de la bouteille. Avant la lecture il est vide (« — ») : c'est le problème.
 * Sans `progress` (mouvement réduit), tout est affiché d'emblée.
 */
function Readout({ progress }: { progress?: MotionValue<number> }) {
  const still = useMotionValue(1);
  const source = progress ?? still;
  const at = (from: number, to: number) => (progress ? [from, to] : [0, 1]);
  const on = progress ? [0, 1] : [1, 1];
  const estimate = useTransform(source, at(0.5, 0.58), on);
  const scores = useTransform(source, at(0.54, 0.64), on);
  const sales = useTransform(source, at(0.76, 0.84), on);
  const salesY = useTransform(source, at(0.76, 0.84), progress ? [24, 0] : [0, 0]);
  const pending = useTransform(estimate, [0, 1], [1, 0]);

  return (
    <div className="flex flex-col gap-5 lg:gap-8">
      <div>
        <p className="label grid text-gold">
          <motion.span aria-hidden style={{ opacity: pending }} className="col-start-1 row-start-1 text-paper/45">
            Non estimée
          </motion.span>
          <motion.span style={{ opacity: estimate }} className="col-start-1 row-start-1">
            Exemple illustratif
          </motion.span>
        </p>
        <dl className="mt-4 space-y-4 lg:mt-5 lg:space-y-5">
          <div>
            <dt className="label text-paper/55">Fourchette estimée</dt>
            <dd className="figure mt-2 whitespace-nowrap text-[clamp(1.6rem,3.1vw,3rem)] text-paper">
              <Swap known={estimate} unknown="— – —">
                410 – 520
              </Swap>{" "}
              <span className="text-[0.5em] text-gold">€</span>
            </dd>
          </div>
          <Score label="Confiance" value={86} known={scores} />
          <Score label="Liquidité" value={72} known={scores} />
        </dl>
      </div>

      <motion.div style={{ opacity: sales, y: salesY }}>
        <p className="label text-paper/55">Ventes conclues</p>
        <ul className="mt-3 border-t border-paper/15">
          {comparables.map((sale) => (
            <li key={sale.source} className="flex items-baseline justify-between gap-2 border-b border-paper/15 py-2 font-mono text-[0.68rem] tabular-nums lg:py-2.5 lg:text-xs">
              <span className="text-paper/80">{sale.source}</span>
              <span className="hidden text-paper/45 sm:inline">{sale.date}</span>
              <span className="text-paper">{sale.price}</span>
            </li>
          ))}
        </ul>
      </motion.div>
    </div>
  );
}

export function StorySection() {
  const section = useRef<HTMLElement>(null);
  const reducedMotion = useStill();
  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });
  const rail = useTransform(scrollYProgress, [0, 1], [0, 1]);

  // Mouvement réduit : pas d'épinglage. La bouteille, puis les trois chapitres à la suite.
  if (reducedMotion) {
    return (
      <section ref={section} id="recit" data-tone="dark" className="relative z-10 bg-night py-24 text-paper">
        <div className={cn(shell, "grid gap-16 lg:grid-cols-12")}>
          <div className="grid grid-cols-[1.1fr_1fr] items-center gap-6 lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:sticky lg:top-24 lg:h-[76svh] lg:self-start">
            <BottleStage progress={scrollYProgress} className="h-[52svh] lg:h-full" />
            <Readout />
          </div>
          <div className="space-y-20 lg:col-span-5 lg:row-start-1">
            {chapters.map((chapter) => (
              <div key={chapter.index}>
                <ChapterCopy chapter={chapter} />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={section}
      id="recit"
      data-tone="dark"
      className="relative z-10 h-[330svh] bg-night text-paper shadow-[0_-40px_80px_-20px_rgb(0_0_0/0.6)]"
    >
      <div className="sticky top-0 h-svh overflow-hidden">
        <div className={cn(shell, "flex h-full flex-col gap-6 pb-8 pt-24 lg:grid lg:grid-cols-12 lg:items-center lg:gap-x-6 lg:pb-12 lg:pt-28")}>
          {/* La bouteille et ses relevés : en haut sur téléphone, à droite sur grand écran. */}
          <div className="grid h-[44svh] shrink-0 grid-cols-[1.15fr_1fr] items-center gap-4 lg:order-2 lg:col-span-7 lg:col-start-6 lg:h-full lg:grid-cols-[4fr_3fr] lg:gap-8">
            <BottleStage progress={scrollYProgress} className="h-full" />
            <Readout progress={scrollYProgress} />
          </div>

          <div className="grid lg:order-1 lg:col-span-5">
            {chapters.map((chapter) => (
              <PinnedChapter key={chapter.index} chapter={chapter} progress={scrollYProgress} />
            ))}
          </div>
        </div>

        {/* Fil du récit : un filet or qui se remplit, et l'indication de ce que fait le pointeur. */}
        <div className={cn(shell, "pointer-events-none absolute inset-x-0 bottom-0 hidden pb-6 lg:block")}>
          <div className="flex items-center gap-6">
            <span className="label text-paper/45">Pointeur — éclaire la bouteille</span>
            <span className="relative h-px flex-1 bg-paper/12">
              <motion.span className="absolute inset-0 origin-left bg-gold" style={{ scaleX: rail }} />
            </span>
            <span className="label text-paper/45">Défiler</span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   3. LA MÉTHODE : trois gestes, trois dessins
   ═══════════════════════════════════════════════════════════════ */

const draw = (delay: number) => ({
  initial: { pathLength: 0 },
  whileInView: { pathLength: 1 },
  viewport: IN_VIEW,
  transition: { duration: 1.4, ease: EASE_OUT, delay },
});

function ScanGlyph() {
  return (
    <svg viewBox="0 0 200 140" fill="none" className="h-full w-full" aria-hidden>
      <motion.rect {...draw(0)} x="62" y="8" width="76" height="124" rx="10" className="stroke-ink" strokeWidth="1.2" />
      <motion.rect {...draw(0.2)} x="78" y="46" width="44" height="50" className="stroke-ink/40" strokeWidth="1" />
      <motion.path {...draw(0.4)} d="M72 40v-8h8M128 40v-8h-8M72 102v8h8M128 102v8h-8" className="stroke-wine" strokeWidth="1.6" />
      <motion.path {...draw(0.7)} d="M70 71h60" className="stroke-wine" strokeWidth="1.6" />
    </svg>
  );
}

function RangeGlyph() {
  return (
    <svg viewBox="0 0 200 140" fill="none" className="h-full w-full" aria-hidden>
      <motion.path {...draw(0)} d="M14 70h172" className="stroke-ink/30" strokeWidth="1" />
      <motion.path {...draw(0.3)} d="M58 70h84" className="stroke-wine" strokeWidth="3" />
      <motion.path {...draw(0.5)} d="M58 56v28M142 56v28" className="stroke-ink" strokeWidth="1.2" />
      <motion.circle {...draw(0.7)} cx="104" cy="70" r="6" className="fill-paper stroke-wine" strokeWidth="1.6" />
      <text x="58" y="106" textAnchor="middle" className="fill-slate font-mono text-[9px] uppercase tracking-[0.12em]">
        Basse
      </text>
      <text x="142" y="106" textAnchor="middle" className="fill-slate font-mono text-[9px] uppercase tracking-[0.12em]">
        Haute
      </text>
    </svg>
  );
}

function ReportGlyph() {
  return (
    <svg viewBox="0 0 200 140" fill="none" className="h-full w-full" aria-hidden>
      <motion.path {...draw(0)} d="M60 10h62l22 22v98H60z" className="stroke-ink" strokeWidth="1.2" />
      <motion.path {...draw(0.2)} d="M122 10v22h22" className="stroke-ink" strokeWidth="1.2" />
      <motion.path {...draw(0.4)} d="M74 52h56M74 66h56M74 80h34" className="stroke-ink/40" strokeWidth="1" />
      <motion.circle {...draw(0.6)} cx="118" cy="106" r="12" className="stroke-wine" strokeWidth="1.6" />
      <motion.path {...draw(0.9)} d="M112 106l4 4 8-9" className="stroke-wine" strokeWidth="1.6" />
    </svg>
  );
}

const steps = [
  { verb: "Scannez", line: "Photo de l'étiquette, fichier CSV ou saisie.", glyph: <ScanGlyph /> },
  { verb: "Estimez", line: "Fourchette, confiance et liquidité, bouteille par bouteille.", glyph: <RangeGlyph /> },
  { verb: "Transmettez", line: "Un rapport PDF horodaté, pour le notaire ou l'assureur.", glyph: <ReportGlyph /> },
];

export function MethodSection() {
  return (
    <section id="methode" data-tone="light" className="relative z-10 bg-paper py-[clamp(88px,13vh,152px)] text-ink">
      <div className={shell}>
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Eyebrow>La méthode</Eyebrow>
            <motion.h2 {...reveal(0, 28)} className={cn(h2, "mt-6")}>
              Trois gestes.
              <br />
              <em className="text-wine">Pas un de plus.</em>
            </motion.h2>
          </div>
          <motion.div {...reveal(0.1)} className="lg:col-span-4 lg:justify-self-end">
            <Link href="/dashboard" className={btnPrimary}>
              Estimer ma cave <Arrow />
            </Link>
          </motion.div>
        </div>

        <ol className="mt-16 grid border-t border-ink/15 md:grid-cols-3 lg:mt-24">
          {steps.map((step, i) => (
            <motion.li
              key={step.verb}
              {...reveal(i * 0.12)}
              className="border-b border-ink/15 py-10 md:border-b-0 md:border-l md:px-8 md:first:border-l-0 md:first:pl-0 md:last:pr-0 lg:px-12"
            >
              <div className="flex items-baseline justify-between">
                <span className="label text-wine">0{i + 1}</span>
                <span className="label text-slate">{["Étiquette", "Marché", "Document"][i]}</span>
              </div>
              <div className="mx-auto my-8 h-36 w-full max-w-[260px] lg:my-12 lg:h-44">{step.glyph}</div>
              <h3 className="display text-[clamp(1.9rem,2.8vw,2.75rem)]">{step.verb}</h3>
              <p className="mt-3 max-w-[28ch] text-[0.95rem] leading-relaxed text-slate">{step.line}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   4. LE RAPPORT : la pièce se redresse au défilement
   ═══════════════════════════════════════════════════════════════ */

const reportProofs = ["Horodaté", "Méthode incluse", "Sources citées", "Un score par référence"];

// Données fictives, annoncées comme telles par la légende du document.
const reportRows = [
  { name: "Petrus 2005", detail: "Pomerol · ×2", value: "4 200 €", confidence: 94, liquidity: 92 },
  { name: "Romanée-Conti 2010", detail: "Bourgogne · ×1", value: "3 800 €", confidence: 91, liquidity: 88 },
  { name: "Lafite Rothschild 2009", detail: "Pauillac · ×3", value: "2 450 €", confidence: 89, liquidity: 85 },
  { name: "Dom Pérignon 2008", detail: "Champagne · ×6", value: "1 890 €", confidence: 92, liquidity: 90 },
];

export function ReportSection() {
  const section = useRef<HTMLElement>(null);
  const reducedMotion = useStill();
  const { scrollYProgress } = useScroll({ target: section, offset: ["start end", "center center"] });
  const rotateX = useTransform(scrollYProgress, [0.25, 1], [22, 0]);
  const scale = useTransform(scrollYProgress, [0.25, 1], [0.9, 1]);
  const y = useTransform(scrollYProgress, [0.25, 1], [70, 0]);
  const sheet = reducedMotion ? undefined : { rotateX, scale, y };

  return (
    <section
      ref={section}
      id="rapport"
      data-tone="light"
      className="relative z-10 overflow-clip bg-paper-deep py-[clamp(88px,13vh,152px)] text-ink"
    >
      <div className={cn(shell, "grid gap-14 lg:grid-cols-12 lg:items-center lg:gap-6")}>
        <div className="lg:col-span-4">
          <Eyebrow>Le rapport</Eyebrow>
          <motion.h2 {...reveal(0, 28)} className={cn(h2, "mt-6")}>
            Un document,
            <br />
            <em className="text-wine">pas une opinion.</em>
          </motion.h2>
          <ul className="mt-10 grid grid-cols-2 gap-x-6 border-t border-ink/15">
            {reportProofs.map((proof) => (
              <li key={proof} className="label border-b border-ink/15 py-3.5 text-ink/75">
                {proof}
              </li>
            ))}
          </ul>
          <motion.div {...reveal(0.1)} className="mt-10">
            <Link href="/dashboard/reports" className={btnPrimary}>
              Générer un rapport <Arrow />
            </Link>
          </motion.div>
        </div>

        <div className="lg:col-span-7 lg:col-start-6 [perspective:1600px]">
          <p id="report-example-caption" className="label mb-4 text-wine">
            Exemple fictif — données illustratives
          </p>
          <motion.article
            aria-describedby="report-example-caption"
            style={{ ...sheet, transformOrigin: "50% 100%" }}
            className="bg-paper-hi p-2 shadow-[0_60px_100px_-50px_rgb(43_14_19/0.55)] sm:p-3"
          >
            <div className="border border-gold/60 px-5 py-6 sm:px-10 sm:py-9">
              <header className="flex items-start justify-between gap-6 border-b border-ink/12 pb-6">
                <div className="flex items-center gap-4">
                  <Image src="/assets/logo.jpg" alt="" width={36} height={36} className="shrink-0" />
                  <div>
                    <p className="font-display text-lg leading-none">Prestige Bottles</p>
                    <p className="label mt-2 text-slate">Rapport de valorisation</p>
                  </div>
                </div>
                <div className="hidden text-right sm:block">
                  <p className="label text-slate">Référence</p>
                  <p className="mt-2 font-mono text-xs">PB-2025-00347</p>
                </div>
              </header>

              <div className="flex flex-col justify-between gap-6 border-b border-ink/12 py-7 sm:flex-row sm:items-end">
                <div>
                  <p className="label text-wine">Valorisation totale estimée</p>
                  <p className="figure mt-3 text-[clamp(2.75rem,6vw,4.75rem)]">
                    48 750 <span className="text-[0.45em] text-wine">€</span>
                  </p>
                  <p className="label mt-3 text-slate">326 bouteilles · 87 références · 12 régions</p>
                </div>
                <dl className="flex shrink-0 gap-8">
                  <div>
                    <dd className="figure text-4xl">87</dd>
                    <dt className="label mt-2 text-slate">Confiance</dt>
                  </div>
                  <div>
                    <dd className="figure text-4xl text-wine">78</dd>
                    <dt className="label mt-2 text-slate">Liquidité</dt>
                  </div>
                </dl>
              </div>

              <ol className="pt-2">
                {reportRows.map((row, i) => (
                  <li key={row.name} className="flex items-baseline gap-3 border-b border-ink/10 py-3 last:border-b-0">
                    <span className="label w-5 shrink-0 text-slate">0{i + 1}</span>
                    <span className="min-w-0 truncate font-display text-base sm:text-lg">{row.name}</span>
                    <span className="label hidden shrink-0 text-slate md:inline">{row.detail}</span>
                    <span aria-hidden className="min-w-3 flex-1" />
                    <span className="hidden font-mono text-[0.68rem] tabular-nums text-slate sm:inline">
                      C {row.confidence} · L {row.liquidity}
                    </span>
                    <span className="shrink-0 font-display text-base tabular-nums sm:text-lg">{row.value}</span>
                  </li>
                ))}
              </ol>
            </div>
          </motion.article>
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   5. TARIFS : quatre offres, une bascule
   ═══════════════════════════════════════════════════════════════ */

// Source : docs/offres.md.
const plans = [
  {
    name: "Découverte",
    monthly: "0",
    yearly: "0",
    unit: { monthly: "sans carte", yearly: "sans carte" },
    audience: "Voir si la cave a de la valeur.",
    features: ["15 bouteilles", "1 cave", "Fourchette de prix"],
    cta: "Commencer",
    href: "/dashboard",
  },
  {
    name: "Patrimoine",
    monthly: "6,90",
    yearly: "59",
    unit: { monthly: "/ mois", yearly: "/ an" },
    audience: "Inventorier et assurer une cave héritée.",
    features: ["Bouteilles illimitées", "Scan de l'étiquette", "Score de confiance", "1 rapport PDF"],
    cta: "Choisir Patrimoine",
    href: "/dashboard",
    featured: true,
  },
  {
    name: "Expert",
    monthly: "14,90",
    yearly: "149",
    unit: { monthly: "/ mois", yearly: "/ an" },
    audience: "Suivre une collection dans le temps.",
    features: ["Plusieurs caves", "Historique de valeur", "Alertes de vente", "Export Excel / CSV"],
    cta: "Choisir Expert",
    href: "/dashboard",
  },
  {
    name: "Étude",
    monthly: "149",
    yearly: "1 490",
    unit: { monthly: "/ mois", yearly: "/ an" },
    audience: "Notaires, avocats, assureurs.",
    features: ["Multi-dossiers", "Rapports à en-tête", "Usage illimité", "Support prioritaire"],
    cta: "Ouvrir un compte",
    href: "/register",
  },
];

export function PricingSection() {
  const [yearly, setYearly] = useState(true);

  return (
    <section id="tarifs" data-tone="light" className="relative z-10 bg-paper py-[clamp(88px,13vh,152px)] text-ink">
      <div className={shell}>
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Eyebrow>Tarifs</Eyebrow>
            <motion.h2 {...reveal(0, 28)} className={cn(h2, "mt-6")}>
              Gratuit pour voir.
              <br />
              <em className="text-wine">59 € pour prouver.</em>
            </motion.h2>
          </div>

          <div role="group" aria-label="Période de facturation" className="flex self-start rounded-md border border-ink/20 p-1 lg:self-auto">
            {[
              { label: "Mensuel", value: false },
              { label: "Annuel", value: true },
            ].map((option) => (
              <button
                key={option.label}
                type="button"
                aria-pressed={yearly === option.value}
                onClick={() => setYearly(option.value)}
                className={cn(
                  "label h-9 rounded-[4px] px-4 transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine",
                  yearly === option.value ? "bg-ink text-paper-hi" : "text-slate hover:text-ink",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <ul className="mt-14 grid border-t border-ink/15 sm:grid-cols-2 lg:mt-20 lg:grid-cols-4">
          {plans.map((plan, i) => (
            <motion.li
              key={plan.name}
              {...reveal(i * 0.08)}
              className={cn(
                "flex flex-col border-b border-ink/15 px-0 py-9 sm:px-7 lg:border-b-0 lg:border-l lg:py-10 lg:first:border-l-0",
                plan.featured && "bg-ink px-7 text-paper-hi lg:-my-4 lg:py-14",
              )}
            >
              <div className="flex items-center justify-between">
                <h3 className={cn("label", plan.featured ? "text-gold" : "text-wine")}>{plan.name}</h3>
                {plan.featured && <span className="label text-paper/60">Recommandé</span>}
              </div>
              <p className="mt-7 flex items-baseline gap-2">
                <span className="figure text-[clamp(2.75rem,4vw,3.75rem)]">
                  {yearly ? plan.yearly : plan.monthly}
                  <span className={cn("text-[0.45em]", plan.featured ? "text-gold" : "text-wine")}> €</span>
                </span>
                <span className={cn("label", plan.featured ? "text-paper/60" : "text-slate")}>
                  {yearly ? plan.unit.yearly : plan.unit.monthly}
                </span>
              </p>
              <p className={cn("mt-4 text-[0.95rem]", plan.featured ? "text-paper/75" : "text-slate")}>{plan.audience}</p>
              <ul className={cn("mt-7 flex-1 border-t", plan.featured ? "border-paper/15" : "border-ink/12")}>
                {plan.features.map((feature) => (
                  <li
                    key={feature}
                    className={cn("border-b py-2.5 text-sm", plan.featured ? "border-paper/15" : "border-ink/12")}
                  >
                    {feature}
                  </li>
                ))}
              </ul>
              <Link href={plan.href} className={cn(plan.featured ? btnLight : btnLine, "mt-8 w-full")}>
                {plan.cta} <Arrow />
              </Link>
            </motion.li>
          ))}
        </ul>

        <p className="label mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 text-slate">
          <span className="text-wine">À l&apos;unité</span>
          Un rapport certifié seul : 79 € TTC, jusqu&apos;à 200 bouteilles.
        </p>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   6. FAQ
   ═══════════════════════════════════════════════════════════════ */

const faqs = [
  {
    question: "D'où viennent les prix ?",
    answer:
      "De ventes réellement conclues : enchères, bourses, plateformes, via des sources sous licence ou des API officielles. Les prix affichés par les marchands sont montrés à part et ne comptent jamais comme des ventes.",
  },
  {
    question: "Et si mon vin est rare ?",
    answer:
      "Sans trois ventes comparables, la fiche indique « données insuffisantes ». Mieux vaut pas de chiffre qu'un chiffre fragile.",
  },
  {
    question: "Que mesurent les deux scores ?",
    answer:
      "La confiance : le nombre, la fraîcheur et la dispersion des ventes observées. La liquidité : la facilité à revendre la bouteille dans un délai raisonnable. Les deux sont notés sur 100.",
  },
  {
    question: "Le rapport sert-il pour une succession ou une assurance ?",
    answer:
      "Il est fait pour : horodaté, avec la méthode, les sources et un score par référence. Il documente le dossier de votre notaire ou de votre assureur.",
  },
  {
    question: "Comment ajouter mes bouteilles ?",
    answer:
      "Par une photo de l'étiquette, un fichier CSV ou une saisie manuelle. L'appellation, le domaine et le millésime sont reconnus automatiquement.",
  },
  {
    question: "Mes données sont-elles protégées ?",
    answer:
      "Elles sont chiffrées, hébergées en Europe et traitées selon le RGPD. Elles ne sont jamais partagées sans votre accord.",
  },
];

function FAQItem({ question, answer }: { question: string; answer: string }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border-b border-ink/15">
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="group flex w-full items-center justify-between gap-8 py-6 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine"
      >
        <span className="font-display text-xl leading-snug tracking-[-0.01em] transition-colors duration-300 group-hover:text-wine md:text-2xl">
          {question}
        </span>
        {/* Plus qui se referme en moins : deux filets, rotation seule. */}
        <span aria-hidden className="relative size-4 shrink-0">
          <span className="absolute left-0 top-1/2 h-px w-4 bg-ink" />
          <span
            className={cn(
              "absolute left-0 top-1/2 h-px w-4 bg-ink transition-transform duration-300 ease-out-strong",
              !isOpen && "rotate-90",
            )}
          />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <p className="max-w-2xl pb-7 pr-10 leading-relaxed text-slate">{answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function FAQSection() {
  return (
    <section id="faq" data-tone="light" className="relative z-10 bg-paper-deep py-[clamp(88px,13vh,152px)] text-ink">
      <div className={cn(shell, "grid gap-12 lg:grid-cols-12")}>
        <div className="self-start lg:sticky lg:top-32 lg:col-span-4">
          <Eyebrow>FAQ</Eyebrow>
          <motion.h2 {...reveal(0, 28)} className={cn(h2, "mt-6")}>
            Six questions,
            <br />
            <em className="text-wine">franchement.</em>
          </motion.h2>
        </div>
        <div className="border-t border-ink/15 lg:col-span-7 lg:col-start-6">
          {faqs.map((faq) => (
            <FAQItem key={faq.question} question={faq.question} answer={faq.answer} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   7. CLÔTURE
   ═══════════════════════════════════════════════════════════════ */

export function CTASection() {
  return (
    <section data-tone="dark" className="relative z-10 bg-oxblood py-[clamp(110px,18vh,200px)] text-paper">
      <div className={cn(shell, "grid gap-12 lg:grid-cols-12 lg:items-end")}>
        <motion.h2 {...reveal(0, 28)} className="display text-[clamp(3rem,8.4vw,8.5rem)] lg:col-span-8">
          Votre cave a un prix.
          <br />
          <em className="text-gold">Voyons lequel.</em>
        </motion.h2>
        <motion.div {...reveal(0.12)} className="lg:col-span-4 lg:justify-self-end">
          <Link href="/dashboard" className={btnLight}>
            Estimer ma cave <Arrow />
          </Link>
          <p className="label mt-5 text-paper/60">15 bouteilles offertes · sans carte bancaire</p>
        </motion.div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   PIED DE PAGE
   ═══════════════════════════════════════════════════════════════ */

// shortcut: pas encore de fournisseur (Brevo/Mailchimp) ; tant qu'aucune adresse
// n'est enregistrée, le message ne doit pas annoncer une inscription.
export function NewsletterForm() {
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    toast.info("La newsletter arrive bientôt", {
      description: "Les inscriptions ne sont pas encore ouvertes : votre adresse n'a pas été enregistrée.",
    });
    e.currentTarget.reset();
  };

  return (
    <form onSubmit={handleSubmit} className="flex w-full items-end gap-4">
      <div className="relative flex-1">
        <Mail className="absolute left-0 top-1/2 size-4 -translate-y-1/2 text-paper/50" strokeWidth={1.25} aria-hidden />
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          aria-label="Adresse email"
          placeholder="votre@email.com"
          className="w-full rounded-none border-0 border-b border-paper/25 bg-transparent py-3 pl-7 pr-2 text-sm text-paper transition-colors placeholder:text-paper/40 focus:border-gold focus:outline-none"
        />
      </div>
      <button
        type="submit"
        className="label h-11 shrink-0 rounded-md border border-gold/60 px-5 text-gold transition-colors duration-300 hover:bg-gold hover:text-night focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
      >
        S&apos;inscrire
      </button>
    </form>
  );
}

const footerLinks = {
  produit: [
    { label: "Valorisation", href: "/dashboard/valorisation" },
    { label: "Score de liquidité", href: "/dashboard/liquidite" },
    { label: "Rapports", href: "/dashboard/reports" },
    // Module gelé (#210).
    ...(isFeatureEnabled("marketplace") ? [{ label: "Marketplace", href: "/dashboard/marketplace" }] : []),
  ],
  ressources: [
    { label: "La méthode", href: "/#methode" },
    { label: "Tarifs", href: "/#tarifs" },
    { label: "FAQ", href: "/#faq" },
  ],
  compte: [
    { label: "Créer un compte", href: "/register" },
    { label: "Se connecter", href: "/login" },
  ],
  // La landing est en français (#205) : intitulés français des pages légales (#37).
  légal: LEGAL_PAGES.map(({ href, title }) => ({ label: title.fr, href })),
};

// shortcut: URLs de comptes supposées, à confirmer quand les comptes officiels existent.
const socialLinks = [
  { label: "Instagram", href: "https://www.instagram.com/prestigebottles", icon: IconBrandInstagram },
  { label: "LinkedIn", href: "https://www.linkedin.com/company/prestigebottles", icon: IconBrandLinkedin },
];

export function Footer() {
  const footer = useRef<HTMLElement>(null);
  const reducedMotion = useStill();
  const { scrollYProgress } = useScroll({ target: footer, offset: ["start end", "end end"] });
  const wordY = useTransform(scrollYProgress, [0.3, 1], ["62%", "0%"]);

  return (
    <footer ref={footer} data-tone="dark" className="relative z-10 bg-night text-paper">
      <div className={cn(shell, "grid gap-10 border-b border-paper/10 py-16 md:grid-cols-12 md:items-end")}>
        <div className="md:col-span-6">
          <h3 className="display text-3xl md:text-4xl">Le marché, une fois par mois.</h3>
          <p className="label mt-4 text-paper/55">Tendances des ventes conclues · alertes de prix</p>
        </div>
        <div className="md:col-span-5 md:col-start-8">
          <NewsletterForm />
        </div>
      </div>

      <div className={cn(shell, "grid grid-cols-2 gap-10 py-14 md:grid-cols-12")}>
        <div className="col-span-2 md:col-span-4">
          <p className="font-display text-xl">Prestige Bottles</p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-paper/55">
            La valeur d&apos;une cave, prouvée par des ventes conclues.
          </p>
          <div className="mt-6 flex items-center gap-3">
            {socialLinks.map(({ label, href, icon: Icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                className="flex size-10 items-center justify-center rounded-md border border-paper/15 text-paper/60 transition-colors duration-300 hover:border-gold hover:text-gold"
              >
                <Icon className="size-4" stroke={1.25} aria-hidden />
              </a>
            ))}
          </div>
        </div>

        {Object.entries(footerLinks).map(([category, links]) => (
          <nav key={category} aria-label={category} className="md:col-span-2">
            <h4 className="label mb-5 text-gold">{category}</h4>
            <ul className="space-y-3">
              {links.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="group/link inline-flex items-center gap-1.5 text-sm text-paper/60 transition-colors duration-200 hover:text-paper"
                  >
                    {link.label}
                    <ArrowUpRight
                      aria-hidden
                      className="size-3 opacity-0 transition-opacity duration-200 group-hover/link:opacity-100"
                      strokeWidth={1.5}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      {/* Le nom, ajusté à la largeur par le SVG (aucune mesure en script), monte avec la fin du défilement. */}
      <div aria-hidden className={cn(shell, "select-none overflow-hidden")}>
        <motion.svg
          viewBox="0 0 1000 158"
          className="block w-full text-paper/90"
          style={reducedMotion ? undefined : { y: wordY }}
        >
          <text
            x="0"
            y="128"
            textLength="1000"
            lengthAdjust="spacingAndGlyphs"
            fill="currentColor"
            fontSize="150"
            style={{ fontFamily: "var(--font-fraunces)", fontVariationSettings: '"opsz" 144, "SOFT" 50', letterSpacing: "-0.03em" }}
          >
            Prestige Bottles
          </text>
        </motion.svg>
      </div>

      <div className="relative border-t border-paper/10 bg-night">
        <div className={cn(shell, "flex flex-col items-center justify-between gap-3 py-6 text-center sm:flex-row sm:text-left")}>
          <p className="label text-paper/55">&copy; {new Date().getFullYear()} Prestige Bottles</p>
          <AlcoholLegalNotice className="border-0 pt-0 text-paper/60" />
        </div>
      </div>
    </footer>
  );
}
