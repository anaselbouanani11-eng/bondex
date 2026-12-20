import {
  broadcastBridgeEvent,
  getLiveSceneSnapshot,
  normalizeBridgeSessionId,
  sanitizeBlueprintPayload,
  sanitizeLightingRigPayload,
  sanitizeMaterialPalettePayload,
} from './liveBridge.ts';

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpServerRef {
  id: string;
  name: string;
  url: string;
}

export interface BoundMcpTool {
  safeName: string;
  serverId: string;
  serverName: string;
  serverUrl: string;
  originalName: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const MESHBRIDGE_MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'get_live_scene',
    description:
      'Inspects the active MeshBridge 3D viewport (current object names, count, triangle count, selected object, and lighting mood).',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'Optional MeshBridge session ID (defaults to active viewport).' },
      },
    },
  },
  {
    name: 'build_3d_model',
    description:
      'Builds and spawns a multi-part 3D model directly into the live MeshBridge viewport using Y-up meter coordinates (floor is y = 0).',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'Optional MeshBridge session ID.' },
        title: { type: 'string', description: 'Short 2-4 word title for the 3D creation.' },
        description: { type: 'string', description: 'Short description of what was built.' },
        category: {
          type: 'string',
          enum: ['props', 'characters', 'architecture', 'vehicles', 'nature', 'other'],
        },
        replaceScene: { type: 'boolean', description: 'If true, replaces existing objects; default false (adds to scene).' },
        parts: {
          type: 'array',
          description: 'Array of 3D primitive parts resting cleanly on y >= 0.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              shape: {
                type: 'string',
                enum: ['box', 'roundedBox', 'cylinder', 'sphere', 'cone', 'torus', 'capsule', 'wedge', 'icosahedron', 'slab'],
              },
              position: { type: 'array', items: { type: 'number' } },
              rotation: { type: 'array', items: { type: 'number' } },
              scale: { type: 'array', items: { type: 'number' } },
              color: { type: 'string' },
              roughness: { type: 'number' },
              metalness: { type: 'number' },
              preset: { type: 'string', enum: ['none', 'wood', 'iron', 'brass', 'leather', 'stone', 'gold'] },
              flatShading: { type: 'boolean' },
              emissive: { type: 'string' },
              emissiveIntensity: { type: 'number' },
              clearcoat: { type: 'number' },
            },
            required: ['name', 'shape', 'position', 'scale', 'color'],
          },
        },
      },
      required: ['title', 'parts'],
    },
  },
  {
    name: 'apply_lighting_rig',
    description:
      'Applies a zero-glare 3-point studio lighting rig and backdrop directly to the live MeshBridge viewport.',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string' },
        name: { type: 'string' },
        environment: { type: 'string', enum: ['studio', 'vault', 'dusk', 'cyclorama'] },
        backgroundHex: { type: 'string' },
        exposure: { type: 'number' },
        bloomEnabled: { type: 'boolean' },
        bloomStrength: { type: 'number' },
        keyColor: { type: 'string' },
        keyIntensity: { type: 'number' },
        fillColor: { type: 'string' },
        fillIntensity: { type: 'number' },
        rimColor: { type: 'string' },
        rimIntensity: { type: 'number' },
      },
      required: ['name'],
    },
  },
  {
    name: 'apply_material_palette',
    description:
      'Paints objects in the live MeshBridge viewport using a cohesive 3-swatch PBR palette (primary, secondary, accent).',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string' },
        scope: { type: 'string', enum: ['all', 'selected'] },
        name: { type: 'string' },
        primary: { type: 'object' },
        secondary: { type: 'object' },
        accent: { type: 'object' },
      },
      required: ['name', 'primary', 'secondary', 'accent'],
    },
  },
  {
    name: 'get_primitive_catalog',
    description:
      'Returns MeshBridge primitive shape definitions, Y-up contact math conventions, and valid PBR material presets.',
    inputSchema: {
      type: 'object',
      properties: {
        focus: {
          type: 'string',
          description: 'Optional focus topic such as shapes, materials, or stacking.',
        },
      },
    },
  },
  {
    name: 'calculate_stack_transform',
    description:
      'Computes exact flush Y-center coordinates when stacking one primitive directly on top of another without floating or clipping.',
    inputSchema: {
      type: 'object',
      properties: {
        parentCenterY: { type: 'number', description: 'Center Y position of the supporting base part.' },
        parentHeight: { type: 'number', description: 'Y scale (height) of the supporting base part.' },
        childHeight: { type: 'number', description: 'Y scale (height) of the part placed on top.' },
        overlap: { type: 'number', description: 'Optional tiny seam overlap (default 0).' },
      },
      required: ['parentCenterY', 'parentHeight', 'childHeight'],
    },
  },
  {
    name: 'suggest_pbr_preset',
    description:
      'Returns calibrated zero-glare PBR material settings (hex color, roughness, metalness, preset, clearcoat) for common surfaces.',
    inputSchema: {
      type: 'object',
      properties: {
        surface: {
          type: 'string',
          description: 'Material keyword e.g. oak, iron, brass, stone, gold, leather, ceramic, neon, crystal.',
        },
      },
      required: ['surface'],
    },
  },
  {
    name: 'validate_roblox_budget',
    description:
      'Checks estimated triangle budget for mobile viewports and Roblox 20,000-triangle mesh limits.',
    inputSchema: {
      type: 'object',
      properties: {
        partCount: { type: 'number', description: 'Number of parts in the creation.' },
        subdividedCount: { type: 'number', description: 'Optional count of subdivided/smoothed parts.' },
      },
      required: ['partCount'],
    },
  },
];

export function executeMeshBridgeMcpTool(
  toolName: string,
  rawArgs: Record<string, unknown> = {},
  defaultSessionId = 'default'
): Record<string, unknown> {
  const sid = normalizeBridgeSessionId(
    typeof rawArgs.sessionId === 'string' && rawArgs.sessionId.trim()
      ? rawArgs.sessionId
      : defaultSessionId
  );

  if (toolName === 'get_live_scene') {
    const snap = getLiveSceneSnapshot(sid);
    if (!snap) {
      return {
        sessionId: sid,
        connected: false,
        note: 'No live MeshBridge browser tab has synced state yet; you can still call build_3d_model.',
      };
    }
    return { ...snap, connected: true };
  }

  if (toolName === 'build_3d_model') {
    const blueprint = sanitizeBlueprintPayload(rawArgs, 'Antigravity Build');
    if (!blueprint) {
      return { ok: false, error: 'Please supply at least 1 valid 3D primitive part in parts[].' };
    }
    const replaceScene = Boolean(rawArgs.replaceScene);
    const delivered = broadcastBridgeEvent(sid, {
      type: 'blueprint',
      payload: { blueprint, replaceScene },
      source: 'antigravity-mcp',
      timestamp: Date.now(),
    });
    return {
      ok: true,
      title: blueprint.title,
      partCount: blueprint.parts.length,
      deliveredToViewports: delivered,
      note:
        delivered > 0
          ? `Spawned "${blueprint.title}" (${blueprint.parts.length} parts) live in MeshBridge!`
          : 'Blueprint validated; open MeshBridge in a browser tab to see live spawns.',
    };
  }

  if (toolName === 'apply_lighting_rig') {
    const rig = sanitizeLightingRigPayload(rawArgs, 'Antigravity Lighting');
    const delivered = broadcastBridgeEvent(sid, {
      type: 'lighting',
      payload: { rig },
      source: 'antigravity-mcp',
      timestamp: Date.now(),
    });
    return { ok: true, name: rig.name, deliveredToViewports: delivered };
  }

  if (toolName === 'apply_material_palette') {
    const palette = sanitizeMaterialPalettePayload(rawArgs, 'Antigravity Palette');
    const scope = rawArgs.scope === 'selected' ? 'selected' : 'all';
    const delivered = broadcastBridgeEvent(sid, {
      type: 'materials',
      payload: { palette, scope },
      source: 'antigravity-mcp',
      timestamp: Date.now(),
    });
    return { ok: true, name: palette.name, scope, deliveredToViewports: delivered };
  }

  if (toolName === 'get_primitive_catalog') {
    return {
      coordinateSystem: 'Right-handed Y-up, floor at y = 0, meters.',
      shapes: [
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
      ],
      presets: ['none', 'wood', 'iron', 'brass', 'leather', 'stone', 'gold'],
      categories: ['props', 'characters', 'architecture', 'vehicles', 'nature', 'other'],
      contactRule: 'For a base part resting on the floor, centerY = height / 2.',
    };
  }

  if (toolName === 'calculate_stack_transform') {
    const parentCenterY = Number(rawArgs.parentCenterY) || 0;
    const parentHeight = Math.max(0.01, Number(rawArgs.parentHeight) || 1);
    const childHeight = Math.max(0.01, Number(rawArgs.childHeight) || 1);
    const overlap = Math.max(-0.5, Math.min(0.5, Number(rawArgs.overlap) || 0));
    const parentTopY = parentCenterY + parentHeight / 2;
    const childCenterY = Number((parentTopY + childHeight / 2 - overlap).toFixed(3));
    return {
      parentTopY: Number(parentTopY.toFixed(3)),
      childCenterY,
      childTopY: Number((childCenterY + childHeight / 2).toFixed(3)),
    };
  }

  if (toolName === 'suggest_pbr_preset') {
    const q = String(rawArgs.surface || '').toLowerCase();
    const presets: Array<{ match: string[]; value: Record<string, unknown> }> = [
      {
        match: ['wood', 'oak', 'timber', 'plank'],
        value: { color: '#7d5638', roughness: 0.72, metalness: 0.04, preset: 'wood', clearcoat: 0.08, emissiveIntensity: 0 },
      },
      {
        match: ['iron', 'steel', 'metal', 'armor'],
        value: { color: '#5c6674', roughness: 0.38, metalness: 0.84, preset: 'iron', clearcoat: 0.12, emissiveIntensity: 0 },
      },
      {
        match: ['brass', 'bronze', 'copper'],
        value: { color: '#b88b4a', roughness: 0.32, metalness: 0.88, preset: 'brass', clearcoat: 0.18, emissiveIntensity: 0 },
      },
      {
        match: ['gold', 'crown', 'coin'],
        value: { color: '#d8ab43', roughness: 0.24, metalness: 0.92, preset: 'gold', clearcoat: 0.24, emissiveIntensity: 0 },
      },
      {
        match: ['stone', 'rock', 'brick', 'concrete'],
        value: { color: '#737a84', roughness: 0.86, metalness: 0.02, preset: 'stone', clearcoat: 0, flatShading: true, emissiveIntensity: 0 },
      },
      {
        match: ['leather', 'cloth', 'fabric'],
        value: { color: '#6b422d', roughness: 0.78, metalness: 0.02, preset: 'leather', clearcoat: 0.05, emissiveIntensity: 0 },
      },
      {
        match: ['neon', 'crystal', 'glow', 'lantern', 'lamp'],
        value: { color: '#4db8ff', roughness: 0.22, metalness: 0.12, preset: 'none', clearcoat: 0.65, emissive: '#3ea8ff', emissiveIntensity: 0.55 },
      },
    ];
    const hit = presets.find((p) => p.match.some((m) => q.includes(m)));
    return (
      hit?.value ?? {
        color: '#8f99a8',
        roughness: 0.56,
        metalness: 0.12,
        preset: 'none',
        clearcoat: 0.1,
        emissiveIntensity: 0,
      }
    );
  }

  if (toolName === 'validate_roblox_budget') {
    const partCount = Math.max(1, Math.round(Number(rawArgs.partCount) || 1));
    const subdividedCount = Math.max(0, Math.round(Number(rawArgs.subdividedCount) || 0));
    const estimatedTriangles = partCount * 48 + subdividedCount * 420;
    return {
      partCount,
      estimatedTriangles,
      robloxLimit: 20000,
      withinRobloxBudget: estimatedTriangles <= 20000,
      mobileFriendly: estimatedTriangles <= 8000,
      recommendation:
        estimatedTriangles <= 8000
          ? 'Optimal for 60fps mobile and Roblox import.'
          : 'Keep subdivide levels at 1–2 to stay smooth on mobile.',
    };
  }

  return { error: `Unknown MeshBridge MCP tool: ${toolName}` };
}

export function handleMeshBridgeMcpJsonRpc(
  body: unknown,
  sessionId = 'default'
): { status: number; payload: Record<string, unknown> | null } {
  if (!body || typeof body !== 'object') {
    return {
      status: 400,
      payload: { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid JSON-RPC request' } },
    };
  }

  const req = body as Record<string, unknown>;
  const id = req.id ?? null;
  const method = typeof req.method === 'string' ? req.method : '';
  const params = (req.params && typeof req.params === 'object' ? req.params : {}) as Record<string, unknown>;

  if (method === 'notifications/initialized') {
    return { status: 202, payload: null };
  }

  if (method === 'initialize') {
    return {
      status: 200,
      payload: {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'meshbridge-3d-mcp', version: '1.1.0' },
        },
      },
    };
  }

  if (method === 'tools/list') {
    return {
      status: 200,
      payload: {
        jsonrpc: '2.0',
        id,
        result: {
          tools: MESHBRIDGE_MCP_TOOLS,
        },
      },
    };
  }

  if (method === 'tools/call') {
    const toolName = typeof params.name === 'string' ? params.name : '';
    const args = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<string, unknown>;
    const toolExists = MESHBRIDGE_MCP_TOOLS.some((t) => t.name === toolName);
    if (!toolExists) {
      return {
        status: 200,
        payload: {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Unknown tool: ${toolName}` },
        },
      };
    }
    const result = executeMeshBridgeMcpTool(toolName, args, sessionId);
    return {
      status: 200,
      payload: {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        },
      },
    };
  }

  return {
    status: 200,
    payload: {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    },
  };
}

const BLOCKED_SYSTEM_PORTS = new Set([
  20, 21,    // FTP
  22,        // SSH
  23,        // Telnet
  25,        // SMTP
  53,        // DNS
  69,        // TFTP
  110, 143,  // POP3, IMAP
  135, 137, 138, 139, 445, // SMB / NetBIOS
  389, 636,  // LDAP
  1433,      // MS SQL
  1521,      // Oracle
  2375, 2376,// Docker daemon
  3306,      // MySQL
  3389,      // RDP
  5432,      // PostgreSQL
  5900, 5901,// VNC
  6379,      // Redis
  8500,      // Consul
  9200, 9300,// Elasticsearch
  11211,     // Memcached
  27017,     // MongoDB
]);

function isLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '[::1]' ||
    /^127\.\d+\.\d+\.\d+$/.test(h)
  );
}

function isBlockedInternalHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === '0.0.0.0' ||
    h === 'metadata.google.internal' ||
    h === 'metadata' ||
    h === 'instance-data' ||
    h.endsWith('.internal') ||
    h.endsWith('.local') ||
    h.endsWith('.localhost') ||
    h.startsWith('169.254.') ||
    h.startsWith('fe80:') ||
    h.startsWith('fc') ||
    h.startsWith('fd')
  ) {
    return true;
  }
  // 127.0.0.0/8 loopback range
  if (/^127\.\d+\.\d+\.\d+$/.test(h)) return true;
  // RFC 1918 Private networks
  if (/^10\.\d+\.\d+\.\d+$/.test(h)) return true;
  if (/^192\.168\.\d+\.\d+$/.test(h)) return true;
  const match172 = h.match(/^172\.(\d+)\.\d+\.\d+$/);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  // Carrier-Grade NAT (CGNAT) 100.64.0.0/10 (includes 100.100.100.200 cloud metadata)
  const match100 = h.match(/^100\.(\d+)\.\d+\.\d+$/);
  if (match100) {
    const second = Number(match100[1]);
    if (second >= 64 && second <= 127) return true;
  }
  return false;
}

export function validateSafeEndpointUrl(
  rawUrl: string,
  options: { allowLocalhost?: boolean } = {}
): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: false, error: 'URL cannot be empty.' };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Please enter a valid http:// or https:// URL.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URLs with embedded username/password credentials are not allowed.' };
  }

  if (parsed.port) {
    const portNum = Number(parsed.port);
    if (Number.isFinite(portNum) && BLOCKED_SYSTEM_PORTS.has(portNum)) {
      return { ok: false, error: `Access to port ${portNum} is restricted for security.` };
    }
  }

  const isLocal = isLocalHostname(parsed.hostname);
  if (parsed.protocol !== 'https:' && !(options.allowLocalhost && parsed.protocol === 'http:' && isLocal)) {
    return {
      ok: false,
      error: isLocal
        ? 'Only http://localhost or https:// URLs are supported.'
        : 'Remote endpoints must use https://.',
    };
  }

  if (!isLocal && isBlockedInternalHost(parsed.hostname)) {
    return { ok: false, error: 'Private network or metadata hostnames are blocked for security.' };
  }

  return { ok: true, url: parsed };
}

function parseJsonRpcResponseText(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    // Parse SSE lines ("data: {...}") returned by Streamable HTTP MCP servers.
    const lines = trimmed.split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const line = lines[i].trim();
      if (!line.startsWith('data:')) continue;
      const jsonPart = line.slice(5).trim();
      if (!jsonPart || jsonPart === '[DONE]') continue;
      try {
        return JSON.parse(jsonPart) as Record<string, unknown>;
      } catch {
        // Continue checking prior SSE events.
      }
    }
    return null;
  }
}

async function postMcpRpc(
  endpoint: URL,
  method: string,
  params: Record<string, unknown>,
  sessionId?: string
): Promise<{ payload: Record<string, unknown>; sessionId?: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  if (sessionId) headers['mcp-session-id'] = sessionId;

  const res = await fetch(endpoint.toString(), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      method,
      params,
    }),
    signal: AbortSignal.timeout(10000),
  });

  const nextSession = res.headers.get('mcp-session-id') || sessionId;
  const rawText = await res.text();
  if (!res.ok) {
    throw new Error(`MCP HTTP ${res.status}: ${rawText.slice(0, 140) || res.statusText}`);
  }
  const parsed = parseJsonRpcResponseText(rawText);
  if (!parsed) {
    throw new Error('MCP server returned a non-JSON response.');
  }
  if (parsed.error && typeof parsed.error === 'object') {
    const errObj = parsed.error as Record<string, unknown>;
    throw new Error(String(errObj.message || 'MCP server returned an error.'));
  }
  return { payload: parsed, sessionId: nextSession };
}

export async function inspectMcpServer(rawUrl: string): Promise<{
  serverName: string;
  tools: McpToolDefinition[];
}> {
  if (rawUrl.trim() === 'internal://meshbridge') {
    return { serverName: 'MeshBridge 3D MCP (Free)', tools: MESHBRIDGE_MCP_TOOLS };
  }

  const check = validateSafeEndpointUrl(rawUrl, { allowLocalhost: true });
  if (!check.ok) {
    throw new Error(check.error);
  }

  const init = await postMcpRpc(check.url, 'initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'meshbridge-client', version: '1.0.0' },
  });

  const initResult = (init.payload.result && typeof init.payload.result === 'object'
    ? init.payload.result
    : {}) as Record<string, unknown>;
  const serverInfo = (initResult.serverInfo && typeof initResult.serverInfo === 'object'
    ? initResult.serverInfo
    : {}) as Record<string, unknown>;
  const serverName = typeof serverInfo.name === 'string' && serverInfo.name.trim()
    ? serverInfo.name.trim()
    : check.url.hostname;

  const listResp = await postMcpRpc(check.url, 'tools/list', {}, init.sessionId);
  const listResult = (listResp.payload.result && typeof listResp.payload.result === 'object'
    ? listResp.payload.result
    : {}) as Record<string, unknown>;
  const rawTools = Array.isArray(listResult.tools) ? listResult.tools : [];

  const tools: McpToolDefinition[] = rawTools
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object' && typeof (t as Record<string, unknown>).name === 'string'))
    .slice(0, 24)
    .map((t) => ({
      name: String(t.name).slice(0, 64),
      description: typeof t.description === 'string' ? t.description.slice(0, 240) : 'External MCP tool',
      inputSchema:
        t.inputSchema && typeof t.inputSchema === 'object'
          ? (t.inputSchema as Record<string, unknown>)
          : { type: 'object', properties: {} },
    }));

  return { serverName, tools };
}

export async function resolveBoundMcpTools(servers: McpServerRef[]): Promise<BoundMcpTool[]> {
  const bound: BoundMcpTool[] = [];
  const usedSafeNames = new Set<string>();

  for (const srv of servers.slice(0, 4)) {
    if (!srv || typeof srv.url !== 'string') continue;
    try {
      const inspected = await inspectMcpServer(srv.url);
      for (const tool of inspected.tools) {
        if (bound.length >= 16) break;
        const baseSafe = `${srv.url === 'internal://meshbridge' ? 'mb' : 'mcp'}_${tool.name}`
          .replace(/[^a-zA-Z0-9_]/g, '_')
          .slice(0, 56);
        let safeName = baseSafe;
        let idx = 2;
        while (usedSafeNames.has(safeName)) {
          safeName = `${baseSafe.slice(0, 50)}_${idx}`;
          idx += 1;
        }
        usedSafeNames.add(safeName);
        bound.push({
          safeName,
          serverId: srv.id,
          serverName: srv.name || inspected.serverName,
          serverUrl: srv.url,
          originalName: tool.name,
          description: `[${srv.name || inspected.serverName}] ${tool.description}`,
          inputSchema: tool.inputSchema,
        });
      }
    } catch {
      // Skip unreachable MCP server gracefully during generation rather than failing the whole prompt.
    }
  }

  return bound;
}

export async function executeBoundMcpTool(
  boundTools: BoundMcpTool[],
  safeName: string,
  args: Record<string, unknown>
): Promise<string> {
  const match = boundTools.find((t) => t.safeName === safeName);
  if (!match) {
    return JSON.stringify({ error: `Tool "${safeName}" is not available.` });
  }

  if (match.serverUrl === 'internal://meshbridge') {
    return JSON.stringify(executeMeshBridgeMcpTool(match.originalName, args));
  }

  const check = validateSafeEndpointUrl(match.serverUrl, { allowLocalhost: true });
  if (!check.ok) {
    return JSON.stringify({ error: check.error });
  }

  try {
    const init = await postMcpRpc(check.url, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'meshbridge-client', version: '1.0.0' },
    });
    const resp = await postMcpRpc(
      check.url,
      'tools/call',
      { name: match.originalName, arguments: args },
      init.sessionId
    );
    return JSON.stringify(resp.payload.result ?? resp.payload);
  } catch (err) {
    return JSON.stringify({ error: err instanceof Error ? err.message : 'MCP tool execution failed.' });
  }
}
