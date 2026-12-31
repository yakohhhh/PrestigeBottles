"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Sidebar, SidebarBody, SidebarLink, useSidebar } from "@/components/ui/sidebar";
import {
  IconArrowUpRight,
  IconLogout,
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
import { toast } from 'sonner';
import { notifyAuthChange } from "@/lib/auth/auth-events";
import { isFeatureEnabled } from "@/lib/features";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { CONTENT_ID, SkipLink } from "@/components/ui/skip-link";
import { LEGAL_PAGES } from "@/lib/legal";

export function SidebarLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("nav");
  const locale = useLocale();
  const links = [
    {
      label: t("overview"),
      href: "/dashboard",
      icon: (
        <IconBrandTabler stroke={1.5} />
      ),
    },
    {
      label: t("cellar"),
      href: "/dashboard/cave",
      alsoActiveFor: ["/dashboard/bottle/"],
      icon: (
        <IconBottle stroke={1.5} />
      ),
    },
    {
      label: t("valuation"),
      href: "/dashboard/valorisation",
      icon: (
        <IconChartBar stroke={1.5} />
      ),
    },
    {
      label: t("liquidity"),
      href: "/dashboard/liquidite",
      icon: (
        <IconDroplet stroke={1.5} />
      ),
    },
    {
      label: t("market"),
      href: "/dashboard/marche",
      icon: (
        <IconWorldSearch stroke={1.5} />
      ),
    },
    {
      label: t("recommendations"),
      href: "/dashboard/recommandations",
      icon: (
        <IconBulb stroke={1.5} />
      ),
    },
    // Modules gelés (#210, #189) : entrée masquée quand ils sont désactivés.
    ...(isFeatureEnabled("reports") ? [{
      label: t("reports"),
      href: "/dashboard/reports",
      icon: (
        <IconFileText stroke={1.5} />
      ),
    }] : []),
    ...(isFeatureEnabled("marketplace") ? [{
      label: t("marketplace"),
      href: "/dashboard/marketplace",
      icon: (
        <IconShoppingCart stroke={1.5} />
      ),
    }] : []),
    {
      label: t("profile"),
      href: "/dashboard/profil",
      icon: (
        <IconUserCircle stroke={1.5} />
      ),
    },
    {
      label: t("settings"),
      href: "/dashboard/settings",
      icon: (
        <IconSettings stroke={1.5} />
      ),
    },
  ];
  const [open, setOpen] = useState(false);
  const primary = links.slice(0, -2);
  const account = links.slice(-2);
  return (
    <div lang={locale} className="flex h-dvh w-full flex-col overflow-hidden bg-paper text-ink md:flex-row">
      <SkipLink label={t("skipToContent")} />
      <Sidebar open={open} setOpen={setOpen}>
        <SidebarBody className="justify-between gap-8">
          <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden">
            <Logo />
            <nav aria-label={t("area")} className="mt-9 flex flex-col gap-0.5">
              <p className="label mb-2 px-3 text-paper/40">{t("sectionCellar")}</p>
              {primary.map((link) => (
                <SidebarLink key={link.href} link={link} />
              ))}
              <p className="label mb-2 mt-7 px-3 text-paper/40">{t("sectionAccount")}</p>
              {account.map((link) => (
                <SidebarLink key={link.href} link={link} />
              ))}
            </nav>
          </div>
          <div className="flex flex-col gap-0.5 border-t border-sidebar-border pt-3">
            <SidebarLink
              link={{
                label: t("backToSite"),
                href: "/",
                icon: <IconArrowUpRight stroke={1.5} />,
              }}
            />
            <LogoutButton />
            <LocaleSwitcher tone="dark" className="px-1.5 pt-2" />
            <nav aria-label={t("legal")} className="flex flex-wrap gap-x-3 gap-y-1 px-3 pt-3 text-xs text-paper/45">
              {LEGAL_PAGES.map(({ href, title }) => (
                <Link key={href} href={href} className="rounded-sm transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold">
                  {title[locale]}
                </Link>
              ))}
            </nav>
          </div>
        </SidebarBody>
      </Sidebar>
      <div id={CONTENT_ID} tabIndex={-1} className="relative min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-paper focus:outline-none">
        <div className="mx-auto flex min-h-full w-full max-w-[1360px] flex-col gap-2 px-5 pb-16 pt-7 md:px-10 md:pb-20 md:pt-11">
          {children}
        </div>
      </div>
    </div>
  );
}

export const LogoutButton = () => {
  // Reste lié au contexte : le bouton n'a de sens que dans une barre latérale.
  useSidebar();
  const t = useTranslations("nav");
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
      toast.error(t('logoutFailed'));
    } finally { setPending(false); }
  };

  return (
    <button
      type="button"
      aria-label={t("logoutLabel")}
      disabled={pending}
      onClick={handleLogout}
      className="group/sidebar flex h-10 cursor-pointer items-center justify-start gap-3 rounded-md px-3 text-sm text-paper/60 transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-sidebar-accent/60 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:opacity-50"
    >
      <IconLogout className="h-[18px] w-[18px] shrink-0" stroke={1.5} />
      <span>{t("logout")}</span>
    </button>
  );
};

export const Logo = () => {
  return (
    <Link
      href="/"
      className="relative z-20 flex flex-col gap-1.5 rounded-md px-3 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
    >
      <span className="font-display text-[22px] leading-none tracking-[-0.02em] text-paper">
        Prestige Bottles
      </span>
      <span aria-hidden className="h-px w-8 bg-gold" />
    </Link>
  );
};

/** Conservé pour les appelants existants : la barre n'a plus d'état replié. */
export const LogoIcon = Logo;
