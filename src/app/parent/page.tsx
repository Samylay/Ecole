"use client";

import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ButtonLink } from "@/components/Button";
import { useLocale } from "@/lib/locale-context";

export default function ParentPage() {
  const { t } = useLocale();
  return <div className="flex min-h-screen flex-col bg-bg"><Navbar /><main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12"><h1 className="text-[22px] font-semibold text-ink">{t.platform.parentUnavailable}</h1><p className="mt-3 text-[15px] text-muted">{t.platform.parentBody}</p><ButtonLink href="/courses" className="mt-5">{t.platform.programs}</ButtonLink></main><Footer /></div>;
}
