export default function Loading() {
  return (
    <div className="animate-pulse" aria-label="Loading">
      <div className="mb-5 mt-2 flex items-baseline justify-between">
        <div className="h-7 w-32 rounded bg-etch-soft" />
        <div className="h-4 w-20 rounded bg-etch-soft" />
      </div>
      <div className="grid grid-cols-1 gap-px border-y border-etch-soft py-4 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-etch-soft" />
          <div className="space-y-2">
            <div className="h-7 w-20 rounded bg-etch-soft" />
            <div className="h-3.5 w-32 rounded bg-etch-soft" />
          </div>
        </div>
      </div>
      <div className="mt-6 space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 py-2">
            <div className="h-3 w-3 rounded-full bg-etch-soft" />
            <div className="flex-1 space-y-1.5">
              <div className="h-4 w-1/2 rounded bg-etch-soft" />
              <div className="h-3 w-2/3 rounded bg-etch-soft" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
