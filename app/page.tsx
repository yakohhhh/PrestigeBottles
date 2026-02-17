"use client";
import React from "react";
import { ContainerScroll } from "@/components/ui/container-scroll-animation";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { FeaturesSection, HowItWorks, PricingSection, Footer, ComparisonSection } from "@/components/landing/LandingComponents";

export default function HeroPage() {
  return (
    <div className="flex flex-col overflow-hidden min-h-screen bg-prestige-dark-green scroll-smooth">
      <ContainerScroll
        titleComponent={
          <>
            <div className="flex items-center justify-center mb-6">
               <span className="px-3 py-1 rounded-full border border-prestige-gold/30 bg-prestige-gold/10 text-prestige-gold text-xs font-medium uppercase tracking-widest">
                 Certified Valuation Platform
               </span>
            </div>
            <h1 className="text-4xl md:text-7xl font-semibold text-white mb-6 tracking-tight leading-[1.1]">
              Turn Your Wine Cellar Into <br />
              <span className="font-serif italic text-prestige-gold">
                A Defendable Asset
              </span>
            </h1>
            <p className="mt-4 mb-8 text-base md:text-xl font-light text-gray-400 max-w-xl mx-auto leading-relaxed">
              Certified secondary market valuation for inheritance, insurance, and investment portfolios.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-10">
               <Link href="/dashboard">
                 <Button size="lg" className="rounded-full bg-prestige-gold hover:bg-prestige-gold-muted text-prestige-dark-green font-bold text-base px-8 h-12 shadow-[0_0_20px_rgba(197,169,111,0.3)] transition-all">
                   View Dashboard <ArrowRight className="ml-2 w-4 h-4"/>
                 </Button>
               </Link>
               <Button variant="outline" size="lg" className="rounded-full border-white/10 text-gray-300 hover:bg-white/5 hover:text-white hover:border-white/30 h-12 px-8 backdrop-blur-md">
                 Our Methodology
               </Button>
            </div>
          </>
        }
      >
        <div className="w-full h-full relative bg-gray-900 rounded-2xl overflow-hidden group">
             {/* Premium Wine Bottle Image */}
             <Image
                src="https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?q=80&w=2940&auto=format&fit=crop"
                alt="Premium Wine Bottle Valuation"
                fill
                className="object-cover opacity-90 transition-transform duration-700 group-hover:scale-105"
                draggable={false}
              />
              <div className="absolute inset-0 bg-linear-to-t from-[#0D1612] via-transparent to-transparent opacity-80" />
              
              {/* Overlay Mock UI Elements for "Fintech" feel */}
              <div className="absolute bottom-10 left-10 right-10 flex gap-4">
                 <div className="bg-[#2C2621]/80 backdrop-blur-xl border border-[#D4AF37]/20 p-4 rounded-xl flex-1 shadow-2xl">
                    <div className="text-xs text-[#D4AF37] uppercase tracking-wider font-bold">Asset Valuation</div>
                    <div className="text-2xl font-mono text-white mt-1">€45,200</div>
                    <div className="text-xs text-gray-400 mt-1">Domaine de la Romanée-Conti 2015</div>
                 </div>
                 <div className="bg-[#2C2621]/80 backdrop-blur-xl border border-[#D4AF37]/20 p-4 rounded-xl flex-1 hidden md:block shadow-2xl">
                    <div className="text-xs text-[#D4AF37] uppercase tracking-wider">Liquidity Score</div>
                    <div className="text-2xl font-mono text-emerald-400 mt-1">98/100</div>
                    <div className="text-xs text-gray-400 mt-1">High Demand • Global Market</div>
                 </div>
              </div>
        </div>
      </ContainerScroll>
      
      <FeaturesSection />
      
      <HowItWorks />

      <ComparisonSection />

      <PricingSection />

      <Footer />
    </div>
  );
}
