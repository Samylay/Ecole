"use client";

import { ButtonLink } from "@/components/Button";
import { useLocale } from "@/lib/locale-context";

export default function OfflinePage() {
  const { t } = useLocale();
  return <main className="mx-auto max-w-xl px-4 py-16"><h1 className="text-[22px] font-semibold text-ink">{t.states.offlineBanner}</h1><p className="mt-3 text-[15px] text-muted">{t.states.offlineDocsHint}</p><ButtonLink href="/dashboard" className="mt-5">{t.common.retry}</ButtonLink></main>;
}
