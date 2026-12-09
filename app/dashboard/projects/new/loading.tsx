export default function NewProposalLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading proposal builder">
      <div className="space-y-2">
        <div className="h-4 w-32 animate-pulse rounded bg-zinc-100" />
        <div className="h-7 w-56 animate-pulse rounded bg-zinc-200/70" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-zinc-100" />
      </div>
      <div className="h-14 animate-pulse rounded-xl border border-zinc-200 bg-white" />
      <div className="h-80 animate-pulse rounded-xl border border-zinc-200 bg-white" />
      <div className="h-64 animate-pulse rounded-xl border border-zinc-200 bg-white" />
    </div>
  );
}
