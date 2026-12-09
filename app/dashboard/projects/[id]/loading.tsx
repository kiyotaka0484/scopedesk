export default function ProjectDetailLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading project details">
      {/* Top breadcrumb & action buttons bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="h-5 w-36 animate-pulse rounded bg-zinc-200/70" />
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-8 w-28 animate-pulse rounded-lg bg-zinc-100" />
          <div className="h-8 w-24 animate-pulse rounded-lg bg-zinc-100" />
          <div className="h-8 w-24 animate-pulse rounded-lg bg-zinc-100" />
        </div>
      </div>

      {/* Project summary card */}
      <div className="rounded-xl border border-zinc-200 bg-white p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="h-7 w-64 animate-pulse rounded bg-zinc-200/70" />
              <div className="h-5 w-20 animate-pulse rounded-full bg-zinc-100" />
            </div>
            <div className="h-4 w-52 animate-pulse rounded bg-zinc-100" />
            <div className="h-4 w-96 max-w-full animate-pulse rounded bg-zinc-100" />
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-16 w-32 animate-pulse rounded-lg border border-zinc-200 bg-zinc-50/80"
              />
            ))}
          </div>
        </div>
      </div>

      {/* Deliverables & Out-of-Scope cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-xl border border-zinc-200 bg-white" />
        <div className="h-72 animate-pulse rounded-xl border border-amber-200/70 bg-amber-50/25" />
      </div>

      {/* Milestones & Change Orders cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-xl border border-zinc-200 bg-white" />
        <div className="h-64 animate-pulse rounded-xl border border-zinc-200 bg-white" />
      </div>
    </div>
  );
}
