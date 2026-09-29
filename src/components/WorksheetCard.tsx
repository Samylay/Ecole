"use client";

import { useState } from "react";
import { BookOpen, Download } from "lucide-react";
import { Button, ButtonLink } from "./Button";
import { useLocale } from "@/lib/locale-context";

export const WORKSHEET_URL = "/documents/fonctions-exponentielles-exercices.pdf";

export function WorksheetCard() {
  const { t } = useLocale();
  const [downloaded, setDownloaded] = useState(false);
  const download = () => {
    const link = document.createElement("a");
    link.href = WORKSHEET_URL;
    link.download = "layaida-fonctions-exponentielles-exercices.pdf";
    link.click();
    setDownloaded(true);
  };
  return (
    <article className="rounded-card border border-border bg-surface p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-input bg-math-soft text-math-deep dark:text-math"><BookOpen className="h-6 w-6" aria-hidden="true" /></span>
        <div>
          <p className="text-[13px] font-medium text-muted">{t.platform.worksheetLevel}</p>
          <h2 className="mt-1 text-[17px] font-semibold text-ink">{t.resources.resourceTitle}</h2>
          <p className="mt-2 text-[15px] text-slate">{t.resources.resourceDescription}</p>
          <p className="mt-2 text-[13px] text-muted">{t.platform.worksheetSource}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button onClick={download}><Download className="h-4 w-4" aria-hidden="true" />{t.resources.download}</Button>
        <ButtonLink variant="secondary" href={WORKSHEET_URL} target="_blank" rel="noopener noreferrer">{t.platform.viewPdf}</ButtonLink>
      </div>
      {downloaded && <p role="status" className="mt-3 text-[13px] text-success">{t.resources.readyTitle}</p>}
    </article>
  );
}
