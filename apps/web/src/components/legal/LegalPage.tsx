import { t } from "@/i18n";
import type { LegalDoc } from "@/content/legal";

export function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <main id="main" className="flex flex-col gap-4">
      <h1 className="page-title">{doc.title}</h1>
      <p className="text-xs muted">{t("legal.updated", { d: doc.updated })}</p>
      {doc.draft && <p className="card inset text-sm" role="note">{t("legal.draft_note")}</p>}
      {doc.sections.map((s) => (
        <section key={s.h} className="card flex flex-col gap-2"><h2 className="sect">{s.h}</h2>{s.p.map((x, i) => <p key={i}>{x}</p>)}</section>
      ))}
    </main>
  );
}
