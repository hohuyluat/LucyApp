import { t } from "@/i18n";
import { Mascot } from "@/components/ui/Mascot";

export default function OfflinePage() {
  return <main id="main" className="text-center flex flex-col items-center gap-3 py-12"><Mascot mood="sleepy" size={120} /><h1 className="text-2xl font-extrabold">{t("pwa.offline_title")}</h1><p className="muted">{t("pwa.offline_body")}</p><a className="btn3d" href="/">{t("common.retry")}</a></main>;
}
