# CertiVerify

Institutional document issuance and verification platform. Students apply for a document, the department
reviews it from a queue, and approval issues a signed PDF with a QR code that anyone can verify — no account
needed.

Built as a final-year capstone project. Everything runs on one machine with two commands.

---

## Quick start

Requirements: **Node 20+**. No database install required.

```bash
npm run setup     # installs server + web dependencies
npm run dev       # starts API on :4000 and web on :5173
```

Open **http://localhost:5173**.

With no `MONGODB_URI` configured the API starts an **in-memory MongoDB** and seeds demo data, so the app works
on a fresh machine. Data resets when you stop it.

To keep data between restarts, start a real MongoDB and set it in `server/.env`:

```
MONGODB_URI=mongodb://127.0.0.1:27017/certiverify
```

### Demo accounts

| Role | Username | Password | Sees |
| --- | --- | --- | --- |
| Student | `sairaj` | `Student@123` | Apply, upload, download |
| HOD | `hod.cse` | `Hod@12345` | Queue for Computer Engineering only |
| HOD | `hod.mech` | `Hod@12345` | Queue for Mechanical Engineering only |
| Admin | `admin` | `Admin@12345` | Everything, users, document types, audit |

---

## What it does

**Registration is a request, not an account.** A student fills the form, uploads a passport photo (mandatory)
and verifies their email with a six-digit code. Only then does the request reach the department HOD. The account,
the profile and the official photo exist only after the HOD approves — until then the student cannot sign in.

| Step | What happens |
| --- | --- |
| 1. Details + photo | Name, enrollment, department, email, password and a JPG/PNG photo (checked by content, max 2 MB) |
| 2. Email OTP | Six-digit code, 10-minute expiry, 5 attempts, 60-second resend cooldown |
| 3. Request token | `REG-2026-XXXXXXXX` — the student can follow the request at `/register/status/:token` with no account |
| 4. HOD decision | Approve creates the `User` + `StudentProfile` (with the photo) and activates the account; reject needs a reason |
| 5. Sign in | Allowed only once the account status is `ACTIVE` |

**Why email OTP and not SMS:** an SMS OTP costs roughly Rs 0.13-0.25 per message in India and needs DLT
registration; email costs a few paise, or nothing with an existing SMTP account. Set `OTP_CHANNEL=SMS` plus
`SMS_PROVIDER` (`twilio` or `msg91`) and `SMS_API_KEY` to switch later — the code is already there.
With no SMTP configured the code is printed to the server console in development only.

**Students** pick a document type, fill only the fields that type needs, upload the required files and submit.

**The department** sees a queue ordered oldest-first, with an automatic risk score and the reasons behind it.
One click approves (which issues the document) or rejects with a mandatory reason.

**Anyone** can verify a document by typing its number or scanning the QR code. The result is one of
`VALID`, `REVOKED`, `TAMPERED`, `BAD_SIGNATURE`, `EXPIRED` or `NOT_FOUND`.

Four document types ship with the app — Bonafide, Character, Leaving (TC) and Migration — and an admin can add
or change any of them from the UI. Fields, required uploads, PDF wording and validity are all data, not code.

---

## How verification actually works

1. On approval the application is frozen into a **snapshot**: student details, form answers, document number,
   issue date, approver, institution.
2. The snapshot is serialised with **sorted keys** and reduced to a **SHA-256 digest**. Sorting means the same
   data always produces the same digest, on any machine.
3. The digest is signed with the institute's **RSA-2048 private key** (`RSA-SHA256`). The public key fingerprint
   is stored alongside so a key rotation is detectable.
4. Verification recomputes the digest and checks the signature with the **public key**. It never trusts the
   database record on its own.

Edit one field in MongoDB and verification fails — that is the demo that matters, and it is reproducible:

```bash
# flip a name in the stored snapshot, then re-verify in the browser
mongosh certiverify --eval 'db.issueddocuments.updateOne({}, {$set: {"snapshot.student.fullName": "Someone Else"}})'
```

The keys are generated on first boot into `server/keys/` (git-ignored). For production set
`CERT_PRIVATE_KEY` / `CERT_PUBLIC_KEY` as environment secrets instead.

---

## AI: four surfaces, all explainable

| Surface | Where | What it does |
| --- | --- | --- |
| **Office assistant** | Floating chat on every page | Answers questions from this institute's own data: which documents exist, which files each needs, processing time, where your application is, how verification works. Intent matching over a small knowledge base, grounded in live records. |
| **Reviewer summary** | HOD/admin review screen | One paragraph describing the application, a recommendation (safe to approve / needs a closer look) with the reason, a five-item checklist, and **suggested remarks you can accept with one click**. |
| **Risk score** | Review screen, queue badges | 0-100 with every reason listed and weighted. Duplicate detection (exact SHA-256 plus a 256-bit perceptual hash), OCR text cross-check, and image forensics. |
| **Verification explanation** | Public verify page | Plain-language answer for the person holding the paper: what was checked, what the result means, and what to do next — instead of a bare green tick. |

All four run **locally by default** — no API key, no internet. Each response carries a `Local AI` or `Cloud AI` badge so nobody has to guess which one answered.

### Enabling the cloud layer

Set these in `server/.env` to route the same four surfaces through a real model:

```
AI_CLOUD_ENABLED=true
AI_CLOUD_PROVIDER=gemini          # or openai
AI_CLOUD_KEY=your-key
AI_CLOUD_MODEL=                   # optional, provider default otherwise
```

The cloud call receives the same grounded context (document catalogue, the student's applications, the risk signals) and is told not to invent fees, dates or document numbers. If the call fails or the key is missing, the local engine answers and the badge says `Local AI`.

**Speed:** every cloud call is bounded by `AI_TIMEOUT_MS` (default 8000 ms) — on timeout the local engine answers
instead of leaving the user waiting. Answers are cached in memory for 5-10 minutes (assistant, reviewer summary,
verification explanation), and the model is resolved once per process rather than per request.

**The model name is detected, not hardcoded.** Provider model names get retired (`gemini-1.5-flash` already returns 404), so with `AI_CLOUD_MODEL` left empty the app asks the provider which models exist, keeps the ones that support `generateContent`, skips image/speech variants, and prefers a current Flash-Lite. If a pinned model starts returning 404 it re-detects once and retries. `GET /api/ai/status` reports the model actually in use and whether it was `configured`, `auto-detected` or the `default`.

### Measured behaviour, and honest limits

| Check | Result on the test set |
| --- | --- |
| Perceptual hash, same file re-saved | 0-8 bits apart (threshold 8) |
| Perceptual hash, a different student's document | 25-40 bits apart |
| Fuzzy name match with one OCR typo | still matches (Levenshtein, 0.85+) |

- **OCR reads PDFs too.** Tesseract only understands images, so a PDF is rendered to PNG first (`pdf-to-img`, first two pages) and then read. Without that step a PDF upload used to crash the OCR worker — the worker is an event emitter, and an unhandled `error` event takes the whole API process down.
- **OCR ships installed.** `tesseract.js` and `pdf-to-img` are regular dependencies now; the language data downloads once on first use and is cached. If it cannot download, OCR reports "engine could not start" and everything else keeps working.
- **Test it directly:** `cd server && npm run ocrtest -- path/to/marksheet.pdf` shows the rendered page count, the extracted text, the confidence and the field match.
- **Perceptual hashing is a weak signal on text documents** — heavy rescaling breaks the match. The exact digest is the strong signal; weaker matches are labelled advisory.
- **PDF pages are not analysed** by forensics, only JPEG/PNG.
- **No trained model ships.** There is no labelled fraud dataset here and inventing one would be dishonest. The score is weighted rules with visible reasons; collect institution-reviewed labels if you want a model on top.
- **The local assistant is intent matching, not a language model.** It is honest about that: the badge says Local AI, and it only answers from the institute's records.

## Signing: what is in place, and what to add

**In place today**

0. **PAdES signature inside the PDF.** On approval the certificate is rendered, then signed with a detached
   PKCS#7 signature (`@signpdf/signpdf`) using a self-signed certificate built from the institution's RSA key.
   `pdfsig` reports `Signature is Valid`, Adobe Reader shows the signature panel, and the signed bytes are stored
   so every download is byte-identical. The PDF digest is part of the chain hash.
1. **Issuance snapshot** — the certificate's data is frozen at approval, key-sorted and hashed with SHA-256, so
   the same record always produces the same digest.
2. **RSA-2048 / SHA-256 signature** over that digest. The public key fingerprint is stored with the document, so a
   key change is visible instead of silent.
3. **Public key published** at `GET /api/public/public-key` — a third party can verify a signature without asking
   this server for anything but the key.
4. **Append-only chain** — each document stores `chainHash = sha256(previousChainHash + documentHash)` and its
   position. Verification checks the link to the previous entry, so deleting or rewriting an older record breaks
   the chain and every later document fails. Recent links are public at `GET /api/public/transparency`.
5. **Revocation with reason, actor and timestamp**, surfaced on the public page.
6. **Audit trail** for every approval, rejection, revocation and login.

**What makes it stronger, in the order worth doing**

| Step | Why it matters | Effort |
| --- | --- | --- |
| **RFC 3161 timestamp** from a free TSA (freetsa.org) | Proves the document existed at a moment in time, even if the signing key is later compromised. | half a day |
| **Keep the private key out of the repo machine** — env secret, KMS or an HSM; never the default generated file | A stolen key can forge every future document. | hours (config) |
| **Key rotation with an overlap window** — publish old fingerprints, keep them valid for verification | Lets you replace a key without invalidating everything already issued. | 1 day |
| **Anchor the chain head somewhere external** (a public chain, a notary, or a signed weekly digest mailed to the HOD) | Makes a full-database rewrite detectable by an outside party. | 1-2 days |
| **Two-person approval for revocations** | A single compromised HOD account cannot quietly revoke documents. | 1 day |

The self-signed certificate is cryptographically valid but its issuer is unknown to a public trust store, so
`pdfsig` shows "Certificate issuer is unknown". That is expected for an institutional key; a CCA-licensed DSC is
the only way to change it.

**Do not claim** "e-Sign" or "Indian PKI compliant". A self-generated key is not a CCA-licensed DSC. Say
"digitally signed with the institution's RSA-2048 key, verifiable at the portal" — which is exactly what the
system does.

## Security

- Session in an **httpOnly cookie** (not localStorage), `SameSite=Lax`, 7-day expiry
- **bcrypt** password hashing, 10 rounds; login locks for 15 minutes after 5 failures
- **helmet** security headers, **rate limiting** on login / register / password reset and on the whole API
- **zod** validation on every mutating endpoint
- Uploads checked by **magic bytes**, not by file name or the client's content type
- **Role scoping** — an HOD can only read or act on their own department's applications
- Every privileged action writes an **append-only audit entry** (actor, action, target, IP, user agent)
- Public verification exposes only the fields an employer needs; documents need an authorised session

---

## API

| Method | Path | Who |
| --- | --- | --- |
| POST | `/api/auth/register` (multipart, photo) · `/register/verify-otp` · `/register/resend-otp` | public |
| GET | `/api/auth/register/status/:token` · `/departments` | public |
| POST | `/api/auth/login` · `/logout` · `/forgot` · `/reset` | public |
| GET | `/api/auth/me` | signed in |
| GET | `/api/public/document-types` · `/stats` · `/verify/:identifier` | public |
| GET/POST | `/api/student/applications` | student |
| GET/PATCH | `/api/student/applications/:id` | student (own) |
| POST | `/api/student/applications/:id/attachments` · `/submit` · `/cancel` | student (own) |
| GET | `/api/student/documents/:id/download` | student (own) |
| GET | `/api/staff/queue` · `/applications/:id` · `/documents` · `/students` | HOD, admin |
| GET | `/api/staff/registrations` · `/registrations/:id/photo` | HOD, admin |
| POST | `/api/staff/registrations/:id/approve` · `/reject` | HOD, admin |
| POST | `/api/staff/applications/:id/approve` · `/reject` | HOD, admin |
| POST | `/api/staff/documents/:id/revoke` | HOD, admin |
| GET/POST/PATCH | `/api/admin/users` | admin |
| GET/POST/PATCH/DELETE | `/api/admin/document-types` | admin |
| GET | `/api/admin/audit` · `/analytics` | admin |
| POST | `/api/ai/assistant` | public (richer when signed in) |
| GET | `/api/ai/summary/:applicationId` | HOD, admin |
| GET | `/api/ai/explain/:identifier` | public |
| POST | `/api/ai/preview` | student |
| POST | `/api/ai/applications/:id/analyze` | HOD, admin |
| GET | `/api/ai/status` | public |

---

## Emails

Every transactional email is a branded HTML template with a plain-text alternative, built with tables and inline
styles so it survives Gmail, Outlook and mobile clients. Eight templates ship: OTP (registration and reset),
registration received / approved / rejected, document issued (with the PDF attached), document rejected and
welcome.

```bash
cd server
npm run mailpreview                    # writes mail-preview.html — open it to see every template
npm run mailtest -- you@gmail.com      # sends a real test and prints the exact SMTP error if it fails
```

With no SMTP configured the app still works: the code is printed to the server console and shown on screen in
development only.

## Design

Light, premium SaaS interface with iOS-style frosted glass, built on Tailwind with no animation library.

**Brand gradient** (used on the sidebar, primary buttons, brand marks):
`linear-gradient(135deg, #0F172A 0%, #1E40AF 55%, #3B82F6 100%)`

**Palette**

| Token | Value | Used for |
| --- | --- | --- |
| Primary | `#0F172A` | Headings, sidebar start |
| Secondary | `#1E40AF` | Sidebar middle, links |
| Accent | `#3B82F6` | Buttons, charts, focus rings |
| Background | `#F1F5FB` | Page with soft radial blue light |
| Surface | `#FFFFFF` | Cards at 65% opacity |
| Primary text | `#172554` | Body copy |
| Secondary text | `#64748B` | Labels, hints |
| Border | `#E2E8F0` | Inputs, dividers |
| Success / Warning / Error | `#16A34A` / `#F59E0B` / `#EF4444` | Status badges |

**Glass recipe** (`components/ui.jsx` → `.card`)

```
background: rgba(255,255,255,0.65);
backdrop-filter: blur(20px) saturate(160%);
border: 1px solid rgba(255,255,255,0.85);
border-radius: 18px;
box-shadow: 0 10px 30px -14px rgba(15,23,42,0.22), inset 0 1px 0 rgba(255,255,255,0.9);
```

The sticky navbar is a near-solid frosted bar rather than a blurred one: a `backdrop-filter` on a sticky element makes Chromium composite the whole scrolling area through the blur and washes long pages out. Cards keep the blur; the bar keeps the look.

**Layout** — fixed 256px sidebar on the brand gradient with white navigation and a glowing active marker; translucent top bar; 1152px content column.

**Motion** — staggered fade-ups, hover lift on cards, floating hero mockup, animated counters, a risk gauge that draws itself, shimmer skeletons. Every animation is disabled under `prefers-reduced-motion: reduce`, and nothing depends on an animation finishing to become visible.

**Typography** — Space Grotesk for display, Inter for text, JetBrains Mono for digests and document numbers.

## Project structure

```
certiverify/
├── package.json              root scripts (setup, dev, build, test)
├── scripts/dev.js            runs API + web together
├── server/
│   ├── src/
│   │   ├── app.js            express wiring, helmet, rate limits, static hosting
│   │   ├── index.js          boot: db, keys, seed, listen
│   │   ├── seed.js           4 document types + demo accounts
│   │   ├── models/           User, StudentProfile, DocumentType, Application,
│   │   │                     Attachment, IssuedDocument, AuditLog, Otp
│   │   ├── routes/           auth, public, student, staff, admin, ai
│   │   ├── services/         crypto (hash + sign), pdf, email, audit
│   │   │   └── ai/           phash, tamper, ocr, cloud, risk
│   │   └── scripts/          selftest.js, smoke.js, generate-keys.js
│   └── .env.example
└── web/
    └── src/
        ├── lib/              api client, auth context, toasts, formatters
        ├── components/       ui kit, shell
        └── pages/            landing, auth, verify, student, staff, admin
```

The Vite dev server proxies `/api` to `:4000`, so the browser only ever sees one origin and cookies work with
no CORS configuration. In production the Express server serves `web/dist` from the same origin.

---

## Testing

```bash
npm test        # offline: crypto, hashing, PDF, image forensics, OCR parsing (14 checks)
npm run test:e2e  # full HTTP lifecycle against an in-memory database
```

`npm test` needs no database and no network. It checks that a snapshot hashes deterministically, that a
signature verifies and fails on an altered hash, that identical documents hash identically, that a re-saved
copy is still recognised, that a different student's document is not flagged, and that the PDF renders with a QR
code.

`npm run test:e2e` boots the API, walks register → apply → upload → submit → approve → verify → tamper →
revoke, and asserts each step. It needs to download a MongoDB binary the first time it runs.

---

## Known limitations

- **Documents are stored as buffers in MongoDB.** Fine at college scale; GridFS or object storage is the next
  step. Say so in the report rather than pretending it scales.
- **Email is best-effort.** Without SMTP configured, messages print to the console. Nothing is silently lost.
- **In-memory database resets on restart.** Set `MONGODB_URI` for persistence.
- **One institution per deployment.** Branding comes from environment variables; multi-tenancy is future work.
- **No automated browser tests.** The UI is verified by build + manual walkthrough.

---

## Troubleshooting

**`'vite' is not recognized` or `Cannot find package 'mongoose'`**
Dependencies are not installed. From the project root run `npm run setup` (it installs both `server/` and
`web/`), then `npm run dev`. `npm run dev` now checks for this and tells you instead of failing inside Vite.

**`MODULE_TYPELESS_PACKAGE_JSON` warning**
Already fixed in this version — the root `package.json` declares `"type": "module"`.

**Port 4000 or 5173 already in use**
Stop the other process, or change `PORT` in `server/.env` and the proxy target in `web/vite.config.js`.

**PowerShell blocks `npm.ps1` (`running scripts is disabled`)**
Use Command Prompt, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once in PowerShell.

**The app starts but every page says "not signed in"**
The cookie is issued by the API on `localhost`. Open the app at `http://localhost:5173`, not `127.0.0.1`,
and do not mix the two.

**The API takes a minute on first start**
Without `MONGODB_URI` the API starts an in-memory MongoDB, which downloads its binary (~60 MB) on first run.
Every start after that is instant. If the download cannot complete, the API prints two ways forward: connect
once, or install MongoDB and set `MONGODB_URI` in `server/.env`.

**`npm run test:e2e` fails downloading MongoDB**
That test uses `mongodb-memory-server`, which downloads a MongoDB binary the first time. It needs internet
once; after that it is cached. `npm test` never needs a database.

**Fresh start**
Delete `server/keys/` to regenerate the signing key pair (all previously issued documents will then fail
signature verification — that is the point of the key).

---

## Useful commands

```bash
npm run dev          # both servers
npm run dev:server   # API only
npm run dev:web      # web only
npm run build        # production build of the web app
npm run start        # serve API + built web from one port
npm run seed         # re-seed document types and demo accounts
npm run keys         # generate the RSA signing key pair
```
