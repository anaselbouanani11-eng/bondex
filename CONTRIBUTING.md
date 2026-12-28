# Contributing to MeshBridge

Thanks for helping improve MeshBridge! Contributions of all kinds are welcome—bug reports, documentation updates, mobile UX improvements, and new 3D tools.

## Getting Started

1. Fork the repository and create a new branch from `main`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` if you want to test server-side AI features locally:
   ```bash
   cp .env.example .env
   ```
   Never commit `.env` or any real API keys.
4. Start the development server:
   ```bash
   npm run dev
   ```

## Before Opening a Pull Request

Run these checks to make sure your change builds and passes linting cleanly:

```bash
npm run lint
npm run build
npx eslint firestore.rules
```

## Guidelines

- Keep changes focused and easy to review.
- Test mobile layouts and touch interactions when changing UI or viewport code.
- If you change Firestore document shapes or queries, keep `firebase-blueprint.json` and `firestore.rules` in sync.
- Report security issues privately—see [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
