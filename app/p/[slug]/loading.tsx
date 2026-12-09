export default function PortalLoading() {
  return (
    <div
      className="flex min-h-screen flex-col bg-zinc-50/70"
      aria-busy="true"
      aria-label="Loading client approval portal"
    >
      <div className="h-1.5 w-full bg-zinc-200" />

      {/* Portal header */}
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="size-3 animate-pulse rounded-full bg-zinc-200" />
            <div className="h-4 w-36 animate-pulse rounded bg-zinc-200/80" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-5 w-20 animate-pulse rounded-full bg-zinc-100" />
            <div className="h-7 w-28 animate-pulse rounded-lg bg-zinc-100" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {/* Summary card */}
        <div className="rounded-xl border border-zinc-200/90 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex-1 space-y-2.5">
              <div className="h-3.5 w-40 animate-pulse rounded bg-zinc-100" />
              <div className="h-7 w-72 max-w-full animate-pulse rounded bg-zinc-200/80" />
              <div className="h-4 w-full max-w-xl animate-pulse rounded bg-zinc-100" />
              <div className="h-4 w-4/5 max-w-lg animate-pulse rounded bg-zinc-100" />
            </div>
            <div className="shrink-0 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-3 sm:min-w-52">
              <div className="h-3 w-24 animate-pulse rounded bg-zinc-200/70" />
              <div className="h-8 w-32 animate-pulse rounded bg-zinc-200/90" />
            </div>
          </div>
        </div>

        {/* Deliverables + Out-of-Scope Shield */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs">
            <div className="h-5 w-40 animate-pulse rounded bg-zinc-200/80" />
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="space-y-1.5 border-t border-zinc-100 pt-3">
                <div className="h-4 w-48 animate-pulse rounded bg-zinc-200/70" />
                <div className="h-3 w-64 max-w-full animate-pulse rounded bg-zinc-100" />
              </div>
            ))}
          </div>

          <div className="space-y-3 rounded-xl border border-amber-200/80 bg-amber-50/25 p-5 shadow-xs">
            <div className="h-5 w-44 animate-pulse rounded bg-amber-200/60" />
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="space-y-1.5 rounded-lg border border-amber-200/50 bg-white p-3">
                <div className="h-4 w-44 animate-pulse rounded bg-zinc-200/70" />
                <div className="h-3 w-56 max-w-full animate-pulse rounded bg-zinc-100" />
              </div>
            ))}
          </div>
        </div>

        {/* Payment Milestones skeleton */}
        <div className="space-y-3 rounded-xl border border-zinc-200/90 bg-white p-5 shadow-xs">
          <div className="h-5 w-40 animate-pulse rounded bg-zinc-200/80" />
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between border-t border-zinc-100 pt-3"
            >
              <div className="space-y-1.5">
                <div className="h-4 w-44 animate-pulse rounded bg-zinc-200/70" />
                <div className="h-3 w-24 animate-pulse rounded bg-zinc-100" />
              </div>
              <div className="h-5 w-20 animate-pulse rounded bg-zinc-200/70" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
