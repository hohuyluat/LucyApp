import Link from "next/link";
import { LucyFace } from "@/components/ui/Mascot";
import { t } from "@/i18n";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl p-4">
      <header className="py-3"><Link href="/" className="font-extrabold text-xl inline-flex items-center gap-2 min-h-[44px]"><LucyFace size={36} />Lucy</Link></header>
      {children}
      <footer className="py-8 text-xs muted flex flex-wrap gap-3 justify-center" role="contentinfo">
        {["terms", "privacy", "virtual-items", "cookies", "sources", "contact"].map((p) => <a key={p} href={`/${p}`}>{t(`legal.${p}`)}</a>)}
      </footer>
    </div>
  );
}
