import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { CookiesPolicy } from "@/components/legal/cookies";
import { legalTitle } from "@/lib/legal";

export async function generateMetadata(): Promise<Metadata> {
  return { title: legalTitle("/cookies", await getLocale()) };
}

export default async function Page() {
  return <CookiesPolicy locale={await getLocale()} />;
}
