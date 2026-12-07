import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { AvisoLegal } from "@/components/legal/aviso-legal";
import { legalTitle } from "@/lib/legal";

export async function generateMetadata(): Promise<Metadata> {
  return { title: legalTitle("/aviso-legal", await getLocale()) };
}

export default async function Page() {
  return <AvisoLegal locale={await getLocale()} />;
}
