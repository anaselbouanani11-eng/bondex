# MeshBridge 3D Studio

MeshBridge is a professional 3D modeling, sculpting, and AI-assisted generation studio designed for mobile phones, tablets, and desktops. Built with React, TypeScript, Three.js, and Tailwind CSS.

## Features

- **Blender-Grade Modeling**: Polygon modeling tools including Extrude, Inset, Loop Cut, Bevel, Boolean CSG operations, and decimation/remeshing.
- **Sculpting & Painting**: Multi-brush sculpting tools and PBR texture painting.
- **AI Procedural Assistant**: AI-powered 3D asset generation, material look-dev, and lighting rigs powered by Gemini and Model Context Protocol (MCP).
- **Multi-Device PWA**: Standalone installable Progressive Web App with 100% offline support, cached WebGL shaders, and silent background auto-updates.
- **Google Workspace Integration**: Direct Google Drive sign-in and Google Picker integration to open and save 3D models from Google Drive.
- **Collaboration & Export**: Community asset hub, comments, and GLB/OBJ export capabilities.

## Installation & Running

Prerequisites: Node.js (v18+) and npm.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional: copy `.env.example` to `.env` to configure server-side AI provider keys (`GEMINI_API_KEY`, etc.). Real `.env` files are ignored by Git.
3. Start development server:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   ```
5. Run production server:
   ```bash
   npm start
   ```
6. Run checks:
   ```bash
   npm run lint
   npx eslint firestore.rules
   ```

## Known Limitations

- High-polygon sculpts (>100k polygons) may experience performance constraints on mobile devices due to browser memory limits.
- WebGL context loss recovery depends on browser capabilities on low-end mobile hardware.
- Firebase Storage is not used yet (`storage.rules` defaults to deny all).

## Contributing

Contributions, bug reports, and feature suggestions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines, and please report security issues using [SECURITY.md](SECURITY.md).

## License

This project is licensed under the [MIT License](LICENSE).

## Screenshots

<p align="center">
  <img src="public/screenshot-mobile.png" width="45%" alt="Mobile Screenshot" />
  <img src="public/screenshot-wide.png" width="45%" alt="Desktop Screenshot" />
</p>
