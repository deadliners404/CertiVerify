# CERTIVERIFY - PROJECT INSTRUCTIONS

## PROJECT OVERVIEW

Project Name: CertiVerify

Purpose:
A secure institutional certificate generation
and verification platform.

Primary Focus:
College and educational institutional certificates.

The application should provide:
- Certificate generation.
- Certificate verification.
- Institutional authentication.
- Secure digital signatures.
- AI-powered capabilities.

## 1. EXISTING PROJECT PROTECTION

IMPORTANT:

- First inspect the entire existing project.
- Understand frontend and backend architecture.
- Identify existing routes and components.
- Understand database schemas.
- Preserve existing working functionality.

Never rebuild the entire application unless explicitly requested.

## 2. UI/UX DESIGN

Design direction:

- Premium SaaS dashboard.
- Modern institutional identity.
- Minimal and professional appearance.
- Consistent typography.
- Clean spacing.
- Smooth interactions.
- Fully responsive design.

Use Mobbin for UI research.

Design should feel like a professional
enterprise-grade SaaS application.

### UI RULES

- Only ONE primary navbar.
- Only ONE application shell.
- No duplicate sidebars.
- No overlapping components.
- No inconsistent spacing.
- No random CSS overrides.
- No broken theme switching.

### THEMES

Support:
- Light theme.
- Dark theme.

Both themes must maintain:
- Consistent layout.
- Proper contrast.
- Readable typography.
- Consistent component styling.

Theme switching must never break the application shell.

## 3. AUTHENTICATION

Implement secure authentication.

Roles may include:
- Student
- Teacher
- HOD
- Administrator

Follow existing project authorization rules.

Never allow unauthorized access
to institutional operations.

## 4. CERTIFICATE SYSTEM

Certificate functionality:

- Generate institutional certificates.
- Store certificate records securely.
- Generate unique certificate identifiers.
- Provide certificate verification.
- Display certificate authenticity status.

Certificate verification must validate
the actual certificate data.

## 5. DIGITAL SIGNATURE SECURITY

Implement RSA digital signatures where supported.

Requirements:

- Use secure private-key handling.
- Verify signatures on the backend.
- Never expose private keys.
- Never display a verified checkmark
  without successful cryptographic verification.

Verification states:

VALID = Verified successfully.
INVALID = Signature verification failed.
UNKNOWN = Verification unavailable.

Never fake successful verification.

## 6. AI INTEGRATION

Use Gemini API where appropriate.

Potential features:

- AI certificate assistance.
- Intelligent document analysis.
- Smart verification assistance.

AI-generated results must not replace
actual cryptographic verification.

## 7. DOCUMENTATION

Use Context7 before implementing
library-dependent functionality.

Verify documentation for:
- React
- Node.js
- Express
- MongoDB
- Authentication libraries
- UI libraries

Use the actual dependencies in the project.

Do not upgrade dependencies unnecessarily.

## 8. CODE QUALITY

Use CodeRabbit to:

- Review important code changes.
- Identify security vulnerabilities.
- Detect bugs.
- Improve maintainability.

Resolve important findings before completion.

## 9. OFFICIAL INFORMATION

When using institutional information,
logos, slogans or official descriptions:

Only use verified official sources
from MSBTE or Government Polytechnic Miraj.

Never invent official institutional slogans,
logos or claims.

## 10. IMPLEMENTATION WORKFLOW

For every major task:

PHASE 1: ANALYZE
Inspect the existing implementation.

PHASE 2: PLAN
Explain the proposed changes.

PHASE 3: DESIGN
Research relevant UI patterns.

PHASE 4: IMPLEMENT
Make controlled and targeted changes.

PHASE 5: VERIFY
Test the implementation.

PHASE 6: REVIEW
Use CodeRabbit where available.

PHASE 7: REPORT
Explain:
- What changed.
- Which files changed.
- What was tested.
- Remaining issues.

## FINAL RULE

Application stability is more important
than unnecessary visual experimentation.

Never sacrifice existing functionality
for visual improvements.
