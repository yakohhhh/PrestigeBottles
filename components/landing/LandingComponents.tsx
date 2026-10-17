"use client";
import React, { useId, useState } from "react";
import { TrendingUp, Star, Mail } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence, useInView } from "framer-motion";
import NumberFlow from "@number-flow/react";
import { Pricing } from "@/components/blocks/pricing";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { IconBrandInstagram, IconBrandLinkedin } from "@tabler/icons-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import champagneImg from "@/public/image1.png";

/* ═══════════════════════════════════════════════════════════════
   MOTION : courbes et révélations partagées
   ═══════════════════════════════════════════════════════════════ */

// Mêmes courbes que --ease-out-strong / --ease-in-out-strong (globals.css).
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
const IN_VIEW = { once: true, margin: "0px 0px -80px 0px" } as const;

// Fondu + légère montée, une seule fois. `transform` complet (accéléré GPU) ;
// data-reveal permet à globals.css de couper le déplacement en prefers-reduced-motion.
export const reveal = (delay = 0, distance = 16) => ({
  "data-reveal": "",
  initial: { opacity: 0, transform: `translateY(${distance}px)` },
  whileInView: { opacity: 1, transform: "translateY(0px)" },
  viewport: IN_VIEW,
  transition: { duration: 0.8, ease: EASE_OUT, delay },
});

// Titre dévoilé de haut en bas (masque clip-path, sans mouvement de layout).
const headingReveal = {
  "data-reveal": "",
  initial: { clipPath: "inset(0 0 100% 0)" },
  whileInView: { clipPath: "inset(0 0 0% 0)" },
  viewport: IN_VIEW,
  transition: { duration: 1, ease: EASE_IN_OUT },
};

/* ═══════════════════════════════════════════════════════════════
   LANGAGE VISUEL « REGISTRE » : boutons, titres, ornements
   ═══════════════════════════════════════════════════════════════ */

const btnBase =
  "inline-flex items-center justify-center text-[0.7rem] font-medium uppercase tracking-[0.26em] " +
  "transition-[color,background-color,border-color,scale] duration-300 ease-out-strong active:scale-[0.98] " +
  "focus-visible:outline-2 focus-visible:outline-offset-4";
export const btnPrimary = cn(btnBase, "h-13 px-9 bg-ink text-paper hover:bg-wine focus-visible:outline-wine");
const btnLight = cn(btnBase, "h-13 px-9 bg-paper text-ink hover:bg-gold focus-visible:outline-gold");
// Lien souligné d'un filet : action secondaire sans « bouton fantôme » générique.
export const btnGhost = cn(btnBase, "h-auto pb-1.5 border-b border-ink/30 text-ink hover:border-ink focus-visible:outline-wine");
const btnGhostLight = cn(btnBase, "h-auto pb-1.5 border-b border-paper/30 text-paper hover:border-paper focus-visible:outline-gold");

const h2 = "font-display font-light text-4xl sm:text-5xl lg:text-6xl leading-[1.04] tracking-[-0.01em] text-balance";

// Surtitre en petites capitales précédé d'un filet or. Texte or seulement sur fond sombre (contraste).
export function Eyebrow({ children, dark = false, className }: { children: React.ReactNode; dark?: boolean; className?: string }) {
  return (
    <p className={cn("flex items-center gap-4 text-[0.68rem] font-medium uppercase tracking-[0.3em]", dark ? "text-gold" : "text-wine", className)}>
      <span aria-hidden className="h-px w-10 shrink-0 bg-gold" />
      {children}
    </p>
  );
}

// Sceau tournant façon cachet de cire : signature visuelle de la maison.
export function Seal({ className }: { className?: string }) {
  const id = useId();
  return (
    <div aria-hidden className={cn("pointer-events-none rounded-full grid place-items-center", className)}>
      <svg viewBox="0 0 120 120" className="col-start-1 row-start-1 size-full motion-safe:animate-[spin_40s_linear_infinite]">
        <defs>
          <path id={id} d="M60,60 m-47,0 a47,47 0 1,1 94,0 a47,47 0 1,1 -94,0" />
        </defs>
        <circle cx="60" cy="60" r="58" fill="none" stroke="currentColor" strokeWidth="0.5" />
        <circle cx="60" cy="60" r="38" fill="none" stroke="currentColor" strokeWidth="0.5" />
        <text fontSize="7.2" fill="currentColor" style={{ fontFamily: "var(--font-jost)", letterSpacing: "0.1em" }}>
          <textPath href={`#${id}`} textLength="292" lengthAdjust="spacing">
            PRESTIGE BOTTLES · VALORISATION CERTIFIÉE ·
          </textPath>
        </text>
      </svg>
      <span className="col-start-1 row-start-1 font-display italic text-3xl leading-none">PB</span>
    </div>
  );
}

const Diamond = () => <span aria-hidden className="size-1.5 shrink-0 rotate-45 bg-gold" />;

/* ═══════════════════════════════════════════════════════════════
   1. GRANDS CRUS MIS EN AVANT
   ═══════════════════════════════════════════════════════════════ */

// shortcut: sélection statique (l'API bottles exige une session), brancher un endpoint public si le catalogue doit vivre ici.
const featuredBottles = [
  { name: "Château Margaux", vintage: 2000, appellation: "Margaux", value: "1 450 €", trend: "+5,1 %", confidence: 93 },
  { name: "Château Lafite Rothschild", vintage: 2009, appellation: "Pauillac", value: "1 150 €", trend: "+3,4 %", confidence: 89 },
  { name: "Chambertin, Armand Rousseau", vintage: 2015, appellation: "Bourgogne Grand Cru", value: "2 400 €", trend: "+8,9 %", confidence: 84 },
  { name: "Dom Pérignon", vintage: 2008, appellation: "Champagne", value: "320 €", trend: "+4,8 %", confidence: 92 },
  { name: "Château d'Yquem", vintage: 2001, appellation: "Sauternes", value: "690 €", trend: "+2,1 %", confidence: 90 },
  { name: "Hermitage La Chapelle", vintage: 1990, appellation: "Vallée du Rhône", value: "780 €", trend: "+1,6 %", confidence: 81 },
];

export function FeaturedBottlesSection() {
  return (
    <section id="grands-crus" className="bg-paper py-28 md:py-40">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-10 mb-16 md:mb-20">
          <div className="max-w-2xl">
            <Eyebrow>Les plus recherchés</Eyebrow>
            <motion.h2 {...headingReveal} className={cn(h2, "mt-8 text-ink")}>
              Les grands crus qui font{" "}
              <span className="italic text-wine">la valeur d&apos;une cave</span>
            </motion.h2>
          </div>
          <Link href="/dashboard/marketplace" className={cn(btnGhost, "self-start md:self-auto")}>
            Voir le marketplace
          </Link>
        </div>

        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {featuredBottles.map((bottle, i) => (
            <motion.li key={bottle.name} {...reveal((i % 3) * 0.08)}>
              <div className="group h-full p-7 sm:p-8 bg-[#fbf8f2] border border-ink/10 hover:border-gold/60 hover:-translate-y-1 hover:shadow-[0_30px_60px_-30px_rgb(58_20_24/0.35)] transition-[translate,box-shadow,border-color] duration-300 ease-out-strong">
                <div className="flex items-start justify-between gap-4 mb-8">
                  <span className="text-[0.62rem] uppercase tracking-[0.24em] text-wine">
                    {bottle.appellation}
                  </span>
                  <span className="font-display italic font-light text-4xl text-wine leading-none tabular-nums">{bottle.vintage}</span>
                </div>
                <h3 className="font-display text-2xl leading-tight text-ink mb-8">{bottle.name}</h3>
                <div className="flex items-end justify-between border-t border-ink/12 pt-5">
                  <div>
                    <div className="text-[0.6rem] uppercase tracking-[0.22em] text-ink/50 mb-1">Valeur estimée</div>
                    <div className="font-display text-2xl tabular-nums text-ink">{bottle.value}</div>
                  </div>
                  <div className="flex items-center gap-1.5 whitespace-nowrap text-sm text-wine">
                    <TrendingUp className="size-4" strokeWidth={1.25} aria-hidden />
                    {bottle.trend}
                    <span className="sr-only">sur 12 mois</span>
                  </div>
                </div>
                <div className="mt-5">
                  <div className="flex justify-between text-[0.6rem] uppercase tracking-[0.22em] text-ink/50 mb-2">
                    <span>Score de confiance</span>
                    <span className="text-ink tabular-nums">{bottle.confidence}/100</span>
                  </div>
                  <div className="h-px bg-ink/15">
                    {/* La largeur porte la valeur ; scaleX ne fait que la remplir (coupé en reduced-motion via data-reveal). */}
                    <motion.div
                      data-reveal=""
                      className="h-px bg-gold origin-left"
                      style={{ width: `${bottle.confidence}%` }}
                      initial={{ transform: "scaleX(0)" }}
                      whileInView={{ transform: "scaleX(1)" }}
                      viewport={IN_VIEW}
                      transition={{ duration: 1.4, ease: EASE_OUT, delay: 0.3 + (i % 3) * 0.08 }}
                    />
                  </div>
                </div>
              </div>
            </motion.li>
          ))}
        </ul>
        <p className="text-xs font-light text-ink/55 mt-6">
          Valeurs indicatives par bouteille (75 cl), issues du marché secondaire. Évolution sur 12 mois.
        </p>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   2. CATÉGORIES EN VEDETTE : planches décalées, légendes sous l'image
   ═══════════════════════════════════════════════════════════════ */

const unsplash = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=75`;

// Les blurDataURL des images distantes sont des miniatures 8x8 générées une fois ; l'image locale a le sien via l'import statique.
const categories = [
  {
    name: "Bordeaux",
    desc: "Premiers grands crus classés et pomerols",
    src: unsplash("1474722883778-792e7990302f"),
    blur: "data:image/jpeg;base64,/9j/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAdEAACAQQDAAAAAAAAAAAAAAABAgADBBFBEhOR/8QAFQEBAQAAAAAAAAAAAAAAAAAAAQL/xAAWEQEBAQAAAAAAAAAAAAAAAAAAAjH/2gAMAwEAAhEDEQA/AJ26o9NuoRqTc1BYg5O/NRESZwv/2Q==",
  },
  {
    name: "Bourgogne",
    desc: "Grands crus de la Côte de Nuits et de Beaune",
    src: unsplash("1569919659476-f0852f6834b7"),
    blur: "data:image/jpeg;base64,/9j/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAH/xAAbEAACAgMBAAAAAAAAAAAAAAAAAgEDBBExFP/EABQBAQAAAAAAAAAAAAAAAAAAAAP/xAAVEQEBAAAAAAAAAAAAAAAAAAABAP/aAAwDAQACEQMRAD8At9DpkVJ5maJhttPOAABZQv/Z",
  },
  {
    name: "Champagne",
    desc: "Cuvées de prestige et millésimes rares",
    src: champagneImg,
    blur: undefined,
  },
  {
    name: "Vallée du Rhône",
    desc: "Hermitage, Côte-Rôtie, Châteauneuf-du-Pape",
    src: unsplash("1516594915697-87eb3b1c14ea"),
    blur: "data:image/jpeg;base64,/9j/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAL/xAAeEAACAQMFAAAAAAAAAAAAAAABAgADBBESITFBkf/EABUBAQEAAAAAAAAAAAAAAAAAAAEC/8QAFREBAQAAAAAAAAAAAAAAAAAAAAH/2gAMAwEAAhEDEQA/AJp2lhTqFtZdAxVj0Rhce78RERia/9k=",
  },
];

export function CategoriesSection() {
  return (
    <section id="categories" className="bg-paper-deep py-28 md:py-40">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="mb-16 md:mb-20">
          <Eyebrow>Catégories</Eyebrow>
          <motion.h2 {...headingReveal} className={cn(h2, "mt-8 text-ink")}>
            Explorez les grandes régions
          </motion.h2>
        </div>

        <ul className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 sm:gap-x-6 lg:gap-x-8">
          {categories.map((cat, i) => (
            <li key={cat.name} className={i % 2 ? "mt-16 lg:mt-28" : ""}>
              <Link
                href="/dashboard/marketplace"
                className="group block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine"
              >
                <motion.div
                  data-reveal=""
                  className="relative aspect-[3/4] overflow-hidden bg-ink"
                  initial={{ clipPath: "inset(100% 0 0 0)" }}
                  whileInView={{ clipPath: "inset(0% 0 0 0)" }}
                  viewport={IN_VIEW}
                  transition={{ duration: 1.1, ease: EASE_IN_OUT, delay: i * 0.1 }}
                >
                  {/* Wrapper animé par Motion ; le zoom au survol reste en CSS sur l'image, sans conflit de transform. */}
                  <motion.div
                    data-reveal=""
                    className="absolute inset-0"
                    initial={{ transform: "scale(1.2)" }}
                    whileInView={{ transform: "scale(1)" }}
                    viewport={IN_VIEW}
                    transition={{ duration: 1.6, ease: EASE_OUT, delay: i * 0.1 }}
                  >
                    <Image
                      src={cat.src}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 300px, 50vw"
                      placeholder="blur"
                      blurDataURL={cat.blur}
                      className="object-cover saturate-[0.85] transition-[scale,filter] duration-1000 ease-out-strong group-hover:scale-105 group-hover:saturate-100"
                    />
                  </motion.div>
                  <span className="absolute top-4 left-4 font-display italic text-paper/90 text-lg">{String(i + 1).padStart(2, "0")}</span>
                </motion.div>
                <div className="mt-6 flex items-center justify-between gap-4">
                  <h3 className="font-display text-2xl md:text-3xl font-light text-ink group-hover:text-wine transition-colors duration-300">
                    {cat.name}
                  </h3>
                  <span aria-hidden className="h-px w-6 bg-ink/40 origin-right transition-[scale] duration-500 ease-out-strong group-hover:scale-x-[2.2]" />
                </div>
                <p className="mt-2 text-sm font-light leading-relaxed text-ink/60">{cat.desc}</p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   3. POURQUOI NOUS CHOISIR : carte numérotée sur fond cave
   ═══════════════════════════════════════════════════════════════ */

const features = [
  {
    title: "Valorisation Marche Secondaire",
    description:
      "Estimation basee sur les donnees reelles : encheres, negociants, plateformes specialisees.",
  },
  {
    title: "Score de Confiance",
    description:
      "Score de fiabilite sur chaque estimation, base sur le volume de transactions observees.",
  },
  {
    title: "Rapport PDF Certifie",
    description:
      "Rapports acceptes par les notaires, assureurs et gestionnaires de patrimoine.",
  },
  {
    title: "Suivi Patrimonial",
    description:
      "Evolution de la valeur sur 6, 12 ou 24 mois. Repartition par region et millesime.",
  },
  {
    title: "Import Intelligent",
    description:
      "Upload CSV ou saisie manuelle. Detection automatique des appellations et millesimes.",
  },
  {
    title: "Donnees Securisees",
    description:
      "Vos donnees sont chiffrees et stockees en toute securite. Conformite RGPD.",
  },
  {
    title: "Indice de Liquidite",
    description:
      "Mesurez la vendabilite reelle de chaque reference sur le marche secondaire.",
  },
  {
    title: "Gestion de Cave",
    description:
      "Cataloguez votre collection, suivez les conditions de stockage et les maturites.",
  },
];

export function FeaturesSection() {
  return (
    <section id="pourquoi-nous" className="bg-ink text-paper py-28 md:py-40">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-12 gap-16">
        <div className="lg:col-span-4 lg:sticky lg:top-32 self-start">
          <Eyebrow dark>Pourquoi nous choisir</Eyebrow>
          <motion.h2 {...headingReveal} className={cn(h2, "mt-8 text-paper lg:text-5xl")}>
            Des outils de precision au service du patrimoine viticole
          </motion.h2>
          <p className="mt-8 max-w-sm text-paper/55 font-light leading-relaxed">
            Chaque fonctionnalite est concue pour repondre aux exigences des professionnels du patrimoine.
          </p>
        </div>
        <ol className="lg:col-span-8 grid sm:grid-cols-2 gap-x-12">
          {features.map((feature, i) => (
            <motion.li key={feature.title} {...reveal((i % 2) * 0.08)} className="group relative border-t border-paper/12 py-10">
              <span aria-hidden className="absolute left-0 -top-px h-px w-full origin-left scale-x-0 bg-gold transition-transform duration-700 ease-out-strong group-hover:scale-x-100" />
              <span className="font-display italic text-lg text-gold">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-4 font-display text-2xl md:text-[1.75rem] font-light leading-tight">{feature.title}</h3>
              <p className="mt-3 max-w-sm text-sm font-light leading-relaxed text-paper/55">{feature.description}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   5. REPORT EXAMPLE SECTION : le rapport mis en scène comme un certificat
   ═══════════════════════════════════════════════════════════════ */

const reportMeta = [
  { label: "Type", value: "Succession" },
  { label: "Date", value: "15 fev. 2025" },
  { label: "Destinataire", value: "Me. Laurent" },
  { label: "Confiance", value: "87/100", accent: true },
];

const reportProofs = [
  "Horodatage certifie",
  "Methodologie detaillee incluse",
  "Sources de donnees referenciees",
  "Score de confiance par reference",
];

export function ReportExampleSection() {
  return (
    <section className="bg-paper-deep py-28 md:py-40 overflow-clip">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-12 gap-20 lg:gap-12 items-center">
        <div className="lg:col-span-4">
          <Eyebrow>Exemple de rapport</Eyebrow>
          <motion.h2 {...headingReveal} className={cn(h2, "mt-8 text-ink")}>
            Un document structure, professionnel et opposable
          </motion.h2>
          <p className="mt-8 text-ink/65 font-light leading-relaxed max-w-md">
            Chaque rapport contient toutes les informations necessaires pour etre utilise dans un contexte legal, assurantiel ou patrimonial.
          </p>
          <div className="mt-12">
            <Link href="/dashboard/reports" className={btnPrimary}>
              Generer un rapport
            </Link>
            <p className="text-xs font-light text-ink/55 mt-4">Premier rapport gratuit - Sans engagement</p>
          </div>
        </div>

        <motion.div {...reveal(0.1, 32)} className="lg:col-span-8 relative">
          {/* Mock PDF report : papier ivoire, double filet or */}
          <article className="relative bg-[#fbf8f2] p-2 sm:p-3 shadow-[0_50px_90px_-40px_rgb(58_20_24/0.45)]">
            <div className="border border-gold/50 outline outline-1 -outline-offset-[7px] outline-gold/25 px-6 py-8 sm:px-12 sm:py-12">
              <header className="flex items-start justify-between gap-6 pb-7 border-b border-ink/12">
                <div className="flex items-center gap-4">
                  <Image src="/assets/logo.jpg" alt="Prestige Bottles" width={40} height={40} className="shrink-0" />
                  <div>
                    <div className="font-display text-lg uppercase tracking-[0.24em] text-ink">Prestige Bottles</div>
                    <div className="text-[0.6rem] uppercase tracking-[0.24em] text-ink/50 mt-1">Rapport de valorisation certifie</div>
                  </div>
                </div>
                <div className="text-right hidden sm:block">
                  <div className="text-[0.6rem] uppercase tracking-[0.24em] text-ink/50">Reference</div>
                  <div className="text-sm font-mono text-ink mt-1">PB-2025-00347</div>
                </div>
              </header>

              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-y-5 py-6 border-b border-ink/12">
                {reportMeta.map((m) => (
                  <div key={m.label}>
                    <dt className="text-[0.6rem] uppercase tracking-[0.24em] text-ink/50 mb-1.5">{m.label}</dt>
                    <dd className={cn("font-display text-lg", m.accent ? "text-wine" : "text-ink")}>{m.value}</dd>
                  </div>
                ))}
              </dl>

              {/* Valuation summary */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 py-8 border-b border-ink/12">
                <div>
                  <div className="text-[0.62rem] uppercase tracking-[0.26em] text-wine mb-3">Valorisation totale estimee</div>
                  <div className="font-display font-light text-5xl sm:text-6xl text-ink tabular-nums leading-none">48 750 EUR</div>
                  <div className="text-xs font-light text-ink/55 mt-3">326 bouteilles - 87 references - 12 regions</div>
                </div>
                <div className="flex gap-6 shrink-0">
                  <div>
                    <div className="font-display text-4xl font-light text-ink leading-none">87</div>
                    <div className="text-[0.6rem] uppercase tracking-[0.22em] text-ink/50 mt-2">Confiance</div>
                  </div>
                  <div className="w-px bg-ink/15" />
                  <div>
                    <div className="font-display text-4xl font-light text-wine leading-none">78</div>
                    <div className="text-[0.6rem] uppercase tracking-[0.22em] text-ink/50 mt-2">Liquidite</div>
                  </div>
                </div>
              </div>

              {/* Top bottles sample : lignes de carte des vins, points de conduite jusqu'au prix */}
              <div className="py-7">
                <div className="text-[0.62rem] uppercase tracking-[0.26em] text-ink/50 mb-4">
                  Extrait - Top 5 par valeur
                </div>
                <ol className="space-y-3.5">
                  {[
                    { name: "Petrus 2005", region: "Pomerol", qty: 2, value: "4 200 EUR", conf: 94, liq: 92 },
                    { name: "Romanee-Conti 2010", region: "Bourgogne", qty: 1, value: "3 800 EUR", conf: 91, liq: 88 },
                    { name: "Lafite Rothschild 2009", region: "Pauillac", qty: 3, value: "2 450 EUR", conf: 89, liq: 85 },
                    { name: "Dom Perignon 2008", region: "Champagne", qty: 6, value: "1 890 EUR", conf: 92, liq: 90 },
                    { name: "Opus One 2016", region: "Napa Valley", qty: 2, value: "1 620 EUR", conf: 86, liq: 72 },
                  ].map((bottle, i) => (
                    <li key={i} className="flex items-baseline gap-3 text-sm">
                      <span className="font-display italic text-ink/40 w-5 shrink-0">{i + 1}.</span>
                      <span className="min-w-0 font-display text-base sm:text-lg text-ink">{bottle.name}</span>
                      <span className="text-ink/50 text-xs hidden md:inline shrink-0">{bottle.region} - x{bottle.qty}</span>
                      <span aria-hidden className="flex-1 min-w-3 border-b border-dotted border-ink/25 translate-y-[-0.3em]" />
                      <span className="text-[0.62rem] text-ink/45 hidden sm:inline tabular-nums">C:{bottle.conf}</span>
                      <span className="text-[0.62rem] text-wine/80 hidden sm:inline tabular-nums">L:{bottle.liq}</span>
                      <span className="font-display text-base sm:text-lg text-ink tabular-nums whitespace-nowrap shrink-0">{bottle.value}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Report footer indicators */}
              <ul className="flex flex-wrap gap-x-7 gap-y-3 pt-6 border-t border-ink/12">
                {reportProofs.map((proof) => (
                  <li key={proof} className="flex items-center gap-2.5 text-[0.6rem] uppercase tracking-[0.2em] text-ink/60">
                    <Diamond />
                    {proof}
                  </li>
                ))}
              </ul>
            </div>
          </article>
          <Seal className="absolute -bottom-20 sm:-bottom-14 -right-2 sm:-right-10 size-24 sm:size-36 bg-paper-deep text-wine" />
        </motion.div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   4. HOW IT WORKS (3 steps - simplified)
   ═══════════════════════════════════════════════════════════════ */

const ROMAN = ["I", "II", "III"];

export function HowItWorks() {
  const steps = [
    {
      title: "Importez votre cave",
      desc: "Upload CSV ou saisie manuelle. Detection automatique des appellations, domaines et millesimes.",
    },
    {
      title: "Estimation automatique",
      desc: "Analyse du marche secondaire reel. Valorisation avec Score de Confiance et Score de Liquidite.",
    },
    {
      title: "Rapport certifie",
      desc: "Generez un rapport PDF horodate et certifie pour succession, assurance ou gestion patrimoniale.",
    },
  ];

  return (
    <section id="comment-ca-marche" className="bg-paper py-28 md:py-40">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid lg:grid-cols-12 gap-8 lg:items-end mb-20 md:mb-24">
          <div className="lg:col-span-7">
            <Eyebrow>En 3 etapes</Eyebrow>
            <motion.h2 {...headingReveal} className={cn(h2, "mt-8 text-ink")}>
              De l&apos;import au rapport certifie en quelques minutes
            </motion.h2>
          </div>
          <p className="lg:col-span-4 lg:col-start-9 text-ink/65 font-light leading-relaxed">
            Un processus simple, rapide et transparent.
          </p>
        </div>

        <ol className="grid md:grid-cols-3 gap-14 md:gap-0">
          {steps.map((step, i) => (
            <motion.li
              key={step.title}
              {...reveal(i * 0.12)}
              className="md:px-10 md:first:pl-0 md:last:pr-0 md:border-l md:first:border-l-0 border-ink/12"
            >
              {/* Chiffre romain en filet : décoratif, l'ordre est porté par <ol>. */}
              <span aria-hidden className="block font-display font-light text-[6.5rem] md:text-[8rem] leading-[0.8] text-transparent [-webkit-text-stroke:1px_var(--color-wine)]">
                {ROMAN[i]}
              </span>
              <h3 className="mt-10 font-display text-2xl md:text-3xl font-light text-ink">
                {step.title}
              </h3>
              <p className="mt-4 max-w-xs text-sm font-light leading-relaxed text-ink/65">{step.desc}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   6. TÉMOIGNAGES + CHIFFRES CLÉS : registre chiffré sur velours bordeaux
   ═══════════════════════════════════════════════════════════════ */

const stats = [
  { value: 12400, suffix: "+", label: "Bouteilles valorisees" },
  { value: 340, suffix: "+", label: "Caves analysees" },
  { value: 94, suffix: " %", label: "Taux de precision" },
  { value: 87, suffix: "/100", label: "Score de confiance moyen" },
];

// Les chiffres défilent depuis 0 à l'entrée dans l'écran ; NumberFlow respecte prefers-reduced-motion.
function StatsCounter() {
  const ref = React.useRef<HTMLDivElement>(null);
  const inView = useInView(ref, IN_VIEW);
  return (
    <div ref={ref} className="grid grid-cols-2 md:grid-cols-4 border-y border-paper/15">
      {stats.map((stat, i) => (
        <div
          key={stat.label}
          className={cn(
            "py-10 md:py-12 px-4 md:px-8",
            i % 2 === 1 && "border-l border-paper/15",
            i === 2 && "md:border-l",
            i >= 2 && "border-t md:border-t-0 border-paper/15"
          )}
        >
          <NumberFlow
            value={inView ? stat.value : 0}
            suffix={stat.suffix}
            locales="fr-FR"
            className="block font-display font-light text-4xl sm:text-5xl md:text-6xl text-paper tabular-nums"
          />
          <div className="mt-3 text-[0.62rem] uppercase tracking-[0.24em] text-gold">{stat.label}</div>
        </div>
      ))}
    </div>
  );
}

const testimonials = [
  {
    quote: "Pour une succession, j'avais besoin d'un document chiffré et sourcé. Le rapport a été accepté sans discussion par toutes les parties.",
    name: "Maître Hélène D.",
    role: "Notaire, Bordeaux",
  },
  {
    quote: "Le Score de Liquidité change ma façon de conseiller : je sais enfin quelles bouteilles mes clients peuvent céder rapidement.",
    name: "Julien M.",
    role: "Conseiller en gestion de patrimoine",
  },
  {
    quote: "J'ai découvert que ma cave valait presque le double de ce que je pensais. Et je sais maintenant quoi boire et quoi garder.",
    name: "Catherine L.",
    role: "Collectionneuse, 600 bouteilles",
  },
];

export function TestimonialsSection() {
  return (
    <section id="temoignages" className="bg-oxblood text-paper py-28 md:py-40">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <StatsCounter />

        <div className="mt-28 md:mt-36 mb-16 md:mb-20 max-w-3xl">
          <Eyebrow dark>Ils nous font confiance</Eyebrow>
          <motion.h2 {...headingReveal} className={cn(h2, "mt-8 text-paper")}>
            Notaires, conseillers et collectionneurs
          </motion.h2>
        </div>

        <ul className="grid lg:grid-cols-12 gap-x-16 gap-y-16">
          {testimonials.map((t, i) => (
            <motion.li
              key={t.name}
              {...reveal(i * 0.1)}
              className={i === 0 ? "lg:col-span-7 lg:row-span-2" : "lg:col-span-5"}
            >
              <figure className="h-full flex flex-col border-t border-paper/15 pt-8">
                <div className="flex gap-1 mb-8" aria-label="Note : 5 sur 5" role="img">
                  {Array.from({ length: 5 }, (_, k) => (
                    <Star key={k} className="size-3 fill-gold text-gold" strokeWidth={0} aria-hidden />
                  ))}
                </div>
                <blockquote
                  className={cn(
                    "font-display font-light italic leading-snug text-paper/90 text-pretty",
                    i > 0 && "flex-1",
                    i === 0 ? "text-3xl md:text-[2.6rem] md:leading-[1.2]" : "text-xl md:text-2xl"
                  )}
                >
                  &ldquo;{t.quote}&rdquo;
                </blockquote>
                <figcaption className="flex items-center gap-4 mt-10">
                  <Avatar className="size-11 rounded-none">
                    <AvatarFallback className="rounded-none bg-transparent border border-gold/50 text-gold font-display text-base">
                      {t.name.replace("Maître ", "").split(" ").map((w) => w[0]).join("")}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="font-display text-lg text-paper">{t.name}</div>
                    <div className="text-[0.62rem] uppercase tracking-[0.22em] text-paper/60 mt-0.5">{t.role}</div>
                  </div>
                </figcaption>
              </figure>
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   7. PRICING
   ═══════════════════════════════════════════════════════════════ */

export function PricingSection() {
  const plans = [
    {
      name: "DÉCOUVERTE",
      price: "0",
      yearlyPrice: "0",
      monthlyPeriod: "gratuit",
      yearlyPeriod: "gratuit",
      monthlySubtitle: "sans CB",
      yearlySubtitle: "sans CB",
      features: [
        "Jusqu'à 15 bouteilles scannées",
        "1 cave maximum",
        "Valorisation simple (fourchette)",
        "Résumé écran",
      ],
      description:
        "Idéal pour voir si votre cave a de la valeur, sans sortir la CB.",
      buttonText: "Commencer gratuitement",
      href: "/dashboard",
      isPopular: false,
    },
    {
      name: "PATRIMOINE",
      price: "6.90",
      yearlyPrice: "59",
      monthlyPeriod: "mois",
      yearlyPeriod: "an",
      monthlySubtitle: "sans engagement",
      yearlySubtitle: "soit ~4,90 € / mois (2 mois offerts)",
      features: [
        "Bouteilles illimitées dans 1 cave",
        "Scan mobile + OCR spécialisé",
        "Valorisation multi-sources",
        "Score de confiance",
        "1 rapport PDF succession/assurance",
        "Recommandations Vendre/Garder/Boire",
        "1 mise à jour complète / an",
      ],
      description: "L'essentiel pour inventorier, valoriser et assurer une cave héritée.",
      buttonText: "Sécuriser mon patrimoine",
      href: "/dashboard",
      isPopular: true,
    },
    {
      name: "EXPERT",
      price: "14.90",
      yearlyPrice: "149",
      monthlyPeriod: "mois",
      yearlyPeriod: "an",
      monthlySubtitle: "sans engagement",
      yearlySubtitle: "soit ~12,40 € / mois (2 mois offerts)",
      features: [
        "Tout du plan Patrimoine",
        "Multi-caves (résidence, pro...)",
        "Historique de valeur (graphes)",
        "Indicateurs : ROI, volatilité, liquidité",
        "Alertes (fenêtre de vente, décotes)",
        "Export Excel/CSV détaillé",
      ],
      description:
        "Pour les collectionneurs et investisseurs data-driven (option Audit Cave à 99€).",
      buttonText: "Passer expert",
      href: "/dashboard",
      isPopular: false,
    },
    {
      name: "B2B ÉTUDE",
      price: "149",
      yearlyPrice: "1490",
      monthlyPeriod: "mois/étude",
      yearlyPeriod: "an/étude",
      monthlySubtitle: "sans engagement",
      yearlySubtitle: "soit ~124 € / mois (2 mois offerts)",
      features: [
        "Accès web pro multi-dossiers",
        "Rapports PDF \"Pro\" (en-tête, méthodo)",
        "Usage illimité (dossiers standards)",
        "API ou export avancé (à venir)",
        "Support prioritaire (SLA / dédié)",
      ],
      description:
        "Pour les notaires, avocats et assureurs : des rapports opposables et certifiés.",
      buttonText: "Contacter l'équipe",
      href: "/contact",
      isPopular: false,
    },
  ];

  return (
    <section id="tarifs" className="bg-paper py-28 md:py-40">
      <Pricing
        plans={plans}
        title="Une tarification adaptée à votre profil"
        description={
          "De l'héritier curieux à l'étude notariale, nous avons le plan qu'il vous faut.\nDes tarifs transparents, cohérents avec le marché de la data vin."
        }
      />

      <div className="max-w-7xl mx-auto mt-20 px-5 sm:px-8">
        <div className="border border-ink/15 outline outline-1 -outline-offset-[7px] outline-ink/8 p-8 sm:p-12 grid md:grid-cols-12 gap-10 items-center">
          <div className="md:col-span-8">
            <h3 className="font-display text-3xl font-light text-ink">Services à la carte (&quot;One-shot&quot;)</h3>
            <p className="text-ink/60 font-light text-sm mt-3 mb-6">
              Pour des besoins ponctuels, sans engagement d&apos;abonnement.
            </p>
            <ul className="space-y-3">
              <li className="flex items-start gap-3 text-sm font-light">
                <span className="mt-2"><Diamond /></span>
                <span className="text-ink/80"><strong className="font-medium text-ink">Rapport PDF certifié unique :</strong> 79 € TTC (particulier, jusqu&apos;à 200 bouteilles).</span>
              </li>
              <li className="flex items-start gap-3 text-sm font-light">
                <span className="mt-2"><Diamond /></span>
                <span className="text-ink/80"><strong className="font-medium text-ink">Pack &quot;Mise en vente&quot; :</strong> Commission 5 à 10% sur les ventes (à venir).</span>
              </li>
            </ul>
          </div>
          <div className="md:col-span-4 md:justify-self-end">
            <Link href="/contact" className={btnGhost}>
              En savoir plus
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   8. FAQ SECTION
   ═══════════════════════════════════════════════════════════════ */

function FAQItem({ question, answer }: { question: string; answer: string }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border-t border-ink/15">
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="group w-full flex items-center justify-between gap-8 py-7 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine"
      >
        <span className="font-display text-xl md:text-2xl font-light leading-snug text-ink group-hover:text-wine transition-colors duration-300">
          {question}
        </span>
        {/* Plus qui se referme en moins : deux filets, rotation seule. */}
        <span aria-hidden className="relative size-4 shrink-0">
          <span className="absolute top-1/2 left-0 h-px w-4 bg-ink" />
          <span className={cn("absolute top-1/2 left-0 h-px w-4 bg-ink transition-transform duration-300 ease-out-strong", !isOpen && "rotate-90")} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <p className="pb-8 pr-12 max-w-2xl text-[0.95rem] font-light leading-relaxed text-ink/65">{answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function FAQSection() {
  const faqs = [
    {
      question: "Sur quelles donnees reposent vos estimations ?",
      answer:
        "Nos estimations sont basees exclusivement sur les transactions reelles du marche secondaire : resultats d'encheres publiques (Christie's, Sotheby's, iDealwine, etc.), ventes de negociants specialises et transactions sur plateformes referencees. Nous n'utilisons pas de prix catalogue ni d'estimations subjectives.",
    },
    {
      question: "Qu'est-ce que le Score de Confiance ?",
      answer:
        "Le Score de Confiance (sur 100) mesure la fiabilite de l'estimation pour chaque bouteille. Il prend en compte le nombre de transactions observees, la recence des donnees et la dispersion des prix. Un score eleve signifie que l'estimation repose sur un volume significatif de donnees recentes et coherentes.",
    },
    {
      question: "Qu'est-ce que le Score de Liquidite ?",
      answer:
        "Le Score de Liquidite est un indicateur exclusif qui mesure la capacite a revendre un vin ou un champagne dans un delai raisonnable. Il tient compte de la profondeur du marche, de la frequence des transactions et de la demande observee. C'est un critere essentiel pour la gestion patrimoniale, car la valeur d'un actif depend aussi de sa liquidite.",
    },
    {
      question: "Vos rapports sont-ils acceptes par les notaires et assureurs ?",
      answer:
        "Oui. Nos rapports PDF sont structures, horodates et incluent la methodologie detaillee, les sources de donnees et les scores de confiance par reference. Ils sont concus pour repondre aux exigences des notaires dans le cadre de successions ou donations, et des assureurs pour la couverture de cave.",
    },
    {
      question: "Quels formats d'import sont supportes ?",
      answer:
        "Vous pouvez importer votre cave via un fichier CSV ou par saisie manuelle. Notre algorithme detecte automatiquement les appellations, domaines et millesimes. Nous travaillons egalement sur l'import par photo d'etiquette (OCR) pour une future version.",
    },
    {
      question: "Mes donnees sont-elles securisees ?",
      answer:
        "Absolument. Vos donnees sont chiffrees en transit et au repos, hebergees en Europe et traitees conformement au RGPD. Nous ne partageons jamais vos donnees avec des tiers sans votre consentement explicite.",
    },
    {
      question: "Puis-je utiliser la plateforme pour une succession en cours ?",
      answer:
        "Oui, c'est l'un de nos cas d'usage principaux. Vous pouvez importer la cave, obtenir une valorisation instantanee et generer un rapport certifie adressable directement au notaire en charge de la succession.",
    },
    {
      question: "Proposez-vous une API pour les professionnels ?",
      answer:
        "Oui, le plan Professionnel inclut un acces API REST permettant d'integrer nos valorisations et scores dans vos propres outils de gestion patrimoniale. La documentation technique est disponible sur demande.",
    },
  ];

  return (
    <section id="faq" className="bg-paper-deep py-28 md:py-40">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-12 gap-16">
        <div className="lg:col-span-4 lg:sticky lg:top-32 self-start">
          <Eyebrow>FAQ</Eyebrow>
          <motion.h2 {...headingReveal} className={cn(h2, "mt-8 text-ink")}>
            Questions frequentes
          </motion.h2>
          <p className="mt-8 max-w-sm text-ink/65 font-light leading-relaxed">
            Tout ce que vous devez savoir sur la plateforme et notre methodologie.
          </p>
        </div>

        <div className="lg:col-span-7 lg:col-start-6 border-b border-ink/15">
          {faqs.map((faq, i) => (
            <motion.div key={faq.question} {...reveal(i * 0.04, 8)}>
              <FAQItem question={faq.question} answer={faq.answer} />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   9. CTA FINAL
   ═══════════════════════════════════════════════════════════════ */

export function CTASection() {
  return (
    <section className="relative bg-ink text-paper overflow-hidden">
      <div className="absolute inset-y-0 right-0 w-full lg:w-1/2">
        <Image
          src={champagneImg}
          alt=""
          fill
          sizes="(min-width: 1024px) 50vw, 100vw"
          placeholder="blur"
          className="object-cover opacity-35 lg:opacity-100"
        />
        <div className="absolute inset-0 bg-linear-to-r from-ink via-ink/60 to-ink/10" />
      </div>

      <div className="relative max-w-7xl mx-auto px-5 sm:px-8 py-32 md:py-44">
        <motion.div {...reveal(0, 20)} className="max-w-2xl">
          <Eyebrow dark>Gratuit pour commencer, sans engagement</Eyebrow>

          <motion.h2 {...headingReveal} className="mt-8 font-display font-light text-5xl sm:text-6xl lg:text-7xl leading-[1] tracking-[-0.015em]">
            Transformez votre cave
            <br />
            en actif <span className="italic text-gold">patrimonial mesurable</span>
          </motion.h2>
          <p className="mt-8 max-w-lg text-paper/60 font-light leading-relaxed">
            Rejoignez les professionnels et collectionneurs qui valorisent deja leur cave avec des donnees reelles. Importez votre collection et obtenez une estimation certifiee en quelques minutes.
          </p>
          <div className="mt-12 flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-10">
            <Link href="/dashboard" className={btnLight}>
              Valoriser ma cave
            </Link>
            <Link href="#tarifs" className={btnGhostLight}>
              Voir les tarifs
            </Link>
          </div>

          <ul className="mt-14 flex flex-wrap gap-x-8 gap-y-3 text-[0.62rem] uppercase tracking-[0.22em] text-paper/55">
            {["Gratuit pour commencer", "Estimation en 2 minutes", "Donnees securisees RGPD"].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <Diamond />
                {item}
              </li>
            ))}
          </ul>
        </motion.div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   10. FOOTER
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
    <form onSubmit={handleSubmit} className="flex items-end gap-4 w-full">
      <div className="relative flex-1">
        <Mail className="absolute left-0 top-1/2 -translate-y-1/2 size-4 text-paper/50" strokeWidth={1.25} aria-hidden />
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          aria-label="Adresse email"
          placeholder="votre@email.com"
          className="w-full bg-transparent border-0 border-b border-paper/25 rounded-none pl-7 pr-2 py-3 text-sm font-light text-paper placeholder:text-paper/40 focus:outline-none focus:border-gold transition-colors"
        />
      </div>
      <button
        type="submit"
        className={cn(btnBase, "h-11 px-6 shrink-0 border border-gold/60 text-gold hover:bg-gold hover:text-ink focus-visible:outline-gold")}
      >
        S&apos;inscrire
      </button>
    </form>
  );
}

const footerLinks = {
  produit: [
    { label: "Valorisation", href: "/dashboard/valorisation" },
    { label: "Score de Liquidité", href: "/dashboard/liquidite" },
    { label: "Rapports certifiés", href: "/dashboard/reports" },
    { label: "Marketplace", href: "/dashboard/marketplace" },
  ],
  ressources: [
    { label: "Comment ça marche", href: "#comment-ca-marche" },
    { label: "Tarifs", href: "#tarifs" },
    { label: "FAQ", href: "#faq" },
  ],
  compte: [
    { label: "Créer un compte", href: "/register" },
    { label: "Se connecter", href: "/login" },
  ],
  legal: [
    { label: "Mentions légales", href: "/mentions-legales" },
    { label: "Confidentialité", href: "/confidentialite" },
    { label: "CGV", href: "/cgv" },
  ],
};

// shortcut: URLs de comptes supposées, à confirmer quand les comptes officiels existent.
const socialLinks = [
  { label: "Instagram", href: "https://www.instagram.com/prestigebottles", icon: IconBrandInstagram },
  { label: "LinkedIn", href: "https://www.linkedin.com/company/prestigebottles", icon: IconBrandLinkedin },
];

export function Footer() {
  return (
    <footer className="bg-ink text-paper border-t border-paper/10">
      {/* Top section with newsletter */}
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-20 grid md:grid-cols-12 gap-10 md:items-end border-b border-paper/10">
        <div className="md:col-span-6">
          <h3 className="font-display text-3xl md:text-4xl font-light text-paper text-balance">
            Analyses de marche et alertes de prix
          </h3>
          <p className="mt-4 text-sm font-light text-paper/55 max-w-md">
            Recevez nos rapports mensuels sur les tendances du marche secondaire viticole.
          </p>
        </div>
        <div className="md:col-span-5 md:col-start-8">
          <NewsletterForm />
        </div>
      </div>

      {/* Main footer content */}
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-16 grid grid-cols-2 md:grid-cols-12 gap-10">
        {/* Brand column */}
        <div className="col-span-2 md:col-span-4">
          <div className="flex items-center gap-3 mb-5">
            <span className="font-display text-lg uppercase tracking-[0.24em] text-paper">Prestige Bottles</span>
          </div>
          <p className="text-sm font-light text-paper/55 leading-relaxed mb-6 max-w-xs">
            Plateforme de valorisation patrimoniale de caves a vin. Estimation certifiee basee sur le marche secondaire reel.
          </p>
          <div className="flex items-center gap-3">
            {socialLinks.map(({ label, href, icon: Icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                className="size-10 border border-paper/15 hover:border-gold flex items-center justify-center text-paper/60 hover:text-gold transition-colors duration-300"
              >
                <Icon className="size-4" stroke={1.25} aria-hidden />
              </a>
            ))}
          </div>
        </div>

        {/* Links columns */}
        {Object.entries(footerLinks).map(([category, links]) => (
          <nav key={category} aria-label={category} className="md:col-span-2">
            <h4 className="text-[0.62rem] font-medium uppercase tracking-[0.26em] text-gold mb-5">
              {category.charAt(0).toUpperCase() + category.slice(1)}
            </h4>
            <ul className="space-y-3">
              {links.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sm font-light text-paper/60 hover:text-paper transition-colors duration-200"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      {/* Signature : logotype pleine largeur, gravé dans le fond */}
      <div aria-hidden className="overflow-hidden select-none">
        <div className="font-display font-light uppercase whitespace-nowrap text-center text-paper/[0.06] text-[10.2vw] leading-[0.78] tracking-[0.02em] translate-y-[8%]">
          Prestige Bottles
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-paper/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <p className="text-xs font-light text-paper/55">
            &copy; {new Date().getFullYear()} Prestige Bottles. Tous droits reserves.
          </p>
          <AlcoholLegalNotice className="border-0 pt-0 text-paper/60" />
        </div>
      </div>
    </footer>
  );
}
