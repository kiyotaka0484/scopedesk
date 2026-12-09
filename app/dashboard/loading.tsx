export default function DashboardLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-7 w-52 animate-pulse rounded bg-zinc-200/70" />
          <div className="h-4 w-72 animate-pulse rounded bg-zinc-100" />
        </div>
        <div className="h-8 w-32 animate-pulse rounded-lg bg-zinc-100" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-24 animate-pulse rounded-xl border border-zinc-200 bg-white"
          />
        ))}
      </div>

      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-xl border border-zinc-200 bg-white"
          />
        ))}
      </div>
    </div>
  );
}
