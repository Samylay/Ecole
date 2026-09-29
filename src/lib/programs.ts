export type ProgramPlan = {
  id: string;
  period: "annual" | "term" | "monthly" | "installment";
  amountMinor: number; // Centimes, matching existing admin entry/display behavior.
  months: number;
};

export type StudentProgram = {
  id: string;
  subject: string;
  level: "middle" | "high";
  academicYear: string;
  stream: string | null;
  title: { fr: string; en: string; ar: string };
  courseIds: string[];
  plans: ProgramPlan[];
  access: "active" | "grace" | "expired" | "none";
  expiresAt: number | null;
  pendingPayment: { id: number; planId: string | null; amountMinor: number } | null;
};
