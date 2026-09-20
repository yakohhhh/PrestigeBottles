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
      className={cn("w-full max-w-md", className)}
    >
      <header className="mb-8">
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.25em] text-wine">
          {eyebrow}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        ) : null}
      </header>

      {children}

      {footer ? (
        <footer className="mt-8 text-center text-sm text-muted-foreground">
          {footer}
        </footer>
      ) : null}
    </motion.div>
  );
}
