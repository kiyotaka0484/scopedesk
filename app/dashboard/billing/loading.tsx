export default function BillingLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading billing details">
      {/* Page title */}
      <div className="space-y-2">
        <div className="h-7 w-52 animate-pulse rounded bg-zinc-200/80" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-zinc-100" />
      </div>

      {/* Current Plan & Usage Summary */}
      <div className="space-y-5 rounded-xl border border-zinc-200/90 bg-white p-6 shadow-2xs">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="h-5 w-44 animate-pulse rounded bg-zinc-200/80" />
              <div className="h-5 w-14 animate-pulse rounded-full bg-zinc-100" />
            </div>
            <div className="h-3.5 w-80 max-w-full animate-pulse rounded bg-zinc-100" />
          </div>
          <div className="h-8 w-36 animate-pulse rounded-lg bg-zinc-100" />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="space-y-2.5 rounded-lg border border-zinc-200/70 bg-zinc-50/60 p-3.5"
            >
              <div className="h-3.5 w-28 animate-pulse rounded bg-zinc-200/70" />
              <div className="h-5 w-32 animate-pulse rounded bg-zinc-200/90" />
            </div>
          ))}
        </div>
      </div>

      {/* Available Plans header + cadence toggle */}
      <div className="flex items-center justify-between">
        <div className="h-4 w-28 animate-pulse rounded bg-zinc-200/70" />
        <div className="h-8 w-44 animate-pulse rounded-lg bg-zinc-100" />
      </div>

      {/* Plan Comparison Cards */}
      <div className="grid gap-6 md:grid-cols-2">
        {Array.from({ length: 2 }).map((_, cardIdx) => (
          <div
            key={cardIdx}
            className="flex flex-col justify-between space-y-5 rounded-xl border border-zinc-200/90 bg-white p-6 shadow-2xs"
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="h-6 w-20 animate-pulse rounded bg-zinc-200/80" />
                <div className="h-4 w-64 max-w-full animate-pulse rounded bg-zinc-100" />
                <div className="h-9 w-28 animate-pulse rounded bg-zinc-200/90" />
              </div>
              <div className="space-y-2.5 pt-2">
                {Array.from({ length: 6 }).map((_, itemIdx) => (
                  <div key={itemIdx} className="flex items-center gap-2.5">
                    <div className="size-4 animate-pulse rounded-full bg-zinc-200/70" />
                    <div className="h-4 flex-1 animate-pulse rounded bg-zinc-100" />
                  </div>
                ))}
              </div>
            </div>
            <div className="h-9 w-full animate-pulse rounded-lg bg-zinc-200/70" />
          </div>
        ))}
      </div>
    </div>
  );
}
