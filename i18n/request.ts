import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { TIME_ZONE } from "@/components/dashboard/format";
import { LOCALE_COOKIE, resolveLocale } from "./locale";

// Sans routage par URL : la langue vient du cookie ou de l'en-tête de la requête.
export default getRequestConfig(async () => {
  const locale = resolveLocale((await cookies()).get(LOCALE_COOKIE)?.value, (await headers()).get("accept-language"));
  return {
    locale,
    timeZone: TIME_ZONE,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
