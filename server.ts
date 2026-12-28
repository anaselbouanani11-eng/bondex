import 'dotenv/config';
import http from 'http';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import {
  AIHttpError,
  getProviderReadiness,
  runUnifiedAI,
  testEngineConnection,
  type EngineRequestConfig,
} from './server/aiRouter.ts';
import {
  handleMeshBridgeMcpJsonRpc,
  inspectMcpServer,
  type McpServerRef,
} from './server/mcpBridge.ts';
import {
  broadcastBridgeEvent,
  normalizeBridgeSessionId,
  registerSseClient,
  sanitizeBlueprintPayload,
  updateLiveSceneSnapshot,
} from './server/liveBridge.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ALLOWED_SHAPES = new Set([
  'box',
  'roundedBox',
  'cylinder',
  'sphere',
  'cone',
  'torus',
  'capsule',
  'wedge',
  'icosahedron',
  'slab',
]);

const ALLOWED_PRESETS = new Set([
  'none',
  'wood',
  'iron',
  'brass',
  'leather',
  'stone',
  'gold',
]);

const ALLOWED_CATEGORIES = new Set([
  'props',
  'characters',
  'architecture',
  'vehicles',
  'nature',
  'other',
]);

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const num = typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeHex(val: unknown, fallback = '#9aa3b2'): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim().toLowerCase();
  }
  return fallback;
}

function sanitizePart(raw: unknown, idx: number) {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const shape = typeof p.shape === 'string' && ALLOWED_SHAPES.has(p.shape) ? p.shape : 'roundedBox';
  const preset = typeof p.preset === 'string' && ALLOWED_PRESETS.has(p.preset) ? p.preset : 'none';
  const pos = Array.isArray(p.position) ? p.position : [0, 0.5, 0];
  const rot = Array.isArray(p.rotation) ? p.rotation : [0, 0, 0];
  const scl = Array.isArray(p.scale) ? p.scale : [1, 1, 1];
  const emissiveIntensity = clamp(p.emissiveIntensity, 0, 1.2, 0);

  return {
    name: (typeof p.name === 'string' ? p.name.trim() : `Part ${idx + 1}`).slice(0, 48) || `Part ${idx + 1}`,
    shape,
    position: [
      Number(clamp(pos[0], -10, 10, 0).toFixed(3)),
      Number(clamp(pos[1], 0, 14, 0.5).toFixed(3)),
      Number(clamp(pos[2], -10, 10, 0).toFixed(3)),
    ],
    rotation: [
      Number(clamp(rot[0], -360, 360, 0).toFixed(1)),
      Number(clamp(rot[1], -360, 360, 0).toFixed(1)),
      Number(clamp(rot[2], -360, 360, 0).toFixed(1)),
    ],
    scale: [
      Number(clamp(scl[0], 0.06, 8, 1).toFixed(3)),
      Number(clamp(scl[1], 0.06, 8, 1).toFixed(3)),
      Number(clamp(scl[2], 0.06, 8, 1).toFixed(3)),
    ],
    color: sanitizeHex(p.color, '#9aa3b2'),
    roughness: Number(clamp(p.roughness, 0.15, 1, 0.58).toFixed(2)),
    metalness: Number(clamp(p.metalness, 0, 1, 0.1).toFixed(2)),
    preset,
    flatShading: Boolean(p.flatShading),
    emissive: emissiveIntensity > 0 ? sanitizeHex(p.emissive, '#000000') : '#000000',
    emissiveIntensity: Number(emissiveIntensity.toFixed(2)),
    clearcoat: Number(clamp(p.clearcoat, 0, 1, 0).toFixed(2)),
  };
}

function parseEngineAndMcp(body: unknown): {
  engine?: EngineRequestConfig;
  mcpServers: McpServerRef[];
} {
  const rec = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const engine = rec.engine && typeof rec.engine === 'object' ? (rec.engine as EngineRequestConfig) : undefined;
  const rawMcp = Array.isArray(rec.mcpServers) ? rec.mcpServers : [];
  const mcpServers: McpServerRef[] = rawMcp
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
    .map((m) => ({
      id: typeof m.id === 'string' ? m.id.slice(0, 60) : 'mcp',
      name: typeof m.name === 'string' ? m.name.slice(0, 60) : 'MCP Server',
      url: typeof m.url === 'string' ? m.url.trim().slice(0, 300) : '',
    }))
    .filter((m) => Boolean(m.url))
    .slice(0, 4);
  return { engine, mcpServers };
}

function sendAIError(res: Response, err: unknown) {
  if (err instanceof AIHttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  const msg = err instanceof Error ? err.message : String(err);
  res.status(502).json({ error: `AI request failed: ${msg.slice(0, 180)}` });
}

const BUILD_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Short 2-4 word title for the 3D creation.' },
    description: { type: 'string', description: 'One short sentence describing what was built.' },
    category: {
      type: 'string',
      enum: ['props', 'characters', 'architecture', 'vehicles', 'nature', 'other'],
    },
    accentColor: { type: 'string', description: 'Primary hex color e.g. #e87a2a' },
    tags: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 6 short lowercase single-word tags.',
    },
    tips: {
      type: 'array',
      items: { type: 'string' },
      description: '2 short creative next-step ideas the user can try in the studio.',
    },
    parts: {
      type: 'array',
      description: 'Between 4 and 24 well-proportioned 3D primitive parts resting cleanly on y >= 0.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          shape: {
            type: 'string',
            enum: ['box', 'roundedBox', 'cylinder', 'sphere', 'cone', 'torus', 'capsule', 'wedge', 'icosahedron', 'slab'],
          },
          position: { type: 'array', items: { type: 'number' }, description: '[x, y, z] in meters; floor is y=0' },
          rotation: { type: 'array', items: { type: 'number' }, description: '[rx, ry, rz] in degrees' },
          scale: { type: 'array', items: { type: 'number' }, description: '[sx, sy, sz] dimensions in meters' },
          color: { type: 'string', description: '#rrggbb hex color' },
          roughness: { type: 'number', description: '0.15 to 1.0' },
          metalness: { type: 'number', description: '0.0 to 1.0' },
          preset: { type: 'string', enum: ['none', 'wood', 'iron', 'brass', 'leather', 'stone', 'gold'] },
          flatShading: { type: 'boolean' },
          emissive: { type: 'string', description: '#rrggbb optional glow color' },
          emissiveIntensity: { type: 'number', description: '0 to 1.0' },
          clearcoat: { type: 'number', description: '0 to 1.0' },
        },
        required: ['name', 'shape', 'position', 'rotation', 'scale', 'color', 'roughness', 'metalness', 'preset', 'flatShading'],
      },
    },
  },
  required: ['title', 'description', 'category', 'accentColor', 'tags', 'tips', 'parts'],
};

const BUILD_SYSTEM_PROMPT = `You are MeshBridge's expert 3D technical artist and procedural architect.
Design well-proportioned, cohesive, visually readable 3D assets built from primitive shapes so users can edit, sculpt, paint, and animate them in real time.

Coordinate & Unit Conventions:
- Right-handed Y-up coordinate system. Floor plane is y = 0.
- Each primitive has base size ~1×1×1 centered at its local origin before scale (so a box of scale [2, 1, 1] has bottom at y = position.y - 0.5).
- Carefully stack parts with accurate contact math so nothing floats or clips awkwardly.
- Keep the hero object centered near x = 0, z = 0, resting cleanly on y = 0, typically fitting within ~1.5 to 4.5 meters tall/wide.
- Use rich, harmonious, realistic PBR color palettes (never neon washout or blinding pure white emissive glare). Keep emissiveIntensity <= 0.7 and only on lanterns, screens, crystals, flames, or eyes.
- Prefer 'roundedBox' for crafted wooden/metal/ceramic blocks, 'cylinder' for trunks/wheels/pillars, 'cone' for roofs/spikes, 'torus' for rings/tires/frames, 'capsule' for limbs/handles, 'icosahedron' (with flatShading: true) for rocks/foliage/crystals, 'wedge' for slopes/fins, 'slab' for floors/steps.
- Build between 6 and 22 carefully layered parts (silhouette, base, accents, trim, small storytelling details).
- Always give parts clear descriptive names (e.g. "Oak Roof Left", "Iron Wheel Rim", "Lantern Core").`;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const apiRateLimitMap = new Map<string, RateLimitBucket>();

// Prune expired rate-limit records every 5 minutes to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of apiRateLimitMap.entries()) {
    if (bucket.resetAt <= now) {
      apiRateLimitMap.delete(key);
    }
  }
}, 300000);

function rateLimitApi(maxRequests: number, windowMs = 60000) {
  return (req: Request, res: Response, next: () => void) => {
    const rawIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown-ip';
    const clientKey = `${rawIp}:${req.baseUrl || req.path}`;
    const now = Date.now();

    let bucket = apiRateLimitMap.get(clientKey);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 1, resetAt: now + windowMs };
      apiRateLimitMap.set(clientKey, bucket);
      return next();
    }

    bucket.count += 1;
    if (bucket.count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', retryAfterSec.toString());
      res.status(429).json({
        error: 'Too many requests. Please wait a few seconds before trying again.',
      });
      return;
    }

    return next();
  };
}

function verifyApiOrigin(req: Request, res: Response, next: () => void) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const origin = req.headers.origin;
  if (!origin) {
    // Non-browser or same-origin requests without an Origin header are permitted
    return next();
  }

  try {
    const parsedOrigin = new URL(origin);
    const originHost = parsedOrigin.host.toLowerCase();
    const reqHost = (req.headers.host || '').toLowerCase();

    // 1. Same host
    if (originHost === reqHost) {
      return next();
    }

    // 2. Local development
    if (
      parsedOrigin.hostname === 'localhost' ||
      parsedOrigin.hostname === '127.0.0.1' ||
      parsedOrigin.hostname === '0.0.0.0'
    ) {
      return next();
    }

    // 3. AI Studio / Google Cloud preview environments
    if (
      originHost.endsWith('.run.app') ||
      originHost.endsWith('.google.com') ||
      originHost.endsWith('.googleusercontent.com')
    ) {
      return next();
    }

    // Untrusted foreign origin
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  } catch {
    res.status(403).json({ error: 'Invalid origin header.' });
    return;
  }
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');

  // Security Headers Middleware (MIME sniffing prevention, Referrer Policy, Permissions Policy, XSS block)
  app.use((_req: Request, res: Response, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  // CSRF / Origin Guard on mutating API requests
  app.use('/api', verifyApiOrigin);

  // Rate Limiting on API endpoints (protects against AI quota exhaustion / spam)
  app.use('/api', rateLimitApi(90, 60000));

  app.use(express.json({ limit: '128kb' }));

  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const pkg = process.env.ANDROID_PACKAGE_NAME?.trim() || 'com.meshbridge.studio';
    const fp = process.env.ANDROID_SHA256_CERT?.trim() || '';
    const fingerprints = fp
      ? fp.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    res.type('application/json').json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: pkg,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
  });

  app.get('/api/download/offline-package', async (_req: Request, res: Response) => {
    try {
      const zip = new JSZip();

      zip.file(
        'INSTALL_ANDROID.txt',
        `MeshBridge 3D Studio - Android Offline Installation Guide
======================================================
Thank you for downloading MeshBridge!

How to install and run on Android:
1. Extract this ZIP archive using any Android file manager (e.g., Solid Explorer, Files by Google).
2. Open the extracted folder and tap on 'index.html' (or open Chrome/Samsung Internet and browse to the extracted index.html file).
3. In Chrome/Samsung Internet menu (⋮), tap 'Add to Home Screen' or 'Install App'.
4. MeshBridge will be installed as a standalone offline 3D modeling app on your Android home screen!

Features:
- Blender-grade polygon modeling (Extrude, Inset, Loop Cut, Bevel, Boolean CSG)
- 100% offline support with cached WebGL shaders and local project saves
- AI Procedural Generation & MCP Bridge support
`
      );

      zip.file(
        'manifest.webmanifest',
        JSON.stringify(
          {
            name: 'MeshBridge 3D Studio',
            short_name: 'MeshBridge',
            start_url: './index.html',
            display: 'standalone',
            background_color: '#12151b',
            theme_color: '#e87a2a',
            icons: [
              {
                src: 'pwa-192x192.png',
                sizes: '192x192',
                type: 'image/png',
              },
              {
                src: 'pwa-512x512.png',
                sizes: '512x512',
                type: 'image/png',
              },
            ],
          },
          null,
          2
        )
      );

      const distDir = path.resolve(__dirname, 'dist');
      if (fs.existsSync(distDir)) {
        const addFolderToZip = (dir: string, zipFolder: JSZip) => {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
              const subFolder = zipFolder.folder(entry.name);
              if (subFolder) {
                addFolderToZip(fullPath, subFolder);
              }
            } else if (entry.isFile()) {
              const fileContent = fs.readFileSync(fullPath);
              zipFolder.file(entry.name, fileContent);
            }
          }
        };
        addFolderToZip(distDir, zip);
      } else {
        const rawAppUrl = process.env.APP_URL?.trim() || '';
        const safeAppUrl = /^https?:\/\/[a-zA-Z0-9._:/-]+$/.test(rawAppUrl) ? rawAppUrl : '';
        const linkHtml = safeAppUrl
          ? `<p><a href="${safeAppUrl}" style="color:#e87a2a;">Open Live MeshBridge Studio</a></p>`
          : `<p>Host the built <code>dist/</code> folder or run <code>npm start</code> to launch MeshBridge Studio.</p>`;
        zip.file(
          'index.html',
          `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>MeshBridge 3D Studio</title>
</head>
<body style="background:#12151b; color:#fff; font-family:sans-serif; text-align:center; padding-top:100px;">
  <h2>MeshBridge 3D Studio</h2>
  <p>Run <code>npm run build</code> before downloading this archive to include full static offline assets.</p>
  ${linkHtml}
</body>
</html>`
        );
      }

      const content = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="MeshBridge-Android-Offline-Installer.zip"');
      res.send(content);
    } catch {
      res.status(500).json({ error: 'Failed to generate offline app package.' });
    }
  });

  app.get('/api/ai/providers', (_req: Request, res: Response) => {
    res.json({
      providers: getProviderReadiness(),
      builtInMcpEndpoint: '/api/mcp/meshbridge',
    });
  });

  app.post('/api/ai/test', async (req: Request, res: Response) => {
    try {
      const { engine } = parseEngineAndMcp(req.body);
      const result = await testEngineConnection(engine);
      res.status(result.ok ? 200 : 400).json(result);
    } catch (error) {
      sendAIError(res, error);
    }
  });

  app.post('/api/mcp/inspect', async (req: Request, res: Response) => {
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!url) {
      res.status(400).json({ error: 'Please enter an MCP server URL.' });
      return;
    }
    try {
      const result = await inspectMcpServer(url);
      res.json(result);
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Failed to inspect MCP server.',
      });
    }
  });

  app.get('/api/mcp/stream', (req: Request, res: Response) => {
    const sessionId = normalizeBridgeSessionId(req.query.session);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const unregister = registerSseClient(sessionId, res);
    res.write(`data: ${JSON.stringify({ type: 'ready', sessionId })}\n\n`);
    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        // Closed connection handled on close.
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unregister();
    });
  });

  app.post('/api/mcp/scene-state', (req: Request, res: Response) => {
    const sessionId = normalizeBridgeSessionId(req.body?.sessionId);
    const objectNames = Array.isArray(req.body?.objectNames)
      ? req.body.objectNames.filter((n: unknown): n is string => typeof n === 'string').slice(0, 40)
      : [];
    updateLiveSceneSnapshot({
      sessionId,
      objectCount: Number(req.body?.objectCount) || objectNames.length,
      triangleCount: Number(req.body?.triangleCount) || 0,
      selectedObjectName:
        typeof req.body?.selectedObjectName === 'string' ? req.body.selectedObjectName.slice(0, 60) : null,
      objectNames,
      lightingPreset: typeof req.body?.lightingPreset === 'string' ? req.body.lightingPreset.slice(0, 40) : 'soft-warm',
      updatedAt: Date.now(),
    });
    res.json({ ok: true });
  });

  app.post('/api/antigravity/build', (req: Request, res: Response) => {
    const sessionId = normalizeBridgeSessionId(req.query.session || req.body?.sessionId);
    const blueprint = sanitizeBlueprintPayload(
      (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>,
      'Antigravity Creation'
    );
    if (!blueprint) {
      res.status(400).json({ error: 'Provide a valid 3D parts[] array to spawn in MeshBridge.' });
      return;
    }
    const replaceScene = Boolean(req.body?.replaceScene);
    const delivered = broadcastBridgeEvent(sessionId, {
      type: 'blueprint',
      payload: { blueprint, replaceScene },
      source: 'antigravity-rest',
      timestamp: Date.now(),
    });
    res.json({
      ok: true,
      blueprint,
      deliveredToViewports: delivered,
    });
  });

  app.post('/api/mcp/meshbridge', (req: Request, res: Response) => {
    const sessionId = normalizeBridgeSessionId(req.query.session);
    const { status, payload } = handleMeshBridgeMcpJsonRpc(req.body, sessionId);
    if (!payload) {
      res.status(status).end();
      return;
    }
    res.status(status).json(payload);
  });

  app.post('/api/ai/build', async (req: Request, res: Response) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const sceneContext = typeof req.body?.sceneContext === 'string' ? req.body.sceneContext.trim().slice(0, 600) : '';
    const style = typeof req.body?.style === 'string' ? req.body.style.trim().slice(0, 40) : 'stylized';

    if (prompt.length < 2 || prompt.length > 500) {
      res.status(400).json({ error: 'Please describe what you want to build (2 to 500 characters).' });
      return;
    }

    const { engine, mcpServers } = parseEngineAndMcp(req.body);

    try {
      const userText = [
        `Build request: ${prompt}`,
        `Art style: ${style}`,
        sceneContext ? `Current scene context: ${sceneContext}` : '',
        'Return the complete structured 3D blueprint JSON.',
      ]
        .filter(Boolean)
        .join('\n');

      const result = await runUnifiedAI({
        engine,
        mcpServers,
        systemInstruction: BUILD_SYSTEM_PROMPT,
        userPrompt: userText,
        jsonSchema: BUILD_SCHEMA,
        responseMode: 'json',
      });

      const parsed = result.json || {};
      const rawParts = Array.isArray(parsed.parts) ? parsed.parts : [];
      const parts = rawParts
        .slice(0, 28)
        .map((part, idx) => sanitizePart(part, idx))
        .filter((p): p is NonNullable<ReturnType<typeof sanitizePart>> => p !== null);

      if (parts.length === 0) {
        res.status(502).json({ error: 'AI could not generate valid 3D parts for that prompt.' });
        return;
      }

      const category =
        typeof parsed.category === 'string' && ALLOWED_CATEGORIES.has(parsed.category)
          ? parsed.category
          : 'props';
      const tags = Array.isArray(parsed.tags)
        ? parsed.tags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9\-]/g, '').slice(0, 20))
            .filter(Boolean)
            .slice(0, 6)
        : [];
      const tips = Array.isArray(parsed.tips)
        ? parsed.tips
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim().slice(0, 140))
            .filter(Boolean)
            .slice(0, 3)
        : [];

      res.json({
        blueprint: {
          title: (typeof parsed.title === 'string' ? parsed.title.trim() : prompt).slice(0, 60) || 'AI Creation',
          description: (typeof parsed.description === 'string' ? parsed.description.trim() : '').slice(0, 240),
          category,
          accentColor: sanitizeHex(parsed.accentColor, parts[0].color),
          tags,
          tips,
          parts,
          source: 'ai',
        },
        aiMeta: {
          provider: result.provider,
          model: result.model,
          toolsUsed: result.toolsUsed,
        },
      });
    } catch (error) {
      sendAIError(res, error);
    }
  });

  app.post('/api/ai/material', async (req: Request, res: Response) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const objectNames = Array.isArray(req.body?.objectNames)
      ? req.body.objectNames.filter((n: unknown): n is string => typeof n === 'string').slice(0, 20)
      : [];
    if (prompt.length < 2 || prompt.length > 400) {
      res.status(400).json({ error: 'Describe the material look you want (2 to 400 characters).' });
      return;
    }

    const { engine, mcpServers } = parseEngineAndMcp(req.body);

    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        primary: {
          type: 'object',
          properties: {
            color: { type: 'string' },
            roughness: { type: 'number' },
            metalness: { type: 'number' },
            preset: { type: 'string', enum: ['none', 'wood', 'iron', 'brass', 'leather', 'stone', 'gold'] },
            clearcoat: { type: 'number' },
            emissive: { type: 'string' },
            emissiveIntensity: { type: 'number' },
            flatShading: { type: 'boolean' },
          },
          required: ['color', 'roughness', 'metalness', 'preset', 'clearcoat', 'emissive', 'emissiveIntensity', 'flatShading'],
        },
        secondary: {
          type: 'object',
          properties: {
            color: { type: 'string' },
            roughness: { type: 'number' },
            metalness: { type: 'number' },
            preset: { type: 'string', enum: ['none', 'wood', 'iron', 'brass', 'leather', 'stone', 'gold'] },
            clearcoat: { type: 'number' },
            emissive: { type: 'string' },
            emissiveIntensity: { type: 'number' },
            flatShading: { type: 'boolean' },
          },
          required: ['color', 'roughness', 'metalness', 'preset', 'clearcoat', 'emissive', 'emissiveIntensity', 'flatShading'],
        },
        accent: {
          type: 'object',
          properties: {
            color: { type: 'string' },
            roughness: { type: 'number' },
            metalness: { type: 'number' },
            preset: { type: 'string', enum: ['none', 'wood', 'iron', 'brass', 'leather', 'stone', 'gold'] },
            clearcoat: { type: 'number' },
            emissive: { type: 'string' },
            emissiveIntensity: { type: 'number' },
            flatShading: { type: 'boolean' },
          },
          required: ['color', 'roughness', 'metalness', 'preset', 'clearcoat', 'emissive', 'emissiveIntensity', 'flatShading'],
        },
      },
      required: ['name', 'description', 'primary', 'secondary', 'accent'],
    };

    const sanitizeMat = (m: unknown, fallbackColor: string) => {
      const obj = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
      const preset = typeof obj.preset === 'string' && ALLOWED_PRESETS.has(obj.preset) ? obj.preset : 'none';
      const emissiveIntensity = Number(clamp(obj.emissiveIntensity, 0, 0.9, 0).toFixed(2));
      return {
        color: sanitizeHex(obj.color, fallbackColor),
        roughness: Number(clamp(obj.roughness, 0.12, 1, 0.55).toFixed(2)),
        metalness: Number(clamp(obj.metalness, 0, 1, 0.12).toFixed(2)),
        preset,
        clearcoat: Number(clamp(obj.clearcoat, 0, 1, 0).toFixed(2)),
        emissive: emissiveIntensity > 0 ? sanitizeHex(obj.emissive, '#000000') : '#000000',
        emissiveIntensity,
        flatShading: Boolean(obj.flatShading),
      };
    };

    try {
      const result = await runUnifiedAI({
        engine,
        mcpServers,
        systemInstruction:
          'You are a PBR Look-Dev Material Artist. Given a theme or texture description, design a cohesive 3-swatch physically based material set (primary, secondary, accent) with calibrated roughness/metalness and zero glare (emissiveIntensity <= 0.7).',
        userPrompt: `Material mood: ${prompt}${objectNames.length ? `\nScene objects: ${objectNames.join(', ')}` : ''}`,
        jsonSchema: schema,
        responseMode: 'json',
      });
      const parsed = result.json || {};
      res.json({
        palette: {
          name: (typeof parsed.name === 'string' ? parsed.name.trim() : prompt).slice(0, 50),
          description: (typeof parsed.description === 'string' ? parsed.description.trim() : '').slice(0, 180),
          primary: sanitizeMat(parsed.primary, '#7b8798'),
          secondary: sanitizeMat(parsed.secondary, '#4f5968'),
          accent: sanitizeMat(parsed.accent, '#e87a2a'),
        },
        aiMeta: {
          provider: result.provider,
          model: result.model,
          toolsUsed: result.toolsUsed,
        },
      });
    } catch (error) {
      sendAIError(res, error);
    }
  });

  app.post('/api/ai/lighting', async (req: Request, res: Response) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (prompt.length < 2 || prompt.length > 400) {
      res.status(400).json({ error: 'Describe the lighting mood you want (2 to 400 characters).' });
      return;
    }

    const { engine, mcpServers } = parseEngineAndMcp(req.body);

    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        environment: { type: 'string', enum: ['studio', 'vault', 'dusk', 'cyclorama'] },
        backgroundHex: { type: 'string' },
        exposure: { type: 'number' },
        envMapIntensity: { type: 'number' },
        bloomEnabled: { type: 'boolean' },
        bloomStrength: { type: 'number' },
        keyColor: { type: 'string' },
        keyIntensity: { type: 'number' },
        fillColor: { type: 'string' },
        fillIntensity: { type: 'number' },
        rimColor: { type: 'string' },
        rimIntensity: { type: 'number' },
      },
      required: [
        'name', 'description', 'environment', 'backgroundHex', 'exposure', 'envMapIntensity',
        'bloomEnabled', 'bloomStrength', 'keyColor', 'keyIntensity', 'fillColor', 'fillIntensity',
        'rimColor', 'rimIntensity',
      ],
    };

    try {
      const result = await runUnifiedAI({
        engine,
        mcpServers,
        systemInstruction:
          'You are a 3D Lighting Director. Create a balanced, zero-glare 3-point lighting rig (key, fill, rim) with natural colors and clean contrast. Keep keyIntensity between 0.6 and 2.4, fillIntensity between 0.2 and 1.2, rimIntensity between 0.3 and 1.8, exposure between 0.7 and 1.25, and bloomStrength <= 0.28.',
        userPrompt: `Lighting mood: ${prompt}`,
        jsonSchema: schema,
        responseMode: 'json',
      });
      const parsed = result.json || {};
      const validEnvs = new Set(['studio', 'vault', 'dusk', 'cyclorama']);
      const environment =
        typeof parsed.environment === 'string' && validEnvs.has(parsed.environment)
          ? parsed.environment
          : 'studio';
      res.json({
        rig: {
          name: (typeof parsed.name === 'string' ? parsed.name.trim() : prompt).slice(0, 50),
          description: (typeof parsed.description === 'string' ? parsed.description.trim() : '').slice(0, 180),
          environment,
          backgroundHex: sanitizeHex(parsed.backgroundHex, '#1f2329'),
          exposure: Number(clamp(parsed.exposure, 0.7, 1.3, 0.96).toFixed(2)),
          envMapIntensity: Number(clamp(parsed.envMapIntensity, 0.15, 1.1, 0.65).toFixed(2)),
          bloomEnabled: Boolean(parsed.bloomEnabled),
          bloomStrength: Number(clamp(parsed.bloomStrength, 0, 0.3, 0.12).toFixed(2)),
          lights: {
            keyColor: sanitizeHex(parsed.keyColor, '#fff1dc'),
            keyIntensity: Number(clamp(parsed.keyIntensity, 0.4, 2.6, 1.45).toFixed(2)),
            fillColor: sanitizeHex(parsed.fillColor, '#b9d2f2'),
            fillIntensity: Number(clamp(parsed.fillIntensity, 0.15, 1.4, 0.65).toFixed(2)),
            rimColor: sanitizeHex(parsed.rimColor, '#ffd2a6'),
            rimIntensity: Number(clamp(parsed.rimIntensity, 0.2, 2.0, 0.85).toFixed(2)),
          },
        },
        aiMeta: {
          provider: result.provider,
          model: result.model,
          toolsUsed: result.toolsUsed,
        },
      });
    } catch (error) {
      sendAIError(res, error);
    }
  });

  app.post('/api/ai/modifiers', async (req: Request, res: Response) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const objectName = typeof req.body?.objectName === 'string' ? req.body.objectName.trim().slice(0, 60) : 'selected mesh';
    if (prompt.length < 2 || prompt.length > 400) {
      res.status(400).json({ error: 'Describe how to shape the object (2 to 400 characters).' });
      return;
    }

    const { engine, mcpServers } = parseEngineAndMcp(req.body);
    const allowedMods = new Set(['bevel', 'solidify', 'mirror', 'array', 'subdivide', 'taper', 'twist', 'bend', 'smooth']);
    const schema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        modifiers: {
          type: 'array',
          description: '1 to 4 non-destructive modifiers applied in order.',
          items: {
            type: 'object',
            properties: {
              type: {
                type: 'string',
                enum: ['bevel', 'solidify', 'mirror', 'array', 'subdivide', 'taper', 'twist', 'bend', 'smooth'],
              },
              amount: {
                type: 'number',
                description:
                  'Strength/thickness/angle (e.g. 0.08..0.6 for bevel/solidify/taper/smooth, 0.4..2.0 for twist/bend, 0.5..2.0 for array spacing).',
              },
              count: { type: 'integer', description: '2 to 6 for array modifier.' },
              axis: { type: 'string', enum: ['x', 'y', 'z'] },
            },
            required: ['type', 'amount'],
          },
        },
      },
      required: ['name', 'description', 'modifiers'],
    };

    try {
      const result = await runUnifiedAI({
        engine,
        mcpServers,
        systemInstruction:
          'You are a Blender Modifier Stack Specialist. Convert the user request into 1 to 4 ordered non-destructive modifiers: bevel, solidify, mirror, array, subdivide, taper, twist, bend, or smooth.',
        userPrompt: `Target object: ${objectName}\nGoal: ${prompt}`,
        jsonSchema: schema,
        responseMode: 'json',
      });
      const parsed = result.json || {};
      const rawMods = Array.isArray(parsed.modifiers) ? parsed.modifiers : [];
      const modifiers = rawMods
        .slice(0, 4)
        .filter((m: unknown): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .filter((m) => typeof m.type === 'string' && allowedMods.has(m.type))
        .map((m) => ({
          type: m.type as string,
          amount: Number(clamp(m.amount, 0.05, 2.5, 0.35).toFixed(2)),
          count: m.type === 'array' ? Math.round(clamp(m.count, 2, 6, 3)) : undefined,
          axis: m.axis === 'x' || m.axis === 'y' || m.axis === 'z' ? m.axis : 'x',
        }));

      if (modifiers.length === 0) {
        res.status(502).json({ error: 'AI could not design a modifier stack for that prompt.' });
        return;
      }

      res.json({
        stack: {
          name: (typeof parsed.name === 'string' ? parsed.name.trim() : prompt).slice(0, 50),
          description: (typeof parsed.description === 'string' ? parsed.description.trim() : '').slice(0, 180),
          modifiers,
        },
        aiMeta: {
          provider: result.provider,
          model: result.model,
          toolsUsed: result.toolsUsed,
        },
      });
    } catch (error) {
      sendAIError(res, error);
    }
  });

  app.post('/api/ai/metadata', async (req: Request, res: Response) => {
    const partNames = Array.isArray(req.body?.partNames)
      ? req.body.partNames.filter((n: unknown): n is string => typeof n === 'string').slice(0, 24)
      : [];
    const currentTitle = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 80) : '';
    const { engine, mcpServers } = parseEngineAndMcp(req.body);

    const schema = {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        category: { type: 'string', enum: ['props', 'characters', 'architecture', 'vehicles', 'nature', 'other'] },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['title', 'description', 'category', 'tags'],
    };

    try {
      const result = await runUnifiedAI({
        engine,
        mcpServers,
        systemInstruction:
          'Write a crisp, appealing community listing (short 2–4 word title, 1-sentence description inviting remixing, category, and 3–5 lowercase single-word tags) for a 3D asset.',
        userPrompt: `Current title: ${currentTitle || 'Untitled'}\nParts: ${partNames.join(', ') || 'Beveled Cube'}`,
        jsonSchema: schema,
        responseMode: 'json',
      });
      const parsed = result.json || {};
      const category =
        typeof parsed.category === 'string' && ALLOWED_CATEGORIES.has(parsed.category)
          ? parsed.category
          : 'props';
      const tags = Array.isArray(parsed.tags)
        ? parsed.tags
            .filter((t: unknown): t is string => typeof t === 'string')
            .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9\-]/g, '').slice(0, 20))
            .filter(Boolean)
            .slice(0, 6)
        : [];
      res.json({
        meta: {
          title: (typeof parsed.title === 'string' ? parsed.title.trim() : currentTitle || '3D Creation').slice(0, 72),
          description: (typeof parsed.description === 'string' ? parsed.description.trim() : '').slice(0, 360),
          category,
          tags,
        },
      });
    } catch (error) {
      sendAIError(res, error);
    }
  });

  app.post('/api/ai/assistant', async (req: Request, res: Response) => {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const sceneContext = typeof req.body?.sceneContext === 'string' ? req.body.sceneContext.trim().slice(0, 600) : '';
    const persona = typeof req.body?.persona === 'string' ? req.body.persona.trim() : 'architect';
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];

    if (message.length < 1 || message.length > 800) {
      res.status(400).json({ error: 'Please enter a message (1 to 800 characters).' });
      return;
    }

    const { engine, mcpServers } = parseEngineAndMcp(req.body);

    const personaPrompts: Record<string, string> = {
      architect:
        'You are the MeshBridge Architect AI — expert in silhouette, proportions, modular hard-surface modeling, Arches, Plank Walls, Curves, and Modifier Stacks.',
      sculptor:
        'You are the MeshBridge Sculptor AI — expert in organic forms, 10 clay brushes, X/Y/Z symmetry, protective masking, stamp alphas, and remeshing.',
      lookdev:
        'You are the MeshBridge Look-Dev AI — expert in PBR materials (roughness, metalness, clearcoat, wood/iron/gold), zero-glare 3-point lighting, exposure, and color harmony.',
      animator:
        'You are the MeshBridge Animator & Export AI — expert in Timeline keyframes, posing, loop timing, Roblox 20k triangle budgets, GLB/OBJ exports, and Blender Python scripts.',
      custom:
        'You are a custom MeshBridge 3D Studio AI specialist helping the user model, texture, light, sculpt, and animate in real time.',
    };

    try {
      const historyLines = rawHistory
        .slice(-6)
        .filter(
          (item: unknown): item is { role: 'user' | 'assistant'; text: string } => {
            if (!item || typeof item !== 'object') return false;
            const rec = item as Record<string, unknown>;
            return (rec.role === 'user' || rec.role === 'assistant') && typeof rec.text === 'string';
          }
        )
        .map((h: { role: 'user' | 'assistant'; text: string }) => `${h.role === 'user' ? 'User' : 'AI'}: ${h.text.slice(0, 500)}`)
        .join('\n');

      const prompt = [
        sceneContext ? `Active viewport context: ${sceneContext}` : '',
        historyLines ? `Recent conversation:\n${historyLines}` : '',
        `User: ${message}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const result = await runUnifiedAI({
        engine,
        mcpServers,
        systemInstruction: `${personaPrompts[persona] || personaPrompts.architect} Keep replies practical, creative, and concise (2–5 crisp bullet points max, no long essays).`,
        userPrompt: prompt,
        responseMode: 'text',
      });

      res.json({
        reply: result.text,
        aiMeta: {
          provider: result.provider,
          model: result.model,
          toolsUsed: result.toolsUsed,
        },
      });
    } catch (error) {
      sendAIError(res, error);
    }
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MeshBridge server running on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start MeshBridge server:', err);
  process.exit(1);
});
