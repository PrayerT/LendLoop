import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
const origin = "http://127.0.0.1:5197";
// Local QA harness, separate from Next. No real deployment, Clerk account or webhook.
export default defineConfig({
  root,
  envDir: false,
  server: {
    host: "127.0.0.1",
    port: 5197,
    strictPort: true,
    cors: false,
    fs: { allow: [root + ".."] },
  },
  plugins: [
    {
      name: "lendloop-sandbox",
      configureServer(vite) {
        vite.middlewares.use("/play", async (req, res) => {
          if (
            req.method !== "POST" ||
            req.headers.origin !== origin ||
            req.headers.host !== "127.0.0.1:5197" ||
            req.headers["content-type"] !== "application/json"
          ) {
            res.writeHead(403).end();
            return;
          }
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Cache-Control", "no-store");
          try {
            let body = "";
            req.setEncoding("utf8");
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 10000) throw new Error("too large");
            }
            const demo = await vite.ssrLoadModule("/sandbox.ts");
            const output = await demo.handle(JSON.parse(body));
            res.end(JSON.stringify(output));
          } catch (e) {
            const msg =
              e &&
              typeof e === "object" &&
              "data" in e &&
              typeof e.data === "string"
                ? e.data
                : "The sample could not complete that action.";
            if (msg.startsWith("The sample")) console.error(e);
            res.statusCode = 400;
            res.end(JSON.stringify({ error: msg }));
          }
        });
      },
    },
  ],
});
