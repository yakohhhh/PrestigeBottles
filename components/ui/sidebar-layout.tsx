"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar, SidebarBody, SidebarLink, useSidebar } from "@/components/ui/sidebar";
import {
  IconArrowLeft,
  IconBrandTabler,
  IconBulb,
  IconSettings,
  IconBottle,
  IconFileText,
  IconShoppingCart,
  IconChartBar,
  IconDroplet,
  IconUserCircle,
  IconWorldSearch,
} from "@tabler/icons-react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { toast } from 'sonner';
import { notifyAuthChange } from "@/lib/auth/auth-events";
import { isFeatureEnabled } from "@/lib/features";

export function SidebarLayout({ children }: { children: React.ReactNode }) {
  const links = [
    {
      label: "Vue d'ensemble",
      href: "/dashboard",
      icon: (
        <IconBrandTabler className="text-charcoal h-5 w-5 shrink-0" />
      ),
    },
    {
      label: "Ma cave",
      href: "/dashboard/cave",
      icon: (
        <IconBottle className="text-charcoal h-5 w-5 shrink-0" />
      ),
    },
    {
      label: "Valorisation",
      href: "/dashboard/valorisation",
      icon: (
        <IconChartBar className="text-charcoal h-5 w-5 shrink-0" />
      ),
    },
    {
      label: "Liquidite",
      href: "/dashboard/liquidite",
      icon: (
        <IconDroplet className="text-charcoal h-5 w-5 shrink-0" />
      ),
    },
    {
      label: "Donnees marche",
      href: "/dashboard/marche",
      icon: (
        <IconWorldSearch className="text-charcoal h-5 w-5 shrink-0" />
      ),
    },
    {
      label: "Recommandations",
      href: "/dashboard/recommandations",
      icon: (
        <IconBulb className="text-charcoal h-5 w-5 shrink-0" />
      ),
    },
    {
      label: "Rapports",
      href: "/dashboard/reports",
      icon: (
        <IconFileText className="text-charcoal h-5 w-5 shrink-0" />
      ),
    },
    // Module gelé (#210) : entrée masquée quand il est désactivé.
    ...(isFeatureEnabled("marketplace") ? [{
      label: "Marketplace",
      href: "/dashboard/marketplace",
      icon: (
        <IconShoppingCart className="text-charcoal h-5 w-5 shrink-0" />
      ),
    }] : []),
    {
      label: "Profil",
      href: "/dashboard/profil",
      icon: (
        <IconUserCircle className="text-charcoal h-5 w-5 shrink-0" />
      ),
    },
    {
      label: "Parametres",
      href: "/dashboard/settings",
      icon: (
        <IconSettings className="text-charcoal h-5 w-5 shrink-0" />
      ),
    },
  ];
  const [open, setOpen] = useState(false);
  return (
    <div
      className={cn(
        "rounded-md flex flex-col md:flex-row bg-surface-bg w-full flex-1 mx-auto border border-surface-border overflow-hidden",
        "h-screen"
      )}
    >
      <Sidebar open={open} setOpen={setOpen}>
        <SidebarBody className="justify-between gap-10">
          <div className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden">
            {open ? <Logo /> : <LogoIcon />}
            <div className="mt-8 flex flex-col gap-2">
              {links.map((link, idx) => (
                <SidebarLink key={idx} link={link} />
              ))}
              <LogoutButton />
            </div>
          </div>
          <div>
            <SidebarLink
              link={{
                label: "Prestige Bottles",
                href: "/",
                icon: (
                  <Image src="/assets/logo.jpg" alt="Prestige Bottles" width={28} height={28} className="rounded-full shrink-0" />
                ),
              }}
            />
          </div>
        </SidebarBody>
      </Sidebar>
      <div className="flex flex-1">
        <div className="p-2 md:p-10 rounded-tl-2xl border border-surface-border bg-white flex flex-col gap-2 flex-1 w-full h-full overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}

export const LogoutButton = () => {
  const { open, animate } = useSidebar();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const handleLogout = async () => {
    setPending(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error('Logout failed');
      notifyAuthChange();
      router.push("/login");
      router.refresh();
    } catch {
      toast.error('La déconnexion a échoué. Veuillez réessayer.');
    } finally { setPending(false); }
  };

  return (
    <button
      type="button"
      aria-label="Se déconnecter"
      disabled={pending}
      onClick={handleLogout}
      className="flex items-center justify-start gap-2 group/sidebar py-2 cursor-pointer"
    >
      <IconArrowLeft className="text-charcoal h-5 w-5 shrink-0" />
      <motion.span
        animate={{
          display: animate ? (open ? "inline-block" : "none") : "inline-block",
          opacity: animate ? (open ? 1 : 0) : 1,
        }}
        className="text-neutral-700 dark:text-neutral-200 text-sm group-hover/sidebar:translate-x-1 transition duration-150 whitespace-pre inline-block !p-0 !m-0"
      >
        Deconnexion
      </motion.span>
    </button>
  );
};

export const Logo = () => {
  return (
    <Link
      href="/"
      className="font-normal flex space-x-2 items-center text-sm text-black py-1 relative z-20"
    >
      <Image src="/assets/logo.jpg" alt="Prestige Bottles" width={28} height={28} className="rounded-md shrink-0" />
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="font-medium text-charcoal whitespace-pre"
      >
        Prestige Bottles
      </motion.span>
    </Link>
  );
};

export const LogoIcon = () => {
  return (
    <Link
      href="/"
      className="font-normal flex space-x-2 items-center text-sm text-black py-1 relative z-20"
    >
      <Image src="/assets/logo.jpg" alt="Prestige Bottles" width={24} height={24} className="rounded-md shrink-0" />
    </Link>
  );
};
