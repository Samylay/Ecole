"use client";

import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { WorksheetCard } from "@/components/WorksheetCard";
import { useLocale } from "@/lib/locale-context";

export default function ResourcesPage() {
  const { t } = useLocale();
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <a href="#main" className="skip-to-content">{t.common.skipToContent}</a>
      <Navbar />
      <main id="main" className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-[22px] font-semibold text-ink">{t.platform.library}</h1>
        <p className="mt-2 text-[15px] text-muted">{t.platform.libraryBody}</p>
        <div className="mt-6"><WorksheetCard /></div>
      </main>
      <Footer />
    </div>
  );
}
