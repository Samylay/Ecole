import { Skeleton } from "@/components/Skeleton";

export default function DashboardLoading() {
  return <main className="mx-auto w-full max-w-7xl px-4 py-8"><Skeleton className="h-7 w-56" /><div className="mt-8 grid gap-4 md:grid-cols-2">{[0, 1].map((id) => <Skeleton key={id} className="h-44 rounded-card" />)}</div><Skeleton className="mt-8 h-52 rounded-card" /></main>;
}
