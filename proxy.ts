import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
// A fresh checkout renders only a setup instruction. Auth itself is verified by Convex.
export default process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
process.env.CLERK_SECRET_KEY
  ? clerkMiddleware()
  : function proxy() {
      return NextResponse.next();
    };
export const config = {
  matcher: [
    "/((?!_next|.*\\.(?:css|js|svg|ico|png|jpeg|woff2)).*)",
    "/(api|trpc)(.*)",
  ],
};
