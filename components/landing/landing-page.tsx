"use client";

import { MotionConfig } from "framer-motion";
import { isFeatureEnabled } from "@/lib/features";
import { Hero } from "@/components/landing/hero";
import {
  CTASection,
  FAQSection,
  Footer,
  MethodSection,
  PricingSection,
  ReportSection,
  StorySection,
} from "@/components/landing/LandingComponents";

/**
 * Landing (DIRECTION.md, « Récit de défilement ») : la vidéo, puis le problème, la solution et
 * la preuve racontés par une bouteille, puis la méthode, les tarifs et la FAQ.
 */
export function LandingPage() {
  return (
    // reducedMotion="user" : toutes les animations framer-motion respectent prefers-reduced-motion.
    <MotionConfig reducedMotion="user">
      <main className="bg-night">
        {/* Le hero reste collé pendant que le récit monte par-dessus ; il se libère avec lui. */}
        <div className="relative">
          <Hero />
          <StorySection />
        </div>
        <MethodSection />
        {/* Rapports gelés (#189). */}
        {isFeatureEnabled("reports") && <ReportSection />}
        <PricingSection />
        <FAQSection />
        <CTASection />
      </main>
      <Footer />
    </MotionConfig>
  );
}
