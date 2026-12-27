export function SkeletonCard() {
  return (
    <div
      aria-hidden="true"
      className="sunbun-glass flex animate-pulse flex-col rounded-3xl p-5"
    >
      <div className="mx-auto h-44 w-44 rounded-full bg-[#FFD1DC]/45" />
      <div className="mt-5 h-4 w-24 rounded-full bg-[#BAE6FD]/60" />
      <div className="mt-3 h-5 w-3/4 rounded-full bg-[#FFD1DC]/55" />
      <div className="mt-2 h-4 w-1/2 rounded-full bg-[#BAE6FD]/45" />
      <div className="mt-6 flex items-center justify-between">
        <div className="h-6 w-16 rounded-full bg-[#FFD1DC]/50" />
        <div className="h-9 w-28 rounded-full bg-[#BAE6FD]/60" />
      </div>
    </div>
  );
}

export function ProductDetailSkeleton() {
  return (
    <div className="mx-auto grid max-w-6xl animate-pulse grid-cols-1 gap-10 px-6 py-12 lg:grid-cols-2">
      <div className="sunbun-glass h-96 rounded-3xl" />
      <div className="space-y-4 py-4">
        <div className="h-6 w-32 rounded-full bg-[#FFD1DC]/55" />
        <div className="h-10 w-3/4 rounded-2xl bg-[#BAE6FD]/55" />
        <div className="h-24 w-full rounded-2xl bg-[#FFD1DC]/35" />
        <div className="h-12 w-48 rounded-full bg-[#BAE6FD]/60" />
      </div>
    </div>
  );
}
