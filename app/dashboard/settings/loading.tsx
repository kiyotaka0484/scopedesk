export default function SettingsLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading agency settings">
      <div className="space-y-2">
        <div className="h-7 w-44 animate-pulse rounded bg-zinc-200/70" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-zinc-100" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="h-96 animate-pulse rounded-xl border border-zinc-200 bg-white" />
        <div className="h-64 animate-pulse rounded-xl border border-zinc-200 bg-white" />
      </div>
    </div>
  );
}
