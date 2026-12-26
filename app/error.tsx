"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="shell setup">
      <h1>Library temporarily unavailable</h1>
      <p>Check your connection and try again.</p>
      <button className="primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
