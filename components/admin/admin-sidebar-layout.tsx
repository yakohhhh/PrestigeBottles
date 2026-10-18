"use client";
import React, { useState } from "react";
import {
  IconArrowBackUp,
  IconDatabase,
  IconLayoutDashboard,
} from "@tabler/icons-react";
import { Sidebar, SidebarBody, SidebarLink } from "@/components/ui/sidebar";
import { Logo, LogoIcon, LogoutButton } from "@/components/ui/sidebar-layout";
import { cn } from "@/lib/utils";

export function AdminSidebarLayout({ children }: { children: React.ReactNode }) {
  const links = [
    {
      label: "Vue d'ensemble",
      href: "/admin",
      icon: <IconLayoutDashboard className="text-charcoal h-5 w-5 shrink-0" />,
    },
    {
      label: "Sources de données",
      href: "/admin/sources",
      icon: <IconDatabase className="text-charcoal h-5 w-5 shrink-0" />,
    },
    {
      label: "Retour au site",
      href: "/dashboard",
      icon: <IconArrowBackUp className="text-charcoal h-5 w-5 shrink-0" />,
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
