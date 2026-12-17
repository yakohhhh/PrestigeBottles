import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { Privacidad } from "@/components/legal/privacidad";
import { legalTitle } from "@/lib/legal";

export async function generateMetadata(): Promise<Metadata> {
  return { title: legalTitle("/privacidad", await getLocale()) };
}

export default async function Page() {
  return <Privacidad locale={await getLocale()} />;
}
