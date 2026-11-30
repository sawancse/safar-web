/** Shown immediately on click while the listing is fetched. */
export default function ListingLoading() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-8 animate-pulse" role="status" aria-label="Loading listing">
      <div className="h-5 w-40 bg-gray-200 rounded-full mb-4" />
      <div className="h-9 w-2/3 bg-gray-200 rounded mb-6" />
      <div className="h-64 md:h-96 bg-gray-200 rounded-2xl mb-8" />
      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-2 space-y-3">
          <div className="h-4 bg-gray-200 rounded" />
          <div className="h-4 bg-gray-200 rounded w-5/6" />
          <div className="h-4 bg-gray-200 rounded w-4/6" />
        </div>
        <div className="h-64 bg-gray-200 rounded-2xl" />
      </div>
    </div>
  );
}
