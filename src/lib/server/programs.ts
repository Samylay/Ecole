import { getStudentCourse } from "./content";
import { listAccessPlans, listPaymentsForUser, listSubjectEntitlements, listSubjectProgramCourseIds, listSubjectPrograms } from "./db";
import type { StudentProgram } from "@/lib/programs";

/** Explicit public fields only. Payment and access data belongs to the caller. */
export function studentPrograms(userId?: number): StudentProgram[] {
  const entitlements = userId ? listSubjectEntitlements(userId) : [];
  const payments = userId ? listPaymentsForUser(userId) : [];
  return listSubjectPrograms().flatMap((program) => {
    const courseIds = listSubjectProgramCourseIds(program.id).filter((id) => getStudentCourse(id));
    const plans = listAccessPlans(program.id);
    const access = entitlements.filter((item) => item.program_id === program.id);
    const current = access.filter((item) => item.access_state === "active" || item.access_state === "grace")
      .sort((a, b) => (b.expires_at ?? Infinity) - (a.expires_at ?? Infinity))[0];
    // An empty program or one without a sellable plan cannot be purchased.
    // Keep an already purchased program visible even if its plan was retired.
    if (!courseIds.length || (!plans.length && !access.length)) return [];
    const pending = payments.find((item) => item.program_id === program.id && item.status === "pending");
    return [{
      id: program.id, subject: program.subject, level: program.level,
      academicYear: program.academic_year, stream: program.stream,
      title: { fr: program.title_fr, en: program.title_en, ar: program.title_ar }, courseIds,
      plans: plans.map((plan) => ({ id: plan.id, period: plan.period, amountMinor: plan.amount_dzd, months: plan.period_months * plan.periods_covered })),
      access: current ? (current.access_state === "grace" ? "grace" : "active") : (access.some((item) => item.access_state === "expired") ? "expired" : "none"),
      expiresAt: current?.expires_at ?? null,
      pendingPayment: pending ? { id: pending.id, planId: pending.plan_id, amountMinor: pending.amount } : null,
    }];
  });
}
