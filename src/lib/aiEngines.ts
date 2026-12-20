export type AIProviderId =
  | 'gemini'
  | 'openai'
  | 'groq'
  | 'ollama'
  | 'openrouter'
  | 'custom'
  | 'antigravity';

export interface AIEngineConfig {
  id: string;
  name: string;
  provider: AIProviderId;
  model: string;
  baseUrl?: string;
  systemPrompt?: string;
  description?: string;
  isBuiltIn?: boolean;
  isCustomAgent?: boolean;
  requiresPaidKey?: boolean;
}

export interface McpToolSummary {
  name: string;
  description?: string;
}

export interface McpServerConfig {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  isBuiltIn?: boolean;
  status: 'untested' | 'connected' | 'error';
  errorMessage?: string;
  tools: McpToolSummary[];
  lastCheckedAt?: number;
}

export interface ProviderStatusInfo {
  configured: boolean;
  label: string;
  secretName?: string;
  defaultModels: string[];
  note?: string;
  requiresPaidKey?: boolean;
}

export type ProviderReadinessMap = Record<AIProviderId, ProviderStatusInfo>;

const ENGINES_STORAGE_KEY = 'meshbridge_ai_engines_v1';
const ACTIVE_ENGINE_STORAGE_KEY = 'meshbridge_active_ai_v1';
const MCP_STORAGE_KEY = 'meshbridge_mcp_servers_v1';

export const BUILT_IN_ENGINES: AIEngineConfig[] = [
  {
    id: 'gemini-flash',
    name: 'Gemini Flash',
    provider: 'gemini',
    model: 'gemini-helium',
    description: 'Fast built-in 3D modeling, PBR materials, lighting & studio crew.',
    isBuiltIn: true,
  },
  {
    id: 'gemini-hydrogen',
    name: 'Gemini 4 Hydrogen',
    provider: 'gemini',
    model: 'gemini-4-hydrogen',
    description: 'Higher reasoning depth for complex multi-part assemblies.',
    isBuiltIn: true,
  },
  {
    id: 'openai-chatgpt',
    name: 'ChatGPT (OpenAI)',
    provider: 'openai',
    model: 'gpt-4o-mini',
    description: 'OpenAI GPT-4o mini / GPT-4o / o3-mini via OPENAI_API_KEY secret.',
    isBuiltIn: true,
  },
  {
    id: 'groq-fast',
    name: 'Groq LPU',
    provider: 'groq',
    model: 'llama-3.3-70b-versatile',
    description: 'Ultra-fast Llama 3.3 & Mixtral inference via GROQ_API_KEY secret.',
    isBuiltIn: true,
  },
  {
    id: 'ollama-local',
    name: 'Ollama (Free Local)',
    provider: 'ollama',
    model: 'llama3.2',
    baseUrl: 'http://localhost:11434',
    description: 'Zero-key local or HTTPS-tunneled Ollama models (Llama, Qwen, Mistral).',
    isBuiltIn: true,
  },
  {
    id: 'openrouter-hub',
    name: 'OpenRouter',
    provider: 'openrouter',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    description: 'Access free & frontier models across labs via OPENROUTER_API_KEY secret.',
    isBuiltIn: true,
  },
  {
    id: 'antigravity-agent',
    name: 'Antigravity Agent',
    provider: 'antigravity',
    model: 'antigravity-preview-09-2026',
    description: 'Managed sandbox agent (requires paid Gemini key — skipped during setup).',
    isBuiltIn: true,
    requiresPaidKey: true,
  },
];

export const BUILT_IN_MCP_SERVERS: McpServerConfig[] = [
  {
    id: 'mcp-meshbridge-3d',
    name: 'MeshBridge 3D MCP (Free)',
    url: 'internal://meshbridge',
    enabled: true,
    isBuiltIn: true,
    status: 'connected',
    tools: [
      {
        name: 'get_live_scene',
        description: 'Inspects active viewport objects, triangle count, selection, and lighting.',
      },
      {
        name: 'build_3d_model',
        description: 'Spawns multi-part Y-up 3D models live into your open MeshBridge viewport.',
      },
      {
        name: 'apply_lighting_rig',
        description: 'Applies a zero-glare 3-point studio lighting rig live to the scene.',
      },
      {
        name: 'apply_material_palette',
        description: 'Paints scene or selected meshes with a 3-swatch PBR palette live.',
      },
      {
        name: 'get_primitive_catalog',
        description: 'Returns exact 3D primitive contact conventions and PBR material presets.',
      },
      {
        name: 'calculate_stack_transform',
        description: 'Computes exact flush Y coordinates for stacking 3D parts cleanly.',
      },
      {
        name: 'suggest_pbr_preset',
        description: 'Provides calibrated zero-glare roughness, metalness, and hex swatches.',
      },
      {
        name: 'validate_roblox_budget',
        description: 'Estimates triangle & part counts against mobile and Roblox 20k budgets.',
      },
    ],
  },
];

export const PROVIDER_BADGES: Record<AIProviderId, { label: string; short: string }> = {
  gemini: { label: 'Google Gemini', short: 'Gemini' },
  openai: { label: 'OpenAI ChatGPT', short: 'ChatGPT' },
  groq: { label: 'Groq Cloud', short: 'Groq' },
  ollama: { label: 'Ollama Local', short: 'Ollama' },
  openrouter: { label: 'OpenRouter', short: 'OpenRouter' },
  custom: { label: 'Custom Endpoint', short: 'Custom' },
  antigravity: { label: 'Antigravity', short: 'Paid Key' },
};

export function loadEngines(): AIEngineConfig[] {
  try {
    const raw = localStorage.getItem(ENGINES_STORAGE_KEY);
    if (!raw) return BUILT_IN_ENGINES;
    const saved = JSON.parse(raw) as unknown;
    if (!Array.isArray(saved)) return BUILT_IN_ENGINES;

    const savedById = new Map<string, AIEngineConfig>();
    const customList: AIEngineConfig[] = [];
    for (const item of saved) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as AIEngineConfig;
      if (typeof rec.id !== 'string' || typeof rec.name !== 'string' || typeof rec.provider !== 'string') continue;
      if (rec.isBuiltIn) {
        savedById.set(rec.id, rec);
      } else {
        customList.push({
          ...rec,
          isBuiltIn: false,
        });
      }
    }

    const mergedBuiltIns = BUILT_IN_ENGINES.map((def) => {
      const override = savedById.get(def.id);
      if (!override) return def;
      return {
        ...def,
        model: typeof override.model === 'string' && override.model.trim() ? override.model.trim() : def.model,
        baseUrl: typeof override.baseUrl === 'string' ? override.baseUrl : def.baseUrl,
        systemPrompt: typeof override.systemPrompt === 'string' ? override.systemPrompt : def.systemPrompt,
      };
    });

    return [...mergedBuiltIns, ...customList];
  } catch {
    return BUILT_IN_ENGINES;
  }
}

export function saveEngines(engines: AIEngineConfig[]): void {
  try {
    localStorage.setItem(ENGINES_STORAGE_KEY, JSON.stringify(engines));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function loadActiveEngineId(): string {
  try {
    const id = localStorage.getItem(ACTIVE_ENGINE_STORAGE_KEY);
    if (id && id !== 'antigravity-agent') return id;
    return 'gemini-flash';
  } catch {
    return 'gemini-flash';
  }
}

export function saveActiveEngineId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_ENGINE_STORAGE_KEY, id);
  } catch {
    // Ignore storage errors cleanly.
  }
}

export function getActiveEngineConfig(): AIEngineConfig {
  const engines = loadEngines();
  const activeId = loadActiveEngineId();
  return (
    engines.find((e) => e.id === activeId && !e.requiresPaidKey) ||
    engines.find((e) => e.id === 'gemini-flash') ||
    BUILT_IN_ENGINES[0]
  );
}

export function loadMcpServers(): McpServerConfig[] {
  try {
    const raw = localStorage.getItem(MCP_STORAGE_KEY);
    if (!raw) return BUILT_IN_MCP_SERVERS;
    const saved = JSON.parse(raw) as unknown;
    if (!Array.isArray(saved)) return BUILT_IN_MCP_SERVERS;

    const builtInSaved = new Map<string, McpServerConfig>();
    const userServers: McpServerConfig[] = [];
    for (const item of saved) {
      if (!item || typeof item !== 'object') continue;
      const s = item as McpServerConfig;
      if (typeof s.id !== 'string' || typeof s.url !== 'string') continue;
      if (s.isBuiltIn) {
        builtInSaved.set(s.id, s);
      } else {
        userServers.push({
          ...s,
          isBuiltIn: false,
          tools: Array.isArray(s.tools) ? s.tools : [],
        });
      }
    }

    const mergedBuiltIns = BUILT_IN_MCP_SERVERS.map((def) => {
      const override = builtInSaved.get(def.id);
      return override ? { ...def, enabled: Boolean(override.enabled) } : def;
    });

    return [...mergedBuiltIns, ...userServers];
  } catch {
    return BUILT_IN_MCP_SERVERS;
  }
}

export function saveMcpServers(servers: McpServerConfig[]): void {
  try {
    localStorage.setItem(MCP_STORAGE_KEY, JSON.stringify(servers));
  } catch {
    // Ignore storage errors cleanly.
  }
}

const BRIDGE_SESSION_STORAGE_KEY = 'meshbridge_bridge_session_v1';

export function getBridgeSessionId(): string {
  try {
    const existing = localStorage.getItem(BRIDGE_SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,48}$/.test(existing)) return existing;
    const created = `mb-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(BRIDGE_SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return 'default';
  }
}

export function buildExternalMcpClientSnippet(origin: string, sessionId?: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const query = sessionId ? `?session=${encodeURIComponent(sessionId)}` : '';
  return JSON.stringify(
    {
      mcpServers: {
        meshbridge3d: {
          transport: 'streamable-http',
          url: `${cleanOrigin}/api/mcp/meshbridge${query}`,
        },
      },
    },
    null,
    2
  );
}

export function buildAntigravityPromptSnippet(origin: string, sessionId: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return [
    `Connect to my live MeshBridge 3D Studio viewport (session "${sessionId}") using the "meshbridge3d" MCP server (${cleanOrigin}/api/mcp/meshbridge?session=${encodeURIComponent(sessionId)}).`,
    `1. Call get_live_scene first to inspect what is currently in my viewport.`,
    `2. Use build_3d_model (Y-up meters, floor y=0, accurate stacked contact math) to spawn 3D parts directly on screen.`,
    `3. Optionally call apply_lighting_rig or apply_material_palette to style the scene live.`,
    `Alternative direct HTTP POST if MCP isn't loaded: POST ${cleanOrigin}/api/antigravity/build?session=${encodeURIComponent(sessionId)} with { "title": "...", "parts": [...] }.`,
  ].join('\n');
}
