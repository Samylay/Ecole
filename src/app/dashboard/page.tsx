"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Button, ButtonLink } from "@/components/Button";
import { ProgramCard } from "@/components/ProgramCard";
import { WorksheetCard } from "@/components/WorksheetCard";
import { LiveSessionLink } from "@/components/LiveSessionLink";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { useContent } from "@/lib/content-context";
import { usePrograms } from "@/lib/usePrograms";
import { pullEnrollments, getEnrolledCourseIds, getCompletedLessonIds } from "@/lib/progress";
import type { LiveSession } from "@/lib/useLiveSessions";

type ScheduledClass = LiveSession & { courseId: string; courseTitle: { fr: string; en: string; ar: string }; title: { fr: string; en: string; ar: string } };

export default function DashboardPage() {
  const { t, locale } = useLocale();
  const { user, isLoading } = useAuth();
  const { getCourse, getAllLessons, refresh: refreshContent } = useContent();
  const { programs, refresh: refreshPrograms, loading: programsLoading, error: programsError } = usePrograms();
  const router = useRouter();
  const [classes, setClasses] = useState<ScheduledClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const version = useRef(0);
  const loadClasses = useCallback(async () => {
    const request = ++version.current;
    setError(false);
    try {
      const response = await fetch("/api/classes", { cache: "no-store" });
      if (!response.ok) throw new Error("classes_request_failed");
      const data = await response.json();
      await pullEnrollments();
      if (version.current === request) { setClasses(data.classes); setCourseIds(getEnrolledCourseIds()); }
    } catch { if (version.current === request) setError(true); }
    finally { if (version.current === request) setLoading(false); }
  }, []);
  useEffect(() => {
    if (!isLoading && !user) router.replace("/signin");
  }, [isLoading, user, router]);
  useEffect(() => {
    if (!user) return;
    void loadClasses();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void loadClasses(); }, 60_000);
    return () => { clearInterval(timer); version.current++; };
  }, [user, loadClasses]);
  const refresh = async () => { setLoading(true); await Promise.all([refreshPrograms(), refreshContent(), loadClasses()]); };
  if (isLoading || !user) return <p role="status" className="p-8 text-muted">{t.common.loading}</p>;
  const ownPrograms = programs.filter((program) => program.access !== "none" || program.pendingPayment);
  const enrolled = courseIds.map((id) => getCourse(id)).filter((course) => Boolean(course));
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <a href="#main" className="skip-to-content">{t.common.skipToContent}</a><Navbar />
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4"><h1 className="text-[22px] font-semibold text-ink">{t.dashboard.greeting} {user.name.split(" ")[0]}</h1><Button variant="secondary" loading={loading} onClick={() => void refresh()}>{t.platform.refresh}</Button></div>
        <section className="mt-8" aria-labelledby="live-heading">
          <h2 id="live-heading" className="text-[17px] font-semibold text-ink">{t.platform.upcoming}</h2>
          <p className="mt-2 text-[13px] text-muted">{t.platform.meetChat}</p>
          {loading ? <p role="status" className="mt-4 text-muted">{t.common.loading}</p> : error ? <p role="alert" className="mt-4 text-error">{t.platform.loadError}</p> : classes.length ? (
            <div className="mt-4 grid gap-4 md:grid-cols-2">{classes.map((session) => <article key={`${session.courseId}:${session.chapterId}:${session.lessonId ?? "chapter"}`} className="rounded-card border border-border bg-surface p-5"><Link href={`/course/${session.courseId}`} className="text-[13px] text-primary hover:underline">{session.courseTitle[locale]}</Link><h3 className="mt-1 text-[17px] font-semibold text-ink">{session.title[locale]}</h3><LiveSessionLink livestreamUrl={session.livestreamUrl} scheduledAt={session.scheduledAt ?? undefined} className="mt-4" /></article>)}</div>
          ) : <div className="mt-4 rounded-card border border-border bg-surface p-6"><h3 className="text-[17px] font-semibold text-ink">{t.platform.noClasses}</h3><p className="mt-2 text-[15px] text-muted">{t.platform.noClassesBody}</p><ButtonLink href="/courses" className="mt-4">{t.platform.programs}</ButtonLink></div>}
        </section>
        {programsError && <p role="alert" className="mt-6 text-error">{t.platform.loadError}</p>}
        {!programsLoading && ownPrograms.length > 0 && <section className="mt-8"><h2 className="text-[17px] font-semibold text-ink">{t.platform.programs}</h2><div className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">{ownPrograms.map((program) => <ProgramCard key={program.id} program={program} refresh={refreshPrograms} />)}</div></section>}
        {enrolled.length > 0 && <section className="mt-8"><h2 className="text-[17px] font-semibold text-ink">{t.platform.recordings}</h2><div className="mt-4 grid gap-4 md:grid-cols-2">{enrolled.map((course) => {
          if (!course) return null;
          const lessons = getAllLessons(course);
          const completed = getCompletedLessonIds(course.id);
          const next = lessons.find((lesson) => !completed.has(lesson.id)) ?? lessons[0];
          return <article key={course.id} className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-border bg-surface p-5"><h3 className="text-[15px] font-semibold text-ink">{course.title[locale]}</h3><ButtonLink variant="secondary" href={next ? `/course/${course.id}/lesson/${next.id}` : `/course/${course.id}`}>{next ? t.platform.continue : t.platform.openCourse}</ButtonLink></article>;
        })}</div></section>}
        <section className="mt-8" aria-label={t.subjects.math}><WorksheetCard /></section>
      </main><Footer />
    </div>
  );
}
