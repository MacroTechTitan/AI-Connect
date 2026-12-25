import "./NotFoundPage.css";

// In-app 404. Vercel rewrites every path to index.html, so unknown paths land
// here instead of on Vercel's 404 page.
export function NotFoundPage() {
  return (
    <main className="not-found">
      <h1>Page not found</h1>
      <p>
        <code>{window.location.pathname}</code> isn&apos;t a page in AI Connect.
      </p>
      <p>
        <a href="/">Go to the home page</a>
      </p>
    </main>
  );
}
