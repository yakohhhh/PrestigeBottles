"use client";
import React from 'react';
import { 
  Check,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { motion } from 'framer-motion';

// Features Section
const features = [
  {
    title: "Real-Time Market Valuation",
    description: "Our proprietary algorithm aggregates data from Liv-ex, Wine-Searcher, and global auction houses to give you the true 'Market Price'.",
  },
  {
    title: "Blockchain-Verified Provenance",
    description: "Every bottle's history is immutably recorded, ensuring authenticity and increasing resale value in the secondary market.",
  },
  {
    title: "Portfolio Management",
    description: "Track your collection's performance against market indices anywhere, anytime. Visualize your asset allocation by region and vintage.",
  },
  {
    title: "Global Liquidity Access",
    description: "Instantly assess market depth. When you're ready to sell, connect with a global network of verified buyers.",
  },
];

export function FeaturesSection() {
  return (
    <section className="py-24 bg-surface-bg relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-px bg-linear-to-r from-transparent via-surface-border to-transparent" />
      
      <div className="container mx-auto px-4 md:px-6 relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-20">
          <h2 className="text-3xl md:text-5xl font-bold text-charcoal mb-6 tracking-tight">
            Institutional-Grade <span className="text-wine font-serif italic">Wine Analytics</span>
          </h2>
          <p className="text-lg text-slate font-light">
            Bringing the rigor of financial markets to the world of fine wine. 
            We provide the transparency and data needed to treat your cellar as a serious asset class.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
          {features.map((feature, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, delay: idx * 0.1, ease: "easeOut" }}
              whileHover={{ y: -4 }}
              className="group relative p-8 rounded-2xl bg-surface-card border border-surface-border hover:border-wine/20 transition-all duration-500 hover:shadow-lg hover:shadow-wine/5"
            >
              {/* Top accent line */}
              <div className="absolute top-0 left-8 right-8 h-px bg-linear-to-r from-transparent via-wine/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              
              <h3 className="text-lg font-semibold text-charcoal mb-3 group-hover:text-wine transition-colors duration-300">
                {feature.title}
              </h3>
              <p className="text-slate text-sm leading-relaxed">
                {feature.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

// How It Works Section
export function HowItWorks() {
  const steps = [
    { title: "Upload Portfolio", desc: "Sync your cellar or upload a CSV." },
    { title: "Get Valuations", desc: "Instant AI-driven market pricing." },
    { title: "Track Performance", desc: "Monitor growth and market trends." },
  ];

  return (
    <section className="py-24 bg-white border-t border-surface-border">
      <div className="container mx-auto px-4 md:px-6">
         <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-charcoal mb-4">How It Works</h2>
            <p className="text-slate">Streamlined for serious collectors.</p>
         </div>
         <div className="grid md:grid-cols-3 gap-8 relative">
             <div className="hidden md:block absolute top-1/2 left-0 w-full h-0.5 bg-linear-to-r from-transparent via-surface-border to-transparent -translate-y-1/2 z-0" />
             
             {steps.map((step, i) => (
                 <motion.div
                   key={i}
                   initial={{ opacity: 0, y: 20 }}
                   whileInView={{ opacity: 1, y: 0 }}
                   viewport={{ once: true }}
                   transition={{ duration: 0.4, delay: i * 0.15 }}
                   className="relative z-10 bg-white p-4 text-center"
                 >
                     <div className="w-12 h-12 mx-auto bg-wine/5 border border-wine/20 text-wine rounded-full flex items-center justify-center font-bold text-xl mb-6">
                         {i + 1}
                     </div>
                     <h3 className="text-xl font-bold text-charcoal mb-2">{step.title}</h3>
                     <p className="text-slate">{step.desc}</p>
                 </motion.div>
             ))}
         </div>
      </div>
    </section>
  );
}

// Comparison Section
export function ComparisonSection() {
    return (
        <section className="py-24 bg-surface-bg relative">
            <div className="container mx-auto px-4 md:px-6">
                <div className="text-center max-w-3xl mx-auto mb-16">
                    <h2 className="text-3xl md:text-5xl font-bold text-charcoal mb-6">
                        Why Choose <span className="text-wine font-serif italic">Prestige Bottles</span>?
                    </h2>
                    <p className="text-lg text-slate font-light">
                        See how we stack up against the competition.
                    </p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-surface-border">
                                <th className="p-4 text-slate font-normal">Feature</th>
                                <th className="p-4 text-wine font-bold text-xl font-serif italic">Prestige Bottles</th>
                                <th className="p-4 text-slate/60 font-medium">Oeni / Traditional Brokers</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-border">
                            <tr className="hover:bg-surface-card/50 transition-colors">
                                <td className="p-4 text-charcoal font-medium">Valuation Data Source</td>
                                <td className="p-4 text-charcoal/80">Real-time API (Liv-ex, Wine-Searcher)</td>
                                <td className="p-4 text-slate/50">Manual / Outdated Lists</td>
                            </tr>
                             <tr className="hover:bg-surface-card/50 transition-colors">
                                <td className="p-4 text-charcoal font-medium">Transparency</td>
                                <td className="p-4 text-charcoal/80">100% Transparent Fee Structure</td>
                                <td className="p-4 text-slate/50">Hidden Broker Fees</td>
                            </tr>
                             <tr className="hover:bg-surface-card/50 transition-colors">
                                <td className="p-4 text-charcoal font-medium">Technology</td>
                                <td className="p-4 text-charcoal/80">AI-Driven Analytics & Blockchain</td>
                                <td className="p-4 text-slate/50">Spreadsheets & Paper</td>
                            </tr>
                             <tr className="hover:bg-surface-card/50 transition-colors">
                                <td className="p-4 text-charcoal font-medium">Liquidity</td>
                                <td className="p-4 text-charcoal/80">Global Buyer Network Access</td>
                                <td className="p-4 text-slate/50">Limited Local Network</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </section>
    );
}

// Pricing Section
export function PricingSection() {
    return (
        <section className="py-24 bg-white border-t border-surface-border">
             <div className="container mx-auto px-4 md:px-6">
                <div className="text-center max-w-3xl mx-auto mb-16">
                    <h2 className="text-3xl md:text-5xl font-bold text-charcoal mb-6">
                        Simple, Transparent <span className="text-wine font-serif italic">Pricing</span>
                    </h2>
                    <p className="text-lg text-slate font-light">
                        Choose the plan that fits your collection size and investment goals.
                    </p>
                </div>

                <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
                    {/* Free Plan */}
                    <div className="rounded-2xl border border-surface-border bg-surface-card p-8 flex flex-col hover:border-wine/20 transition-colors duration-300">
                        <div className="mb-4">
                            <h3 className="text-xl font-semibold text-charcoal">Collector</h3>
                            <div className="text-3xl font-bold text-charcoal mt-2">Free<span className="text-sm font-normal text-slate">/forever</span></div>
                            <p className="text-sm text-slate mt-2">Essential tools for every collector.</p>
                        </div>
                        <ul className="space-y-3 mb-8 flex-1">
                            {['Basic Portfolio Tracking', 'Manual Valuation Updates', 'Community Access'].map((feat, i) => (
                                <li key={i} className="flex items-center text-sm text-charcoal/80">
                                    <Check className="w-4 h-4 text-olive mr-2" /> {feat}
                                </li>
                            ))}
                             {['Real-time Market Data', 'Advanced Analytics'].map((feat, i) => (
                                <li key={i} className="flex items-center text-sm text-slate/50">
                                    <X className="w-4 h-4 text-slate/40 mr-2" /> {feat}
                                </li>
                            ))}
                        </ul>
                        <Button variant="outline" className="w-full border-surface-border text-charcoal hover:bg-surface-bg hover:border-wine/20">Get Started</Button>
                    </div>

                    {/* Pro Plan */}
                    <div className="rounded-2xl border border-wine/30 bg-wine/3 p-8 flex flex-col relative scale-105 shadow-xl shadow-wine/5">
                        <div className="absolute top-0 right-0 bg-wine text-white text-xs font-bold px-3 py-1 rounded-bl-xl rounded-tr-xl">RECOMMENDED</div>
                        <div className="mb-4">
                            <h3 className="text-xl font-semibold text-charcoal">Investor</h3>
                            <div className="text-3xl font-bold text-charcoal mt-2">£9.99<span className="text-sm font-normal text-slate">/mo</span></div>
                            <p className="text-sm text-slate mt-2">For serious investment portfolios.</p>
                        </div>
                        <ul className="space-y-3 mb-8 flex-1">
                            {['Real-time Market Valuation', 'Advanced Analytics & Trends', 'Portfolio Performance Reports', 'Priority Support', 'Access to Marketplace'].map((feat, i) => (
                                <li key={i} className="flex items-center text-sm text-charcoal">
                                    <Check className="w-4 h-4 text-olive mr-2" /> {feat}
                                </li>
                            ))}
                        </ul>
                        <Button className="w-full bg-wine text-white hover:bg-wine-hover font-bold">Start Free Trial</Button>
                    </div>
                </div>
                
                <div className="max-w-4xl mx-auto mt-12 p-6 rounded-xl bg-surface-card border border-surface-border text-center">
                    <p className="text-slate text-sm">
                        <span className="text-charcoal font-bold">Marketplace Fee:</span> A transparent <span className="text-wine font-semibold">2.5%</span> transaction fee applies only when you successfully sell a bottle through our platform. No listing fees.
                    </p>
                </div>
             </div>
        </section>
    )
}

// Footer
export function Footer() {
    return (
      <footer className="py-12 border-t border-surface-border bg-surface-card relative overflow-hidden">
        <div className="container mx-auto px-4 md:px-6 relative z-10">
          <div className="flex flex-col md:flex-row justify-between items-start gap-12">
            
            <div className="space-y-4 max-w-sm">
              <h4 className="text-xl font-bold font-serif text-charcoal tracking-tight">PrestigeBottles</h4>
              <p className="text-sm text-slate font-light">
                The premier platform for fine wine valuation and asset management. 
              </p>
              <div className="flex gap-4">
                 {/* Social placeholders */}
                 <div className="w-8 h-8 rounded-full border border-surface-border hover:bg-wine/5 hover:border-wine/20 cursor-pointer transition-colors" />
                 <div className="w-8 h-8 rounded-full border border-surface-border hover:bg-wine/5 hover:border-wine/20 cursor-pointer transition-colors" />
                 <div className="w-8 h-8 rounded-full border border-surface-border hover:bg-wine/5 hover:border-wine/20 cursor-pointer transition-colors" />
              </div>
            </div>
  
            <div className="grid grid-cols-2 md:grid-cols-3 gap-12 text-sm">
              <div>
                <h5 className="font-medium text-charcoal mb-4">Product</h5>
                <ul className="space-y-2 text-slate">
                  <li><Link href="#" className="hover:text-wine transition-colors">Pricing</Link></li>
                  <li><Link href="#" className="hover:text-wine transition-colors">Valuation</Link></li>
                  <li><Link href="#" className="hover:text-wine transition-colors">Marketplace</Link></li>
                </ul>
              </div>
              <div>
                <h5 className="font-medium text-charcoal mb-4">Company</h5>
                <ul className="space-y-2 text-slate">
                  <li><Link href="#" className="hover:text-wine transition-colors">About Us</Link></li>
                  <li><Link href="#" className="hover:text-wine transition-colors">Careers</Link></li>
                  <li><Link href="#" className="hover:text-wine transition-colors">Contact</Link></li>
                </ul>
              </div>
               <div>
                <h5 className="font-medium text-charcoal mb-4">Legal</h5>
                <ul className="space-y-2 text-slate">
                  <li><Link href="#" className="hover:text-wine transition-colors">Privacy</Link></li>
                  <li><Link href="#" className="hover:text-wine transition-colors">Terms</Link></li>
                </ul>
              </div>
            </div>
  
          </div>
  
          <div className="border-t border-surface-border mt-12 pt-8 text-center text-xs text-slate/60">
            <p>&copy; {new Date().getFullYear()} PrestigeBottles Inc. All rights reserved.</p>
          </div>
        </div>
      </footer>
    );
  }
