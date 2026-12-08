import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { Terminos } from "@/components/legal/terminos";
import { legalTitle } from "@/lib/legal";

export async function generateMetadata(): Promise<Metadata> {
  return { title: legalTitle("/terminos-de-uso", await getLocale()) };
}

export default async function Page() {
  return <Terminos locale={await getLocale()} />;
}
