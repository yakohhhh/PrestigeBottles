"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cormorant_Garamond } from "next/font/google";
import * as Dialog from "@radix-ui/react-dialog";
import { motion, MotionConfig } from "framer-motion";
import { cn } from "@/lib/utils";
import { CartButton } from "@/components/cart/cart-button";
import { isFeatureEnabled } from "@/lib/features";

const display = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500"] });

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

// Ancres absolues : elles fonctionnent aussi depuis les pages légales.
const links = [
  { label: "Catalogue", href: "/products" },
  { label: "Grands crus", href: "/#grands-crus" },
  { label: "La méthode", href: "/#comment-ca-marche" },
  { label: "Tarifs", href: "/#tarifs" },
];

function Wordmark({ className, light }: { className?: string; light: boolean }) {
  return (
    <Link href="/" aria-label="Prestige Bottles, accueil" className={cn("group flex flex-col items-center", className)}>
      <span className={cn(display.className, "whitespace-nowrap text-base sm:text-2xl leading-none uppercase tracking-[0.24em] pl-[0.24em] sm:tracking-[0.32em] sm:pl-[0.32em]")}>
        Prestige Bottles
      </span>
      <span className={cn("mt-1.5 hidden sm:flex items-center gap-2 whitespace-nowrap text-[0.55rem] uppercase tracking-[0.45em] pl-[0.45em] transition-colors duration-500", light ? "text-white/85" : "text-gold")}>
        <span className="h-px w-5 bg-current opacity-60 transition-[width] duration-500 ease-out-strong group-hover:w-8" />
        Valorisation de grands vins
        <span className="h-px w-5 bg-current opacity-60 transition-[width] duration-500 ease-out-strong group-hover:w-8" />
      </span>
    </Link>
  );
}

// Lien en petites capitales, souligné d'un filet or qui s'ouvre depuis le centre.
const navLink =
  "relative py-2 text-[0.68rem] uppercase tracking-[0.24em] transition-colors duration-300 " +
  "after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-gold after:origin-center after:scale-x-0 " +
  "after:transition-transform after:duration-500 after:ease-out-strong hover:after:scale-x-100 focus-visible:after:scale-x-100 focus-visible:outline-none";

export function SiteHeader() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      // Se retire en descendant, revient dès qu'on remonte.
      setHidden(y > 160 && y > lastY);
      lastY = y;
    };
    // Position initiale (page rechargée en cours de défilement) lue à la
    // prochaine image : pas de mise à jour d'état pendant l'effet.
    const frame = requestAnimationFrame(onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Transparent uniquement au-dessus du hero sombre de l'accueil.
  const overHero = pathname === "/" && !scrolled;

  return (
    <MotionConfig reducedMotion="user">
      <header
        className={cn(
          // Retiré en descendant, il revient dès qu'il reçoit le focus clavier.
          "fixed inset-x-0 top-0 z-50 focus-within:translate-y-0 transition-[background-color,color,border-color,translate] duration-500 ease-out-strong motion-reduce:transition-none",
          // Voile dégradé plus haut que la barre : lisible sur la vidéo, sans arête visible.
          "border-b before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:-z-10 before:h-48",
          "before:bg-linear-to-b before:from-black/65 before:via-black/30 before:to-transparent before:transition-opacity before:duration-500",
          overHero
            ? "border-transparent text-white [text-shadow:0_1px_12px_rgb(0_0_0/0.4)]"
            : "border-surface-border bg-surface-bg/92 text-charcoal backdrop-blur-md before:opacity-0",
          hidden && !open && "-translate-y-full"
        )}
      >
        {/* Colonnes latérales égales et compressibles : le logo reste au centre exact de la page. */}
        <div className="mx-auto grid h-20 max-w-7xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-6 px-5 sm:px-8">
          {/* Gauche : navigation (desktop) / menu (mobile) */}
          <nav aria-label="Navigation principale" className="hidden xl:flex items-center gap-6 whitespace-nowrap">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className={cn(navLink, overHero ? "text-white" : "text-slate hover:text-charcoal")}>
                {l.label}
              </Link>
            ))}
          </nav>

          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger
              aria-label="Ouvrir le menu"
              className="xl:hidden -ml-2 flex h-11 w-11 flex-col items-start justify-center gap-[7px] pl-2"
            >
              <span className="h-px w-6 bg-current" />
              <span className="h-px w-4 bg-current" />
            </Dialog.Trigger>

            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-[60] bg-charcoal data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out duration-300" />
              <Dialog.Content className="fixed inset-0 z-[61] flex flex-col text-white focus:outline-none">
                <Dialog.Title className="sr-only">Menu</Dialog.Title>
                <div className="flex h-20 items-center justify-between px-5 sm:px-8">
                  <Dialog.Close aria-label="Fermer le menu" className="-ml-2 relative h-11 w-11">
                    <span className="absolute left-2 top-1/2 h-px w-6 rotate-45 bg-current" />
                    <span className="absolute left-2 top-1/2 h-px w-6 -rotate-45 bg-current" />
                  </Dialog.Close>
                  <span className={cn(display.className, "uppercase tracking-[0.32em] text-lg")}>Prestige Bottles</span>
                  <span className="w-11" />
                </div>

                <nav aria-label="Navigation principale" className="flex flex-1 flex-col justify-center px-8 sm:px-14">
                  {links.map((l, i) => (
                    <motion.div
                      key={l.href}
                      initial={{ opacity: 0, transform: "translateY(18px)" }}
                      animate={{ opacity: 1, transform: "translateY(0px)" }}
                      transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.08 + i * 0.06 }}
                      className="border-b border-white/10"
                    >
                      <Link
                        href={l.href}
                        onClick={() => setOpen(false)}
                        className="group flex items-baseline gap-5 py-5"
                      >
                        <span className="text-[0.6rem] tracking-[0.3em] text-gold">0{i + 1}</span>
                        <span className={cn(display.className, "text-4xl sm:text-5xl italic transition-colors duration-300 group-hover:text-gold")}>
                          {l.label}
                        </span>
                      </Link>
                    </motion.div>
                  ))}
                </nav>

                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.35 }}
                  className="flex flex-col gap-3 px-8 pb-10 sm:px-14"
                >
                  <Link
                    href="/dashboard"
                    onClick={() => setOpen(false)}
                    className="flex h-12 items-center justify-center bg-gold text-[0.7rem] uppercase tracking-[0.28em] text-charcoal transition-colors hover:bg-white"
                  >
                    Valoriser ma cave
                  </Link>
                  <Link
                    href="/login"
                    onClick={() => setOpen(false)}
                    className="flex h-12 items-center justify-center border border-white/25 text-[0.7rem] uppercase tracking-[0.28em] transition-colors hover:border-white"
                  >
                    Espace client
                  </Link>
                </motion.div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>

          <Wordmark className="col-start-2" light={overHero} />

          {/* Droite : panier, accès client + CTA */}
          <div className="flex items-center justify-end gap-4 sm:gap-7">
            {isFeatureEnabled("cart") && <CartButton className={overHero ? "text-white hover:bg-white/10 hover:text-white" : undefined} />}
            <Link
              href="/login"
              className={cn(navLink, "hidden sm:block whitespace-nowrap", overHero ? "text-white" : "text-slate hover:text-charcoal")}
            >
              Espace client
            </Link>
            <Link
              href="/dashboard"
              className={cn(
                "hidden xl:flex h-10 items-center whitespace-nowrap border px-6 text-[0.68rem] uppercase tracking-[0.24em] active:scale-[0.97]",
                "transition-[color,background-color,border-color,scale] duration-300 ease-out-strong",
                overHero
                  ? "border-white/80 text-white hover:border-white hover:bg-white hover:text-charcoal"
                  : "border-charcoal text-charcoal hover:border-wine hover:bg-wine hover:text-white"
              )}
            >
              Valoriser ma cave
            </Link>
          </div>
        </div>
      </header>
    </MotionConfig>
  );
}
