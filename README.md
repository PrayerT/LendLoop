# LendLoop

A neighborhood tool library built with Next.js App Router, React, TypeScript, Clerk, Convex and two n8n integrations. A guest sees tool names and categories. A member can lend, reserve, and return tools. An administrator can moderate listings and see the loan history.

## Try the product locally

Use Node 24 and npm. From the project directory run

```sh
npm ci
npm run check
npm run demo
```

Open [the sample library](http://127.0.0.1:5197/). Choose **Ari**, search for **Cordless drill**, and request today. Switch to **Sam**, open **Incoming requests**, approve, then **Mark returned**. Choose **Jo · Admin** to see all loans, mark a lender trusted or remove a listing. Reset recreates the sample library. The menu also lets you return to the public view.

The demo is an isolated Vite development harness. It loads the same React views, schema and Convex business functions through convex-test. The identities, store and transport are disposable. It uses a local mock receipt in place of the outbound action. Its role picker and local POST handler are outside the Next application. It never needs real credentials. Treat it as a trusted single-user development tool and enter sample data only. It refreshes after commands and role switches. The connected application uses reactive queries.

## Run the connected application

1. Use a development Clerk application. Enable [Clerk's Convex integration](https://docs.convex.dev/auth/clerk) and copy its Frontend API URL. The issuer is an HTTPS URL. Clerk issues the token for audience `convex`.
2. Use a dedicated Convex development project. Set the issuer on that deployment, then set the other server variables in the table below. Use the dashboard for secrets. On first use, `npx convex dev` may ask you to choose a project or supply the required issuer. Make sure it is a development deployment before syncing.
3. Run `npx convex dev` in one terminal. It updates the schema, functions and the types in `convex/_generated`. Keep the CLI's deployment identifier in the ignored local environment file. Set the application's three environment variables in `.env.local`.
4. Run `npm run dev` in a second terminal and visit [the Next app](http://127.0.0.1:3000/). Sign into two separate browser profiles. Use the verified Clerk user ID of a third account for moderation. Test owner and borrower actions independently. A fresh checkout without configuration displays a setup message.
5. Run `npm run build` to compile the app. A build with no keys only checks the setup path and bundled code. Validate the actual Clerk session and the connected deployment separately.

| Variable | Where | Meaning |
| --- | --- | --- |
| NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | Next | Public key for the development instance |
| CLERK_SECRET_KEY | Next server | Private key for the same instance |
| NEXT_PUBLIC_CONVEX_URL | Next | Client deployment URL, usually ending in .convex.cloud |
| CLERK_JWT_ISSUER_DOMAIN | Convex | Exact issuer for this Clerk instance |
| ADMIN_SUBJECTS | Convex | Comma-separated Clerk subject IDs, empty by default |
| N8N_REQUEST_URL | Convex | Complete published URL ending in /webhook/lendloop-request |
| CONVEX_SITE_URL | n8n | HTTP actions origin, usually ending in .convex.site, without a trailing slash |
| LOOP_OUT_SECRET | Convex and n8n | Convex-to-n8n authentication, including responses |
| LOOP_IN_SECRET | Convex and n8n | n8n-to-Convex authentication |
| N8N_ENCRYPTION_KEY | n8n | Stable key for the local n8n data volume |

Generate three different random secrets with at least 32 bytes of entropy each. Use a secret manager or generate each separately with `openssl rand -hex 32` and store them privately. No application secret belongs in a public environment variable or workflow export. The example file lists names only.

## Connect n8n

The JSON examples are inactive. No infrastructure or workflow is installed by the demo or tests.

- For a private developer environment, create a separate ignored `.env` with the four n8n values above. The Compose file passes only those values to the container. Run `docker compose config --quiet`, then `docker compose up -d`. Visit [localhost](http://localhost:5678) to configure your personal editor. Stop with `docker compose down`.
- Import [errors.json](workflows/errors.json) first. Save it, then import [requests.json](workflows/requests.json) and [overdue.json](workflows/overdue.json). In the settings for each of the latter two, select the saved redacted error workflow. Its instance-specific ID is deliberately absent from the exports. Keep all three private to the trusted operator.
- The request workflow receives a POST on `/webhook/lendloop-request`. Publishing a workflow registers the production URL. For manual testing use the editor's test URL only while its listener is running. Activate schedules only in your own isolated test environment when ready for them to run. The reminder example uses 09:00 UTC. A manual run exercises the same batch.
- Both services must be mutually reachable. A hosted Convex action cannot reach a laptop's localhost. Pair it with a reachable HTTPS webhook, or use a local Convex deployment and local n8n together. For a local Convex process on the host, use its configured HTTP actions port through `host.docker.internal` from Docker, and the loopback webhook URL from the host. Check local port bindings. Do not expose the editor.
- This isolated Compose example enables the built-in crypto module for Code nodes and allows trusted nodes to read the container environment. It uses loopback HTTP with secure cookies disabled only on the local editor. Never give untrusted workflow authors access to that instance. In a shared environment use HTTPS, secure cookies, external task runners, narrowly scoped credentials and a signing service. Review the [Docker setup](https://docs.n8n.io/hosting/installation/docker/), [module permissions](https://docs.n8n.io/hosting/configuration/configuration-examples/modules-in-code-node/) and [webhook behavior](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/) for the version you deploy.

## Design and invariants

- **Access.** Convex verifies one Clerk issuer. All protected operations derive identity from the validated session. A member is resolved by token identifier. The server checks the administrator allowlist against the verified subject. There is no mutation for choosing your role. Admins may remove any listing, read all loans and set a lender badge. They cannot edit a stranger’s item, approve for a lender or withdraw for a borrower.
- **Public projection.** The public query selects just the name and category of available tools. The item form warns that these fields are public. Members see descriptions and reserved ranges. Short, non-authoritative display handles help identify parties without distributing names, email addresses or Clerk identifiers. User-provided names may still reveal information. The board collects no home address, phone or contact list.
- **Dates.** All days are inclusive UTC calendar days. Start within a year and borrow for at most 30 days. Pending requests can compete. Approval re-reads the indexed set of approved loans and checks the range in the same mutation as the write. Bookings sharing an endpoint conflict. A tool stays out until the lender confirms return. An overdue loan blocks new requests and approvals. Pausing a listing stops new requests. Removal hides it and declines pending requests while preserving return rights and the loan’s original display name.
- **State.** A borrower requests or withdraws a pending loan. The owner approves or declines it. Only an approved loan whose start has arrived can be marked returned. Stale tool edits fail a version check. The admin badge belongs to the lender across listings.
- **Notification boundary.** A loan change and an outbox record are one mutation. The internal dispatcher sends an opaque event ID, recipient ID, status and revision. n8n verifies the envelope and directs the mock delivery through `POST /hooks/receipt`. The first signed receipt marks that recipient's notice sent and becomes the visible activity record. The borrower receives decisions and return events. The lender receives new requests and withdrawals.
- **Overdue reminders.** n8n signs `POST /hooks/overdue`, verifies the signed result and submits the due IDs to `POST /hooks/reminders`. The response contains a UTC day and opaque loan and borrower IDs. The second operation rechecks today and each loan's status and derives the borrower again. It logs one mock reminder per loan per day. A return, a retry, duplicate IDs or a second scheduled run cannot produce an extra log.
- **Authentication and retries.** The exact body string, purpose, timestamp and protocol version are authenticated with HMAC-SHA256. The receiver uses a five-minute clock window. Callbacks and replies have distinct purposes and direction keys. Replays within that window are safe because the write itself is idempotent. The dispatcher arms a 25-second watchdog, then retries missing receipts after 15, 60 and 300 seconds. A successful HTTP response alone does not mark a notice sent. Failure appears in the loan view and server logs. HTTP nodes perform three attempts. The separate error path logs a run identifier without request bodies.
- **Mock delivery.** The side effect is a durable, recipient-scoped log written in the same transaction as its receipt. No real email or chat message is sent. With a real provider I would use a stable provider idempotency key, reconcile ambiguous outcomes, and retire stale revisions before sending. A database flag alone cannot guarantee exactly-once delivery by an external provider.

## Verification and next steps

`npm run check` runs TypeScript and Vitest. The suites exercise permissions, invalid dates, simultaneous approvals, withdrawal, removal during a loan, replay, tampered or stale envelopes, duplicate and late write-backs, a network failure and the retry limit. Tests run the exported Code snippets with synthetic inputs through the local Convex router. They do not run an n8n server or validate a cloud identity provider.

A clean install, the TypeScript check, 19 tests and a Next.js production build passed without cloud credentials. The n8n 2.50.20 CLI also imported all three inactive exports into a disposable, offline container. This checks import compatibility. A live run with Clerk, Convex and n8n still needs a configured environment.

Before production, verify real sign-in and token refresh, connect the error workflow in n8n and exercise both paths with synthetic accounts. Test a dropped acknowledgement, a rerun and a return during the reminder batch. Add dashboards for overdue job freshness and exhausted retries, a dead-letter review path, moderation audit history, rate limits and input size enforcement at ingress. Paginate the board and indexed overdue scan before scaling beyond a neighborhood. A batch above 250 overdue loans currently raises a visible failure. Define retention, deletion and abuse-reporting policies. Add an explicit handoff and pickup flow before collecting any contact details.

## Authorship

This sample was prepared with OpenAI Codex assistance, including implementation, test cases and documentation. The demo uses fictional neighbors and tools.
