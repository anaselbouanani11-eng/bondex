# Security Policy

## Reporting a Vulnerability

If you discover a security issue in MeshBridge (such as a Firestore rules bypass, API abuse issue, or exposed secret), please **do not** open a public GitHub issue with exploit details.

Instead, report it privately to the repository maintainer via GitHub Security Advisories (if enabled on the repository) or direct private contact, including:
- A brief description of the issue
- Steps to reproduce it
- The affected file or endpoint

## Security Practices in This Repo

- Server-side AI API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `CUSTOM_AI_API_KEY`) are read only from `process.env` in `server/aiRouter.ts` and are never sent to the browser.
- Real `.env` files are excluded via `.gitignore`; only placeholder values live in `.env.example`.
- Firestore access is governed by `firestore.rules` and linted with `@firebase/eslint-plugin-security-rules`.
- Firebase Storage is not currently used by the app and has default-deny rules in `storage.rules`.
