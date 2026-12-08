"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { motion, MotionConfig } from "framer-motion";
import { cn } from "@/lib/utils";
import { CartButton } from "@/components/cart/cart-button";
import { isFeatureEnabled } from "@/lib/features";

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

// Ancres absolues : elles fonctionnent aussi depuis le catalogue et les pages légales.
const links = [
  { label: "Méthode", href: "/#methode" },
  // Section masquée tant que les rapports sont gelés (#189).
  ...(isFeatureEnabled("reports") ? [{ label: "Rapport", href: "/#rapport" }] : []),
  { label: "Tarifs", href: "/#tarifs" },
  { label: "FAQ", href: "/#faq" },
  { label: "Catalogue", href: "/products" },
];

type Tone = "hero" | "dark" | "light";

/**
 * Ton de la bande sous l'en-tête : chaque section de la landing porte `data-tone`.
 * Sans marque (catalogue, pages légales), la page est claire.
 */
function toneUnderHeader(): Tone {
  let tone: Tone = "light";
  document.querySelectorAll<HTMLElement>("[data-tone]").forEach((element) => {
    const rect = element.getBoundingClientRect();
    if (rect.top <= 36 && rect.bottom > 36) tone = element.dataset.tone as Tone;
  });
  return tone;
}

// Lien souligné d'un filet qui s'ouvre depuis la gauche.
const navLink =
  "relative py-2 text-sm transition-colors duration-300 " +
  "after:absolute after:inset-x-0 after:bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-current " +
  "after:transition-transform after:duration-500 after:ease-out-strong hover:after:scale-x-100 " +
  "focus-visible:outline-none focus-visible:after:scale-x-100";

export function SiteHeader() {
  // Sur l'accueil, la page s'ouvre sur la vidéo : en-tête transparent dès le premier rendu.
  const pathname = usePathname();
  const [tone, setTone] = useState<Tone>(pathname === "/" ? "hero" : "light");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      setTone(toneUnderHeader());
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    // Lecture initiale à la prochaine image : pas de mise à jour d'état pendant l'effet.
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  const onDark = tone !== "light";

  return (
    <MotionConfig reducedMotion="user">
      <header
        data-nav={tone}
        className={cn(
          "fixed inset-x-0 top-0 z-50 border-b transition-[background-color,color,border-color] duration-500 ease-out-strong motion-reduce:transition-none",
          tone === "hero" && "border-transparent bg-transparent text-white",
          tone === "dark" && "border-paper/10 bg-night text-paper",
          tone === "light" && "border-line bg-paper text-ink",
        )}
      >
        <div className="mx-auto flex h-[72px] w-full max-w-[1440px] items-center justify-between gap-6 px-[clamp(20px,4vw,56px)]">
          <Link
            href="/"
            aria-label="Prestige Bottles, accueil"
            className="font-display text-[1.35rem] leading-none tracking-[-0.02em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current"
          >
            Prestige <em>Bottles</em>
          </Link>

          <nav aria-label="Navigation principale" className="hidden items-center gap-8 lg:flex">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className={cn(navLink, onDark ? "text-current/85 hover:text-current" : "text-slate hover:text-ink")}>
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3 sm:gap-5">
            {isFeatureEnabled("cart") && (
              <CartButton className={onDark ? "text-current hover:bg-white/10 hover:text-current" : undefined} />
            )}
            <Link href="/login" className={cn(navLink, "hidden sm:block", onDark ? "text-current/85 hover:text-current" : "text-slate hover:text-ink")}>
              Espace client
            </Link>
            <Link
              href="/dashboard"
              className={cn(
                "hidden h-10 items-center rounded-md px-5 text-sm font-medium transition-[color,background-color,scale] duration-300 ease-out-strong active:scale-[0.97] sm:flex",
                "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current",
                onDark ? "bg-paper text-ink hover:bg-gold" : "bg-ink text-paper-hi hover:bg-wine",
              )}
            >
              Estimer ma cave
            </Link>

            <Dialog.Root open={open} onOpenChange={setOpen}>
              <Dialog.Trigger
                aria-label="Ouvrir le menu"
                className="label -mr-2 flex h-11 items-center px-2 lg:hidden focus-visible:outline-2 focus-visible:outline-current"
              >
                Menu
              </Dialog.Trigger>

              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-[60] bg-night duration-300 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=open]:animate-in data-[state=open]:fade-in" />
                <Dialog.Content className="fixed inset-0 z-[61] flex flex-col text-paper focus:outline-none">
                  <Dialog.Title className="sr-only">Menu</Dialog.Title>
                  <div className="flex h-[72px] items-center justify-between px-[clamp(20px,4vw,56px)]">
                    <span className="font-display text-[1.35rem] leading-none tracking-[-0.02em]">
                      Prestige <em>Bottles</em>
                    </span>
                    <Dialog.Close aria-label="Fermer le menu" className="label -mr-2 flex h-11 items-center px-2">
                      Fermer
                    </Dialog.Close>
                  </div>

                  <nav aria-label="Navigation principale" className="flex flex-1 flex-col justify-center px-[clamp(20px,4vw,56px)]">
                    {links.map((link, i) => (
                      <motion.div
                        key={link.href}
                        initial={{ opacity: 0, transform: "translateY(18px)" }}
                        animate={{ opacity: 1, transform: "translateY(0px)" }}
                        transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.08 + i * 0.05 }}
                        className="border-b border-paper/12"
                      >
                        <Link href={link.href} onClick={() => setOpen(false)} className="group flex items-baseline gap-5 py-4">
                          <span className="label text-gold">0{i + 1}</span>
                          <span className="display text-4xl transition-colors duration-300 group-hover:text-gold">{link.label}</span>
                        </Link>
                      </motion.div>
                    ))}
                  </nav>

                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.38 }}
                    className="flex flex-col gap-3 px-[clamp(20px,4vw,56px)] pb-10"
                  >
                    <Link
                      href="/dashboard"
                      onClick={() => setOpen(false)}
                      className="flex h-12 items-center justify-center rounded-md bg-paper text-sm font-medium text-ink transition-colors hover:bg-gold"
                    >
                      Estimer ma cave
                    </Link>
                    <Link
                      href="/login"
                      onClick={() => setOpen(false)}
                      className="flex h-12 items-center justify-center rounded-md border border-paper/25 text-sm transition-colors hover:border-paper"
                    >
                      Espace client
                    </Link>
                  </motion.div>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        </div>
      </header>
    </MotionConfig>
  );
}
