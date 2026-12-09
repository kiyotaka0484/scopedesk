export default function BillingLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading billing details">
      <div className="space-y-2">
        <div className="h-7 w-52 animate-pulse rounded bg-zinc-200/70" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-zinc-100" />
      </div>
      <div className="h-44 animate-pulse rounded-xl border border-zinc-200 bg-white" />
      <div className="grid gap-6 md:grid-cols-2">
        <div className="h-80 animate-pulse rounded-xl border border-zinc-200 bg-white" />
        <div className="h-80 animate-pulse rounded-xl border border-zinc-200 bg-white" />
      </div>
    </div>
  );
}
