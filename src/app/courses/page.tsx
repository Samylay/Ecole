"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ProgramCard } from "@/components/ProgramCard";
import { WorksheetCard } from "@/components/WorksheetCard";
import { CourseCard } from "@/components/CourseCard";
import { Button } from "@/components/Button";
import { useLocale } from "@/lib/locale-context";
import { useContent } from "@/lib/content-context";
import { usePrograms } from "@/lib/usePrograms";
import type { Subject, Level } from "@/lib/data";

function CatalogContent() {
  const { t, locale } = useLocale();
  const params = useSearchParams();
  const { courses, isFreeCourse, loading: contentLoading } = useContent();
  const { programs, loading, error, refresh } = usePrograms();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [subject, setSubject] = useState(params.get("subject") ?? "all");
  const [level, setLevel] = useState<Level | "all">("all");
  const q = query.trim().toLocaleLowerCase(locale);
  const matches = (value: { subject: string; level: Level; title: { fr: string; en: string; ar: string } }) =>
    (subject === "all" || value.subject === subject) && (level === "all" || value.level === level) &&
    (!q || `${value.title[locale]} ${t.subjects[value.subject as Subject] ?? value.subject}`.toLocaleLowerCase(locale).includes(q));
  const availablePrograms = programs.filter(matches);
  // Demonstration collections keep their URLs/progress, but are no longer sold
  // or promoted as full courses. The real worksheet has its own maths card.
  const recordedCourses = useMemo(() => courses.filter((course) => !isFreeCourse(course.id)), [courses, isFreeCourse]).filter(matches);
  const showWorksheet = (subject === "all" || subject === "math") && (level === "all" || level === "high") &&
    (!q || `${t.resources.resourceTitle} ${t.resources.resourceDescription} ${t.subjects.math}`.toLocaleLowerCase(locale).includes(q));
  const filtered = subject !== "all" || level !== "all" || Boolean(q);
  const reset = () => { setQuery(""); setSubject("all"); setLevel("all"); };
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <a href="#main" className="skip-to-content">{t.common.skipToContent}</a>
      <Navbar />
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-[22px] font-semibold text-ink">{t.platform.programs}</h1>
        <p className="mt-2 max-w-2xl text-[15px] text-muted">{t.platform.programsBody}</p>
        <div className="mt-6 flex flex-wrap items-end gap-4">
          <div className="relative flex-1 basis-64">
            <Search className="pointer-events-none absolute start-4 top-3.5 h-4 w-4 text-muted" aria-hidden="true" />
            <input type="search" aria-label={t.common.search} placeholder={t.catalog.searchPlaceholder} value={query} onChange={(event) => setQuery(event.target.value)} className="min-h-11 w-full rounded-input border border-border bg-surface pe-4 ps-11 text-[15px] text-ink" />
          </div>
          <label className="text-[13px] text-muted">{t.catalog.subject}
            <select value={subject} onChange={(event) => setSubject(event.target.value)} className="ms-2 min-h-11 rounded-input border border-border bg-surface px-3 text-[15px] text-ink">
              <option value="all">{t.catalog.allLevels}</option>
              {(["math", "physics", "biology"] as const).map((value) => <option key={value} value={value}>{t.subjects[value]}</option>)}
            </select>
          </label>
          <label className="text-[13px] text-muted">{t.catalog.levelLabel}
            <select value={level} onChange={(event) => setLevel(event.target.value as Level | "all")} className="ms-2 min-h-11 rounded-input border border-border bg-surface px-3 text-[15px] text-ink">
              <option value="all">{t.catalog.allLevels}</option><option value="middle">{t.levels.middle}</option><option value="high">{t.levels.high}</option>
            </select>
          </label>
          {filtered && <Button variant="ghost" onClick={reset}>{t.catalog.clearFilters}</Button>}
        </div>
        {loading ? <p role="status" className="mt-6 text-muted">{t.common.loading}</p> : error ? (
          <div role="alert" className="mt-6 rounded-card border border-border bg-surface p-5"><p className="text-error">{t.platform.loadError}</p><Button variant="secondary" onClick={() => void refresh()} className="mt-3">{t.common.retry}</Button></div>
        ) : availablePrograms.length ? (
          <section aria-label={t.platform.programs} className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">{availablePrograms.map((program) => <ProgramCard key={program.id} program={program} refresh={refresh} />)}</section>
        ) : (
          <div className="mt-6 rounded-card border border-border bg-surface p-6"><h2 className="text-[17px] font-semibold text-ink">{filtered ? t.catalog.noResultsTitle : t.platform.noPrograms}</h2><p className="mt-2 text-[15px] text-muted">{filtered ? t.catalog.noResultsBody : t.platform.noProgramsBody}</p>{filtered && <Button variant="secondary" className="mt-4" onClick={reset}>{t.catalog.clearFilters}</Button>}</div>
        )}
        {recordedCourses.length > 0 && !contentLoading && <section className="mt-10"><h2 className="text-[17px] font-semibold text-ink">{t.platform.recordings}</h2><div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{recordedCourses.map((course) => <CourseCard key={course.id} course={course} />)}</div></section>}
        {showWorksheet && <section className="mt-10" aria-label={t.subjects.math}><WorksheetCard /></section>}
      </main>
      <Footer />
    </div>
  );
}

export default function CatalogPage() {
  return <Suspense fallback={null}><CatalogContent /></Suspense>;
}
