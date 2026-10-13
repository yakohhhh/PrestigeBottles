"use client";

import { MotionConfig } from "framer-motion";
import ScrollExpandMedia from "@/components/ui/home";
import { ContainerScroll } from "@/components/ui/container-scroll-animation";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowRight, Shield, Droplets } from "lucide-react";
import { FlipWords } from "@/components/ui/flip-words";
import {
  pressable,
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

export function LandingPage() {
  const flipWords = ["patrimonial", "d'exception", "certifie", "mesurable"];

  return (
    // reducedMotion="user" : toutes les animations framer-motion respectent prefers-reduced-motion.
    <MotionConfig reducedMotion="user">
      <ScrollExpandMedia
        mediaSrc="/image2.png"
        bgImageSrc="/image2.png"
        bgVideoSrc="/bg-vineyard.mp4"
        title="Prestige Bottles"
        date="Valorisation Patrimoniale de Caves a Vin"
        scrollToExpand="Scroll pour entrer"
        textBlend={false}
      >
        <div className="flex flex-col overflow-hidden min-h-screen bg-surface-bg">
          <ContainerScroll
            titleComponent={
              <div className="px-4">
                <p className="text-xs uppercase tracking-[0.25em] text-gold font-medium mb-6">
                  Valorisation Patrimoniale Certifiee
                </p>
                <h1 className="text-3xl sm:text-4xl md:text-6xl lg:text-7xl font-semibold text-charcoal mb-6 tracking-tight leading-[1.1]">
                  Votre cave a vin est un
                  <br />
                  <span className="font-serif italic text-wine">
                    actif <FlipWords words={flipWords} className="text-wine" />
                  </span>
                </h1>
                <p className="mt-4 mb-4 text-sm sm:text-base md:text-lg text-slate max-w-2xl mx-auto leading-relaxed">
                  Estimation certifiee basee sur le marche secondaire reel.
                  <br className="hidden sm:block" />
                  Score de Confiance, Score de Liquidite et rapport opposable
                  <br className="hidden sm:block" />
                  pour succession, assurance et gestion de patrimoine.
                </p>

                {/* Proposition de valeur forte */}
                <div className="flex items-center justify-center gap-4 mb-8">
                  <div className="flex items-center gap-1.5 text-xs text-slate">
                    <Shield className="w-3.5 h-3.5 text-wine" />
                    <span>Donnees marche reel</span>
                  </div>
                  <div className="w-px h-3 bg-surface-border" />
                  <div className="flex items-center gap-1.5 text-xs text-slate">
                    <Droplets className="w-3.5 h-3.5 text-gold" />
                    <span>Score de Liquidite exclusif</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-10">
                  <Button
                    asChild
                    size="lg"
                    className={`bg-wine hover:bg-wine-hover text-white font-semibold px-8 h-12 w-full sm:w-auto ${pressable}`}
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
                    className={`border-surface-border text-charcoal hover:bg-surface-bg h-12 px-8 w-full sm:w-auto ${pressable}`}
                  >
                    <Link href="#comment-ca-marche">Comment ça marche</Link>
                  </Button>
                </div>
              </div>
            }
          >
            <div className="w-full h-full relative rounded-2xl overflow-hidden">
              <Image
                src="https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?q=80&w=2940&auto=format&fit=crop"
                alt="Cave a vin prestigieuse"
                fill
                sizes="(min-width: 1024px) 1024px, 100vw"
                className="object-cover"
                draggable={false}
              />
              <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/20 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 sm:bottom-8 sm:left-8 sm:right-8 flex gap-3 sm:gap-4">
                <div className="bg-white/95 backdrop-blur-sm p-3 sm:p-4 rounded-lg flex-1">
                  <div className="text-[10px] text-wine uppercase tracking-widest font-semibold">
                    Valeur Estimee
                  </div>
                  <div className="text-xl sm:text-2xl font-semibold text-charcoal mt-1">
                    48 750 EUR
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate mt-1">
                    326 bouteilles - 87 references
                  </div>
                </div>
                <div className="bg-white/95 backdrop-blur-sm p-3 sm:p-4 rounded-lg flex-1 hidden sm:block">
                  <div className="text-[10px] text-gold uppercase tracking-widest font-semibold">
                    Score de Confiance
                  </div>
                  <div className="text-xl sm:text-2xl font-semibold text-charcoal mt-1">
                    87/100
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate mt-1">
                    Donnees marche secondaire verifiees
                  </div>
                </div>
                <div className="bg-white/95 backdrop-blur-sm p-3 sm:p-4 rounded-lg flex-1 hidden md:block">
                  <div className="text-[10px] text-wine uppercase tracking-widest font-semibold">
                    Score de Liquidite
                  </div>
                  <div className="text-xl sm:text-2xl font-semibold text-charcoal mt-1">
                    78/100
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate mt-1">
                    Vendabilite mesuree sur le marche
                  </div>
                </div>
              </div>
            </div>
          </ContainerScroll>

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
    </MotionConfig>
  );
}
