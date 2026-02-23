"use client";

import React from "react";
import ScrollExpandMedia from "@/components/ui/home";
import { ContainerScroll } from "@/components/ui/container-scroll-animation";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  FeaturesSection,
  HowItWorks,
  PricingSection,
  Footer,
  ComparisonSection,
} from "@/components/landing/LandingComponents";
import DemoOne from "@/components/ui/graph";

export default function HeroPage() {
  return (
    <ScrollExpandMedia
      mediaSrc="/image2.png"
      bgVideoSrc="/bg-vineyard.mp4"
      title="Prestige Bottles"
      date="Certified Valuation Platform"
      scrollToExpand="Scroll to enter"
      textBlend={false}
    >
      <div className="flex flex-col overflow-hidden min-h-screen bg-surface-bg scroll-smooth">
        <ContainerScroll
          titleComponent={
            <>
              <div className="flex items-center justify-center mb-6">
                <span className="px-3 py-1 rounded-full border border-wine/20 bg-wine/5 text-wine text-xs font-medium uppercase tracking-widest">
                  Certified Valuation Platform
                </span>
              </div>
              <h1 className="text-4xl md:text-7xl font-semibold text-charcoal mb-6 tracking-tight leading-[1.1]">
                Turn Your Wine Cellar Into <br />
                <span className="font-serif italic text-wine">
                  A Defendable Asset
                </span>
              </h1>
              <p className="mt-4 mb-8 text-base md:text-xl font-light text-slate max-w-xl mx-auto leading-relaxed">
                Certified secondary market valuation for inheritance, insurance, and investment portfolios.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-10">
                <Link href="/dashboard">
                  <Button size="lg" className="rounded-full bg-wine hover:bg-wine-hover text-white font-bold text-base px-8 h-12 shadow-lg shadow-wine/20 transition-all">
                    View Dashboard <ArrowRight className="ml-2 w-4 h-4" />
                  </Button>
                </Link>
                <Button variant="outline" size="lg" className="rounded-full border-surface-border text-charcoal hover:bg-surface-card hover:border-wine/20 h-12 px-8">
                  Our Methodology
                </Button>
              </div>
            </>
          }
        >
          <div className="w-full h-full relative bg-surface-card rounded-2xl overflow-hidden group">
            <Image
              src="https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?q=80&w=2940&auto=format&fit=crop"
              alt="Premium Wine Bottle Valuation"
              fill
              className="object-cover opacity-90 transition-transform duration-700 group-hover:scale-105"
              draggable={false}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-charcoal/80 via-charcoal/30 to-transparent" />
            <div className="absolute bottom-10 left-10 right-10 flex gap-4">
              <div className="bg-white/90 backdrop-blur-xl border border-surface-border p-4 rounded-xl flex-1 shadow-xl">
                <div className="text-xs text-wine uppercase tracking-wider font-bold">Asset Valuation</div>
                <div className="text-2xl font-mono text-charcoal mt-1">€45,200</div>
                <div className="text-xs text-slate mt-1">Domaine de la Romanée-Conti 2015</div>
              </div>
              <div className="bg-white/90 backdrop-blur-xl border border-surface-border p-4 rounded-xl flex-1 hidden md:block shadow-xl">
                <div className="text-xs text-gold uppercase tracking-wider font-bold">Liquidity Score</div>
                <div className="text-2xl font-mono text-olive mt-1">98/100</div>
                <div className="text-xs text-slate mt-1">High Demand • Global Market</div>
              </div>
            </div>
          </div>
        </ContainerScroll>

        <FeaturesSection />
        <DemoOne />
        <HowItWorks />
        <ComparisonSection />
        <PricingSection />
        <Footer />
      </div>
    </ScrollExpandMedia>
  );
}
