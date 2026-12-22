# Security Policy & Architecture

## Reporting a Vulnerability

If you discover a security vulnerability within SocietyPulse, please report it privately via email to `security@society.org`. We prioritize security issues promptly.

---

## Security Model & Architecture

SocietyPulse is engineered with enterprise defense-in-depth principles to protect resident privacy and housing society operational continuity.

### 1. Role-Based Access Control (RBAC)
- **Admin**: Full system authority — manage settings, reset demo data, assign committee members, configure SLAs.
- **Member (Committee)**: Triage, assign, resolve, comment, and inspect society complaints.
- **Demo (`demo` role)**:
  - Enabled strictly when `DEMO_MODE=true` in server environment variables.
  - Can view tickets and update ticket status and notes.
  - **Hard server-side restrictions**: Cannot manage users, cannot modify system settings, cannot delete data, cannot export sensitive records, and cannot view unmasked resident phone numbers.
- **Resident / Public**: Can submit complaints, track existing issues with valid ID, and use the sandbox AI triage demo. Public endpoints **never** return internal committee notes or resident contact numbers.

### 2. Next.js 16 Proxy (`proxy.ts`) & Security Headers
All inbound requests pass through `proxy.ts` (renamed from the deprecated `middleware.ts` convention in Next.js 16):
- Route protection for `/dashboard/*`, `/admin/*`, `/api/admin/*`, and `/api/import/*`.
- Note: `proxy.ts` decodes the JWT payload for fast page redirects; **all API route handlers perform full HMAC signature verification** via `jwt.verify` (`getSessionFromRequest` / `requireRole`).
- Auth cookies are set with `httpOnly: true`, `sameSite: 'lax'`, `path: '/'`, and `secure: true` in production (`NODE_ENV === 'production'`).
- `NEXTAUTH_SECRET` (minimum 32 characters) is **mandatory in production**; `lib/env.ts` fails closed and throws if unset or too short. A warning-logged fallback exists only when `NODE_ENV !== 'production'`.
- All `/api/cron/*` routes verify `CRON_SECRET` via `lib/cronAuth.ts` using SHA-256 + `crypto.timingSafeEqual`, accept headers only (no query-string secrets), and return `503` if `CRON_SECRET` is unset (admin session remains allowed on `/api/cron/escalate`).
- **Content-Security-Policy**: `frame-ancestors 'none';` (clickjacking defense).
- **Strict-Transport-Security**: `max-age=31536000; includeSubDomains` (enforced HTTPS).
- **X-Content-Type-Options**: `nosniff` (MIME-sniffing prevention).
- **X-Frame-Options**: `DENY`.
- **Referrer-Policy**: `strict-origin-when-cross-origin`.

### 3. NoSQL Injection, Body Size Caps & Input Sanitization
- All JSON-reading API routes enforce explicit UTF-8 byte caps via `lib/http.ts` (`readJsonBody`), returning `413` for oversized bodies and `400` for malformed JSON.
- All request payloads, queries, and route parameters are validated using **Zod schemas**.
- NoSQL operator injection prevention:
  - Rejection of keys and query strings containing MongoDB `$` operators or `.`.
  - Mongoose parameterized queries used across all data models.
- Maximum length limits enforced on user inputs (e.g. 300 chars on triage demo, 3,000 chars on public chat triage, 200 KB on committee WhatsApp import).
- CSV exports (`GET /api/export`) are restricted to `admin` and `member` roles (demo blocked with `403`) and neutralize spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).

### 4. Mass Assignment & IDOR Defense
- Mutating routes pick explicit Zod-validated attributes only — internal IDs and sensitive administrative fields (`_id`, `passwordHash`, `isDemo`, `role`) cannot be mass-assigned.
- `GET /api/complaints`, `GET /api/digest`, `GET /api/stats`, and `GET /api/audit-logs` require authenticated committee sessions (`401` otherwise).
- `PATCH /api/settings`, `POST /api/settings`, `POST /api/admin/reset-demo`, and `/api/admin/data-management` require the `admin` role (`401` unauthenticated, `403` non-admin).
- Phone numbers are masked on `demo` responses across `/api/complaints` and `/api/complaints/[id]`, and stripped on public `/api/track` responses.

### 5. Secrets Management & Safety Escalation
- `.env*` files are strictly excluded via `.gitignore`.
- Only sanitized `.env.example` is committed.
- `lib/env.ts` validates configuration and logs names (never values) of missing mandatory production variables (`MONGODB_URI`, `NEXTAUTH_SECRET`, `CRON_SECRET`).
- Stack traces, raw database error objects, and API keys are caught and logged server-side only; never leaked to the client.
- Critical and safety-risk complaints trigger `escalateSafetyRisk()` (`lib/notifications.ts`) across submission, duplicate promotion, WhatsApp import save, committee PATCH upgrade/reopen, resident reopen confirmation, and SLA breach escalation, guarded atomically by `escalatedAt` / `safetyEscalated` so a ticket is never escalated twice.

### 6. Rate Limiting & Denial of Service (DoS) Defense
- Public, auth, upload, and admin-cleanup endpoints use `checkRateLimitDurable()` from `lib/rateLimit.ts`, returning `Retry-After` headers and `resetAt` / `retryAfter` JSON fields on every `429`:
  - `/api/public/chat-triage`: 3 req/min.
  - `/api/public/triage-demo`: 5 req/min.
  - `/api/complaints` (Submission): 15 req/10 min with honeypot spam traps and idempotency key deduplication.
  - `/api/upload`: 20 req/10 min.
  - `/api/track`: 30 req/min (strips phone numbers and internal notes).
  - `/api/auth/login`: 10 req/min per IP **plus** 5 req/5 min per normalized email.
  - `/api/auth/demo-login`: 15 req/min (server-guarded by `DEMO_MODE === 'true'`).
  - `/api/admin/data-management`: 10 req/min.
- `getClientIp()` trusts `x-forwarded-for` (first entry) only when `VERCEL` is set, preventing client header spoofing outside Vercel.
- **Serverless note:** Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in production for distributed enforcement across Vercel instances. When unset, `checkRateLimitDurable()` falls back to per-instance in-memory limiting.

### 7. Media & Attachment Security
- Uploaded images are validated via file magic bytes (JPEG, PNG, WebP) to prevent executable polyglots.
- Server-side size limit of 1 MB enforced (with early `content-length` rejection).
- Local `/uploads` fallback generates random filenames using only the verified magic-byte extension (`.jpg`, `.png`, `.webp`), never the client-supplied filename extension.
- `GET /api/attachments/[id]` enforces a strict MIME allowlist (`image/jpeg`, `image/png`, `image/webp`; otherwise `application/octet-stream` with `Content-Disposition: attachment`) and sets `X-Content-Type-Options: nosniff`.
- Browser-side canvas compression strips EXIF metadata for photos submitted through `/report`.
