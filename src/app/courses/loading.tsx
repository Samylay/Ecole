import { Skeleton } from "@/components/Skeleton";

export default function CoursesLoading() {
  return <main className="mx-auto w-full max-w-7xl px-4 py-8"><Skeleton className="h-7 w-56" /><Skeleton className="mt-6 h-11 rounded-input" /><div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((id) => <Skeleton key={id} className="h-56 rounded-card" />)}</div></main>;
}
