import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
export const metadata: Metadata = {
  title: "LendLoop · Neighborhood tool library",
  description: "Borrow what you need. Lend what you don’t.",
};
export default function RootLayout({ children }: { children: ReactNode }) {
  const body = (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
  if (
    !process.env.CLERK_SECRET_KEY ||
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  )
    return body;
  return <ClerkProvider>{body}</ClerkProvider>;
}
