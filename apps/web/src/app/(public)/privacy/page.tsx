import { LegalPage } from "@/components/legal/LegalPage";
import { PRIVACY } from "@/content/legal";

export const metadata = { title: PRIVACY.title };
export default function Page() { return <LegalPage doc={PRIVACY} />; }
