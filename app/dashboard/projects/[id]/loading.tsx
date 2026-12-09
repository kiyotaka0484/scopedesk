export default function ProjectDetailLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading project details">
      {/* Top breadcrumb & action buttons bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="h-5 w-32 animate-pulse rounded bg-zinc-200/70" />
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-8 w-32 animate-pulse rounded-lg bg-zinc-100" />
          <div className="h-8 w-24 animate-pulse rounded-lg bg-zinc-100" />
          <div className="h-8 w-24 animate-pulse rounded-lg bg-zinc-100" />
          <div className="h-8 w-20 animate-pulse rounded-lg bg-zinc-100" />
        </div>
      </div>

      {/* Project summary card */}
      <div className="rounded-xl border border-zinc-200/90 bg-white p-6 shadow-2xs">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex-1 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="h-7 w-64 max-w-full animate-pulse rounded bg-zinc-200/80" />
              <div className="h-5 w-20 animate-pulse rounded-full bg-zinc-100" />
            </div>
            <div className="h-4 w-52 animate-pulse rounded bg-zinc-100" />
            <div className="h-4 w-96 max-w-full animate-pulse rounded bg-zinc-100" />
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5"
              >
                <div className="h-3 w-20 animate-pulse rounded bg-zinc-200/70" />
                <div className="h-5 w-24 animate-pulse rounded bg-zinc-200/90" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Deliverables & Out-of-Scope cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-zinc-200/90 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <div className="h-5 w-28 animate-pulse rounded bg-zinc-200/80" />
            <div className="h-4 w-20 animate-pulse rounded bg-zinc-100" />
          </div>
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="flex items-start gap-3 rounded-lg border border-zinc-100 p-3">
              <div className="mt-0.5 size-4 animate-pulse rounded bg-zinc-200/80" />
              <div className="flex-1 space-y-1.5">
                <div className="h-4 w-48 animate-pulse rounded bg-zinc-200/70" />
                <div className="h-3 w-64 max-w-full animate-pulse rounded bg-zinc-100" />
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-xl border border-amber-200/70 bg-amber-50/25 p-5 shadow-2xs">
          <div className="border-b border-amber-200/50 pb-3">
            <div className="h-5 w-40 animate-pulse rounded bg-amber-200/60" />
          </div>
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="space-y-1.5 rounded-lg border border-amber-200/50 bg-white p-3"
            >
              <div className="h-4 w-44 animate-pulse rounded bg-zinc-200/70" />
              <div className="h-3 w-56 max-w-full animate-pulse rounded bg-zinc-100" />
            </div>
          ))}
        </div>
      </div>

      {/* Milestones & Change Orders cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, cardIdx) => (
          <div
            key={cardIdx}
            className="space-y-3 rounded-xl border border-zinc-200/90 bg-white p-5 shadow-2xs"
          >
            <div className="border-b border-zinc-100 pb-3">
              <div className="h-5 w-36 animate-pulse rounded bg-zinc-200/80" />
            </div>
            {Array.from({ length: 3 }).map((_, rowIdx) => (
              <div
                key={rowIdx}
                className="flex items-center justify-between gap-3 rounded-lg border border-zinc-100 p-3"
              >
                <div className="space-y-1.5">
                  <div className="h-4 w-40 animate-pulse rounded bg-zinc-200/70" />
                  <div className="h-3 w-24 animate-pulse rounded bg-zinc-100" />
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-5 w-16 animate-pulse rounded bg-zinc-200/70" />
                  <div className="h-7 w-24 animate-pulse rounded-md bg-zinc-100" />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Activity timeline skeleton */}
      <div className="space-y-3 rounded-xl border border-zinc-200/90 bg-white p-5 shadow-2xs">
        <div className="h-5 w-44 animate-pulse rounded bg-zinc-200/80" />
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="flex items-center justify-between border-l-2 border-zinc-200 pl-3.5">
            <div className="h-5 w-48 animate-pulse rounded-full bg-zinc-100" />
            <div className="h-3.5 w-32 animate-pulse rounded bg-zinc-100" />
          </div>
        ))}
      </div>
    </div>
  );
}
