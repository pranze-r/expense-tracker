// Placeholder shapes that match the real screens, so nothing jumps on hand-off.

function Bar({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-md ${className}`} />;
}

export function BookListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading books">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="ledger-row py-4 flex items-center justify-between">
          <div className="flex-1 min-w-0">
            <Bar className="h-4 w-2/5 mb-2" />
            <Bar className="h-3 w-3/5" />
          </div>
          <div className="flex items-center gap-3 pl-3">
            <Bar className="h-7 w-16" />
            <Bar className="h-8 w-8" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EntryListSkeleton({ groups = 2, rows = 3 }: { groups?: number; rows?: number }) {
  return (
    <div role="status" aria-label="Loading entries" className="space-y-6">
      {Array.from({ length: groups }).map((_, g) => (
        <div key={g}>
          <Bar className="h-10 w-full rounded-lg mb-2" />
          {Array.from({ length: rows }).map((_, r) => (
            <div key={r} className="ledger-row px-3 py-3 flex items-center justify-between">
              <div className="flex-1 min-w-0">
                <Bar className="h-4 w-1/2 mb-2" />
                <Bar className="h-3 w-1/4" />
              </div>
              <Bar className="h-4 w-16" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function LoanListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ul role="status" aria-label="Loading loans" className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="bg-surface border border-line rounded-lg px-3 py-3">
          <div className="flex items-center justify-between mb-2">
            <Bar className="h-4 w-1/3" />
            <Bar className="h-4 w-16" />
          </div>
          <Bar className="h-3 w-1/4 mb-3" />
          <Bar className="h-1.5 w-full rounded-full" />
        </li>
      ))}
    </ul>
  );
}
