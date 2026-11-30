export default function ManufacturerLoading() {
  return (
    <main
      aria-label="Loading manufacturer profile"
      aria-busy="true"
      className="min-h-screen bg-[#F4F6F9] pb-24 lg:pb-12"
    >
      <div className="sticky top-0 z-30 border-b border-gray-200 bg-white px-3 py-3">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <div className="h-9 w-9 animate-pulse rounded-full bg-gray-200" />
          <div className="h-9 flex-1 max-w-xl animate-pulse rounded-full bg-gray-100" />
          <div className="h-9 w-9 animate-pulse rounded-full bg-gray-100" />
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-0 pt-0 sm:px-4 sm:pt-4">
        <section className="border-b border-gray-200 bg-white p-4 shadow-sm sm:rounded-2xl sm:border sm:p-6">
          <div className="mb-3 h-5 w-32 animate-pulse rounded bg-orange-100" />
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 shrink-0 animate-pulse rounded-xl bg-gray-200 sm:h-20 sm:w-20" />
            <div className="min-w-0 flex-1 space-y-3">
              <div className="h-6 w-2/3 animate-pulse rounded bg-gray-200" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-gray-100" />
            </div>
          </div>
          <div className="mt-5 flex gap-2">
            <div className="h-10 w-24 animate-pulse rounded-xl bg-gray-100" />
            <div className="h-10 w-28 animate-pulse rounded-xl bg-gray-100" />
          </div>
        </section>

        <div className="mt-3 flex gap-6 border-b border-gray-200 bg-white px-4 sm:rounded-t-2xl">
          <div className="h-12 w-16 animate-pulse rounded bg-gray-100" />
          <div className="h-12 w-24 animate-pulse rounded bg-gray-100" />
          <div className="h-12 w-32 animate-pulse rounded bg-gray-100" />
        </div>

        <section className="mt-3 space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
          <div className="h-5 w-40 animate-pulse rounded bg-gray-200" />
          <div className="aspect-video max-h-[380px] w-full animate-pulse rounded-xl bg-gray-200" />
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-14 w-20 shrink-0 animate-pulse rounded-lg bg-gray-100" />
            ))}
          </div>
        </section>

        <p className="mt-4 text-center text-xs font-medium text-gray-400">Loading manufacturer profile…</p>
      </div>
    </main>
  );
}
