"use client";

import { use, useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Download,
  ChevronDown,
  Play,
  ClipboardCheck,
  List,
  X,
  Trash2,
  NotebookPen,
} from "lucide-react";
import { useLocale } from "@/lib/locale-context";
import { useAuth } from "@/lib/auth-context";
import { useLiveSessions } from "@/lib/useLiveSessions";
import { useOverlay } from "@/lib/useOverlay";
import { rovingTabIndexHandler } from "@/lib/rovingTabIndex";
import { useToast } from "@/components/Toast";
import { Button, ButtonLink } from "@/components/Button";
import { ProgressBar } from "@/components/Progress";
import { CelebrationCheck } from "@/components/Celebration";
import { LiveSessionLink } from "@/components/LiveSessionLink";
import { VideoControls, YouTubePlayer } from "@/components/VideoControls";
import { QuestionThread } from "@/components/QuestionThread";
import { formatNumber } from "@/lib/i18n";
import { subjectColors, Course } from "@/lib/data";
import { playableVideoUrl } from "@/lib/media";
import { WORKSHEET_URL } from "@/components/WorksheetCard";
import { useContent } from "@/lib/content-context";
import {
  isLessonCompleted,
  toggleLessonCompleted,
  getCompletedLessonIds,
  getNotes,
  addNote,
  deleteNote,
  migrateLegacyProgress,
  recordActiveDay,
  isDocumentDownloaded,
  recordDocumentDownload,
  getCompletedExercises,
  toggleExerciseCompleted,
  getResumePosition,
  setResumePosition,
  getLastQuizAttempt,
  isEnrolled,
  LessonNote,
  getDataSaverEnabled,
} from "@/lib/progress";

type Tab = "about" | "notes" | "questions" | "documents";

const QUIZ_PASS_RATIO = 0.6;

// A chapter's last lesson routes to its quiz first (if not yet passed);
// otherwise falls through to the next lesson (first lesson of the next
// chapter, or null once the whole course is done).
function computeNextHref(
  courseId: string,
  course: Course,
  lessonId: string,
  nextLessonId: string | null,
  hasQuiz: (courseId: string, chapterId: string) => boolean,
): string | null {
  const chapter = course.chapters.find((c) => c.lessons.some((l) => l.id === lessonId));
  const isLastInChapter = chapter ? chapter.lessons[chapter.lessons.length - 1].id === lessonId : false;
  if (chapter && isLastInChapter && hasQuiz(courseId, chapter.id)) {
    const attempt = getLastQuizAttempt(courseId, chapter.id);
    const passed = attempt ? attempt.score / attempt.total >= QUIZ_PASS_RATIO : false;
    if (!passed) return `/course/${courseId}/quiz/${chapter.id}`;
  }
  return nextLessonId ? `/course/${courseId}/lesson/${nextLessonId}` : null;
}

// Real player position via the YouTube IFrame API (the iframe already
// requests enablejsapi=1 — see withPlayerParams below).
type YTPlayerInstance = YouTubePlayer;

declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string,
        options: { events?: { onReady?: (event: { target: YTPlayerInstance }) => void } }
      ) => YTPlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeAPI(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });
  return ytApiPromise;
}

function withPlayerParams(url: string, dataSaver: boolean): string {
  try {
    const u = new URL(url);
    u.searchParams.set("enablejsapi", "1");
    if (dataSaver) {
      // Autoplay off is the reliable data saving lever we control (YouTube
      // deprecated client-set playback quality, so we do not pretend to cap it;
      // the user picks quality in the player and the saver chip reminds them).
      u.searchParams.set("autoplay", "0");
    }
    if (typeof window !== "undefined") u.searchParams.set("origin", window.location.origin);
    return u.toString();
  } catch {
    return url;
  }
}

const VIEWED_THRESHOLD = 0.8;

export default function LessonPage({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>;
}) {
  const { courseId, lessonId } = use(params);
  const { locale, t, dir } = useLocale();
  const { user, isLoading } = useAuth();
  const { getLesson, getAllLessons, chapterHasQuiz, canAccessCourse, isFreeCourse, getQuiz, loading: contentLoading } = useContent();
  const result = getLesson(courseId, lessonId);
  const videoUrl = playableVideoUrl(result?.lesson.videoUrl);
  const documentOnly = !videoUrl && Boolean(result?.lesson.documents?.length);
  const accessible = canAccessCourse(courseId);
  const router = useRouter();
  const { showToast } = useToast();

  const [completed, setCompleted] = useState(false);
  const [enrolled, setEnrolled] = useState(false);
  const liveSessions = useLiveSessions(courseId, enrolled);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<Tab>("about");
  const tabListRef = useRef<HTMLDivElement>(null);
  const [notes, setNotes] = useState<LessonNote[]>([]);
  const [noteText, setNoteText] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [downloadTick, setDownloadTick] = useState(0);
  const [previewOpen, setPreviewOpen] = useState<number | null>(null);
  const [exerciseTick, setExerciseTick] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [celebrate, setCelebrate] = useState<"idle" | "in" | "out">("idle");
  const [currentTime, setCurrentTime] = useState(0);
  const [player, setPlayer] = useState<YTPlayerInstance | null>(null);
  const [dataSaver, setDataSaver] = useState(false);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const activeRowRef = useRef<HTMLAnchorElement | null>(null);
  const drawerPanelRef = useRef<HTMLDivElement>(null);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  useOverlay(drawerOpen, closeDrawer, drawerPanelRef);

  useEffect(() => {
    if (!isLoading && !user) router.push(`/signin?next=${encodeURIComponent(`/course/${courseId}/lesson/${lessonId}`)}`);
  }, [user, isLoading, router]);

  useEffect(() => {
    migrateLegacyProgress();
    setEnrolled(isFreeCourse(courseId) ? isEnrolled(courseId) : accessible);
    setCompleted(isLessonCompleted(courseId, lessonId));
    setCompletedIds(getCompletedLessonIds(courseId));
    setNotes(getNotes(courseId, lessonId));
    setTab(documentOnly ? "documents" : "about");
    setPreviewOpen(null);
    setCountdown(null);
    setDrawerOpen(false);
    setCelebrate("idle");
    setDataSaver(getDataSaverEnabled());
    if (user) recordActiveDay();
  }, [courseId, lessonId, user, documentOnly, accessible, isFreeCourse]);

  // Celebration checkmark: brief entrance, hold, then fade out.
  useEffect(() => {
    if (celebrate === "in") {
      const hold = setTimeout(() => setCelebrate("out"), 1100);
      return () => clearTimeout(hold);
    }
    if (celebrate === "out") {
      const done = setTimeout(() => setCelebrate("idle"), 220);
      return () => clearTimeout(done);
    }
  }, [celebrate]);

  // Active sidebar row auto-scrolls into view.
  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: "nearest" });
  }, [lessonId]);

  // Wire the YouTube IFrame API to the player: resume at the last saved
  // position, poll real playback position (not a wall-clock timer) to persist
  // it and to auto-mark the lesson viewed once ≥80% watched.
  useEffect(() => {
    if (!videoUrl || !accessible || !user) return;
    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | null = null;
    let markedViewed = false;
    const elementId = `yt-player-${courseId}-${lessonId}`;

    loadYouTubeIframeAPI().then(() => {
      if (cancelled || !window.YT) return;
      playerRef.current = new window.YT.Player(elementId, {
        events: {
          onReady: (event) => {
            if (cancelled) return;
            setPlayer(event.target);
            const resumeAt = getResumePosition(courseId, lessonId);
            const linkedValue = new URLSearchParams(window.location.search).get("t");
            const linkedAt = linkedValue === null ? NaN : Number(linkedValue);
            const startAt = Number.isFinite(linkedAt) && linkedAt >= 0 ? linkedAt : resumeAt;
            if (startAt > 0) event.target.seekTo(startAt, true);
            interval = setInterval(() => {
              const player = playerRef.current;
              if (!player) return;
              const current = player.getCurrentTime();
              const duration = player.getDuration();
              setCurrentTime(current);
              setResumePosition(courseId, lessonId, Math.floor(current));
              if (!markedViewed && duration > 0 && current / duration >= VIEWED_THRESHOLD) {
                markedViewed = true;
                if (!isLessonCompleted(courseId, lessonId)) {
                  toggleLessonCompleted(courseId, lessonId, true);
                  setCompleted(true);
                  setCompletedIds(getCompletedLessonIds(courseId));
                  setCelebrate("in");
                }
              }
            }, 2000);
          },
        },
      });
    });

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
      (playerRef.current as { destroy?: () => void } | null)?.destroy?.();
      playerRef.current = null;
      setPlayer(null);
    };
  }, [courseId, lessonId, dataSaver, videoUrl, accessible, user]);

  const allLessons = result ? getAllLessons(result.course) : [];
  const currentIndex = allLessons.findIndex((l) => l.id === lessonId);
  const nextLesson = currentIndex >= 0 && currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;
  const nextHref = result ? computeNextHref(courseId, result.course, lessonId, nextLesson?.id ?? null, chapterHasQuiz) : null;

  const goNext = useCallback(() => {
    if (nextHref) router.push(nextHref);
  }, [nextHref, router]);

  // Auto-advance countdown after marking complete (cancellable).
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      goNext();
      return;
    }
    const id = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(id);
  }, [countdown, goNext]);

  if (isLoading || contentLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-bg px-4 text-center">
        <h1 className="text-[22px] font-semibold text-ink">{t.states.notFoundTitle}</h1>
        <Link href="/courses" className="mt-4 font-medium text-primary hover:underline">
          {t.states.notFoundCta}
        </Link>
      </div>
    );
  }

  if (!accessible) {
    return <div className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-[22px] font-semibold text-ink">{t.platform.paidAccess}</h1><p className="mt-3 text-[15px] text-muted">{t.platform.noLessonAccess}</p><ButtonLink href={`/courses?subject=${result.course.subject}`} className="mt-5">{t.platform.choosePlan}</ButtonLink></div>;
  }

  const { lesson, course } = result;
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const progress = allLessons.length ? Math.round((allLessons.filter((item) => completedIds.has(item.id)).length / allLessons.length) * 100) : 0;
  const colors = subjectColors[course.subject];

  const handleMarkComplete = () => {
    const next = !completed;
    toggleLessonCompleted(courseId, lessonId, next);
    setCompleted(next);
    setCompletedIds(getCompletedLessonIds(courseId));
    if (next) {
      showToast(t.lesson.completedToast);
      setCelebrate("in");
      if (nextHref) setCountdown(5);
    } else {
      setCountdown(null);
    }
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    const seconds = Math.floor(playerRef.current?.getCurrentTime() ?? 0);
    const ts = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    addNote(courseId, lessonId, ts, noteText.trim());
    setNotes(getNotes(courseId, lessonId));
    setNoteText("");
  };

  const PrevChevron = dir === "rtl" ? ChevronRight : ChevronLeft;
  const NextChevron = dir === "rtl" ? ChevronLeft : ChevronRight;

  const sidebar = (
    <nav aria-label={t.lesson.chaptersDrawer} className="flex h-full flex-col">
      <div className="border-b border-border p-4">
        <Link
          href={`/course/${courseId}`}
          className="flex items-center gap-1.5 text-[13px] font-medium text-muted transition-[color,transform] duration-[var(--duration-fast)] ease-[var(--ease-out-custom)] hover:text-ink active:scale-[0.98]"
        >
          <ArrowLeft className={`h-4 w-4 ${dir === "rtl" ? "-scale-x-100" : ""}`} aria-hidden="true" />
          {t.lesson.backToCourse}
        </Link>
        <h2 className="mt-2 truncate text-[15px] font-semibold text-ink">{course.title[locale]}</h2>
        <Link
          href="/mes-notes"
          className="mt-3 flex min-h-11 items-center gap-2 rounded-input px-3 text-[13px] font-medium text-primary transition-[background-color,transform] duration-[var(--duration-fast)] ease-[var(--ease-out-custom)] hover:bg-primary-soft active:scale-[0.98]"
        >
          <NotebookPen className="h-4 w-4" aria-hidden="true" />
          {t.notes.viewAll}
        </Link>
      </div>
      <div className="flex-1 overflow-y-auto">
        {course.chapters.map((chapter) => (
          <div key={chapter.id}>
            <p className="px-4 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wide text-faint">
              {chapter.title[locale]}
            </p>
            {chapter.lessons.map((l) => {
              const isDone = completedIds.has(l.id);
              const isCurrent = l.id === lessonId;
              return (
                <Link
                  key={l.id}
                  ref={isCurrent ? activeRowRef : undefined}
                  href={`/course/${courseId}/lesson/${l.id}`}
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => setDrawerOpen(false)}
                  className={`flex min-h-12 items-center gap-3 border-s-2 px-4 py-2 text-[13px] transition-[background-color,color,border-color,transform] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] active:scale-[0.98] ${
                    isCurrent
                      ? "border-primary bg-primary-soft/50 font-semibold text-primary-hover dark:text-primary"
                      : "border-transparent text-slate hover:bg-bg"
                  }`}
                >
                  {isDone ? (
                    <Check className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  ) : (
                    <Play className={`h-4 w-4 shrink-0 text-faint ${dir === "rtl" ? "-scale-x-100" : ""}`} aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 truncate">{l.title[locale]}</span>
                  <span className="shrink-0 font-mono text-[11px] text-faint">{l.duration}</span>
                </Link>
              );
            })}
            {chapterHasQuiz(courseId, chapter.id) && (
              <Link
                href={`/course/${courseId}/quiz/${chapter.id}`}
                onClick={() => setDrawerOpen(false)}
                className="flex min-h-12 items-center gap-3 border-s-2 border-transparent bg-warning-soft/40 px-4 py-2 text-[13px] font-medium text-ink transition-[background-color,transform] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] hover:bg-warning-soft active:scale-[0.98]"
              >
                <ClipboardCheck className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                <span className="flex-1">{t.course.quiz}</span>
              </Link>
            )}
          </div>
        ))}
      </div>
    </nav>
  );

  const TABS: [Tab, string][] = [
    ["about", t.lesson.about],
    ["notes", t.lesson.myNotes],
    ["questions", t.qa.questions],
    ...(lesson.documents?.length ? [["documents", t.lesson.resources] as [Tab, string]] : []),
  ];
  const onTabsKeyDown = rovingTabIndexHandler(
    tabListRef,
    '[role="tab"]',
    (i) => setTab(TABS[i][0]),
    dir,
  );

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      {/* Top bar with course progress */}
      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="flex h-14 items-center gap-4 px-4 sm:px-6">
          <Link
            href={`/course/${courseId}`}
            aria-label={t.lesson.backToCourse}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill text-slate transition-[background-color,transform] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] hover:bg-mist active:scale-[0.98]"
          >
            <ArrowLeft className={`h-5 w-5 ${dir === "rtl" ? "-scale-x-100" : ""}`} aria-hidden="true" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-ink">{course.title[locale]}</p>
            <div className="mt-1 flex items-center gap-2">
              <ProgressBar value={progress} className="max-w-48" label={t.lesson.courseProgress} />
              <span className="font-mono text-[11px] text-muted">{formatNumber(locale, progress)}%</span>
            </div>
          </div>
          <button
            onClick={() => setDrawerOpen(true)}
            className="flex min-h-11 items-center gap-2 rounded-pill px-3 text-[13px] font-medium text-slate transition-[background-color,transform] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] hover:bg-mist active:scale-[0.98] lg:hidden"
            aria-expanded={drawerOpen}
          >
            <List className="h-5 w-5" aria-hidden="true" />
            {t.lesson.chaptersDrawer}
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1400px] flex-1">
        {/* Main */}
        <main className="page-enter min-w-0 flex-1 px-4 py-6 sm:px-6">
          {/* Recording or document-only lesson */}
          {videoUrl ? <div className="grid overflow-hidden rounded-card bg-ink shadow-card">
            <div className="min-w-0">
              <div className="relative aspect-video">
              <iframe
                ref={iframeRef}
                id={`yt-player-${courseId}-${lessonId}`}
                src={withPlayerParams(videoUrl, dataSaver)}
                className="absolute inset-0 h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                title={lesson.title[locale]}
              />
              {dataSaver && (
                <span className="pointer-events-none absolute start-3 top-3 rounded-chip bg-ink/80 px-2.5 py-1 text-[11px] font-medium text-white shadow-card">
                  {t.dataSaver.active}
                </span>
              )}
              {celebrate !== "idle" && (
                <div
                  className={`pointer-events-none absolute inset-0 flex items-center justify-center bg-ink/60 transition-opacity duration-[var(--duration-base)] ease-[var(--ease-out-custom)] ${
                    celebrate === "out" ? "opacity-0" : "opacity-100"
                  }`}
                >
                  <CelebrationCheck />
                </div>
              )}
              </div>
              <VideoControls
                player={player}
                iframe={iframeRef.current}
                labels={t.video}
              />
            </div>
          </div> : <section className="rounded-card border border-border bg-surface p-6"><div className="flex items-start gap-4"><FileText className="h-7 w-7 shrink-0 text-primary" aria-hidden="true" /><div><p className="text-[13px] font-medium text-primary">{t.platform.noRecording}</p><p className="mt-2 text-[15px] leading-relaxed text-slate">{lesson.description[locale]}</p></div></div>{documentOnly && <div className="mt-4 flex flex-wrap gap-3">{lesson.documents?.map((document) => <ButtonLink key={document.url} href={document.url} target="_blank" rel="noopener noreferrer" variant="secondary">{t.platform.viewPdf}</ButtonLink>)}</div>}</section>}

          {/* Title + mark complete */}
          <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[22px] font-semibold text-ink">{lesson.title[locale]}</h1>
              {videoUrl && <p className="mt-1 font-mono text-[11px] text-muted">{lesson.duration}</p>}
            </div>
            <Button variant={completed ? "secondary" : "primary"} onClick={handleMarkComplete}>
              <Check className="h-4 w-4" aria-hidden="true" />
              {completed ? t.lesson.markedComplete : t.lesson.markComplete}
            </Button>
          </div>

          {liveSessions
            .filter((session) => session.lessonId === lessonId || (!session.lessonId && session.chapterId === result.chapter.id))
            .map((session) => (
              <LiveSessionLink
                key={session.lessonId}
                livestreamUrl={session.livestreamUrl}
                scheduledAt={session.scheduledAt ?? undefined}
                className="mt-4"
              />
            ))}

          {/* Auto-advance banner */}
          {countdown !== null && nextHref && (
            <div
              role="status"
              className="mt-4 flex items-center justify-between rounded-card bg-primary-soft px-5 py-3"
            >
              <span className="text-[13px] font-medium text-primary-hover dark:text-primary">
                {t.lesson.autoAdvance.replace("5", formatNumber(locale, countdown))}
              </span>
              <button
                onClick={() => setCountdown(null)}
                className="rounded-pill px-3 py-1.5 text-[13px] font-semibold text-primary-hover underline underline-offset-2 dark:text-primary"
              >
                {t.lesson.stayHere}
              </button>
            </div>
          )}

          {/* Tabs */}
          <div
            ref={tabListRef}
            role="tablist"
            aria-label={t.lesson.about}
            onKeyDown={onTabsKeyDown}
            className="mt-6 flex gap-1 overflow-x-auto border-b border-border"
          >
            {TABS.map(([value, label]) => (
              <button
                key={value}
                id={`tab-${value}`}
                role="tab"
                aria-selected={tab === value}
                aria-controls={`panel-${value}`}
                tabIndex={tab === value ? 0 : -1}
                onClick={() => setTab(value)}
                className={`-mb-px min-h-11 shrink-0 border-b-2 px-3 text-[13px] font-medium transition-[border-color,color,transform] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] active:scale-[0.98] sm:px-4 sm:text-[15px] ${
                  tab === value ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="py-5">
            {tab === "about" && (
              <div
                role="tabpanel"
                id="panel-about"
                aria-labelledby="tab-about"
                className="max-w-2xl text-[15px] leading-relaxed text-slate"
              >
                <p>{lesson.description[locale]}</p>
                {(getQuiz(courseId, result.chapter.id) ?? []).some((question) => question.lessonId === lessonId) && <section className="mt-5"><h2 className="text-[17px] font-semibold text-ink">{t.platform.studyNotes}</h2><ul className="mt-3 space-y-3">{(getQuiz(courseId, result.chapter.id) ?? []).filter((question) => question.lessonId === lessonId).map((question) => <li key={question.id} className="rounded-input bg-surface p-4">{question.explanation[locale]}</li>)}</ul></section>}
              </div>
            )}

            {tab === "notes" && (
              <div role="tabpanel" id="panel-notes" aria-labelledby="tab-notes" className="max-w-2xl">
                <form onSubmit={handleAddNote} className="flex gap-3">
                  <input
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder={t.lesson.notePlaceholder}
                    aria-label={t.lesson.addNote}
                    className="h-12 flex-1 rounded-input border-[1.5px] border-mist bg-surface px-4 text-[15px] text-ink placeholder:text-faint focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary-soft"
                  />
                  <Button type="submit" disabled={!noteText.trim()}>
                    {t.lesson.addNote}
                  </Button>
                </form>
                {notes.length === 0 ? (
                  <p className="mt-6 text-[15px] text-muted">{t.lesson.noNotes}</p>
                ) : (
                  <ul className="mt-5 space-y-3">
                    {notes.map((note) => (
                      <li key={note.id} className="flex items-start gap-3 rounded-card border border-border bg-surface p-4">
                        <span className="rounded-chip bg-primary-soft px-2 py-0.5 font-mono text-[11px] font-medium text-primary-hover dark:text-primary">
                          {note.timestamp}
                        </span>
                        <div className="min-w-0 flex-1">
                          {note.quote && (
                            <blockquote className="mb-2 border-s-2 border-primary ps-3 text-[13px] italic text-muted">
                              <span className="sr-only">{t.notes.quoteLabel}: </span>
                              “{note.quote}”
                            </blockquote>
                          )}
                          <p className="text-[15px] text-slate">{note.text}</p>
                        </div>
                        <button
                          onClick={() => {
                            deleteNote(courseId, lessonId, note.id);
                            setNotes(getNotes(courseId, lessonId));
                          }}
                          aria-label={`${t.common.delete} — ${note.timestamp}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-pill text-faint transition-[background-color,color,transform] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] hover:bg-error-soft hover:text-error active:scale-[0.98]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {tab === "questions" && (
              <div role="tabpanel" id="panel-questions" aria-labelledby="tab-questions">
                <QuestionThread
                  courseId={courseId}
                  lessonId={lessonId}
                  isStaff={user.role === "teacher" || user.role === "admin"}
                  canAsk={enrolled}
                />
              </div>
            )}

            {tab === "documents" && (
              <div role="tabpanel" id="panel-documents" aria-labelledby="tab-documents" className="max-w-2xl">
                {!lesson.documents || lesson.documents.length === 0 ? (
                  <p className="text-[15px] text-muted">{t.lesson.noDocuments}</p>
                ) : (
                  <ul className="space-y-3">
                    {lesson.documents.map((doc, i) => {
                      void downloadTick;
                      const downloaded = isDocumentDownloaded(courseId, lessonId, doc.name);
                      const previewingThis = previewOpen === i;
                      return (
                        <li key={i} className="rounded-card border border-border bg-surface p-4">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className={`flex h-10 w-10 items-center justify-center rounded-input ${colors.bg} ${colors.text}`}>
                              <FileText className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink">{doc.url === WORKSHEET_URL ? t.resources.resourceTitle : doc.name}</span>
                            {downloaded && (
                              <span
                                className="flex items-center gap-1 text-[13px] text-success"
                                title={t.course.downloaded}
                              >
                                <Check className="h-4 w-4" aria-hidden="true" />
                                <span className="sr-only">{t.course.downloaded}</span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setPreviewOpen(previewingThis ? null : i)}
                              aria-expanded={previewingThis}
                              className="flex min-h-11 items-center gap-1.5 rounded-pill px-4 text-[13px] font-semibold text-slate transition-[background-color,transform] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] hover:bg-mist active:scale-[0.98]"
                            >
                              <ChevronDown
                                className={`h-4 w-4 transition-transform duration-[var(--duration-base)] ${previewingThis ? "rotate-180" : ""}`}
                                aria-hidden="true"
                              />
                              {previewingThis ? t.lesson.hidePreview : t.lesson.previewPdf}
                            </button>
                            <a
                              href={doc.url}
                              download={doc.url === WORKSHEET_URL ? "layaida-fonctions-exponentielles-exercices.pdf" : doc.name}
                              onClick={() => {
                                recordDocumentDownload(courseId, lessonId, doc.name);
                                setDownloadTick((n) => n + 1);
                              }}
                              className="flex min-h-11 items-center gap-1.5 rounded-pill px-4 text-[13px] font-semibold text-primary transition-[background-color,transform] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] hover:bg-primary-soft active:scale-[0.98]"
                            >
                              <Download className="h-4 w-4" aria-hidden="true" />
                              {t.course.downloadPdf}
                            </a>
                          </div>
                          {previewingThis && (
                            <div className="page-enter mt-3 overflow-hidden rounded-input border border-border">
                              <iframe src={doc.url} title={doc.name} className="h-[70vh] w-full" />
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {lesson.exercises && lesson.exercises.length > 0 && (() => {
                  void exerciseTick;
                  const completed = getCompletedExercises(courseId, lessonId);
                  return (
                    <div className="mt-6">
                      <div className="mb-3 flex items-baseline justify-between gap-3">
                        <h3 className="text-[15px] font-semibold text-ink">{t.lesson.exercisesTitle}</h3>
                        <span className="text-[13px] text-muted">
                          {formatNumber(locale, completed.length)}/{formatNumber(locale, lesson.exercises.length)} {t.lesson.exercisesDone}
                        </span>
                      </div>
                      <ul className="space-y-2">
                        {lesson.exercises.map((ex, i) => {
                          const done = completed.includes(ex.id);
                          return (
                            <li key={ex.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  toggleExerciseCompleted(courseId, lessonId, ex.id);
                                  setExerciseTick((n) => n + 1);
                                }}
                                aria-pressed={done}
                                className="flex min-h-11 w-full items-center gap-3 rounded-input border border-border bg-surface px-3 py-2 text-start transition-[background-color,transform] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] hover:bg-mist active:scale-[0.98]"
                              >
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-[background-color,border-color] duration-[var(--duration-base)] ${
                                    done ? `${colors.accent} border-transparent` : "border-border"
                                  }`}
                                >
                                  {done && <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />}
                                </span>
                                <span className={`text-[14px] ${done ? "text-muted line-through" : "text-ink"}`}>
                                  {formatNumber(locale, i + 1)}. {ex.label[locale]}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Prev / next */}
          <div className="mt-2 flex items-center justify-between border-t border-border pt-5">
            {prevLesson ? (
              <Link
                href={`/course/${courseId}/lesson/${prevLesson.id}`}
                className="flex min-h-11 items-center gap-1.5 rounded-pill px-4 text-[15px] font-medium text-slate transition-[background-color,transform] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] hover:bg-mist active:scale-[0.98]"
              >
                <PrevChevron className="h-5 w-5" aria-hidden="true" />
                {t.lesson.previous}
              </Link>
            ) : (
              <span />
            )}
            {nextHref ? (
              <Link
                href={nextHref}
                className="flex min-h-11 items-center gap-1.5 rounded-pill bg-primary px-5 text-[15px] font-semibold text-white shadow-primary transition-[background-color,transform] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] hover:bg-primary-hover active:scale-[0.98]"
              >
                {t.lesson.next}
                <NextChevron className="h-5 w-5" aria-hidden="true" />
              </Link>
            ) : (
              <span />
            )}
          </div>

          {/* Course complete: reached once the last lesson/quiz of the course is done */}
          {completed && !nextHref && (
            <div className="mt-5 flex flex-col items-center gap-3 rounded-card bg-success-soft px-5 py-8 text-center">
              <CelebrationCheck size={56} />
              <div>
                <p className="text-[17px] font-semibold text-ink">{t.lesson.courseCompleteTitle}</p>
                <p className="mt-1 text-[15px] text-slate">{t.lesson.courseCompleteBody}</p>
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-3">
                <ButtonLink href={`/course/${courseId}/certificate`}>{t.certificate.viewCertificate}</ButtonLink>
                <ButtonLink href="/dashboard" variant="secondary">
                  {t.nav.dashboard}
                </ButtonLink>
                <ButtonLink href="/my-courses" variant="secondary">
                  {t.nav.myCourses}
                </ButtonLink>
              </div>
            </div>
          )}
        </main>

        {/* Desktop sidebar — 320px, at inline-end (flips in RTL automatically) */}
        <aside className="hidden w-80 shrink-0 border-s border-border bg-surface lg:block">
          <div className="sticky top-14 h-[calc(100vh-3.5rem)]">{sidebar}</div>
        </aside>
      </div>

      {/* Mobile chapters bottom drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <button aria-hidden="true" tabIndex={-1} className="backdrop-enter absolute inset-0 bg-ink/40" onClick={() => setDrawerOpen(false)} />
          <div
            ref={drawerPanelRef}
            role="dialog"
            aria-modal="true"
            aria-label={t.lesson.chaptersDrawer}
            className="sheet-enter absolute inset-x-0 bottom-0 flex max-h-[80vh] flex-col rounded-t-card bg-surface shadow-modal"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="text-[15px] font-semibold text-ink">{t.lesson.chaptersDrawer}</h2>
              <button
                onClick={() => setDrawerOpen(false)}
                aria-label={t.common.close}
                className="flex h-11 w-11 items-center justify-center rounded-pill text-slate hover:bg-mist"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{sidebar}</div>
          </div>
        </div>
      )}
    </div>
  );
}
