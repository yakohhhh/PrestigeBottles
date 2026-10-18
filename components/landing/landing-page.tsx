"use client";

import { MotionConfig, motion } from "framer-motion";
import { Cormorant_Garamond, Jost } from "next/font/google";
import ScrollExpandMedia from "@/components/ui/home";
import Image from "next/image";
import Link from "next/link";
import { FlipWords } from "@/components/ui/flip-words";
import {
  btnPrimary,
  btnGhost,
  Eyebrow,
  Seal,
  reveal,
  FeaturedBottlesSection,
  CategoriesSection,
  FeaturesSection,
  HowItWorks,
  ReportExampleSection,
  TestimonialsSection,
  PricingSection,
  FAQSection,
  CTASection,
  Footer,
} from "@/components/landing/LandingComponents";

// Polices de la landing seulement : exposées en variables, consommées par font-display / font-body (globals.css).
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
});
const jost = Jost({ subsets: ["latin"], weight: ["300", "400", "500"], variable: "--font-jost" });

// Pas de chiffres inventés : on décrit ce que la valorisation fournit, pas un exemple de résultat.
const heroStats = [
  { label: "Valeur estimée", value: "Basse – haute", hint: "Fourchette en euros, issue des ventes conclues comparables" },
  { label: "Score de confiance", value: "Sur 100", hint: "Selon le nombre et la fraîcheur des ventes comparables" },
  { label: "Score de liquidité", value: "Sur 100", hint: "Facilité de revente mesurée sur le marché" },
];

export function LandingPage() {
  const flipWords = ["patrimonial", "d'exception", "certifie", "mesurable"];

  return (
    // reducedMotion="user" : toutes les animations framer-motion respectent prefers-reduced-motion.
    <MotionConfig reducedMotion="user">
      <div className={`${cormorant.variable} ${jost.variable} font-body bg-paper text-ink antialiased`}>
        {/* Grain papier sur toute la page, sous la navbar (z-50). */}
        <div aria-hidden className="paper-grain pointer-events-none fixed inset-0 z-40 opacity-[0.07]" />

        <ScrollExpandMedia
          mediaSrc="/image2.png"
          bgImageSrc="/image2.png"
          bgVideoSrc="/bg-vineyard.mp4"
          title="Prestige Bottles"
          date="Valorisation Patrimoniale de Caves a Vin"
          scrollToExpand="Scroll pour entrer"
          textBlend={false}
        >
          <div className="flex flex-col overflow-x-clip min-h-screen bg-paper">
            <section className="relative pt-32 pb-12 md:pt-40 md:pb-16">
              <div className="max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-12 gap-16 lg:gap-10 items-center">
                <div className="lg:col-span-7">
                  <motion.div {...reveal(0)}>
                    <Eyebrow>Valorisation Patrimoniale Certifiee</Eyebrow>
                  </motion.div>
                  <motion.h1
                    {...reveal(0.08, 24)}
                    className="font-display font-light text-[2.3rem] sm:text-6xl lg:text-[4.5rem] leading-[0.98] tracking-[-0.015em] text-ink mt-8"
                  >
                    Votre cave a vin est un
                    <br />
                    <span className="italic text-wine">
                      actif <FlipWords words={flipWords} className="text-wine" />
                    </span>
                  </motion.h1>
                  <motion.p
                    {...reveal(0.16)}
                    className="mt-10 max-w-xl text-base md:text-lg font-light leading-relaxed text-ink/70 text-pretty"
                  >
                    Estimation certifiee basee sur le marche secondaire reel.{" "}
                    <br className="hidden sm:block" />
                    Score de Confiance, Score de Liquidite et rapport opposable{" "}
                    <br className="hidden sm:block" />
                    pour succession, assurance et gestion de patrimoine.
                  </motion.p>

                  {/* Proposition de valeur forte */}
                  <motion.ul {...reveal(0.22)} className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.7rem] uppercase tracking-[0.22em] text-ink/60">
                    <li className="flex items-center gap-2.5">
                      <span aria-hidden className="size-1.5 rotate-45 bg-gold" />
                      Donnees marche reel
                    </li>
                    <li className="flex items-center gap-2.5">
                      <span aria-hidden className="size-1.5 rotate-45 bg-gold" />
                      Score de Liquidite exclusif
                    </li>
                  </motion.ul>

                  <motion.div {...reveal(0.28)} className="mt-12 flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-10">
                    <Link href="/dashboard" className={btnPrimary}>
                      Valoriser ma cave
                    </Link>
                    <Link href="#comment-ca-marche" className={btnGhost}>
                      Comment ça marche
                    </Link>
                  </motion.div>
                </div>

                {/* Planche photo encadrée, sceau et relevé qui débordent du cadre */}
                <motion.div {...reveal(0.2, 32)} className="lg:col-span-5 relative mx-auto w-full max-w-md lg:max-w-none">
                  <div className="relative aspect-[4/5] border border-ink/15 p-3 sm:p-4">
                    <div className="relative h-full w-full overflow-hidden">
                      <Image
                        src="https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?q=80&w=2940&auto=format&fit=crop"
                        alt="Cave a vin prestigieuse"
                        fill
                        sizes="(min-width: 1024px) 480px, 90vw"
                        className="object-cover"
                        draggable={false}
                      />
                      <div className="absolute inset-0 bg-linear-to-t from-ink/50 via-transparent to-transparent" />
                    </div>
                  </div>
                  <Seal className="absolute -top-10 -right-4 sm:-right-10 size-28 sm:size-32 text-wine" />

                  <dl className="relative -mt-24 ml-6 sm:-ml-12 mr-6 sm:mr-12 bg-ink text-paper px-6 py-5 sm:px-8 sm:py-6 shadow-[0_30px_60px_-20px_rgb(23_18_15/0.45)]">
                    {heroStats.map((s, i) => (
                      <div
                        key={s.label}
                        className={`grid grid-cols-[1fr_auto] items-center gap-x-4 py-3 ${i > 0 ? "border-t border-paper/10" : ""}`}
                      >
                        <dt className="text-[0.62rem] uppercase tracking-[0.24em] text-gold">{s.label}</dt>
                        <dd className="row-span-2 font-display text-2xl sm:text-3xl font-light tabular-nums whitespace-nowrap">{s.value}</dd>
                        <dd className="text-xs text-paper/50 mt-1 font-light">{s.hint}</dd>
                      </div>
                    ))}
                  </dl>
                </motion.div>
              </div>
            </section>

            <FeaturedBottlesSection />
            <CategoriesSection />
            <FeaturesSection />
            <HowItWorks />
            <ReportExampleSection />
            <TestimonialsSection />
            <PricingSection />
            <FAQSection />
            <CTASection />
            <Footer />
          </div>
        </ScrollExpandMedia>
      </div>
    </MotionConfig>
  );
}
