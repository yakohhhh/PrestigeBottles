"use client";

import { cn } from "@/lib/utils";
import Link, { LinkProps } from "next/link";
import React, { useState, createContext, useContext, useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
// Même contexte que `usePathname()` ; lu directement pour rester `null` hors routeur (tests, Storybook).
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";

interface Links {
  label: string;
  href: string;
  icon: React.JSX.Element | React.ReactNode;
  /** Préfixes supplémentaires qui marquent l'entrée comme active (ex. fiche bouteille → « Ma cave »). */
  alsoActiveFor?: string[];
}

interface SidebarContextProps {
  /** Ouverture du volet mobile. La barre de bureau est toujours dépliée. */
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  animate: boolean;
}

const SidebarContext = createContext<SidebarContextProps | undefined>(
  undefined
);

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }
  return context;
};

export const SidebarProvider = ({
  children,
  open: openProp,
  setOpen: setOpenProp,
  animate = true,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) => {
  const [openState, setOpenState] = useState(false);

  const open = openProp !== undefined ? openProp : openState;
  const setOpen = setOpenProp !== undefined ? setOpenProp : setOpenState;

  return (
    <SidebarContext.Provider value={{ open, setOpen, animate }}>
      {children}
    </SidebarContext.Provider>
  );
};

export const Sidebar = ({
  children,
  open,
  setOpen,
  animate,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) => {
  return (
    <SidebarProvider open={open} setOpen={setOpen} animate={animate}>
      {children}
    </SidebarProvider>
  );
};

export const SidebarBody = (props: React.ComponentProps<typeof motion.div>) => {
  return (
    <>
      <DesktopSidebar {...props} />
      <MobileSidebar {...(props as React.ComponentProps<"div">)} />
    </>
  );
};

export const DesktopSidebar = ({
  className,
  children,
  ...props
}: React.ComponentProps<typeof motion.div>) => {
  return (
    <motion.div
      className={cn(
        "hidden h-full w-[248px] flex-shrink-0 border-r border-sidebar-border bg-night px-4 pb-5 pt-7 text-paper md:flex md:flex-col",
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
};

export const MobileSidebar = ({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) => {
  const { open, setOpen } = useSidebar();
  const t = useTranslations("nav");
  const reduceMotion = useReducedMotion();
  const pathname = useContext(PathnameContext);

  // Le volet se referme à chaque navigation et sur Échap.
  useEffect(() => {
    setOpen(false);
  }, [pathname, setOpen]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  return (
    <>
      <div
        className="flex h-14 w-full flex-shrink-0 flex-row items-center justify-between border-b border-sidebar-border bg-night px-5 text-paper md:hidden"
        {...props}
      >
        <Link
          href="/"
          className="font-display text-[19px] leading-none tracking-[-0.02em] text-paper"
        >
          Prestige Bottles
        </Link>
        <button
          type="button"
          aria-label={open ? t("closeMenu") : t("openMenu")}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="-mr-2 flex h-10 w-10 items-center justify-center rounded-md text-paper/80 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        >
          <Menu className="h-5 w-5" strokeWidth={1.5} />
        </button>
        <AnimatePresence>
          {open && (
            <motion.div
              initial={reduceMotion ? { opacity: 0 } : { y: "-4%", opacity: 0 }}
              animate={reduceMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { y: "-4%", opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.76, 0, 0.24, 1] }}
              className={cn(
                "fixed inset-0 z-[100] flex h-full w-full flex-col justify-between overflow-y-auto bg-night px-5 pb-8 pt-4 text-paper",
                className
              )}
            >
              <button
                type="button"
                aria-label={t("closeMenu")}
                onClick={() => setOpen(false)}
                className="absolute right-3 top-2 z-50 flex h-10 w-10 items-center justify-center rounded-md text-paper/80 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              >
                <X className="h-5 w-5" strokeWidth={1.5} />
              </button>
              {children}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};

function isActivePath(pathname: string | null, link: Links): boolean {
  if (!pathname) return false;
  if (pathname === link.href) return true;
  // Les racines de section (« /dashboard », « /admin ») ne s'activent que sur leur propre page.
  const isSectionRoot = link.href.split("/").filter(Boolean).length < 2;
  if (!isSectionRoot && pathname.startsWith(`${link.href}/`)) return true;
  return (link.alsoActiveFor ?? []).some((prefix) => pathname.startsWith(prefix));
}

export const SidebarLink = ({
  link,
  className,
  ...props
}: {
  link: Links;
  className?: string;
  props?: LinkProps;
}) => {
  const pathname = useContext(PathnameContext);
  const active = isActivePath(pathname, link);
  return (
    <Link
      href={link.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group/sidebar relative flex h-10 items-center justify-start gap-3 rounded-md px-3 text-sm transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold",
        // Les icônes passées par les appelants portent parfois leur propre couleur : on l'aligne sur le lien.
        "[&_svg]:h-[18px] [&_svg]:w-[18px] [&_svg]:shrink-0 [&_svg]:!text-current",
        active
          ? "bg-sidebar-accent text-paper before:absolute before:inset-y-2 before:left-0 before:w-px before:bg-gold [&_svg]:!text-gold"
          : "text-paper/60 hover:bg-sidebar-accent/60 hover:text-paper",
        className
      )}
      {...props}
    >
      {link.icon}
      <span className="truncate">{link.label}</span>
    </Link>
  );
};
