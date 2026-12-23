import { t } from "@/i18n";
import { CONTACT_INFO } from "@/content/legal";

export const metadata = { title: t("legal.contact") };
export default function ContactPage() {
  return (
    <main id="main" className="flex flex-col gap-3">
      <h1 className="text-2xl font-extrabold">{t("legal.contact")}</h1>
      <p>{t("contact.body")} <a href={`mailto:${CONTACT_INFO.email}`}>{CONTACT_INFO.email}</a></p>
      <p className="muted text-sm">{t("contact.report_hint")}</p>
    </main>
  );
}
