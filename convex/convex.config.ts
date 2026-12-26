import { defineApp } from "convex/server";
import { v } from "convex/values";
export default defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    ADMIN_SUBJECTS: v.optional(v.string()),
    N8N_REQUEST_URL: v.optional(v.string()),
    LOOP_IN_SECRET: v.optional(v.string()),
    LOOP_OUT_SECRET: v.optional(v.string()),
  },
});
