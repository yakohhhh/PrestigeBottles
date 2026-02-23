"use client";

import Image from "next/image";
import { Component as RealTimeAnalytics } from "@/components/ui/real-time-analytics";

export default function DemoOne() {
  return (
    <section className="py-24 bg-surface-bg border-t border-surface-border">
      <div className="container mx-auto px-4 md:px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-3xl mx-auto">
            <span className="inline-flex px-3 py-1 rounded-full border border-wine/20 bg-wine/5 text-wine text-xs font-medium uppercase tracking-widest">
              Live analytics
            </span>

            <h2 className="mt-6 text-3xl md:text-5xl font-bold text-charcoal mb-6 tracking-tight">
              Visualize your portfolio activity in real time
            </h2>

            <p className="text-lg text-slate font-light leading-relaxed">
              A clean, institutional-grade view of live performance—built for collectors and investors.
            </p>
          </div>

          {/* ONE premium card */}
          <div className="mt-14 rounded-4xl bg-white/60 border border-surface-border backdrop-blur-md shadow-xl overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-5">
              {/* Left media */}
              <div className="lg:col-span-2 relative min-h-[320px]">
                <Image
                  src="/image1.png"
                  alt="Wine bottle"
                  fill
                  className="object-cover"
                  priority={false}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-charcoal/45 via-charcoal/10 to-transparent" />

                {/* Floating KPIs */}
                <div className="absolute bottom-5 left-5 right-5 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white/85 border border-surface-border backdrop-blur-md p-3 shadow-lg">
                    <div className="text-[10px] uppercase tracking-widest text-slate">Market Value</div>
                    <div className="mt-1 text-lg font-mono font-semibold text-charcoal">€45,231</div>
                  </div>
                  <div className="rounded-2xl bg-white/85 border border-surface-border backdrop-blur-md p-3 shadow-lg">
                    <div className="text-[10px] uppercase tracking-widest text-slate">Liquidity</div>
                    <div className="mt-1 text-lg font-mono font-semibold text-olive">98/100</div>
                  </div>
                </div>
              </div>

              {/* Right graph */}
              <div className="lg:col-span-3 p-6 md:p-8 bg-white/40">
                <RealTimeAnalytics />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
