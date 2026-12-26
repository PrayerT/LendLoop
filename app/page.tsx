import Service from "./service";
export default function Home() {
  if (
    !process.env.NEXT_PUBLIC_CONVEX_URL ||
    !process.env.CLERK_SECRET_KEY ||
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  )
    return (
      <main className="shell setup">
        <h1>LendLoop</h1>
        <p>
          Connect Clerk and Convex to open this library. For a separate, local
          sample, run <code>npm run demo</code> in the source directory.
        </p>
      </main>
    );
  return <Service />;
}
