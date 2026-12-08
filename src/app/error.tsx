"use client";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="empty-page">
      <h1>Something went wrong</h1>
      <p className="muted">We couldn&apos;t load this page. Your saved work is safe.</p>
      <button className="btn btn-primary" onClick={reset}>Try again</button>
    </main>
  );
}
