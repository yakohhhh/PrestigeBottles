import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { Contacto } from "@/components/legal/contacto";
import { legalTitle } from "@/lib/legal";

export async function generateMetadata(): Promise<Metadata> {
  return { title: legalTitle("/contact", await getLocale()) };
}

export default async function Page() {
  return <Contacto locale={await getLocale()} />;
}
