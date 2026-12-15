// shown inside the shop layout while a page loads, so the header and menu stay put
export default function Loading() {
  return (
    <div className="wrap grid gap-5 py-6" role="status" aria-label="Ачаалж байна">
      <div className="skeleton h-56 rounded-[1.6rem] md:h-72" />
      <div className="skeleton h-7 w-44" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="grid gap-2">
            <div className="skeleton aspect-square rounded-[1.4rem]" />
            <div className="skeleton h-4 w-3/4" />
            <div className="skeleton h-4 w-1/3" />
          </div>
        ))}
      </div>
    </div>
  )
}
