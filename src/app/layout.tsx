import type { Metadata, Viewport } from "next";
import { Sofia_Sans, Sofia_Sans_Extra_Condensed } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { ToastProvider } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import "./globals.css";

const heading = Sofia_Sans_Extra_Condensed({ subsets: ["latin", "latin-ext"], variable: "--font-heading" });
const sans = Sofia_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-sans" });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.meta");
  return {
    title: { default: "Penjador", template: "%s | Penjador" },
    description: t("description"),
    // The beta is not meant to be found yet.
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = { themeColor: "#f3f6f7", viewportFit: "cover" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html className={cn(heading.variable, sans.variable, "font-sans antialiased")} lang={await getLocale()}>
      <body className="relative bg-background text-foreground">
        <NextIntlClientProvider>
          <ToastProvider position="bottom-center">
            <div className="isolate min-h-dvh">{children}</div>
          </ToastProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
