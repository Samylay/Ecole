"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, ArrowRight } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { WorksheetCard } from "@/components/WorksheetCard";
import { ButtonLink } from "@/components/Button";
import { usePrograms } from "@/lib/usePrograms";
import { useLocale } from "@/lib/locale-context";
import { useAuth } from "@/lib/auth-context";
import { formatNumber } from "@/lib/i18n";
import { subjectColors, subjectIcons, Subject } from "@/lib/data";

const subjects: Subject[] = ["math", "physics", "biology"];

export default function HomePage() {
  const { t, locale, dir } = useLocale();
  const { programs } = usePrograms();
  const { user, isLoading } = useAuth();
  const router = useRouter();

  // Signed-in home is the dashboard.
  useEffect(() => {
    if (!isLoading && user) router.replace("/dashboard");
  }, [user, isLoading, router]);


  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <a href="#main" className="skip-to-content">
        {t.common.skipToContent}
      </a>
      <Navbar />

      <main id="main" className="flex-1">
        {/* Hero — mist band with central search pill */}
        <section className="bg-mist/40">
          <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 md:py-24">
            <h1 className="text-[30px] font-semibold leading-tight text-ink md:text-4xl">{t.platform.homeTitle}</h1>
            <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-slate">{t.platform.homeBody}</p>

            <form
              className="relative mx-auto mt-8 max-w-xl"
              onSubmit={(e) => {
                e.preventDefault();
                const q = new FormData(e.currentTarget).get("q");
                router.push(q ? `/courses?q=${encodeURIComponent(String(q))}` : "/courses");
              }}
              role="search"
            >
              <Search
                className="pointer-events-none absolute inset-y-0 start-5 my-auto h-5 w-5 text-faint"
                aria-hidden="true"
              />
              <input
                type="search"
                name="q"
                placeholder={t.home.hero.searchPlaceholder}
                aria-label={t.common.search}
                className="h-14 w-full rounded-pill border-[1.5px] border-mist bg-surface pe-14 text-[15px] text-ink shadow-card placeholder:text-faint focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary-soft"
                style={{ paddingInlineStart: "3.25rem" }}
              />
              <button
                type="submit"
                aria-label={t.common.search}
                className="absolute inset-y-0 end-2 my-auto flex h-11 w-11 items-center justify-center rounded-pill bg-primary text-white shadow-primary transition-transform duration-[var(--duration-base)] active:scale-[0.98] hover:bg-primary-hover"
              >
                <ArrowRight className={`h-5 w-5 ${dir === "rtl" ? "-scale-x-100" : ""}`} aria-hidden="true" />
              </button>
            </form>
          </div>
        </section>

        {/* Subject tiles */}
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <h2 className="text-[22px] font-semibold text-ink">{t.home.subjects}</h2>
          <p className="mt-1 text-[15px] text-muted">{t.platform.programsBody}</p>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {subjects.map((subject) => {
              const colors = subjectColors[subject];
              const count = programs.filter((program) => program.subject === subject).length;
              return (
                <Link
                  key={subject}
                  href={`/courses?subject=${subject}`}
                  className={`group rounded-card ${colors.bg} border border-transparent p-6 transition-[transform,border-color,box-shadow] duration-[var(--duration-base)] ease-[var(--ease-out-custom)] hover:-translate-y-0.5 hover:border-border hover:shadow-lift active:scale-[0.98]`}
                >
                  <span className={`text-4xl ${colors.text}`} aria-hidden="true">
                    {subjectIcons[subject]}
                  </span>
                  <h3 className={`mt-3 text-[17px] font-semibold ${colors.text}`}>{t.subjects[subject]}</h3>
                  <p className="mt-1 text-[13px] text-muted">
                    {formatNumber(locale, count)} {t.admin.plans}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8"><ButtonLink href="/courses">{t.platform.programs}</ButtonLink></section>
        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8" aria-label={t.subjects.math}><WorksheetCard /></section>

      </main>

      <Footer />
    </div>
  );
}
