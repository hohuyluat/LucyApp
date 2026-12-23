import "./globals.css";
import type { Metadata, Viewport } from "next";
import "@fontsource-variable/nunito/index.css";
import { t } from "@/i18n";
import { PwaRegister } from "@/components/PwaRegister";

// Font tự host (gói @fontsource, có subset tiếng Việt): không cần mạng khi dev/build và dấu không rơi sang font khác.

export const metadata: Metadata = {
  title: t("meta.title"), description: t("meta.description"),
  manifest: "/manifest.webmanifest", appleWebApp: { capable: true, title: "Lucy", statusBarStyle: "black-translucent" },
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192" }, { url: "/icons/icon.svg", type: "image/svg+xml" }], apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b1024" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <a href="#main" className="skip-link">{t("a11y.skip")}</a>
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
