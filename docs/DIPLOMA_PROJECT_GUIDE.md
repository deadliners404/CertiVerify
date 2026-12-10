# CertiVerify — Diploma Project Guide & Viva Handbook

**Project Name:** CertiVerify  
**Program Level:** Diploma in Computer Engineering (MERN Stack Capstone Project)  
**Institution Context:** Government Polytechnic, Miraj (Affiliated to MSBTE, Mumbai)

---

## 1. Project Overview

CertiVerify is a web application built with the **MERN stack (MongoDB, Express.js, React.js, Node.js)** that digitizes college certificate requests, approvals, PDF generation, and public verification.

Instead of students filling out paper forms and waiting in queues—and employers struggling to check if a certificate is genuine—CertiVerify gives:
- **Students** an online portal to register, apply for certificates, upload supporting documents, and download signed PDFs.
- **Department Heads (HOD / Staff)** a review queue with automated risk checks (duplicate detection, OCR matching, and basic image checks) to approve or reject requests.
- **Administrators** tools to manage users, configure certificate templates, view audit logs, and export CSV reports.
- **Anyone (Public / Employers)** a zero-login verification page to verify a certificate by document number, QR code, or uploaded PDF file.

---

## 2. Problem Statement

Manual institutional certificate handling suffers from four practical problems:
1. Paper applications take days of physical signatures and are easy to lose.
2. Printed certificates can be edited with basic image/PDF editors, making fake certificates hard to spot visually.
3. Employers and external offices have no fast, reliable way to check whether a certificate was actually issued or later revoked.
4. Staff lack a quick check to catch duplicate or mismatched student document uploads before approving.

---

## 3. Objectives

- Build a clean role-based web platform (`STUDENT`, `HOD`, `ADMIN`) using React and Express.
- Automate formatted PDF certificate generation with embedded QR codes.
- Protect certificate authenticity using **SHA-256 hashing** and **RSA-2048 digital signatures**.
- Provide an instant public verification portal (`VALID`, `INVALID`, `REVOKED`, `EXPIRED`, `NOT_FOUND`, `UNKNOWN`).
- Assist staff with local-first checks (duplicate file hashes, perceptual image hashes, OCR field matching) and optional Gemini AI summaries.
- Maintain clear audit logs of important institutional actions.

---

## 4. Technology Stack

| Layer | Technologies Used | Purpose |
|---|---|---|
| **Frontend** | React 18, Vite 6, React Router 6, Tailwind CSS 3, Lucide Icons | Single-page web interface with Light/Dark themes |
| **Backend** | Node.js, Express 4, Zod | REST API server, routing, and request validation |
| **Database** | MongoDB, Mongoose 8 | Persistent data storage (`mongodb-memory-server` fallback for local zero-config runs) |
| **Authentication** | `bcryptjs`, `jsonwebtoken`, HTTP-only cookies | Password hashing and stateless session cookies |
| **Cryptography & PDF** | Node `crypto` (SHA-256, RSA-2048), `pdfkit`, `qrcode`, `@signpdf/*`, `node-forge` | Snapshot hashing, RSA signing, QR embedding, and PAdES PDF signing |
| **File & AI Helpers** | `multer`, `sharp`, `tesseract.js`, `pdf-to-img`, optional Gemini API | Magic-byte checks, image hashing, OCR text matching, and summaries |
| **Security Middleware** | `helmet`, `cors`, `express-rate-limit` | Security headers, origin control, and brute-force throttling |

---

## 5. System Architecture Diagram

```mermaid
flowchart TD
  Browser["React Frontend (Vite + Tailwind)"] -->|"REST JSON + HTTP-only Cookie"| API["Express API Server (/api/*)"]
  API --> AuthMW["Auth & Role Middleware (JWT + RBAC)"]
  API --> PublicRoutes["Public Routes (/verify, /transparency)"]
  AuthMW --> AppRoutes["Student / Staff / Admin Routes"]
  AppRoutes --> PDF["PDFKit + QRCode + PAdES Signer"]
  AppRoutes --> Crypto["Node Crypto (SHA-256 + RSA-2048)"]
  AppRoutes --> AI["Local AI Triage (OCR / dHash / Risk)"]
  AppRoutes --> Mailer["Nodemailer (OTP & Issued Emails)"]
  API --> DB[("MongoDB Database")]
```

---

## 6. Database Collections & Relationships

CertiVerify uses Mongoose models stored in MongoDB:

1. **`User`**: Login credentials (`username`, `email`, `passwordHash`), `role` (`STUDENT`, `HOD`, `ADMIN`), `department`, `isActive`, and login lockout counters.
2. **`StudentProfile`**: Academic identity linked 1-to-1 with `User` (`enrollmentNo`, `fullName`, `department`, `yearOfStudy`, `academicYear`, passport `photo` buffer).
3. **`RegistrationRequest`**: Pending student registration before HOD approval (`token`, hashed password, passport `photo`, `otpVerified`, `status`).
4. **`Otp`**: Short-lived 6-digit SHA-256 hashed OTP codes for registration (`REGISTER`) and password reset (`RESET`).
5. **`DocumentType`**: Admin-configured certificate templates (`code`, `name`, dynamic `formFields`, upload `requirements`, PDF `template` paragraphs).
6. **`Application`**: Student requests (`applicationNo`, `student`, `documentType`, `profileSnapshot`, `formData`, `status`, `ai` risk report, `timeline`).
7. **`Attachment`**: Uploaded supporting files (`application`, `sha256`, perceptual `phash`, `data` buffer).
8. **`IssuedDocument`**: Approved certificate record (`documentNumber`, `verificationToken`, `snapshot`, `documentHash`, `digitalSignature`, `pdfBytes`, `pdfSha256`, `chainIndex`, `chainHash`, `previousChainHash`, revocation fields).
9. **`SigningKey`**: Stores the institute's single RSA-2048 key pair in MongoDB so all server instances verify with the same key.
10. **`Counter`**: Atomic sequence counters for generating numbers like `APP-2026-0001` and `CHAR/2026/0001`.
11. **`AuditLog`**: Append-only log of logins, applications, approvals, revocations, user updates, and template changes.

### Entity Relationship Diagram

```mermaid
erDiagram
  USER ||--o| STUDENT_PROFILE : has
  USER ||--o{ APPLICATION : submits
  DOCUMENT_TYPE ||--o{ APPLICATION : defines
  APPLICATION ||--o{ ATTACHMENT : contains
  APPLICATION ||--o| ISSUED_DOCUMENT : produces
  USER ||--o{ AUDIT_LOG : performs
```

---

## 7. Frontend Architecture (`web/src/`)

- **Single Public Navbar (`components/PublicLayout.jsx`)**: Used across `Landing`, `Verify`, `Transparency`, `RegisterStatus`, and `NotFound`.
- **Single Authenticated Workspace Shell (`components/Shell.jsx`)**: Sidebar + top header bar used across all protected Student, HOD, and Admin routes via `<Protected>` in `App.jsx`.
- **Auth Pages (`pages/AuthLayout.jsx`)**: Shared split-screen layout for `Login`, `Register`, and `Forgot`.
- **Theme System (`lib/theme.jsx` + `index.css`)**: Supports **Alabaster Vault (Light)** and **Obsidian Ledger (Dark)** using `<meta name="color-scheme">` and CSS variables persisted in `localStorage`.
- **API Client (`lib/api.js`)**: Centralized `fetch` wrapper sending HTTP-only session cookies (`credentials: 'include'`) and handling HTTP errors (including `413` upload limits and `500` fallbacks).
- **CSV Helper (`lib/csv.js`)**: Quotes fields safely and prefixes formula characters (`=`, `+`, `-`, `@`, tabs, newlines) with `'` so Excel/Sheets cannot execute exported cells as formulas.

---

## 8. Backend Architecture (`server/src/`)

- **Entry (`index.js` & `api/index.js`)**: Connects to MongoDB, loads/persists RSA signing keys (`ensureSigningKeys`), seeds demo data when empty, and mounts the Express app (`app.js`).
- **Middleware (`middleware/`)**:
  - `auth.js`: `requireAuth` (JWT verification + active status check), `requireRole`, and department scoping (`canAccessDepartment`).
  - `validate.js`: `validate` (Zod schemas) and `validateObjectId` (rejects invalid MongoDB IDs with HTTP `400`).
  - `upload.js`: `multer` memory upload (4 MB attachments / 2 MB photos) plus magic-byte file verification (`sniffFileType`, `sniffImageType`).
  - `error.js`: Formats Zod `422`, duplicate-key `409`, and server errors without leaking stack traces in production.
- **Routes (`routes/`)**:
  - `auth.js`, `public.js`, `student.js`, `staff.js`, `admin.js`, `ai.js`.

---

## 9. Main API Endpoints

| Group | Method & Path | Purpose | Access |
|---|---|---|---|
| **Health** | `GET /api/health` | Check API & MongoDB connection state | Public |
| **Auth** | `POST /api/auth/register` | Submit student registration + photo + send OTP | Public (Rate-limited) |
| **Auth** | `POST /api/auth/register/verify-otp` | Verify 6-digit email OTP | Public (Rate-limited) |
| **Auth** | `GET /api/auth/register/status/:token` | Track registration approval status / verify OTP | Public (Rate-limited) |
| **Auth** | `POST /api/auth/login` / `logout` / `GET /me` | Sign in, clear cookie, fetch profile | Public / Authenticated |
| **Auth** | `POST /api/auth/forgot` & `POST /reset` | Password reset OTP & update | Public (Rate-limited) |
| **Public** | `GET /api/public/verify/*` | Verify by token or document number (`CHAR/2026/0001`) | Public (Rate-limited) |
| **Public** | `POST /api/public/verify-file` | Verify uploaded PDF by SHA-256 hash | Public (Rate-limited) |
| **Public** | `GET /api/public/public-key` & `/transparency` | Download RSA public key PEM & hash chain | Public |
| **Student** | `GET/POST /api/student/applications` | List applications or create draft | `STUDENT` |
| **Student** | `POST /api/student/applications/:id/attachments` | Upload PDF/JPG/PNG evidence | `STUDENT` (owner) |
| **Student** | `POST /api/student/applications/:id/submit` | Submit draft & run AI triage | `STUDENT` (owner) |
| **Student** | `GET /api/student/documents/:id/download` | Download issued PDF certificate | `STUDENT` (owner) |
| **Staff** | `GET /api/staff/queue` | View department application queue | `HOD`, `ADMIN` |
| **Staff** | `POST /api/staff/applications/:id/approve` | Issue certificate, sign PDF, send email | `HOD` (dept), `ADMIN` |
| **Staff** | `POST /api/staff/applications/:id/reject` | Reject application with reason | `HOD` (dept), `ADMIN` |
| **Staff** | `POST /api/staff/documents/:id/revoke` | Revoke an issued certificate | `HOD` (dept), `ADMIN` |
| **Staff** | `GET/POST /api/staff/registrations*` | Review & approve/reject student signups | `HOD` (dept), `ADMIN` |
| **Admin** | `GET/POST/PATCH /api/admin/users*` | Manage staff/student accounts & active status | `ADMIN` |
| **Admin** | `GET/POST/PATCH/DELETE /api/admin/document-types*` | Configure templates & sample PDF preview | `ADMIN` |
| **Admin** | `GET /api/admin/audit` & `/analytics` | Paginated audit logs & dashboard stats | `ADMIN` |
| **AI** | `POST /api/ai/assistant` & `GET /explain/*` | Office Q&A assistant & plain verification text | Public (Rate-limited) |

---

## 10. Authentication & Role-Based Access Flow

1. **Student Registration**: Student fills details + uploads passport photo -> server stores `RegistrationRequest` (`PENDING_OTP`) and emails a 6-digit OTP -> student verifies OTP -> status moves to `PENDING_APPROVAL`.
2. **HOD Verification**: Department HOD opens **Registrations**, inspects the student photo and enrollment number, and approves -> backend creates the `User` (`STUDENT`) and `StudentProfile`.
3. **Sign In**: Backend checks username/email, account lockout (`5` wrong attempts -> 15-minute lock), active status, and `bcrypt.compare(password, passwordHash)`. On success, sets an **HTTP-only `cv_session` JWT cookie**.
4. **Authorization**:
   - `STUDENT`: Can edit/submit/download only their own applications (`student: req.user._id`).
   - `HOD`: Scoped to their own department (`canAccessDepartment`).
   - `ADMIN`: Full access across departments for users, templates, analytics, and audit logs.

---

## 11. Certificate Generation & RSA Verification (Simple Explanation)

### Certificate Generation (When HOD Clicks Approve)
1. **Unique Number**: `Counter.js` generates the next number (for example `CHAR/2026/0001`) and a random `verificationToken`.
2. **Canonical Snapshot**: Student details + form answers + issue date are placed into a fixed JSON object (`buildSnapshot`) whose keys are sorted alphabetically so the exact same data always gives the exact same text.
3. **SHA-256 Hash**: `hashPayload` computes a unique 64-character fingerprint (`documentHash`) of that snapshot.
4. **RSA-2048 Digital Signature**: The backend signs `documentHash` using the institution's **private RSA key** (`signHash`), producing `digitalSignature`. The private key never leaves the backend.
5. **PDF + QR + PAdES Signature**: `pdf.js` renders the A4 certificate with a QR code pointing to `/verify/<token>`, and `pdfSignature.js` embeds a PKCS#7 / PAdES digital signature inside the PDF bytes.
6. **Hash Chain Link**: `IssuedDocument` computes `chainHash = SHA256(previousChainHash + documentHash + pdfSha256)` so records link like a chain.

### Verification (When an Employer Checks a Certificate)
1. Backend loads `IssuedDocument` by token or document number.
2. It checks if the certificate is **revoked** (`!isValid` -> `REVOKED`) or **expired** (`expiresAt < now` -> `EXPIRED`).
3. It **re-calculates** `SHA-256` from the stored snapshot and checks `recomputedHash === documentHash` (`integrityVerified`). If any database field was altered, it returns `TAMPERED` (`INVALID`).
4. It runs `crypto.verify('sha256', hash, publicKey, signature)` (`signatureVerified`). If verification fails, it returns `BAD_SIGNATURE` (`INVALID`).
5. It checks the chain link against the previous entry (`chainVerified`).
6. Only when all checks succeed does the UI show **`VALID`** with a verified checkmark.

---

## 12. Basic Security Measures

- **Passwords**: Hashed with `bcryptjs` (salt rounds = 10); never returned in API JSON responses.
- **Sessions**: Signed JWT inside HTTP-only, `SameSite=Lax` cookie (`secure` in production).
- **Input & ID Validation**: `Zod` validates request bodies; `validateObjectId` rejects invalid MongoDB ObjectIds (`400`); audit date filters reject invalid or reversed date ranges (`400`); department fields must match the institute department list.
- **Admin Safeguards**: Admins cannot deactivate or demote themselves (`400`), and a simple check prevents deactivating or demoting the last active admin (`400`).
- **Rate Limiting**: Three simple rate limiters protect `/api` (`600/15m`), auth/OTP/reset endpoints (`25/15m`), and public verification/AI endpoints (`90/15m`).
- **Headers**: `helmet` sets security headers including `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, and `Content-Security-Policy-Report-Only` (report-only so fonts, theme init script, and PDF blob frames keep working).
- **File Uploads**: Enforces 4 MB / 2 MB limits and inspects file magic bytes (`%PDF`, PNG, JPG) rather than trusting filenames.
- **CSV Protection**: Prefixing `'` on leading formula triggers prevents spreadsheet formula injection in audit exports.
- **Demo Accounts Gate**: Login demo quick-fill buttons are controlled by `VITE_SHOW_DEMO` and excluded from production bundles by default.

---

## 13. Important Files Explained

| File | What It Does |
|---|---|
| `api/index.js` | Vercel serverless entry point; connects DB, loads signing keys, handles `/api/*` routing |
| `server/src/app.js` | Configures Express, Helmet, CORS, rate limiters, and mounts all API routes |
| `server/src/middleware/auth.js` | Reads JWT cookie, checks active user status, enforces roles and department scope |
| `server/src/middleware/validate.js` | Shared Zod body validator and MongoDB ObjectId validator |
| `server/src/middleware/upload.js` | Multer memory storage + magic-byte file verification (`PDF`, `JPG`, `PNG`) |
| `server/src/services/crypto.js` | Key-sorted SHA-256 hashing, RSA-2048 signing/verification, MongoDB key persistence |
| `server/src/services/verify.js` | Central certificate verification logic (`VALID`, `TAMPERED`, `BAD_SIGNATURE`, `REVOKED`) |
| `server/src/services/pdf.js` & `pdfSignature.js` | Draws A4 certificate PDFs with QR code and embeds PAdES signature |
| `server/src/routes/admin.js` | Admin user management, document-type builder, analytics, and audit log endpoints |
| `web/src/App.jsx` | Defines all public and role-protected frontend routes |
| `web/src/lib/csv.js` | Simple RFC-4180 CSV builder with formula-injection protection |
| `web/src/pages/Verify.jsx` | Public certificate lookup, QR camera scanner, and PDF SHA-256 file check |

---

## 14. Testing Performed

1. **`npm test` (`server/src/scripts/selftest.js`)**: Tests RSA key generation, deterministic SHA-256 snapshot hashing, RSA signature verification/failure, perceptual image hashing, image forensics, OCR extraction, and QR PDF generation.
2. **`npm run test:e2e` (`server/src/scripts/smoke.js`)**: Boots the API and tests health check, student login, wrong password rejection, seeded certificate `VALID` check, draft -> upload -> magic-byte rejection -> submit -> AI score -> HOD approve -> public verify -> tamper detection -> revocation -> PDF download -> RBAC -> audit log -> analytics -> transparency ledger -> sample preview.
3. **`npm run test:security` (`server/src/scripts/securitytest.js`)**: Tests malformed ObjectIds (`400`), invalid audit dates (`400`), invalid departments (`422`), self-admin and last-admin protection (`400`), rate-limiter `429` throttling, CSV formula neutralization, and production bundle demo exclusion.
4. **`npm run build`**: Compiles the React production bundle with Vite cleanly.

---

## 15. Known Limitations

- **Self-signed PDF certificate**: The embedded PDF PAdES certificate is self-signed by the institution's RSA key rather than a government-licensed CCA / Aadhaar e-Sign certificate (Adobe Reader shows signature integrity but marks the root self-signed unless trusted locally).
- **In-memory rate limiting**: `express-rate-limit` stores counters in memory, so counters reset when serverless functions restart.
- **No database transactions on admin update**: The last-active-admin check uses a sequential `countDocuments` + `findByIdAndUpdate`; in the rare case two admins send simultaneous requests at the exact same millisecond, it is not wrapped in multi-document transactions.
- **Report-only CSP**: `Content-Security-Policy-Report-Only` monitors policy headers without blocking requests; Vercel static HTML responses need matching edge headers before strict enforcement.
- **Serverless upload cap**: Vercel limits request payloads to 4.5 MB, so uploaded attachments and PDF checks are capped at 4 MB.

---

## 16. Future Scope

- Replace self-signed PDF signing with an institutional CCA-issued Class-3 digital signature certificate when deployed officially.
- Enforce `Content-Security-Policy` strictly after validating production browser console reports.
- Move attachment/PDF binary buffers from MongoDB documents to dedicated object storage (e.g., S3 or Cloudflare R2) if certificate volume scales into tens of thousands.
- Add multi-language certificate templates (English + Marathi) for regional college documents.

---

## 17. 20 Common Viva Questions & Simple Answers

1. **What is CertiVerify and why did you build it?**  
   CertiVerify is a college certificate management and verification portal built with MERN. It solves slow manual certificate paperwork and makes certificate forgery easy to detect using digital signatures and QR codes.

2. **Why did you choose the MERN stack?**  
   MongoDB stores flexible certificate form fields as JSON documents, Express + Node.js provide fast REST APIs and built-in cryptography (`crypto`), and React creates a responsive single-page dashboard—all using JavaScript across both frontend and backend.

3. **What are the user roles in the system?**  
   `STUDENT` (applies and downloads certificates), `HOD` (approves student registrations and department certificate requests), and `ADMIN` (manages users, templates, analytics, and audit logs). Public employers need no account to verify certificates.

4. **How is user authentication secured?**  
   Passwords are hashed using `bcrypt` before saving to MongoDB—never stored in plain text. After login, the server creates a signed JWT stored inside an `HttpOnly` cookie (`cv_session`), protecting it from JavaScript XSS access.

5. **Why can't a newly registered student log in immediately?**  
   Registration creates a `RegistrationRequest` instead of an active `User`. The student must first verify their 6-digit email OTP, and then their department HOD inspects their passport photo and enrollment number before creating the account.

6. **How does `requireRole` middleware work?**  
   After `requireAuth` decodes the JWT and loads the active user from MongoDB, `requireRole('ADMIN')` checks `roles.includes(req.user.role)`. If the user's role is not allowed, it stops the request with HTTP `403 Forbidden`.

7. **What is SHA-256 and how is it used here?**  
   SHA-256 is a one-way cryptographic hash function that turns data into a fixed 64-character hex digest. We hash the sorted certificate JSON snapshot (`documentHash`) and also hash the final PDF file (`pdfSha256`) so changing even one character produces a completely different hash.

8. **What is RSA-2048 and why is it better than just storing a hash?**  
   RSA-2048 is asymmetric encryption with a private key and public key. Anyone could recompute a plain SHA-256 hash, but **only the college's private key** can create `digitalSignature`. Anyone can verify that signature using the public key without ever seeing the private key.

9. **What happens if someone edits a record directly in MongoDB?**  
   During verification, `verifyByIdentifier()` recomputes the SHA-256 hash from the current record and checks the RSA signature. Because the recomputed hash won't match `documentHash` (or the RSA signature fails), the status immediately reports **`TAMPERED`** or **`BAD_SIGNATURE`** (`INVALID`).

10. **What if someone edits a downloaded PDF with a PDF editor?**  
    Two protections catch this: first, uploading the edited PDF on `/verify` hashes its bytes and won't match `pdfSha256`; second, the embedded PAdES PKCS#7 signature inside the PDF breaks as soon as any byte is modified.

11. **What is the difference between `REVOKED`, `EXPIRED`, and `TAMPERED`?**  
    `REVOKED` means the college cancelled a previously genuine certificate (with reason and timestamp); `EXPIRED` means its validity period ended; `TAMPERED` means the record's cryptographic integrity check failed.

12. **What is the Transparency Log page (`/transparency`)?**  
    It publishes the institution's RSA public key PEM and the hash-chain entries (`chainIndex`, `chainHash`, `previousChainHash`) with no personal student data, allowing anyone's browser (via Web Crypto API) to verify the chain has not been altered.

13. **How do you validate uploaded files securely?**  
    We limit file size (`multer`, 4 MB / 2 MB) and read the first bytes of the file buffer (**magic bytes**, e.g. `%PDF` or JPEG/PNG headers) via `sniffFileType` instead of trusting `.pdf` or `.jpg` extensions, which attackers can easily rename.

14. **How do you prevent MongoDB injection or malformed ID crashes?**  
    Every route body is parsed through strict `Zod` schemas, `:id` route parameters are checked with `validateObjectId` (`mongoose.isValidObjectId`) returning HTTP `400`, and filter fields are cast to plain strings.

15. **What is CSV formula injection and how did you prevent it?**  
    If an exported CSV cell begins with `=`, `+`, `-`, or `@`, Excel or Google Sheets can execute it as a spreadsheet formula. Our `csv.js` helper prefixes leading triggers (including after whitespace or newlines) with a single quote `'` before quoting the cell.

16. **Why do you have rate limiting on auth and verify routes?**  
    `express-rate-limit` caps repeated requests from an IP (`25/15m` for login/OTP/reset and `90/15m` for public verification/AI), slowing down password brute-force, OTP guessing, and scraping.

17. **What does the local AI module do, and does it replace cryptography?**  
    On submission, the local AI module computes perceptual image hashes (`dHash`) to catch reused ID scans, runs `tesseract.js` OCR to compare the uploaded document's name/enrollment with the student profile, and calculates an explainable `0–100` risk score. It **only assists staff**—cryptographic RSA verification alone decides certificate authenticity.

18. **Why do you persist the RSA signing key in MongoDB (`SigningKey`)?**  
    In serverless hosting (Vercel), local `/tmp` files disappear on cold starts. Storing the generated RSA key pair in MongoDB ensures every serverless instance signs and verifies certificates with the exact same key pair.

19. **How did you keep the UI accessible and consistent in Light & Dark modes?**  
    All pages share one public navbar (`PublicLayout`) and one authenticated shell (`Shell`), and colors use semantic CSS variables (`ink-*`, `surface*`, `brand-*`) driven by `<meta name="color-scheme">` so switching between Alabaster Vault (light) and Obsidian Ledger (dark) updates every component cleanly.

20. **What are the known limitations of your project?**  
    PDF signatures use a self-signed institutional certificate rather than a paid CCA-licensed DSC; `express-rate-limit` uses memory rather than Redis across serverless restarts; and the last-admin protection is sequential rather than transaction-locked, which is acceptable for a single-college diploma system.
