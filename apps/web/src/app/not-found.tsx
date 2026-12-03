import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-sm">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-2 text-muted-foreground">The page you asked for does not exist.</p>
      <Link href="/cases" className="mt-4 inline-block text-info underline-offset-4 hover:underline">Go to cases</Link>
    </main>
  );
}
