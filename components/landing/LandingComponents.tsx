"use client";
import React from 'react';
import { 
  BarChart, 
  ShieldCheck, 
  Globe,
  Check,
  X,
  TrendingUp,
  
  
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

// Features Section
const features = [
  {
    title: "Real-Time Market Valuation",
    description: "Our proprietary algorithm aggregates data from Liv-ex, Wine-Searcher, and global auction houses to give you the true 'Market Price'.",
    icon: TrendingUp,
  },
  {
    title: "Blockchain-Verified Provenance",
    description: "Every bottle's history is immutably recorded, ensuring authenticity and increasing resale value in the secondary market.",
    icon: ShieldCheck,
  },
  {
    title: "Portfolio Management",
    description: "Track your collection's performance against market indices anywhere, anytime. Visualize your asset allocation by region and vintage.",
    icon: BarChart,
  },
  {
    title: "Global Liquidity Access",
    description: "Instantly assess market depth. When you're ready to sell, connect with a global network of verified buyers.",
    icon: Globe,
  },
];

export function FeaturesSection() {
  return (
    <section className="py-24 bg-prestige-dark-green relative overflow-hidden">
      {/* Background Elements */}
      <div className="absolute top-0 left-0 w-full h-px bg-linear-to-r from-transparent via-prestige-gold/20 to-transparent" />
      
      <div className="container mx-auto px-4 md:px-6 relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-3xl md:text-5xl font-bold text-white mb-6 tracking-tight">
            Institutional-Grade <span className="text-prestige-gold font-serif italic">Wine Analytics</span>
          </h2>
          <p className="text-lg text-gray-400 font-light">
            Bringing the rigor of financial markets to the world of fine wine. 
            We provide the transparency and data needed to treat your cellar as a serious asset class.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
          {features.map((feature, idx) => (
            <div key={idx} className="group p-6 rounded-2xl bg-white/5 border border-white/10 hover:border-prestige-gold/30 hover:bg-white/10 transition-all duration-300">
              <div className="w-12 h-12 bg-prestige-gold/10 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <feature.icon className="w-6 h-6 text-prestige-gold" />
              </div>
              <h3 className="text-xl font-semibold text-white mb-3">{feature.title}</h3>
              <p className="text-gray-400 text-sm leading-relaxed">
                {feature.description}
              </p>
            </div>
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
    <section className="py-24 bg-neutral-900 border-t border-white/5">
      <div className="container mx-auto px-4 md:px-6">
         <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">How It Works</h2>
            <p className="text-gray-400">Streamlined for serious collectors.</p>
         </div>
         <div className="grid md:grid-cols-3 gap-8 relative">
             <div className="hidden md:block absolute top-1/2 left-0 w-full h-0.5 bg-linear-to-r from-transparent via-prestige-gold/20 to-transparent -translate-y-1/2 z-0" />
             
             {steps.map((step, i) => (
                 <div key={i} className="relative z-10 bg-neutral-900 p-4 text-center">
                     <div className="w-12 h-12 mx-auto bg-prestige-dark-green border border-prestige-gold text-prestige-gold rounded-full flex items-center justify-center font-bold text-xl mb-6 shadow-[0_0_15px_rgba(212,175,55,0.2)]">
                         {i + 1}
                     </div>
                     <h3 className="text-xl font-bold text-white mb-2">{step.title}</h3>
                     <p className="text-gray-400">{step.desc}</p>
                 </div>
             ))}
         </div>
      </div>
    </section>
  );
}

// Comparison Section
export function ComparisonSection() {
    return (
        <section className="py-24 bg-prestige-dark-green relative">
            <div className="container mx-auto px-4 md:px-6">
                <div className="text-center max-w-3xl mx-auto mb-16">
                    <h2 className="text-3xl md:text-5xl font-bold text-white mb-6">
                        Why Choose <span className="text-prestige-gold font-serif italic">Prestige Bottles</span>?
                    </h2>
                    <p className="text-lg text-gray-400 font-light">
                        See how we stack up against the competition.
                    </p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-white/10">
                                <th className="p-4 text-gray-400 font-normal">Feature</th>
                                <th className="p-4 text-prestige-gold font-bold text-xl font-serif italic">Prestige Bottles</th>
                                <th className="p-4 text-gray-500 font-medium">Oeni / Traditional Brokers</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            <tr>
                                <td className="p-4 text-white font-medium">Valuation Data Source</td>
                                <td className="p-4 text-gray-300">Real-time API (Liv-ex, Wine-Searcher)</td>
                                <td className="p-4 text-gray-500">Manual / Outdated Lists</td>
                            </tr>
                             <tr>
                                <td className="p-4 text-white font-medium">Transparency</td>
                                <td className="p-4 text-gray-300">100% Transparent Fee Structure</td>
                                <td className="p-4 text-gray-500">Hidden Broker Fees</td>
                            </tr>
                             <tr>
                                <td className="p-4 text-white font-medium">Technology</td>
                                <td className="p-4 text-gray-300">AI-Driven Analytics & Blockchain</td>
                                <td className="p-4 text-gray-500">Spreadsheets & Paper</td>
                            </tr>
                             <tr>
                                <td className="p-4 text-white font-medium">Liquidity</td>
                                <td className="p-4 text-gray-300">Global Buyer Network Access</td>
                                <td className="p-4 text-gray-500">Limited Local Network</td>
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
        <section className="py-24 bg-neutral-900 border-t border-white/5">
             <div className="container mx-auto px-4 md:px-6">
                <div className="text-center max-w-3xl mx-auto mb-16">
                    <h2 className="text-3xl md:text-5xl font-bold text-white mb-6">
                        Simple, Transparent <span className="text-prestige-gold font-serif italic">Pricing</span>
                    </h2>
                    <p className="text-lg text-gray-400 font-light">
                        Choose the plan that fits your collection size and investment goals.
                    </p>
                </div>

                <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
                    {/* Free Plan */}
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-8 flex flex-col hover:border-prestige-gold/30 transition-colors">
                        <div className="mb-4">
                            <h3 className="text-xl font-semibold text-white">Collector</h3>
                            <div className="text-3xl font-bold text-white mt-2">Free<span className="text-sm font-normal text-gray-400">/forever</span></div>
                            <p className="text-sm text-gray-400 mt-2">Essential tools for every collector.</p>
                        </div>
                        <ul className="space-y-3 mb-8 flex-1">
                            {['Basic Portfolio Tracking', 'Manual Valuation Updates', 'Community Access'].map((feat, i) => (
                                <li key={i} className="flex items-center text-sm text-gray-300">
                                    <Check className="w-4 h-4 text-prestige-gold mr-2" /> {feat}
                                </li>
                            ))}
                             {['Real-time Market Data', 'Advanced Analytics'].map((feat, i) => (
                                <li key={i} className="flex items-center text-sm text-gray-600">
                                    <X className="w-4 h-4 text-gray-600 mr-2" /> {feat}
                                </li>
                            ))}
                        </ul>
                        <Button variant="outline" className="w-full border-white/20 text-white hover:bg-white/10">Get Started</Button>
                    </div>

                    {/* Pro Plan */}
                    <div className="rounded-2xl border border-prestige-gold/50 bg-prestige-gold/5 p-8 flex flex-col relative scale-105 shadow-2xl shadow-prestige-gold/10">
                        <div className="absolute top-0 right-0 bg-prestige-gold text-prestige-dark-green text-xs font-bold px-3 py-1 rounded-bl-xl rounded-tr-xl">RECOMMENDED</div>
                        <div className="mb-4">
                            <h3 className="text-xl font-semibold text-white">Investor</h3>
                            <div className="text-3xl font-bold text-white mt-2">£9.99<span className="text-sm font-normal text-gray-400">/mo</span></div>
                            <p className="text-sm text-gray-400 mt-2">For serious investment portfolios.</p>
                        </div>
                        <ul className="space-y-3 mb-8 flex-1">
                            {['Real-time Market Valuation', 'Advanced Analytics & Trends', 'Portfolio Performance Reports', 'Priority Support', 'Access to Marketplace'].map((feat, i) => (
                                <li key={i} className="flex items-center text-sm text-white">
                                    <Check className="w-4 h-4 text-prestige-gold mr-2" /> {feat}
                                </li>
                            ))}
                        </ul>
                        <Button className="w-full bg-prestige-gold text-prestige-dark-green hover:bg-prestige-gold-muted font-bold">Start Free Trial</Button>
                    </div>
                </div>
                
                <div className="max-w-4xl mx-auto mt-12 p-6 rounded-xl bg-white/5 border border-white/10 text-center">
                    <p className="text-gray-400 text-sm">
                        <span className="text-white font-bold">Marketplace Fee:</span> A transparent <span className="text-prestige-gold">2.5%</span> transaction fee applies only when you successfully sell a bottle through our platform. No listing fees.
                    </p>
                </div>
             </div>
        </section>
    )
}

// Footer
export function Footer() {
    return (
      <footer className="py-12 border-t border-white/5 bg-prestige-dark-green relative overflow-hidden">
        <div className="absolute inset-0 bg-white/5 grain opacity-10 pointer-events-none" />
        <div className="container mx-auto px-4 md:px-6 relative z-10">
          <div className="flex flex-col md:flex-row justify-between items-start gap-12">
            
            <div className="space-y-4 max-w-sm">
              <h4 className="text-xl font-bold font-serif text-white tracking-tight">PrestigeBottles</h4>
              <p className="text-sm text-gray-400 font-light">
                The premier platform for fine wine valuation and asset management. 
              </p>
              <div className="flex gap-4">
                 {/* Social placeholders */}
                 <div className="w-8 h-8 rounded-full border border-white/10 hover:bg-white/10 cursor-pointer transition-colors" />
                 <div className="w-8 h-8 rounded-full border border-white/10 hover:bg-white/10 cursor-pointer transition-colors" />
                 <div className="w-8 h-8 rounded-full border border-white/10 hover:bg-white/10 cursor-pointer transition-colors" />
              </div>
            </div>
  
            <div className="grid grid-cols-2 md:grid-cols-3 gap-12 text-sm">
              <div>
                <h5 className="font-medium text-white mb-4">Product</h5>
                <ul className="space-y-2 text-gray-400">
                  <li><Link href="#" className="hover:text-prestige-gold transition-colors">Pricing</Link></li>
                  <li><Link href="#" className="hover:text-prestige-gold transition-colors">Valuation</Link></li>
                  <li><Link href="#" className="hover:text-prestige-gold transition-colors">Marketplace</Link></li>
                </ul>
              </div>
              <div>
                <h5 className="font-medium text-white mb-4">Company</h5>
                <ul className="space-y-2 text-gray-400">
                  <li><Link href="#" className="hover:text-prestige-gold transition-colors">About Us</Link></li>
                  <li><Link href="#" className="hover:text-prestige-gold transition-colors">Careers</Link></li>
                  <li><Link href="#" className="hover:text-prestige-gold transition-colors">Contact</Link></li>
                </ul>
              </div>
               <div>
                <h5 className="font-medium text-white mb-4">Legal</h5>
                <ul className="space-y-2 text-gray-400">
                  <li><Link href="#" className="hover:text-prestige-gold transition-colors">Privacy</Link></li>
                  <li><Link href="#" className="hover:text-prestige-gold transition-colors">Terms</Link></li>
                </ul>
              </div>
            </div>
  
          </div>
  
          <div className="border-t border-white/5 mt-12 pt-8 text-center text-xs text-gray-500">
            <p>&copy; {new Date().getFullYear()} PrestigeBottles Inc. All rights reserved.</p>
          </div>
        </div>
      </footer>
    );
  }
