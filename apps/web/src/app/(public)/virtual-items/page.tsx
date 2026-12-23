import { LegalPage } from "@/components/legal/LegalPage";
import { VIRTUAL } from "@/content/legal";

export const metadata = { title: VIRTUAL.title };
export default function Page() { return <LegalPage doc={VIRTUAL} />; }
