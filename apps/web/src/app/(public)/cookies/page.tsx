import { LegalPage } from "@/components/legal/LegalPage";
import { COOKIES } from "@/content/legal";

export const metadata = { title: COOKIES.title };
export default function Page() { return <LegalPage doc={COOKIES} />; }
