"use client";
import React, { useState } from "react";
import {
  Check,
  X,
  Shield,
  FileText,
  TrendingUp,
  BarChart3,
  ArrowRight,
  Wine,
  Lock,
  Zap,
  Sparkles,
  Globe,
  Mail,
  ChevronDown,
  Search,
  AlertTriangle,
  Scale,
  Landmark,
  GraduationCap,
  Gem,
  Database,
  BadgeCheck,
  Droplets,
  Target,
  BookOpen,
  ClipboardCheck,
  Stamp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { Pricing } from "@/components/blocks/pricing";
import { FeaturesSectionWithHoverEffects } from "@/components/blocks/feature-section-with-hover-effects";

/* ═══════════════════════════════════════════════════════════════
   1. PROBLEM SECTION
   ═══════════════════════════════════════════════════════════════ */

export function ProblemSection() {
  const problems = [
    {
      icon: <AlertTriangle className="w-5 h-5" />,
      title: "Estimations opaques et subjectives",
      desc: "Les valorisations actuelles reposent sur des prix catalogue obsoletes ou des estimations manuelles sans methodologie transparente. Aucun score de fiabilite, aucune source citee.",
    },
    {
      icon: <Search className="w-5 h-5" />,
      title: "Donnees de marche inaccessibles",
      desc: "Les prix reels du marche secondaire (encheres, negociants specialises) sont fragmentes, reserves aux professionnels et rarement exploites dans les valorisations patrimoniales.",
    },
    {
      icon: <FileText className="w-5 h-5" />,
      title: "Aucun document opposable",
      desc: "Il n'existe pas de rapport standardise, certifie et accepte par les notaires, assureurs ou gestionnaires de patrimoine pour integrer une cave a vin dans un bilan patrimonial.",
    },
  ];

  return (
    <section className="py-20 md:py-28 bg-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-wine font-medium mb-4">
            Le constat
          </p>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-5 tracking-tight leading-tight">
            Votre cave vaut une fortune.
            <br />
            <span className="text-slate">Mais personne ne peut le prouver.</span>
          </h2>
          <p className="text-slate text-sm sm:text-base leading-relaxed max-w-lg mx-auto">
            Succession, divorce, assurance, investissement : quand il faut valoriser une cave, les professionnels du patrimoine se heurtent aux memes impasses.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-5 sm:gap-6">
          {problems.map((problem, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.1 }}
              className="group p-6 sm:p-7 rounded-xl bg-surface-bg border border-surface-border hover:border-wine/20 transition-all duration-300"
            >
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-wine/8 flex items-center justify-center text-wine mb-4 sm:mb-5 group-hover:bg-wine group-hover:text-white transition-colors duration-300">
                {problem.icon}
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-charcoal mb-2">
                {problem.title}
              </h3>
              <p className="text-slate text-sm leading-relaxed">{problem.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   2. SOLUTION SECTION
   ═══════════════════════════════════════════════════════════════ */

export function SolutionSection() {
  const pillars = [
    {
      icon: <Database className="w-5 h-5" />,
      label: "Donnees reelles",
      title: "Marche secondaire verifiable",
      desc: "Nos estimations s'appuient exclusivement sur les transactions reelles : encheres publiques, ventes negociants et plateformes specialisees. Pas de prix catalogue.",
    },
    {
      icon: <Shield className="w-5 h-5" />,
      label: "Score de Confiance",
      title: "Fiabilite quantifiee",
      desc: "Chaque bouteille recoit un Score de Confiance base sur le volume de transactions observees, la profondeur du marche et la recence des donnees.",
    },
    {
      icon: <Droplets className="w-5 h-5" />,
      label: "Score de Liquidite",
      title: "Vendabilite mesuree",
      desc: "Indicateur exclusif : le Score de Liquidite evalue la capacite a revendre chaque vin dans un delai raisonnable. Un atout decisif pour la gestion patrimoniale.",
    },
    {
      icon: <Stamp className="w-5 h-5" />,
      label: "Rapport certifie",
      title: "Document opposable",
      desc: "Generez un rapport PDF structure, horodate et certifie, directement exploitable par les notaires, assureurs et gestionnaires de patrimoine.",
    },
  ];

  return (
    <section className="py-20 md:py-28 bg-surface-bg">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-gold font-medium mb-4">
            La solution
          </p>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-5 tracking-tight leading-tight">
            Une plateforme de valorisation
            <br />
            <span className="text-wine">fondee sur les donnees reelles du marche</span>
          </h2>
          <p className="text-slate text-sm sm:text-base leading-relaxed max-w-lg mx-auto">
            Prestige Bottles transforme votre cave a vin en actif patrimonial mesurable, certifiable et defendable.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-5 sm:gap-6">
          {pillars.map((pillar, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.1 }}
              className="group bg-white p-6 sm:p-8 rounded-xl border border-surface-border hover:border-wine/20 hover:shadow-lg transition-all duration-300"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-lg bg-wine/8 flex items-center justify-center text-wine group-hover:bg-wine group-hover:text-white transition-colors duration-300">
                  {pillar.icon}
                </div>
                <span className="text-xs uppercase tracking-[0.2em] text-gold font-medium">
                  {pillar.label}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-charcoal mb-2">
                {pillar.title}
              </h3>
              <p className="text-slate text-sm leading-relaxed">{pillar.desc}</p>
            </motion.div>
          ))}
        </div>

        {/* Differentiating highlight: Score de Liquidite */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mt-10 bg-charcoal rounded-2xl p-8 sm:p-10 relative overflow-hidden"
        >
          <div className="absolute inset-0">
            <div className="absolute top-1/2 right-0 w-400px h-400px rounded-full bg-wine/8 blur-3xl -translate-y-1/2" />
            <div className="absolute bottom-0 left-0 w-300px h-300px rounded-full bg-gold/6 blur-3xl" />
          </div>
          <div className="relative flex flex-col md:flex-row items-start md:items-center gap-6 md:gap-10">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-3">
                <Droplets className="w-4 h-4 text-gold" />
                <span className="text-xs uppercase tracking-[0.2em] text-gold font-medium">
                  Exclusif
                </span>
              </div>
              <h3 className="text-xl sm:text-2xl font-semibold text-white mb-3">
                Score de Liquidite de Cave
              </h3>
              <p className="text-white/50 text-sm sm:text-base leading-relaxed max-w-lg">
                Au-dela de la valeur, la question cle est : cette cave est-elle vendable ? Notre Score de Liquidite mesure la profondeur du marche pour chaque reference. Un Petrus 2005 a une liquidite differente d&apos;un Cru Bourgeois confidentiel. Ce score change radicalement la gestion patrimoniale.
              </p>
            </div>
            <div className="shrink-0 bg-white/6 border border-white/8 rounded-xl p-6 text-center min-w-160px">
              <div className="text-4xl font-bold text-gold mb-1">78</div>
              <div className="text-xs text-white/40 uppercase tracking-wider">Score Liquidite</div>
              <div className="w-full bg-white/10 rounded-full h-1.5 mt-3">
                <div className="bg-gold rounded-full h-1.5" style={{ width: "78%" }} />
              </div>
              <div className="text-[10px] text-white/30 mt-2">Sur 100 - Cave type</div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   3. FEATURES (Hover Cards)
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
    <section className="py-16 md:py-24 bg-charcoal">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <p className="text-xs uppercase tracking-[0.25em] text-gold font-medium mb-4">
            Fonctionnalites
          </p>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-white mb-4 tracking-tight">
            Des outils de precision au service du patrimoine viticole
          </h2>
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
   4. TRUST / STATS
   ═══════════════════════════════════════════════════════════════ */

export function TrustSection() {
  const stats = [
    { value: "12 400+", label: "Bouteilles valorisees", icon: <Wine className="w-5 h-5" /> },
    { value: "340+", label: "Caves analysees", icon: <BarChart3 className="w-5 h-5" /> },
    { value: "94%", label: "Taux de precision", icon: <Target className="w-5 h-5" /> },
    { value: "87/100", label: "Score de confiance moyen", icon: <Shield className="w-5 h-5" /> },
  ];

  return (
    <section className="py-16 sm:py-20 bg-wine relative overflow-hidden">
      <div className="absolute inset-0 opacity-[0.04]" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "24px 24px" }} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 relative">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
          {stats.map((stat, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="text-center group"
            >
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/10 text-white/70 mb-3 group-hover:bg-white/15 transition-colors duration-300">
                {stat.icon}
              </div>
              <div className="text-2xl sm:text-3xl md:text-4xl font-bold text-white mb-1">
                {stat.value}
              </div>
              <div className="text-white/50 text-xs sm:text-sm">{stat.label}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   5. TARGET USERS (5 personas)
   ═══════════════════════════════════════════════════════════════ */

export function TargetUsersSection() {
  const users = [
    {
      title: "Notaires",
      desc: "Valorisation certifiee pour successions, donations et partages. Rapport conforme aux exigences legales, directement integrable dans les actes.",
      icon: <Scale className="w-5 h-5" />,
      useCase: "Succession & partage",
    },
    {
      title: "Gestionnaires de patrimoine",
      desc: "Integrez les caves a vin comme classe d'actifs dans vos bilans patrimoniaux. Suivi de la performance et scoring de liquidite.",
      icon: <Landmark className="w-5 h-5" />,
      useCase: "Bilan patrimonial",
    },
    {
      title: "Investisseurs",
      desc: "Analysez la performance de votre cave comme un portefeuille financier. Tendances, liquidite et potentiel de plus-value sur chaque reference.",
      icon: <TrendingUp className="w-5 h-5" />,
      useCase: "Performance & ROI",
    },
    {
      title: "Heritiers & Successeurs",
      desc: "Obtenez une valorisation juste et documentee de la cave heritee. Identifiez les pieces rares et prenez des decisions eclairees.",
      icon: <GraduationCap className="w-5 h-5" />,
      useCase: "Valorisation d'heritage",
    },
    {
      title: "Collectionneurs",
      desc: "Suivez l'evolution de votre collection, decouvrez la valeur reelle de vos raretees et assurez votre cave au plus juste.",
      icon: <Gem className="w-5 h-5" />,
      useCase: "Collection & assurance",
    },
  ];

  return (
    <section className="py-20 md:py-28 bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-wine font-medium mb-4">
            Pour qui
          </p>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-4 tracking-tight">
            Concu pour ceux qui gerent, transmettent ou investissent
          </h2>
          <p className="text-slate max-w-lg mx-auto text-sm sm:text-base">
            Une plateforme pensee pour les professionnels du patrimoine et les detenteurs de caves d&apos;exception.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {users.map((user, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className={`group p-6 sm:p-7 rounded-xl bg-surface-bg border border-surface-border hover:border-wine/20 transition-all duration-300 ${
                i >= 3 ? "lg:col-span-1 sm:col-span-1" : ""
              }`}
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-wine/8 flex items-center justify-center text-wine group-hover:bg-wine group-hover:text-white transition-colors duration-300">
                  {user.icon}
                </div>
                <span className="text-[10px] uppercase tracking-[0.15em] text-gold font-medium bg-gold/8 px-2.5 py-1 rounded-full">
                  {user.useCase}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-semibold text-charcoal mb-2">
                {user.title}
              </h3>
              <p className="text-slate text-sm leading-relaxed">{user.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   6. METHODOLOGY SECTION
   ═══════════════════════════════════════════════════════════════ */

export function MethodologySection() {
  const steps = [
    {
      number: "01",
      title: "Collecte des donnees de marche",
      desc: "Agregation automatisee des resultats d'encheres (Christie's, Sotheby's, iDealwine), ventes negociants et transactions sur plateformes specialisees.",
      detail: "Sources mises a jour quotidiennement",
      icon: <Database className="w-5 h-5" />,
    },
    {
      number: "02",
      title: "Identification et correspondance",
      desc: "Chaque bouteille de votre cave est identifiee par appellation, domaine, millesime et format. Notre algorithme la relie aux references du marche secondaire.",
      detail: "87 000+ references indexees",
      icon: <Search className="w-5 h-5" />,
    },
    {
      number: "03",
      title: "Calcul de la valorisation",
      desc: "La valeur estimee est calculee a partir de la mediane ponderee des transactions reelles, ajustee par la recence, le volume et la dispersion des prix.",
      detail: "Methodologie statistique documentee",
      icon: <BarChart3 className="w-5 h-5" />,
    },
    {
      number: "04",
      title: "Score de Confiance & Liquidite",
      desc: "Chaque estimation est accompagnee d'un Score de Confiance (fiabilite de la donnee) et d'un Score de Liquidite (capacite a revendre sur le marche).",
      detail: "Double scoring exclusif",
      icon: <Shield className="w-5 h-5" />,
    },
    {
      number: "05",
      title: "Generation du rapport certifie",
      desc: "Un rapport PDF structure, horodate et certifie est genere. Il inclut la methodologie, les sources, les scores et la valorisation detaillee.",
      detail: "Accepte par notaires et assureurs",
      icon: <ClipboardCheck className="w-5 h-5" />,
    },
  ];

  return (
    <section className="py-20 md:py-28 bg-surface-bg">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-gold font-medium mb-4">
            Methodologie
          </p>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-4 tracking-tight">
            Une approche rigoureuse, transparente et reproductible
          </h2>
          <p className="text-slate max-w-lg mx-auto text-sm sm:text-base">
            Notre methodologie est documentee, nos sources sont citees, nos scores sont explicables. Pas de boite noire.
          </p>
        </div>

        <div className="space-y-4">
          {steps.map((step, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="group bg-white rounded-xl border border-surface-border p-6 sm:p-7 hover:border-wine/20 hover:shadow-lg transition-all duration-300"
            >
              <div className="flex items-start gap-5">
                <div className="shrink-0 flex flex-col items-center">
                  <div className="w-11 h-11 bg-wine text-white rounded-full flex items-center justify-center font-semibold text-sm group-hover:scale-110 transition-transform duration-300">
                    {step.number}
                  </div>
                  {i < steps.length - 1 && (
                    <div className="w-px h-6 bg-surface-border mt-2 hidden sm:block" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                    <h3 className="text-base sm:text-lg font-semibold text-charcoal">
                      {step.title}
                    </h3>
                    <span className="text-[10px] uppercase tracking-[0.15em] text-gold font-medium bg-gold/8 px-2.5 py-1 rounded-full shrink-0 w-fit">
                      {step.detail}
                    </span>
                  </div>
                  <p className="text-slate text-sm leading-relaxed">{step.desc}</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   7. REPORT EXAMPLE SECTION
   ═══════════════════════════════════════════════════════════════ */

export function ReportExampleSection() {
  return (
    <section className="py-20 md:py-28 bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-wine font-medium mb-4">
            Exemple de rapport
          </p>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-4 tracking-tight">
            Un document structure, professionnel et opposable
          </h2>
          <p className="text-slate text-sm sm:text-base leading-relaxed max-w-lg mx-auto">
            Chaque rapport contient toutes les informations necessaires pour etre utilise dans un contexte legal, assurantiel ou patrimonial.
          </p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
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
                className="bg-wine hover:bg-wine-hover text-white font-semibold px-8 h-12 transition-colors"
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
   8. HOW IT WORKS (3 steps - simplified)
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
    <section className="py-20 md:py-28 bg-surface-bg">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-gold font-medium mb-4">
            En 3 etapes
          </p>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-4 tracking-tight">
            De l&apos;import au rapport certifie en quelques minutes
          </h2>
          <p className="text-slate max-w-md mx-auto text-sm sm:text-base">
            Un processus simple, rapide et transparent.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-5 sm:gap-6 relative">
          <div className="hidden sm:block absolute top-13 left-[16.67%] right-[16.67%] h-px bg-linear-to-r from-surface-border via-wine/20 to-surface-border" />
          {steps.map((step, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.1 }}
              className="bg-white p-6 sm:p-7 rounded-xl border border-surface-border text-center relative group hover:border-wine/20 hover:shadow-lg transition-all duration-300"
            >
              <div className="w-10 h-10 sm:w-11 sm:h-11 mx-auto bg-wine text-white rounded-full flex items-center justify-center font-semibold text-base sm:text-lg mb-4 sm:mb-5 relative z-10 group-hover:scale-110 transition-transform duration-300">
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
   9. COMPARISON
   ═══════════════════════════════════════════════════════════════ */

export function ComparisonSection() {
  const comparisons = [
    {
      feature: "Source de donnees",
      us: "Marche secondaire reel (encheres, negociants)",
      them: "Prix catalogue / estimations manuelles",
    },
    {
      feature: "Score de confiance",
      us: "Score detaille par reference avec explication",
      them: "Aucune indication de fiabilite",
    },
    {
      feature: "Score de liquidite",
      us: "Mesure de la vendabilite reelle sur le marche",
      them: "Inexistant",
    },
    {
      feature: "Rapport certifie",
      us: "PDF horodate avec signature numerique",
      them: "Document non standardise",
    },
    {
      feature: "Transparence",
      us: "Methodologie publique, sources citees",
      them: "Estimation opaque sans justification",
    },
    {
      feature: "Suivi dans le temps",
      us: "Evolution sur 6, 12 et 24 mois",
      them: "Estimation ponctuelle uniquement",
    },
  ];

  return (
    <section className="py-20 md:py-28 bg-surface-bg">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-wine font-medium mb-4">
            Comparatif
          </p>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-4 tracking-tight">
            Pourquoi les professionnels nous font confiance
          </h2>
          <p className="text-slate text-sm sm:text-base">
            Une approche fondee sur la rigueur methodologique et les donnees reelles.
          </p>
        </div>

        {/* Desktop: table */}
        <div className="hidden sm:block max-w-3xl mx-auto bg-white rounded-xl border border-surface-border overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-surface-border bg-surface-bg">
                <th className="p-4 text-slate text-xs uppercase tracking-wider font-medium">
                  Critere
                </th>
                <th className="p-4 text-wine text-sm font-semibold">
                  Prestige Bottles
                </th>
                <th className="p-4 text-slate/60 text-sm font-medium">
                  Methodes traditionnelles
                </th>
              </tr>
            </thead>
            <tbody>
              {comparisons.map((row, i) => (
                <tr key={i} className="border-b border-surface-border last:border-0">
                  <td className="p-4 text-charcoal font-medium text-sm">{row.feature}</td>
                  <td className="p-4">
                    <div className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-wine mt-0.5 shrink-0" />
                      <span className="text-charcoal/80 text-sm">{row.us}</span>
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-start gap-2">
                      <X className="w-4 h-4 text-slate/30 mt-0.5 shrink-0" />
                      <span className="text-slate/50 text-sm">{row.them}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile: cards */}
        <div className="sm:hidden space-y-4">
          {comparisons.map((row, i) => (
            <div key={i} className="bg-white rounded-xl border border-surface-border p-4">
              <div className="text-charcoal font-semibold text-sm mb-3">{row.feature}</div>
              <div className="flex items-start gap-2 mb-2">
                <Check className="w-4 h-4 text-wine mt-0.5 shrink-0" />
                <span className="text-charcoal/80 text-sm">{row.us}</span>
              </div>
              <div className="flex items-start gap-2">
                <X className="w-4 h-4 text-slate/30 mt-0.5 shrink-0" />
                <span className="text-slate/50 text-sm">{row.them}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════
   10. PRICING
   ═══════════════════════════════════════════════════════════════ */

export function PricingSection() {
  const plans = [
    {
      name: "DÉCOUVERTE",
      price: "0",
      yearlyPrice: "0",
      monthlyPeriod: "gratuit",
      yearlyPeriod: "gratuit",
      monthlySubtitle: "sans engagement",
      yearlySubtitle: "sans engagement",
      features: [
        "Jusqu'à 20 bouteilles analysées",
        "1 cave maximum",
        "Valorisation simple (benchmark marché)",
        "Résumé écran instantané",
        "Scores de confiance basiques",
      ],
      description:
        "Parfait pour tester avec votre cave et comprendre la valeur réelle.",
      buttonText: "Commencer gratuitement",
      href: "/dashboard",
      isPopular: false,
    },
    {
      name: "PATRIMOINE",
      price: "9.99",
      yearlyPrice: "99.90",
      monthlyPeriod: "mois",
      yearlyPeriod: "an",
      monthlySubtitle: "sans engagement, résiliable",
      yearlySubtitle: "2 mois gratuits (-17% vs mensuel)",
      features: [
        "Bouteilles illimitées dans 1 cave",
        "Scan mobile + OCR intelligent",
        "Valorisation multi-sources en temps réel",
        "Score de confiance détaillé",
        "3 rapports PDF certifiés/an",
        "Recommandations Vendre/Garder/Boire",
        "Mises à jour automatiques de prix",
        "Support par email",
      ],
      description: "La solution complète pour gérer et assurer votre patrimoine viticole.",
      buttonText: "Sécuriser mon patrimoine",
      href: "/dashboard",
      isPopular: true,
    },
    {
      name: "EXPERT",
      price: "24.99",
      yearlyPrice: "249.90",
      monthlyPeriod: "mois",
      yearlyPeriod: "an",
      monthlySubtitle: "sans engagement, résiliable",
      yearlySubtitle: "2 mois gratuits (-17% vs mensuel)",
      features: [
        "Tout du plan Patrimoine",
        "Multi-caves illimitées (résidence, cellier, etc.)",
        "Historique complet avec graphiques",
        "Indicateurs avancés : ROI, volatilité, liquidité",
        "Alertes personnalisées sur les prix",
        "Export Excel/CSV détaillé par référence",
        "Anályse comparative de portefeuille",
        "12 rapports PDF certifiés/an",
        "Support prioritaire par chat",
      ],
      description:
        "Pour les collectionneurs et investisseurs qui gèrent activement leur cave.",
      buttonText: "Déverrouiller expert",
      href: "/dashboard",
      isPopular: false,
    },
    {
      name: "PRO (B2B)",
      price: "199",
      yearlyPrice: "1990",
      monthlyPeriod: "mois",
      yearlyPeriod: "an",
      monthlySubtitle: "facturable à votre structure",
      yearlySubtitle: "2 mois gratuits (-17% vs mensuel)",
      features: [
        "Tout du plan Expert + fonctionnalités pro",
        "Accès multi-comptes pour équipes",
        "Rapports PDF blanc/bleu pour clients",
        "API REST complète avec documentation",
        "Webhooks et intégrations personnalisées",
        "Usage illimité sans restriction",
        "Rapports PDF illimités avec logo custom",
        "Support prioritaire SLA 2h",
        "Formations annuelles pour l'équipe",
      ],
      description:
        "Notaires, avocats, assureurs, gestionnaires de patrimoine : la solution professionnelle.",
      buttonText: "Demander une démo",
      href: "/contact",
      isPopular: false,
    },
  ];

  return (
    <section className="py-20 md:py-28 bg-white">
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
   11. FAQ SECTION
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
          className={`w-4 h-4 text-slate shrink-0 transition-transform duration-300 ${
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
            transition={{ duration: 0.3, ease: "easeInOut" }}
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
    <section className="py-20 md:py-28 bg-surface-bg">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-wine font-medium mb-4">
            FAQ
          </p>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-4 tracking-tight">
            Questions frequentes
          </h2>
          <p className="text-slate text-sm sm:text-base max-w-md mx-auto">
            Tout ce que vous devez savoir sur la plateforme et notre methodologie.
          </p>
        </div>

        <div className="space-y-3">
          {faqs.map((faq, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.3, delay: i * 0.05 }}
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
   12. CTA FINAL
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
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
        >
          <div className="inline-flex items-center gap-2 bg-white/6 border border-white/8 rounded-full px-4 py-1.5 mb-6">
            <Sparkles className="w-3.5 h-3.5 text-gold" />
            <span className="text-xs text-white/60 font-medium">
              Gratuit pour commencer, sans engagement
            </span>
          </div>

          <h2 className="text-3xl sm:text-4xl md:text-5xl font-semibold text-white mb-5 tracking-tight leading-tight">
            Transformez votre cave
            <br />
            en actif <span className="text-gold">patrimonial mesurable</span>
          </h2>
          <p className="text-white/50 mb-10 leading-relaxed text-sm sm:text-base max-w-xl mx-auto">
            Rejoignez les professionnels et collectionneurs qui valorisent deja leur cave avec des donnees reelles. Importez votre collection et obtenez une estimation certifiee en quelques minutes.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/dashboard">
              <Button
                size="lg"
                className="bg-gold hover:bg-gold-muted text-white font-semibold px-8 h-13 text-base transition-all duration-300 w-full sm:w-auto shadow-lg shadow-gold/20 hover:shadow-xl hover:shadow-gold/30"
              >
                Valoriser ma cave
                <ArrowRight className="ml-2 w-4 h-4" />
              </Button>
            </Link>
            <Button
              variant="outline"
              size="lg"
              className="border-white/15 text-white hover:bg-white/5 h-13 px-8 text-base transition-all duration-300 w-full sm:w-auto"
            >
              Demander une demo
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
   13. FOOTER
   ═══════════════════════════════════════════════════════════════ */

export function Footer() {
  const footerLinks = {
    produit: [
      { label: "Valorisation", href: "#" },
      { label: "Score de Liquidite", href: "#" },
      { label: "Rapports certifies", href: "#" },
      { label: "Marketplace", href: "#" },
      { label: "API", href: "#" },
    ],
    ressources: [
      { label: "Methodologie", href: "#" },
      { label: "Documentation API", href: "#" },
      { label: "Guide de demarrage", href: "#" },
      { label: "FAQ", href: "#" },
    ],
    entreprise: [
      { label: "A propos", href: "#" },
      { label: "Blog", href: "#" },
      { label: "Contact", href: "#" },
    ],
    legal: [
      { label: "Confidentialite", href: "#" },
      { label: "Conditions generales", href: "#" },
      { label: "Mentions legales", href: "#" },
      { label: "RGPD", href: "#" },
    ],
  };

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
              <p className="text-sm text-white/40">
                Recevez nos rapports mensuels sur les tendances du marche secondaire viticole.
              </p>
            </div>
            <div className="flex items-center gap-2 w-full md:w-auto">
              <div className="relative flex-1 md:w-64">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                <input
                  type="email"
                  placeholder="votre@email.com"
                  className="w-full bg-white/6 border border-white/8 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-gold/40 transition-colors"
                />
              </div>
              <Button className="bg-gold hover:bg-gold-muted text-white font-medium px-5 h-10 text-sm shrink-0">
                S&apos;inscrire
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main footer content */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-14">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-8 md:gap-10">
          {/* Brand column */}
          <div className="col-span-2">
            <div className="flex items-center gap-2 mb-4">
              <Image src="/assets/logo.jpg" alt="Prestige Bottles" width={32} height={32} className="rounded-lg shrink-0" />
              <h4 className="text-lg font-semibold text-white">
                Prestige Bottles
              </h4>
            </div>
            <p className="text-sm text-white/40 leading-relaxed mb-5 max-w-xs">
              Plateforme de valorisation patrimoniale de caves a vin. Estimation certifiee basee sur le marche secondaire reel.
            </p>
            <div className="flex items-center gap-3">
              <a href="#" className="w-8 h-8 rounded-full bg-white/6 hover:bg-white/12 flex items-center justify-center text-white/40 hover:text-white transition-all duration-300">
                <Globe className="w-4 h-4" />
              </a>
              <a href="#" className="w-8 h-8 rounded-full bg-white/6 hover:bg-white/12 flex items-center justify-center text-white/40 hover:text-white transition-all duration-300">
                <Mail className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Links columns */}
          {Object.entries(footerLinks).map(([category, links]) => (
            <div key={category}>
              <h5 className="font-medium text-white/60 mb-4 text-xs uppercase tracking-wider">
                {category.charAt(0).toUpperCase() + category.slice(1)}
              </h5>
              <ul className="space-y-2.5">
                {links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-white/35 hover:text-white/70 transition-colors duration-200"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-white/6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-white/25">
            &copy; {new Date().getFullYear()} Prestige Bottles. Tous droits reserves.
          </p>
          <div className="flex items-center gap-1 text-xs text-white/25">
            <span>Fait avec rigueur en France</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
