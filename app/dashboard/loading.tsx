export default function DashboardLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-48 animate-pulse rounded bg-zinc-200/80" />
            <div className="h-5 w-16 animate-pulse rounded-full bg-indigo-100/80" />
          </div>
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-zinc-100" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-32 animate-pulse rounded-full bg-zinc-100" />
          <div className="h-8 w-32 animate-pulse rounded-lg bg-zinc-200/70" />
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2.5 rounded-xl border border-zinc-200/90 bg-white p-4 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 animate-pulse rounded bg-zinc-100" />
              <div className="size-4 animate-pulse rounded bg-zinc-100" />
            </div>
            <div className="h-7 w-20 animate-pulse rounded bg-zinc-200/70" />
            <div className="h-3 w-36 animate-pulse rounded bg-zinc-100" />
          </div>
        ))}
      </div>

      {/* Filter bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-7 w-20 animate-pulse rounded-lg bg-zinc-100" />
          ))}
        </div>
        <div className="h-8 w-full animate-pulse rounded-lg bg-zinc-100 sm:w-64" />
      </div>

      {/* Project cards */}
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="flex flex-col gap-4 rounded-xl border border-zinc-200/90 bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex-1 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="h-5 w-52 animate-pulse rounded bg-zinc-200/80" />
                <div className="h-5 w-16 animate-pulse rounded-full bg-zinc-100" />
              </div>
              <div className="h-3.5 w-64 max-w-full animate-pulse rounded bg-zinc-100" />
              <div className="h-1.5 w-40 animate-pulse rounded-full bg-zinc-100" />
            </div>
            <div className="flex items-center gap-3">
              <div className="h-6 w-24 animate-pulse rounded bg-zinc-200/70" />
              <div className="h-8 w-20 animate-pulse rounded-lg bg-zinc-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
