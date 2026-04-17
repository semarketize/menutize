export function MenuSkeleton() {
  return (
    <div className="min-h-screen pb-32 md:pb-24" style={{ backgroundColor: "#fafafa" }}>
      {/* Banner placeholder */}
      <div className="max-w-4xl mx-auto">
        <div className="h-40 md:h-56 bg-gray-200 animate-pulse" />
      </div>

      {/* Header placeholder */}
      <div className="max-w-4xl mx-auto px-4 flex items-start gap-4 relative z-10">
        <div className="w-20 h-20 md:w-24 md:h-24 -mt-10 md:-mt-12 flex-shrink-0 border-4 border-white rounded-xl shadow-lg bg-gray-200 animate-pulse" />
        <div className="pt-2 flex-1 min-w-0 space-y-2">
          <div className="h-7 w-2/3 bg-gray-200 rounded animate-pulse" />
          <div className="h-4 w-1/2 bg-gray-200 rounded animate-pulse" />
        </div>
      </div>

      {/* Category nav placeholder */}
      <div className="max-w-4xl mx-auto mt-4 px-4 flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-9 w-24 bg-gray-200 rounded-full animate-pulse flex-shrink-0" />
        ))}
      </div>

      {/* Search placeholder */}
      <div className="max-w-4xl mx-auto px-4 pt-4">
        <div className="h-12 bg-gray-200 rounded-lg animate-pulse" />
      </div>

      {/* Product grid placeholder */}
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-4">
        <div className="h-6 w-40 bg-gray-200 rounded animate-pulse mb-4" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex gap-3 bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex-1 space-y-2">
                <div className="h-5 w-3/4 bg-gray-200 rounded animate-pulse" />
                <div className="h-4 w-full bg-gray-200 rounded animate-pulse" />
                <div className="h-4 w-1/3 bg-gray-200 rounded animate-pulse" />
              </div>
              <div className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 bg-gray-200 rounded-lg animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
