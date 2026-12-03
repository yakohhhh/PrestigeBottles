"use client";

import { motion, useReducedMotion } from "framer-motion";

import { cn } from "@/lib/utils";

type AuthCardProps = {
  /** Sur-titre discret, dans le vocabulaire visuel de la landing. */
  eyebrow: string;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
};

export function AuthCard({
  eyebrow,
  title,
  description,
  children,
  footer,
  className,
}: AuthCardProps) {
  // Respecte prefers-reduced-motion : l'animation devient un simple fondu
  // instantané pour les utilisateurs sensibles au mouvement.
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.35, ease: [0.16, 1, 0.3, 1] }}
      className={cn("w-full max-w-[25rem]", className)}
    >
      <header className="mb-8">
        <p className="label font-mono mb-4 text-wine">{eyebrow}</p>
        <h1 className="display font-display text-[2.5rem] text-foreground sm:text-5xl">{title}</h1>
        {description ? (
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </header>

      {children}

      {footer ? (
        <footer className="mt-8 border-t border-line pt-5 text-sm text-muted-foreground">
          {footer}
        </footer>
      ) : null}
    </motion.div>
  );
}
