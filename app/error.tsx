"use client";
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) { return <main className="error-page"><h1>Something went wrong.</h1><p>Your designs and progress are still saved in this browser.</p><button className="button primary" onClick={reset}>Try again</button></main>; }
