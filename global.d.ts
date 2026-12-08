import type messages from "./messages/fr.json";
import type { Locale } from "./i18n/locale";

// Clés et langues vérifiées à la compilation (#203) : le français fait référence.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}
