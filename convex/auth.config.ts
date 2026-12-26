import type { AuthConfig } from "convex/server";
const issuer = process.env.CLERK_JWT_ISSUER_DOMAIN;
if (!issuer?.startsWith("https://"))
  throw new Error(
    "Configure CLERK_JWT_ISSUER_DOMAIN on the Convex deployment.",
  );
export default {
  providers: [{ domain: issuer, applicationID: "convex" }],
} satisfies AuthConfig;
