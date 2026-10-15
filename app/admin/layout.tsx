import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSidebarLayout } from "@/components/admin/admin-sidebar-layout";
import { getSession } from "@/lib/auth/server";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Défense en profondeur : le proxy protège déjà /admin/*, on revérifie ici.
  const session = await getSession();
  if (!session) {
    redirect("/login?redirect=/admin");
  }
  if (session.role !== "admin") {
    redirect("/dashboard");
  }

  return <AdminSidebarLayout>{children}</AdminSidebarLayout>;
}
