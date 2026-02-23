"use client";
import React from "react";
import {
  Check,
  X,
  Shield,
  FileText,
  TrendingUp,
  BarChart3,
  Award,
  Users,
  ArrowRight,
  Wine,
  LineChart,
  Lock,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { motion } from "framer-motion";
import { Pricing } from "@/components/blocks/pricing";
import { FeaturesSectionWithHoverEffects } from "@/components/blocks/feature-section-with-hover-effects";

/* ───────────── Features (Hover Cards) ───────────── */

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
    title: "Analyse de Marche",
    description:
      "Tendances du marche secondaire, indices de liquidite et alertes de prix.",
    icon: <LineChart className="w-5 h-5" />,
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
            Tout ce dont vous avez besoin pour valoriser votre cave
          </h2>
          <p className="text-white/50 text-sm sm:text-base leading-relaxed">
            Des outils professionnels au service de votre patrimoine viticole.
          </p>
        </div>
        <FeaturesSectionWithHoverEffects features={features} />
      </div>
    </section>
  );
}

/* ───────────── Trust / Stats ───────────── */

export function TrustSection() {
  const stats = [
    { value: "12 400+", label: "Bouteilles valorisees" },
    { value: "340+", label: "Caves analysees" },
    { value: "94%", label: "Taux de precision" },
    { value: "87/100", label: "Score de confiance moyen" },
  ];

  return (
    <section className="py-16 sm:py-20 bg-wine">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
          {stats.map((stat, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="text-center"
            >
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

/* ───────────── How It Works ───────────── */

export function HowItWorks() {
  const steps = [
    {
      title: "Importez votre cave",
      desc: "Upload CSV ou saisie manuelle avec appellation, millesime et quantites.",
    },
    {
      title: "Estimation automatique",
      desc: "Analyse du marche secondaire reel et calcul de la valorisation avec score de confiance.",
    },
    {
      title: "Rapport certifie",
      desc: "Generez un rapport PDF certifie pour succession, assurance ou gestion patrimoniale.",
    },
  ];

  return (
    <section className="py-20 md:py-28 bg-surface-bg">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-gold font-medium mb-4">
            Processus
          </p>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-4 tracking-tight">
            Comment ca fonctionne
          </h2>
          <p className="text-slate max-w-md mx-auto text-sm sm:text-base">
            En trois etapes, obtenez une valorisation fiable et certifiee.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-5 sm:gap-6">
          {steps.map((step, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.1 }}
              className="bg-white p-6 sm:p-7 rounded-xl border border-surface-border text-center"
            >
              <div className="w-10 h-10 sm:w-11 sm:h-11 mx-auto bg-wine text-white rounded-full flex items-center justify-center font-semibold text-base sm:text-lg mb-4 sm:mb-5">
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

/* ───────────── Target Users ───────────── */

export function TargetUsersSection() {
  const users = [
    {
      title: "Notaires",
      desc: "Valorisation certifiee pour les successions et partages. Rapport conforme aux exigences legales.",
      icon: <Award className="w-5 h-5" />,
    },
    {
      title: "Gestionnaires de Patrimoine",
      desc: "Integrez les caves a vin comme actif patrimonial dans vos bilans clients.",
      icon: <Users className="w-5 h-5" />,
    },
    {
      title: "Assureurs",
      desc: "Evaluation precise pour la couverture assurantielle. Mise a jour reguliere de la valeur.",
      icon: <Shield className="w-5 h-5" />,
    },
  ];

  return (
    <section className="py-20 md:py-28 bg-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-14">
          <p className="text-xs uppercase tracking-[0.25em] text-wine font-medium mb-4">
            Pour les professionnels
          </p>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-charcoal mb-4 tracking-tight">
            Concu pour les experts du patrimoine
          </h2>
          <p className="text-slate max-w-md mx-auto text-sm sm:text-base">
            Donnees fiables et certifiees pour vos reportings professionnels.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-5 sm:gap-6">
          {users.map((user, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.1 }}
              className="group p-6 sm:p-7 rounded-xl bg-surface-bg border border-surface-border text-center hover:border-wine/20 transition-colors duration-300"
            >
              <div className="w-10 h-10 sm:w-11 sm:h-11 mx-auto rounded-lg bg-wine/10 flex items-center justify-center text-wine mb-4 sm:mb-5 group-hover:bg-wine group-hover:text-white transition-colors duration-300">
                {user.icon}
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

/* ───────────── Comparison ───────────── */

export function ComparisonSection() {
  const comparisons = [
    {
      feature: "Source de donnees",
      us: "Marche secondaire reel (encheres, negociants)",
      them: "Prix catalogue / estimations manuelles",
    },
    {
      feature: "Score de confiance",
      us: "Score detaille sur chaque bouteille",
      them: "Aucune indication de fiabilite",
    },
    {
      feature: "Rapport certifie",
      us: "PDF avec signature numerique",
      them: "Document non standardise",
    },
    {
      feature: "Transparence",
      us: "Methodologie publique, sources citees",
      them: "Estimation opaque",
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
            Pourquoi choisir Prestige Bottles ?
          </h2>
          <p className="text-slate text-sm sm:text-base">
            Une approche fondee sur les donnees reelles du marche.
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
                  Traditionnel
                </th>
              </tr>
            </thead>
            <tbody>
              {comparisons.map((row, i) => (
                <tr
                  key={i}
                  className="border-b border-surface-border last:border-0"
                >
                  <td className="p-4 text-charcoal font-medium text-sm">
                    {row.feature}
                  </td>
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
            <div
              key={i}
              className="bg-white rounded-xl border border-surface-border p-4"
            >
              <div className="text-charcoal font-semibold text-sm mb-3">
                {row.feature}
              </div>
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

/* ───────────── Pricing ───────────── */

export function PricingSection() {
  const plans = [
    {
      name: "PARTICULIER",
      price: "0",
      yearlyPrice: "0",
      period: "gratuit",
      features: [
        "Import cave CSV",
        "Estimation de base",
        "Score de confiance",
        "Dashboard valorisation",
      ],
      description:
        "Pour les particuliers qui souhaitent connaitre la valeur de leur cave.",
      buttonText: "Commencer gratuitement",
      href: "/dashboard",
      isPopular: false,
    },
    {
      name: "PREMIUM",
      price: "29",
      yearlyPrice: "23",
      period: "par mois",
      features: [
        "Tout du plan Particulier",
        "Historique des prix detaille",
        "Indice de liquidite",
        "Rapport PDF certifie (1/mois)",
        "Support prioritaire",
      ],
      description: "Pour les collectionneurs serieux et les investisseurs.",
      buttonText: "Essai gratuit 14 jours",
      href: "/dashboard",
      isPopular: true,
    },
    {
      name: "PROFESSIONNEL",
      price: "89",
      yearlyPrice: "71",
      period: "par mois",
      features: [
        "Tout du plan Premium",
        "Rapports PDF illimites",
        "Acces marketplace",
        "API & export de donnees",
        "Multi-utilisateurs",
        "Support dedie",
      ],
      description:
        "Pour les notaires, gestionnaires de patrimoine et assureurs.",
      buttonText: "Contacter l'equipe",
      href: "/contact",
      isPopular: false,
    },
  ];

  return (
    <section className="py-20 md:py-28 bg-white">
      <Pricing
        plans={plans}
        title="Tarification simple et transparente"
        description={
          "Choisissez le plan adapte a vos besoins.\nTous les plans incluent l'acces a la plateforme et le score de confiance."
        }
      />
    </section>
  );
}

/* ───────────── CTA ───────────── */

export function CTASection() {
  return (
    <section className="py-20 md:py-28 bg-charcoal">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 text-center">
        <p className="text-xs uppercase tracking-[0.25em] text-gold font-medium mb-4">
          Commencer maintenant
        </p>
        <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-white mb-4 tracking-tight">
          Valorisez votre cave des aujourd&apos;hui
        </h2>
        <p className="text-white/50 mb-10 leading-relaxed text-sm sm:text-base">
          Importez votre cave et obtenez une estimation basee sur le marche secondaire reel en quelques minutes.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link href="/dashboard">
            <Button
              size="lg"
              className="bg-gold hover:bg-gold-muted text-white font-semibold px-8 h-12 transition-colors w-full sm:w-auto"
            >
              Acceder au Dashboard
              <ArrowRight className="ml-2 w-4 h-4" />
            </Button>
          </Link>
          <Button
            variant="outline"
            size="lg"
            className="border-white/15 text-white hover:bg-white/5 h-12 px-8 transition-colors w-full sm:w-auto"
          >
            Demander une demo
          </Button>
        </div>
      </div>
    </section>
  );
}

/* ───────────── Footer ───────────── */

export function Footer() {
  return (
    <footer className="py-12 sm:py-14 bg-charcoal border-t border-white/5">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row justify-between items-start gap-8 sm:gap-10">
          <div className="max-w-xs">
            <h4 className="text-lg font-semibold text-white mb-3">
              Prestige Bottles
            </h4>
            <p className="text-sm text-white/40 leading-relaxed">
              Plateforme de valorisation patrimoniale de caves a vin. Estimation
              certifiee pour succession, assurance et investissement.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 sm:gap-10 text-sm">
            <div>
              <h5 className="font-medium text-white/60 mb-3 text-xs uppercase tracking-wider">
                Produit
              </h5>
              <ul className="space-y-2 text-white/35">
                <li>
                  <Link href="#" className="hover:text-white/70 transition-colors">
                    Tarifs
                  </Link>
                </li>
                <li>
                  <Link href="#" className="hover:text-white/70 transition-colors">
                    Valorisation
                  </Link>
                </li>
                <li>
                  <Link href="#" className="hover:text-white/70 transition-colors">
                    Marketplace
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h5 className="font-medium text-white/60 mb-3 text-xs uppercase tracking-wider">
                Entreprise
              </h5>
              <ul className="space-y-2 text-white/35">
                <li>
                  <Link href="#" className="hover:text-white/70 transition-colors">
                    A propos
                  </Link>
                </li>
                <li>
                  <Link href="#" className="hover:text-white/70 transition-colors">
                    Contact
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h5 className="font-medium text-white/60 mb-3 text-xs uppercase tracking-wider">
                Legal
              </h5>
              <ul className="space-y-2 text-white/35">
                <li>
                  <Link href="#" className="hover:text-white/70 transition-colors">
                    Confidentialite
                  </Link>
                </li>
                <li>
                  <Link href="#" className="hover:text-white/70 transition-colors">
                    Conditions
                  </Link>
                </li>
                <li>
                  <Link href="#" className="hover:text-white/70 transition-colors">
                    Mentions legales
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="border-t border-white/5 mt-8 sm:mt-10 pt-6 text-center text-xs text-white/25">
          &copy; {new Date().getFullYear()} Prestige Bottles. Tous droits
          reserves.
        </div>
      </div>
    </footer>
  );
}
