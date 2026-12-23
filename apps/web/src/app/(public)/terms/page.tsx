import { LegalPage } from "@/components/legal/LegalPage";
import { TERMS } from "@/content/legal";

export const metadata = { title: TERMS.title };
export default function Page() { return <LegalPage doc={TERMS} />; }
