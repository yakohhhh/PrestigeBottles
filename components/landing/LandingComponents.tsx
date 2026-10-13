"use client";
import React, { useState } from "react";
import {
  Check,
  Shield,
  FileText,
  TrendingUp,
  BarChart3,
  ArrowRight,
  Wine,
  Lock,
  Zap,
  Sparkles,
  Mail,
  ChevronDown,
  Database,
  BadgeCheck,
  Droplets,
  BookOpen,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence, useInView } from "framer-motion";
import NumberFlow from "@number-flow/react";
import { Pricing } from "@/components/blocks/pricing";
import { FeaturesSectionWithHoverEffects } from "@/components/blocks/feature-section-with-hover-effects";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { IconBrandInstagram, IconBrandLinkedin } from "@tabler/icons-react";
import { toast } from "sonner";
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
  transition: { duration: 0.6, ease: EASE_OUT, delay },
});

// Titre dévoilé de haut en bas (masque clip-path, sans mouvement de layout).
const headingReveal = {
  "data-reveal": "",
  initial: { clipPath: "inset(0 0 100% 0)" },
  whileInView: { clipPath: "inset(0 0 0% 0)" },
  viewport: IN_VIEW,
  transition: { duration: 0.8, ease: EASE_IN_OUT },
};

// Retour tactile des CTA : enfoncement court au clic, transitions nommées (pas de transition-all).
export const pressable =
  "active:scale-[0.97] transition-[color,background-color,border-color,box-shadow,scale] duration-150 ease-out-strong";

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
    <section id="grands-crus" className="py-20 md:py-28 bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12">
          <div className="max-w-xl">
            <p className="text-xs uppercase tracking-[0.25em] text-wine font-medium mb-4">
              Les plus recherchés
            </p>
            <motion.h2 {...headingReveal} className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal tracking-tight leading-tight">
              Les grands crus qui font{" "}
              <span className="font-serif italic text-wine">la valeur d&apos;une cave</span>
            </motion.h2>
          </div>
          <Button asChild variant="outline" className={`border-surface-border text-charcoal hover:bg-surface-bg h-11 px-6 self-start md:self-auto ${pressable}`}>
            <Link href="/dashboard/marketplace">
              Voir le marketplace
              <ArrowRight className="ml-2 w-4 h-4" />
            </Link>
          </Button>
        </div>

        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {featuredBottles.map((bottle, i) => (
            <motion.li key={bottle.name} {...reveal((i % 3) * 0.08)}>
              <div className="group h-full p-6 sm:p-7 rounded-xl bg-surface-bg border border-surface-border hover:border-gold/40 hover:-translate-y-1 hover:shadow-lg transition-[translate,box-shadow,border-color] duration-200 ease-out-strong">
                <div className="flex items-start justify-between gap-4 mb-6">
                  <span className="text-[11px] uppercase tracking-[0.2em] text-gold font-medium">
                    {bottle.appellation}
                  </span>
                  <span className="font-serif italic text-3xl text-wine leading-none">{bottle.vintage}</span>
                </div>
                <h3 className="text-lg font-semibold text-charcoal mb-6">{bottle.name}</h3>
                <div className="flex items-end justify-between border-t border-surface-border pt-4">
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-slate mb-1">Valeur estimée</div>
                    <div className="text-xl font-semibold text-charcoal">{bottle.value}</div>
                  </div>
                  <div className="flex items-center gap-1 text-sm font-medium text-wine">
                    <TrendingUp className="w-4 h-4" aria-hidden />
                    {bottle.trend}
                    <span className="sr-only">sur 12 mois</span>
                  </div>
                </div>
                <div className="mt-4">
                  <div className="flex justify-between text-[10px] uppercase tracking-widest text-slate mb-1.5">
                    <span>Score de confiance</span>
                    <span className="text-charcoal font-semibold">{bottle.confidence}/100</span>
                  </div>
                  <div className="h-1 rounded-full bg-surface-border overflow-hidden">
                    {/* La largeur porte la valeur ; scaleX ne fait que la remplir (coupé en reduced-motion via data-reveal). */}
                    <motion.div
                      data-reveal=""
                      className="h-full bg-gold rounded-full origin-left"
                      style={{ width: `${bottle.confidence}%` }}
                      initial={{ transform: "scaleX(0)" }}
                      whileInView={{ transform: "scaleX(1)" }}
                      viewport={IN_VIEW}
                      transition={{ duration: 1.1, ease: EASE_OUT, delay: 0.3 + (i % 3) * 0.08 }}
                    />
                  </div>
                </div>
              </div>
            </motion.li>
          ))}
        </ul>
        <p className="text-xs text-slate mt-6">
          Valeurs indicatives par bouteille (75 cl), issues du marché secondaire. Évolution sur 12 mois.
        </p>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   2. CATÉGORIES EN VEDETTE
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
    <section id="categories" className="py-20 md:py-28 bg-surface-bg">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <p className="text-xs uppercase tracking-[0.25em] text-gold font-medium mb-4">
            Catégories
          </p>
          <motion.h2 {...headingReveal} className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal tracking-tight">
            Explorez les grandes régions
          </motion.h2>
        </div>

        <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {categories.map((cat, i) => (
            <motion.li
              key={cat.name}
              data-reveal=""
              initial={{ clipPath: "inset(100% 0 0 0 round 12px)" }}
              whileInView={{ clipPath: "inset(0% 0 0 0 round 12px)" }}
              viewport={IN_VIEW}
              transition={{ duration: 0.9, ease: EASE_IN_OUT, delay: i * 0.1 }}
            >
              <Link
                href="/dashboard/marketplace"
                className="group relative block aspect-[3/4] overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2"
              >
                {/* Wrapper animé par Motion ; le zoom au survol reste en CSS sur l'image, sans conflit de transform. */}
                <motion.div
                  data-reveal=""
                  className="absolute inset-0"
                  initial={{ transform: "scale(1.15)" }}
                  whileInView={{ transform: "scale(1)" }}
                  viewport={IN_VIEW}
                  transition={{ duration: 1.4, ease: EASE_OUT, delay: i * 0.1 }}
                >
                  <Image
                    src={cat.src}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 270px, 50vw"
                    placeholder="blur"
                    blurDataURL={cat.blur}
                    className="object-cover transition-transform duration-700 ease-out-strong group-hover:scale-105"
                  />
                </motion.div>
                <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                  <h3 className="text-base sm:text-xl font-semibold text-white flex items-center gap-2">
                    {cat.name}
                    <ArrowRight className="w-4 h-4 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-[opacity,translate] duration-200 ease-out-strong" aria-hidden />
                  </h3>
                  <p className="text-xs sm:text-sm text-white/80 mt-1">{cat.desc}</p>
                </div>
              </Link>
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   3. POURQUOI NOUS CHOISIR (Hover Cards)
   ═══════════════════════════════════════════════════════════════ */

const features = [
  {
    title: "Valorisation Marche Secondaire",
    description:
      "Estimation basee sur les donnees reelles : encheres, negociants, plateformes specialisees.",
    icon: <BarChart3 className="w-5 h-5" />,
  },
  {
    title: "Score de Confiance",
    description:
      "Score de fiabilite sur chaque estimation, base sur le volume de transactions observees.",
    icon: <Shield className="w-5 h-5" />,
  },
  {
    title: "Rapport PDF Certifie",
    description:
      "Rapports acceptes par les notaires, assureurs et gestionnaires de patrimoine.",
    icon: <FileText className="w-5 h-5" />,
  },
  {
    title: "Suivi Patrimonial",
    description:
      "Evolution de la valeur sur 6, 12 ou 24 mois. Repartition par region et millesime.",
    icon: <TrendingUp className="w-5 h-5" />,
  },
  {
    title: "Import Intelligent",
    description:
      "Upload CSV ou saisie manuelle. Detection automatique des appellations et millesimes.",
    icon: <Zap className="w-5 h-5" />,
  },
  {
    title: "Donnees Securisees",
    description:
      "Vos donnees sont chiffrees et stockees en toute securite. Conformite RGPD.",
    icon: <Lock className="w-5 h-5" />,
  },
  {
    title: "Indice de Liquidite",
    description:
      "Mesurez la vendabilite reelle de chaque reference sur le marche secondaire.",
    icon: <Droplets className="w-5 h-5" />,
  },
  {
    title: "Gestion de Cave",
    description:
      "Cataloguez votre collection, suivez les conditions de stockage et les maturites.",
    icon: <Wine className="w-5 h-5" />,
  },
];

export function FeaturesSection() {
  return (
    <section id="pourquoi-nous" className="py-16 md:py-24 bg-charcoal">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <p className="text-xs uppercase tracking-[0.25em] text-gold font-medium mb-4">
            Pourquoi nous choisir
          </p>
          <motion.h2 {...headingReveal} className="text-2xl sm:text-3xl md:text-4xl font-semibold text-white mb-4 tracking-tight">
            Des outils de precision au service du patrimoine viticole
          </motion.h2>
          <p className="text-white/50 text-sm sm:text-base leading-relaxed">
            Chaque fonctionnalite est concue pour repondre aux exigences des professionnels du patrimoine.
          </p>
        </div>
        <FeaturesSectionWithHoverEffects features={features} />
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   5. REPORT EXAMPLE SECTION
   ═══════════════════════════════════════════════════════════════ */

export function ReportExampleSection() {
  return (
    <section className="py-20 md:py-28 bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-wine font-medium mb-4">
            Exemple de rapport
          </p>
          <motion.h2 {...headingReveal} className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-4 tracking-tight">
            Un document structure, professionnel et opposable
          </motion.h2>
          <p className="text-slate text-sm sm:text-base leading-relaxed max-w-lg mx-auto">
            Chaque rapport contient toutes les informations necessaires pour etre utilise dans un contexte legal, assurantiel ou patrimonial.
          </p>
        </div>

        <motion.div
          {...reveal(0, 24)}
          className="max-w-3xl mx-auto"
        >
          {/* Mock PDF report */}
          <div className="bg-white rounded-2xl border-2 border-surface-border shadow-xl overflow-hidden">
            {/* Report header */}
            <div className="bg-charcoal p-6 sm:p-8">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <Image src="/assets/logo.jpg" alt="Prestige Bottles" width={36} height={36} className="rounded-lg shrink-0" />
                  <div>
                    <div className="text-white font-semibold text-sm">Prestige Bottles</div>
                    <div className="text-white/40 text-[10px] uppercase tracking-wider">Rapport de valorisation certifie</div>
                  </div>
                </div>
                <div className="text-right hidden sm:block">
                  <div className="text-white/40 text-[10px] uppercase tracking-wider">Reference</div>
                  <div className="text-white text-sm font-mono">PB-2025-00347</div>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Type</div>
                  <div className="text-white text-sm font-medium">Succession</div>
                </div>
                <div>
                  <div className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Date</div>
                  <div className="text-white text-sm font-medium">15 fev. 2025</div>
                </div>
                <div>
                  <div className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Destinataire</div>
                  <div className="text-white text-sm font-medium">Me. Laurent</div>
                </div>
                <div>
                  <div className="text-white/30 text-[10px] uppercase tracking-wider mb-1">Confiance</div>
                  <div className="text-gold text-sm font-semibold">87/100</div>
                </div>
              </div>
            </div>

            {/* Report body */}
            <div className="p-6 sm:p-8 space-y-6">
              {/* Valuation summary */}
              <div className="flex flex-col sm:flex-row items-start gap-4 p-5 bg-surface-bg rounded-xl border border-surface-border">
                <div className="flex-1">
                  <div className="text-[10px] text-wine uppercase tracking-widest font-semibold mb-1">
                    Valorisation totale estimee
                  </div>
                  <div className="text-3xl sm:text-4xl font-bold text-charcoal">48 750 EUR</div>
                  <div className="text-xs text-slate mt-1">326 bouteilles - 87 references - 12 regions</div>
                </div>
                <div className="flex gap-3 shrink-0">
                  <div className="text-center">
                    <div className="text-lg font-bold text-charcoal">87</div>
                    <div className="text-[10px] text-slate uppercase tracking-wider">Confiance</div>
                  </div>
                  <div className="w-px bg-surface-border" />
                  <div className="text-center">
                    <div className="text-lg font-bold text-gold">78</div>
                    <div className="text-[10px] text-slate uppercase tracking-wider">Liquidite</div>
                  </div>
                </div>
              </div>

              {/* Top bottles sample */}
              <div>
                <div className="text-xs text-slate uppercase tracking-wider font-medium mb-3">
                  Extrait - Top 5 par valeur
                </div>
                <div className="space-y-2">
                  {[
                    { name: "Petrus 2005", region: "Pomerol", qty: 2, value: "4 200 EUR", conf: 94, liq: 92 },
                    { name: "Romanee-Conti 2010", region: "Bourgogne", qty: 1, value: "3 800 EUR", conf: 91, liq: 88 },
                    { name: "Lafite Rothschild 2009", region: "Pauillac", qty: 3, value: "2 450 EUR", conf: 89, liq: 85 },
                    { name: "Dom Perignon 2008", region: "Champagne", qty: 6, value: "1 890 EUR", conf: 92, liq: 90 },
                    { name: "Opus One 2016", region: "Napa Valley", qty: 2, value: "1 620 EUR", conf: 86, liq: 72 },
                  ].map((bottle, i) => (
                    <div key={i} className="flex items-center gap-3 text-sm py-2.5 px-3 rounded-lg hover:bg-surface-bg transition-colors">
                      <span className="text-slate text-xs w-5">{i + 1}.</span>
                      <div className="flex-1 min-w-0">
                        <span className="font-medium text-charcoal">{bottle.name}</span>
                        <span className="text-slate text-xs ml-2">{bottle.region} - x{bottle.qty}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[10px] text-slate hidden sm:inline">C:{bottle.conf}</span>
                        <span className="text-[10px] text-gold hidden sm:inline">L:{bottle.liq}</span>
                        <span className="font-semibold text-charcoal text-sm">{bottle.value}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Report footer indicators */}
              <div className="flex flex-wrap gap-3 pt-4 border-t border-surface-border">
                <div className="flex items-center gap-1.5 text-[10px] text-slate">
                  <BadgeCheck className="w-3.5 h-3.5 text-wine" />
                  <span>Horodatage certifie</span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-slate">
                  <BookOpen className="w-3.5 h-3.5 text-wine" />
                  <span>Methodologie detaillee incluse</span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-slate">
                  <Database className="w-3.5 h-3.5 text-wine" />
                  <span>Sources de donnees referenciees</span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-slate">
                  <Shield className="w-3.5 h-3.5 text-wine" />
                  <span>Score de confiance par reference</span>
                </div>
              </div>
            </div>
          </div>

          {/* CTA under report */}
          <div className="text-center mt-8">
            <Link href="/dashboard/reports">
              <Button
                size="lg"
                className={`bg-wine hover:bg-wine-hover text-white font-semibold px-8 h-12 ${pressable}`}
              >
                Generer un rapport
                <ArrowRight className="ml-2 w-4 h-4" />
              </Button>
            </Link>
            <p className="text-xs text-slate mt-3">Premier rapport gratuit - Sans engagement</p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   4. HOW IT WORKS (3 steps - simplified)
   ═══════════════════════════════════════════════════════════════ */

export function HowItWorks() {
  const steps = [
    {
      title: "Importez votre cave",
      desc: "Upload CSV ou saisie manuelle. Detection automatique des appellations, domaines et millesimes.",
      icon: <Zap className="w-5 h-5" />,
    },
    {
      title: "Estimation automatique",
      desc: "Analyse du marche secondaire reel. Valorisation avec Score de Confiance et Score de Liquidite.",
      icon: <BarChart3 className="w-5 h-5" />,
    },
    {
      title: "Rapport certifie",
      desc: "Generez un rapport PDF horodate et certifie pour succession, assurance ou gestion patrimoniale.",
      icon: <FileText className="w-5 h-5" />,
    },
  ];

  return (
    <section id="comment-ca-marche" className="py-20 md:py-28 bg-surface-bg">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-gold font-medium mb-4">
            En 3 etapes
          </p>
          <motion.h2 {...headingReveal} className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-4 tracking-tight">
            De l&apos;import au rapport certifie en quelques minutes
          </motion.h2>
          <p className="text-slate max-w-md mx-auto text-sm sm:text-base">
            Un processus simple, rapide et transparent.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-5 sm:gap-6 relative">
          <div className="hidden sm:block absolute top-13 left-[16.67%] right-[16.67%] h-px bg-linear-to-r from-surface-border via-wine/20 to-surface-border" />
          {steps.map((step, i) => (
            <motion.div
              key={i}
              {...reveal(i * 0.1)}
              className="bg-white p-6 sm:p-7 rounded-xl border border-surface-border text-center relative group hover:border-wine/20 hover:shadow-lg transition-[border-color,box-shadow] duration-200 ease-out-strong"
            >
              <div className="w-10 h-10 sm:w-11 sm:h-11 mx-auto bg-wine text-white rounded-full flex items-center justify-center font-semibold text-base sm:text-lg mb-4 sm:mb-5 relative z-10 group-hover:scale-110 transition-transform duration-200 ease-out-strong">
                {i + 1}
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-charcoal mb-2">
                {step.title}
              </h3>
              <p className="text-slate text-sm leading-relaxed">{step.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   6. TÉMOIGNAGES + CHIFFRES CLÉS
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
    <div ref={ref} className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8 mb-16 md:mb-20">
      {stats.map((stat) => (
        <div key={stat.label} className="text-center">
          <NumberFlow
            value={inView ? stat.value : 0}
            suffix={stat.suffix}
            locales="fr-FR"
            className="block text-2xl sm:text-3xl md:text-4xl font-bold text-white mb-1 tabular-nums"
          />
          <div className="text-white/70 text-xs sm:text-sm">{stat.label}</div>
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
    <section id="temoignages" className="py-20 md:py-28 bg-wine relative overflow-hidden">
      <div className="absolute inset-0 opacity-[0.04]" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "24px 24px" }} />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 relative">
        <StatsCounter />

        <div className="text-center max-w-2xl mx-auto mb-12">
          <p className="text-xs uppercase tracking-[0.25em] font-medium mb-4 text-white/70">
            Ils nous font confiance
          </p>
          <motion.h2 {...headingReveal} className="text-2xl sm:text-3xl md:text-4xl font-semibold text-white tracking-tight">
            Notaires, conseillers et collectionneurs
          </motion.h2>
        </div>

        <ul className="grid md:grid-cols-3 gap-5 sm:gap-6">
          {testimonials.map((t, i) => (
            <motion.li
              key={t.name}
              {...reveal(i * 0.08)}
            >
              <figure className="h-full flex flex-col bg-white/6 border border-white/10 rounded-xl p-6 sm:p-7">
                <div className="flex gap-0.5 mb-4" aria-label="Note : 5 sur 5" role="img">
                  {Array.from({ length: 5 }, (_, k) => (
                    <Star key={k} className="w-4 h-4 fill-gold text-gold" aria-hidden />
                  ))}
                </div>
                <blockquote className="text-white/90 text-sm sm:text-base leading-relaxed flex-1">
                  &ldquo;{t.quote}&rdquo;
                </blockquote>
                <figcaption className="flex items-center gap-3 mt-6 pt-5 border-t border-white/10">
                  <Avatar className="size-10">
                    <AvatarFallback className="bg-gold text-white text-sm font-semibold">
                      {t.name.replace("Maître ", "").split(" ").map((w) => w[0]).join("")}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="text-sm font-semibold text-white">{t.name}</div>
                    <div className="text-xs text-white/70">{t.role}</div>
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
    <section id="tarifs" className="py-20 md:py-28 bg-white">
      <Pricing
        plans={plans}
        title="Une tarification adaptée à votre profil"
        description={
          "De l'héritier curieux à l'étude notariale, nous avons le plan qu'il vous faut.\nDes tarifs transparents, cohérents avec le marché de la data vin."
        }
      />

      <div className="max-w-4xl mx-auto mt-16 px-4 sm:px-6">
        <div className="bg-surface-bg/50 border border-surface-border rounded-2xl p-8 flex flex-col md:flex-row gap-8 items-center justify-between">
          <div className="flex-1">
            <h3 className="text-xl font-bold text-charcoal mb-2">Services à la carte (&quot;One-shot&quot;)</h3>
            <p className="text-slate text-sm mb-4">
              Pour des besoins ponctuels, sans engagement d&apos;abonnement.
            </p>
            <ul className="space-y-3">
              <li className="flex items-start gap-2.5 text-sm">
                <Check className="h-4 w-4 text-wine shrink-0 mt-0.5" />
                <span className="text-charcoal"><strong className="font-semibold">Rapport PDF certifié unique :</strong> 79 € TTC (particulier, jusqu&apos;à 200 bouteilles).</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm">
                <Check className="h-4 w-4 text-wine shrink-0 mt-0.5" />
                <span className="text-charcoal"><strong className="font-semibold">Pack &quot;Mise en vente&quot; :</strong> Commission 5 à 10% sur les ventes (à venir).</span>
              </li>
            </ul>
          </div>
          <div className="shrink-0 flex gap-4">
            <Link
              href="/contact"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-white px-6 text-sm font-medium text-charcoal border border-surface-border hover:bg-surface-bg transition-colors"
            >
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
    <div className="border border-surface-border rounded-xl overflow-hidden bg-white">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-5 sm:p-6 text-left hover:bg-surface-bg/50 transition-colors duration-200"
      >
        <span className="text-sm sm:text-base font-semibold text-charcoal pr-4">
          {question}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate shrink-0 transition-transform duration-200 ease-out-strong ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
          >
            <div className="px-5 sm:px-6 pb-5 sm:pb-6">
              <p className="text-slate text-sm leading-relaxed">{answer}</p>
            </div>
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
    <section id="faq" className="py-20 md:py-28 bg-surface-bg">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-wine font-medium mb-4">
            FAQ
          </p>
          <motion.h2 {...headingReveal} className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-4 tracking-tight">
            Questions frequentes
          </motion.h2>
          <p className="text-slate text-sm sm:text-base max-w-md mx-auto">
            Tout ce que vous devez savoir sur la plateforme et notre methodologie.
          </p>
        </div>

        <div className="space-y-3">
          {faqs.map((faq, i) => (
            <motion.div
              key={i}
              {...reveal(i * 0.05, 8)}
            >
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
    <section className="py-20 md:py-28 bg-charcoal relative overflow-hidden">
      <div className="absolute inset-0">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-150 h-150 rounded-full bg-wine/6 blur-3xl" />
        <div className="absolute top-0 right-0 w-75 h-75 rounded-full bg-gold/4 blur-3xl" />
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center relative">
        <motion.div
          {...reveal(0, 20)}
        >
          <div className="inline-flex items-center gap-2 bg-white/6 border border-white/8 rounded-full px-4 py-1.5 mb-6">
            <Sparkles className="w-3.5 h-3.5 text-gold" />
            <span className="text-xs text-white/60 font-medium">
              Gratuit pour commencer, sans engagement
            </span>
          </div>

          <motion.h2 {...headingReveal} className="text-3xl sm:text-4xl md:text-5xl font-semibold text-white mb-5 tracking-tight leading-tight">
            Transformez votre cave
            <br />
            en actif <span className="text-gold">patrimonial mesurable</span>
          </motion.h2>
          <p className="text-white/50 mb-10 leading-relaxed text-sm sm:text-base max-w-xl mx-auto">
            Rejoignez les professionnels et collectionneurs qui valorisent deja leur cave avec des donnees reelles. Importez votre collection et obtenez une estimation certifiee en quelques minutes.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              asChild
              size="lg"
              className={`bg-gold hover:bg-gold-muted text-white font-semibold px-8 h-13 text-base w-full sm:w-auto shadow-lg shadow-gold/20 hover:shadow-xl hover:shadow-gold/30 ${pressable}`}
            >
              <Link href="/dashboard">
                Valoriser ma cave
                <ArrowRight className="ml-2 w-4 h-4" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className={`border-white/15 text-white hover:bg-white/5 h-13 px-8 text-base w-full sm:w-auto ${pressable}`}
            >
              <Link href="#tarifs">Voir les tarifs</Link>
            </Button>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-6 text-xs text-white/30">
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-gold/60" />
              <span>Gratuit pour commencer</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-gold/60" />
              <span>Estimation en 2 minutes</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-gold/60" />
              <span>Donnees securisees RGPD</span>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   10. FOOTER
   ═══════════════════════════════════════════════════════════════ */

// shortcut: pas de stockage, l'inscription est seulement confirmée à l'écran ; brancher Brevo/Mailchimp quand le fournisseur est choisi.
export function NewsletterForm() {
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    toast.success("Inscription confirmée", {
      description: "Vous recevrez notre prochaine analyse du marché secondaire.",
    });
    e.currentTarget.reset();
  };

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full md:w-auto">
      <div className="relative flex-1 md:w-64">
        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50" aria-hidden />
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          aria-label="Adresse email"
          placeholder="votre@email.com"
          className="w-full bg-white/6 border border-white/15 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/50 focus:outline-none focus:border-gold/60 transition-colors"
        />
      </div>
      <Button type="submit" className={`bg-gold hover:bg-gold-muted text-white font-medium px-5 h-10 text-sm shrink-0 ${pressable}`}>
        S&apos;inscrire
      </Button>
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
    <footer className="bg-charcoal border-t border-white/6">
      {/* Top section with newsletter */}
      <div className="border-b border-white/6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="text-center md:text-left">
              <h3 className="text-lg font-semibold text-white mb-1">
                Analyses de marche et alertes de prix
              </h3>
              <p className="text-sm text-white/60">
                Recevez nos rapports mensuels sur les tendances du marche secondaire viticole.
              </p>
            </div>
            <NewsletterForm />
          </div>
        </div>
      </div>

      {/* Main footer content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-14">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-8 md:gap-10">
          {/* Brand column */}
          <div className="col-span-2">
            <div className="flex items-center gap-2 mb-4">
              <Image src="/assets/logo.jpg" alt="" width={32} height={32} className="rounded-lg shrink-0" />
              <span className="text-lg font-semibold text-white">Prestige Bottles</span>
            </div>
            <p className="text-sm text-white/60 leading-relaxed mb-5 max-w-xs">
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
                  className="w-9 h-9 rounded-full bg-white/6 hover:bg-white/12 flex items-center justify-center text-white/60 hover:text-white transition-colors duration-300"
                >
                  <Icon className="w-4 h-4" aria-hidden />
                </a>
              ))}
            </div>
          </div>

          {/* Links columns */}
          {Object.entries(footerLinks).map(([category, links]) => (
            <nav key={category} aria-label={category}>
              <h4 className="font-medium text-white/70 mb-4 text-xs uppercase tracking-wider">
                {category.charAt(0).toUpperCase() + category.slice(1)}
              </h4>
              <ul className="space-y-2.5">
                {links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-white/60 hover:text-white transition-colors duration-200"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-white/6">
        {/* pb-28 : la navbar est fixée en bas sur mobile, la mention alcool doit rester visible */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-28 sm:pb-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <p className="text-xs text-white/60">
            &copy; {new Date().getFullYear()} Prestige Bottles. Tous droits reserves.
          </p>
          <AlcoholLegalNotice className="border-0 pt-0 text-white/70" />
        </div>
      </div>
    </footer>
  );
}
