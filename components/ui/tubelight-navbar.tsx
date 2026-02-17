"use client";
import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { cn } from "@/lib/utils";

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
        "fixed bottom-0 sm:top-0 left-1/2 -translate-x-1/2 z-50 mb-6 sm:mt-6 w-auto",
        className
      )}
    >
      <div className="flex items-center gap-3 bg-black/40 border border-white/5 backdrop-blur-md py-2 px-2 rounded-full shadow-2xl">
        {items.map((item) => {
          const isActive = activeTab === item.name;

          return (
            <Link
              key={item.name}
              href={item.url}
              onClick={() => setActiveTab(item.name)}
              className={cn(
                "relative cursor-pointer text-xs sm:text-sm font-medium px-4 py-2 rounded-full transition-colors duration-300",
                "text-zinc-400 hover:text-zinc-100",
                isActive && "text-zinc-100 bg-white/10"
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
                  className="absolute inset-0 w-full bg-white/5 rounded-full z-0"
                  initial={false}
                  transition={{
                    type: "spring",
                    stiffness: 300,
                    damping: 30,
                  }}
                >
                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-8 h-1 bg-primary rounded-t-full blur-sm" />
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-12 h-6 bg-primary/20 rounded-full blur-md" />
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-4 bg-primary rounded-[50%] blur-[10px]" />
                </motion.div>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
