"use client";
import React, { useState } from "react";
import {
  IconArrowBackUp,
  IconDatabase,
  IconLayoutDashboard,
} from "@tabler/icons-react";
import { Sidebar, SidebarBody, SidebarLink } from "@/components/ui/sidebar";
import { Logo, LogoutButton } from "@/components/ui/sidebar-layout";
import { CONTENT_ID, SkipLink } from "@/components/ui/skip-link";

// Même coque que l'espace client : barre « cave » à gauche, contenu sur papier.
export function AdminSidebarLayout({ children }: { children: React.ReactNode }) {
  const links = [
    {
      label: "Vue d'ensemble",
      href: "/admin",
      icon: <IconLayoutDashboard stroke={1.5} />,
    },
    {
      label: "Sources de données",
      href: "/admin/sources",
      icon: <IconDatabase stroke={1.5} />,
    },
  ];
  const [open, setOpen] = useState(false);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-paper text-ink md:flex-row">
      <SkipLink label="Aller au contenu" />
      <Sidebar open={open} setOpen={setOpen}>
        <SidebarBody className="justify-between gap-8">
          <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden">
            <Logo />
            <nav aria-label="Administration" className="mt-9 flex flex-col gap-0.5">
              <p className="label mb-2 px-3 font-mono text-paper/40">Administration</p>
              {links.map((link) => (
                <SidebarLink key={link.href} link={link} />
              ))}
            </nav>
          </div>
          <div className="flex flex-col gap-0.5 border-t border-sidebar-border pt-3">
            <SidebarLink
              link={{
                label: "Retour au site",
                href: "/dashboard",
                icon: <IconArrowBackUp stroke={1.5} />,
              }}
            />
            <LogoutButton />
          </div>
        </SidebarBody>
      </Sidebar>
      <main id={CONTENT_ID} tabIndex={-1} className="min-w-0 flex-1 overflow-y-auto bg-paper focus:outline-none">
        <div className="mx-auto flex min-h-full w-full max-w-[1360px] flex-col gap-2 px-5 pb-16 pt-7 md:px-10 md:pb-20 md:pt-11">
          {children}
        </div>
      </main>
    </div>
  );
}
