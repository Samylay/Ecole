"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "./Button";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { formatNumber } from "@/lib/i18n";
import type { StudentProgram } from "@/lib/programs";

export function ProgramCard({ program, refresh }: { program: StudentProgram; refresh: () => Promise<void> }) {
  const { user } = useAuth();
  const { t, locale } = useLocale();
  const router = useRouter();
  const [planId, setPlanId] = useState(program.plans[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const plan = program.plans.find((item) => item.id === planId) ?? program.plans[0];
  const active = program.access === "active" || program.access === "grace";
  const staff = user?.role === "teacher" || user?.role === "admin";
  const requestPayment = async () => {
    if (!user) { router.push("/signin?next=%2Fcourses"); return; }
    if (!plan) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/payments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ programId: program.id, planId: plan.id }) });
      if (!response.ok) {
        setError(response.status === 409 ? t.platform.priceChanged : t.platform.loadError);
        return;
      }
      await refresh();
    } catch { setError(t.platform.loadError); }
    finally { setBusy(false); }
  };
  const periods = { annual: t.admin.periodAnnual, term: t.admin.periodTerm, monthly: t.admin.periodMonthly, installment: t.admin.periodInstallment };
  return (
    <article className="flex min-w-0 flex-col rounded-card border border-border bg-surface p-5">
      <p className="text-[13px] text-muted">{t.levels[program.level]}{program.academicYear !== "unspecified" ? ` · ${program.academicYear}` : ""}</p>
      <h3 className="mt-1 break-words text-[17px] font-semibold text-ink">{program.title[locale]}</h3>
      {program.stream && <p className="mt-1 text-[13px] text-muted">{t.academicStreams[program.stream as keyof typeof t.academicStreams] ?? program.stream}</p>}
      {active && <p className="mt-3 text-[13px] font-medium text-success">{t.platform.activeAccess}{program.expiresAt ? ` · ${t.platform.expires.replace("{date}", new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(program.expiresAt))}` : ""}</p>}
      {program.access === "expired" && <p className="mt-3 text-[13px] text-warning">{t.platform.expiredAccess}</p>}
      {(active || staff) && <div className="mt-4 flex flex-wrap gap-2">{program.courseIds.map((id) => <ButtonLink key={id} href={`/course/${id}`} variant="secondary">{t.platform.openCourse}</ButtonLink>)}</div>}
      {program.pendingPayment ? (
        <div role="status" className="mt-4 rounded-input bg-warning-soft p-4 text-[13px] text-ink">
          <p className="font-semibold">{t.platform.pending}</p>
          <p className="mt-2">{t.platform.cashInstructions}</p>
          <p className="mt-2 font-mono">{t.platform.paymentReference}: {formatNumber(locale, program.pendingPayment.id)} · {new Intl.NumberFormat(locale, { style: "currency", currency: "DZD" }).format(program.pendingPayment.amountMinor / 100)}</p>
        </div>
      ) : !active && !staff && plan && (
        <div className="mt-auto pt-4">
          <label className="block text-[13px] font-medium text-slate" htmlFor={`plan-${program.id}`}>{t.admin.plans}</label>
          <select id={`plan-${program.id}`} value={plan.id} onChange={(event) => setPlanId(event.target.value)} className="mt-2 min-h-11 w-full min-w-0 rounded-input border border-border bg-surface px-3 text-[15px] text-ink">
            {program.plans.map((item) => <option key={item.id} value={item.id}>{periods[item.period]} · {new Intl.NumberFormat(locale, { style: "currency", currency: "DZD" }).format(item.amountMinor / 100)}</option>)}
          </select>
          <p className="mt-2 text-[13px] text-muted">{t.platform.coverage.replace("{months}", formatNumber(locale, plan.months))}</p>
          <Button className="mt-4 w-full" loading={busy} onClick={requestPayment}>{user ? t.platform.requestCash : t.nav.signIn}</Button>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-[13px] text-error">{error}</p>}
    </article>
  );
}
