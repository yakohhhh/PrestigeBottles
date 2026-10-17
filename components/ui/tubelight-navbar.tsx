"use client";
import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { CartButton } from "@/components/cart/cart-button";

interface NavItem {
  name: string;
  url: string;
  icon?: React.ReactNode;
}

interface NavBarProps {
  items: NavItem[];
  className?: string;
}

export function NavBar({ items, className }: NavBarProps) {
  const [activeTab, setActiveTab] = useState(items[0].name);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <div
      className={cn(
        // `bottom-0` et `sm:top-0` sont deux propriétés distinctes : sans
        // `sm:bottom-auto`, le conteneur garde les deux et s'étire sur toute la
        // hauteur du viewport, interceptant les clics dans une colonne invisible.
        "fixed bottom-0 sm:bottom-auto sm:top-0 left-1/2 -translate-x-1/2 z-50 mb-6 sm:mb-0 sm:mt-6 w-auto",
        className
      )}
    >
      <div className="flex items-center gap-3 bg-white/90 border border-surface-border backdrop-blur-md py-2 px-2 rounded-full shadow-lg">
        <Link href="/" className="flex items-center gap-2 pl-2 pr-1 shrink-0">
          <Image src="/assets/logo.jpg" alt="Prestige Bottles" width={28} height={28} className="rounded-md" />
          {!isMobile && <span className="text-sm font-semibold text-charcoal whitespace-nowrap">Prestige Bottles</span>}
        </Link>
        <div className="w-px h-5 bg-surface-border shrink-0" />
        {items.map((item) => {
          const isActive = activeTab === item.name;

          return (
            <Link
              key={item.name}
              href={item.url}
              onClick={() => setActiveTab(item.name)}
              className={cn(
                "relative cursor-pointer text-xs sm:text-sm font-medium px-4 py-2 rounded-full transition-colors duration-300",
                "text-slate hover:text-charcoal",
                isActive && "text-wine bg-wine/8"
              )}
            >
              <span className="relative z-10 flex items-center gap-2">
                {item.icon}
                {!isMobile && item.name}
                {isMobile && !item.icon && item.name}
              </span>
              {isActive && (
                <motion.div
                  layoutId="lamp"
                  className="absolute inset-0 w-full bg-wine/5 rounded-full z-0"
                  initial={false}
                  transition={{
                    type: "spring",
                    stiffness: 300,
                    damping: 30,
                  }}
                >
                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-8 h-1 bg-wine rounded-t-full blur-sm" />
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-12 h-6 bg-wine/20 rounded-full blur-md" />
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-4 bg-wine rounded-[50%] blur-[10px]" />
                </motion.div>
              )}
            </Link>
          );
        })}
        <div className="w-px h-5 bg-surface-border shrink-0" />
        <CartButton className="mr-1" />
      </div>
    </div>
  );
}
