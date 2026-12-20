import { GoogleGenAI } from '@google/genai';
import {
  executeBoundMcpTool,
  resolveBoundMcpTools,
  validateSafeEndpointUrl,
  type BoundMcpTool,
  type McpServerRef,
} from './mcpBridge.ts';

export type ServerAIProvider =
  | 'gemini'
  | 'openai'
  | 'groq'
  | 'ollama'
  | 'openrouter'
  | 'custom'
  | 'antigravity';

export interface EngineRequestConfig {
  id?: string;
  name?: string;
  provider?: ServerAIProvider;
  model?: string;
  baseUrl?: string;
  systemPrompt?: string;
}

const DEFAULT_GEMINI_MODELS = ['gemini-helium', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
const PAID_ONLY_GEMINI_MODELS = new Set([
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-4-argon',
  'antigravity-preview-09-2026',
  'deep-research-preview-04-2026',
  'deep-research-max-preview-04-2026',
]);

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function getProviderReadiness() {
  return {
    gemini: {
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      label: 'Google Gemini',
      secretName: 'GEMINI_API_KEY',
      defaultModels: DEFAULT_GEMINI_MODELS,
    },
    openai: {
      configured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      label: 'ChatGPT (OpenAI)',
      secretName: 'OPENAI_API_KEY',
      defaultModels: ['gpt-4o-mini', 'gpt-4o', 'o3-mini'],
    },
    groq: {
      configured: Boolean(process.env.GROQ_API_KEY?.trim()),
      label: 'Groq Cloud',
      secretName: 'GROQ_API_KEY',
      defaultModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
    },
    ollama: {
      configured: true,
      label: 'Ollama (Free Local / Tunneled)',
      defaultModels: ['llama3.2', 'qwen2.5-coder', 'mistral', 'gemma3'],
      note: 'No API key required. Enter a local or HTTPS-tunneled Ollama URL.',
    },
    openrouter: {
      configured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
      label: 'OpenRouter',
      secretName: 'OPENROUTER_API_KEY',
      defaultModels: ['meta-llama/llama-3.3-70b-instruct:free', 'openai/gpt-4o-mini', 'anthropic/claude-3.5-sonnet'],
    },
    custom: {
      configured: true,
      label: 'Custom OpenAI-Compatible',
      secretName: 'CUSTOM_AI_API_KEY',
      defaultModels: ['custom-model'],
      note: 'Connect any OpenAI-compatible server URL. Optional CUSTOM_AI_API_KEY supported via Secrets.',
    },
    antigravity: {
      configured: false,
      label: 'Antigravity Agent',
      secretName: 'GEMINI_API_KEY (Paid Tier)',
      defaultModels: ['antigravity-preview-09-2026'],
      requiresPaidKey: true,
      note: 'Paid Gemini API key setup was declined; use Custom Agents + MCP for free workflows.',
    },
  };
}

export class AIHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new AIHttpError(502, 'AI returned an empty response.');
  }
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim()) as Record<string, unknown>;
      } catch {
        // Fall through to bracket extraction.
      }
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new AIHttpError(502, 'AI response was not valid JSON. Try switching model or simplifying the prompt.');
  }
}

function sanitizeEngine(raw?: EngineRequestConfig): Required<Pick<EngineRequestConfig, 'provider' | 'model'>> & EngineRequestConfig {
  const provider: ServerAIProvider =
    raw?.provider === 'openai' ||
    raw?.provider === 'groq' ||
    raw?.provider === 'ollama' ||
    raw?.provider === 'openrouter' ||
    raw?.provider === 'custom' ||
    raw?.provider === 'antigravity'
      ? raw.provider
      : 'gemini';

  const fallbackModel =
    provider === 'openai'
      ? 'gpt-4o-mini'
      : provider === 'groq'
        ? 'llama-3.3-70b-versatile'
        : provider === 'ollama'
          ? 'llama3.2'
          : provider === 'openrouter'
            ? 'meta-llama/llama-3.3-70b-instruct:free'
            : provider === 'antigravity'
              ? 'antigravity-preview-09-2026'
              : 'gemini-helium';

  const model = typeof raw?.model === 'string' && raw.model.trim() ? raw.model.trim().slice(0, 100) : fallbackModel;
  return {
    ...raw,
    provider,
    model,
    baseUrl: typeof raw?.baseUrl === 'string' ? raw.baseUrl.trim().slice(0, 300) : undefined,
    systemPrompt: typeof raw?.systemPrompt === 'string' ? raw.systemPrompt.trim().slice(0, 800) : undefined,
  };
}

function resolveOpenAICompatEndpoint(engine: ReturnType<typeof sanitizeEngine>): {
  endpointUrl: string;
  apiKey?: string;
  extraHeaders?: Record<string, string>;
} {
  if (engine.provider === 'openai') {
    const key = process.env.OPENAI_API_KEY?.trim();
    if (!key) {
      throw new AIHttpError(503, 'OPENAI_API_KEY is not configured yet. Add it in Settings > Secrets.');
    }
    return { endpointUrl: 'https://api.openai.com/v1/chat/completions', apiKey: key };
  }

  if (engine.provider === 'groq') {
    const key = process.env.GROQ_API_KEY?.trim();
    if (!key) {
      throw new AIHttpError(503, 'GROQ_API_KEY is not configured yet. Add it in Settings > Secrets.');
    }
    return { endpointUrl: 'https://api.groq.com/openai/v1/chat/completions', apiKey: key };
  }

  if (engine.provider === 'openrouter') {
    const key = process.env.OPENROUTER_API_KEY?.trim();
    if (!key) {
      throw new AIHttpError(503, 'OPENROUTER_API_KEY is not configured yet. Add it in Settings > Secrets.');
    }
    return {
      endpointUrl: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: key,
      extraHeaders: { 'X-Title': 'MeshBridge 3D Studio' },
    };
  }

  const rawBase = engine.baseUrl || (engine.provider === 'ollama' ? 'http://localhost:11434' : '');
  const check = validateSafeEndpointUrl(rawBase, { allowLocalhost: true });
  if (!check.ok) {
    throw new AIHttpError(400, check.error);
  }
  const cleanBase = check.url.toString().replace(/\/+$/, '');
  const endpointUrl = cleanBase.endsWith('/chat/completions')
    ? cleanBase
    : cleanBase.endsWith('/v1')
      ? `${cleanBase}/chat/completions`
      : `${cleanBase}/v1/chat/completions`;

  const customKey = engine.provider === 'custom' ? process.env.CUSTOM_AI_API_KEY?.trim() : undefined;
  return { endpointUrl, apiKey: customKey };
}

function mapGeminiError(error: unknown): AIHttpError {
  if (error instanceof AIHttpError) return error;
  const rawMsg = error instanceof Error ? error.message : String(error);
  const upper = rawMsg.toUpperCase();
  if (upper.includes('API_KEY_INVALID') || upper.includes('PERMISSION_DENIED') || upper.includes('403')) {
    return new AIHttpError(403, 'AI access denied. Please check GEMINI_API_KEY in Settings > Secrets.');
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429') || upper.includes('QUOTA')) {
    return new AIHttpError(429, 'AI rate limit reached. Please wait a moment and try again.');
  }
  return new AIHttpError(502, `AI generation failed: ${rawMsg.slice(0, 180)}`);
}

async function runGemini({
  model,
  systemInstruction,
  userPrompt,
  jsonSchema,
  responseMode,
  boundTools,
}: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  jsonSchema?: Record<string, unknown>;
  responseMode: 'json' | 'text';
  boundTools: BoundMcpTool[];
}): Promise<{ text: string; toolsUsed: string[] }> {
  if (PAID_ONLY_GEMINI_MODELS.has(model)) {
    throw new AIHttpError(
      402,
      `Model "${model}" requires a paid Gemini key (declined during setup). Switch to Gemini Flash, Gemini 4 Hydrogen, Groq, Ollama, or ChatGPT.`
    );
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new AIHttpError(503, 'GEMINI_API_KEY is not configured yet. Please add it in Settings > Secrets.');
  }

  const safeModel = DEFAULT_GEMINI_MODELS.includes(model) ? model : 'gemini-helium';
  const toolsUsed: string[] = [];

  try {
    const geminiTools = boundTools.map((t) => ({
      type: 'function' as const,
      name: t.safeName,
      description: t.description,
      parameters: t.inputSchema,
    }));

    const wantsJsonWithTools = responseMode === 'json' && geminiTools.length > 0 && jsonSchema;
    const effectiveInstruction = wantsJsonWithTools
      ? `${systemInstruction}\n\nIMPORTANT: When you finish calling any helpful tools, return ONLY valid JSON matching this schema:\n${JSON.stringify(jsonSchema)}`
      : systemInstruction;

    let interaction = await ai.interactions.create({
      model: safeModel,
      system_instruction: effectiveInstruction,
      input: userPrompt,
      ...(safeModel === 'gemini-helium' ? { generation_config: { thinking_level: 'low' as const } } : {}),
      ...(geminiTools.length > 0
        ? { tools: geminiTools }
        : {
            store: false,
            ...(responseMode === 'json' && jsonSchema
              ? { response_format: { type: 'text' as const, mime_type: 'application/json', schema: jsonSchema } }
              : {}),
          }),
    });

    for (let round = 0; round < 3; round += 1) {
      const pendingCalls = (interaction.steps ?? []).filter(
        (step): step is Extract<typeof step, { type: 'function_call' }> => step.type === 'function_call'
      );
      if (pendingCalls.length === 0) break;

      const results = await Promise.all(
        pendingCalls.map(async (call) => {
          toolsUsed.push(call.name);
          const args =
            call.arguments && typeof call.arguments === 'object'
              ? (call.arguments as Record<string, unknown>)
              : {};
          const output = await executeBoundMcpTool(boundTools, call.name, args);
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: output,
          };
        })
      );

      interaction = await ai.interactions.create({
        model: safeModel,
        previous_interaction_id: interaction.id,
        system_instruction: effectiveInstruction,
        input: results,
        tools: geminiTools,
      });
    }

    const text = interaction.output_text?.trim() || '';
    if (!text) {
      throw new AIHttpError(502, 'Gemini returned an empty response. Please try again.');
    }
    return { text, toolsUsed };
  } catch (err) {
    throw mapGeminiError(err);
  }
}

async function runOpenAICompat({
  engine,
  systemInstruction,
  userPrompt,
  jsonSchema,
  responseMode,
  boundTools,
}: {
  engine: ReturnType<typeof sanitizeEngine>;
  systemInstruction: string;
  userPrompt: string;
  jsonSchema?: Record<string, unknown>;
  responseMode: 'json' | 'text';
  boundTools: BoundMcpTool[];
}): Promise<{ text: string; toolsUsed: string[] }> {
  const { endpointUrl, apiKey, extraHeaders } = resolveOpenAICompatEndpoint(engine);
  const toolsUsed: string[] = [];

  const schemaAppendix =
    responseMode === 'json' && jsonSchema
      ? `\n\nReturn ONLY a single valid JSON object matching this JSON Schema (no markdown fences or extra prose):\n${JSON.stringify(jsonSchema)}`
      : '';

  const messages: Array<Record<string, unknown>> = [
    { role: 'system', content: `${systemInstruction}${schemaAppendix}` },
    { role: 'user', content: userPrompt },
  ];

  const openAiTools =
    boundTools.length > 0
      ? boundTools.map((t) => ({
          type: 'function',
          function: {
            name: t.safeName,
            description: t.description,
            parameters: t.inputSchema,
          },
        }))
      : undefined;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    ...(extraHeaders || {}),
  };

  for (let round = 0; round < 4; round += 1) {
    const body: Record<string, unknown> = {
      model: engine.model,
      messages,
      temperature: responseMode === 'json' ? 0.35 : 0.65,
    };

    if (
      responseMode === 'json' &&
      (engine.provider === 'openai' || engine.provider === 'groq' || engine.provider === 'openrouter') &&
      !openAiTools
    ) {
      body.response_format = { type: 'json_object' };
    }
    if (openAiTools && round < 3) {
      body.tools = openAiTools;
      body.tool_choice = 'auto';
    }

    let res: globalThis.Response;
    try {
      res = await fetch(endpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(45000),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (engine.provider === 'ollama') {
        throw new AIHttpError(
          502,
          `Could not reach Ollama at ${endpointUrl}. If MeshBridge is hosted in the cloud, expose local Ollama with an HTTPS tunnel (e.g. ngrok or Cloudflare Tunnel). (${msg.slice(0, 80)})`
        );
      }
      throw new AIHttpError(502, `Could not reach ${engine.provider} endpoint: ${msg.slice(0, 120)}`);
    }

    const rawText = await res.text();
    if (!res.ok) {
      let detail = rawText.slice(0, 180);
      try {
        const parsedErr = JSON.parse(rawText) as { error?: { message?: string } };
        if (parsedErr.error?.message) detail = parsedErr.error.message;
      } catch {
        // Keep raw snippet.
      }
      if (res.status === 401 || res.status === 403) {
        throw new AIHttpError(res.status, `Authentication failed for ${engine.provider}: ${detail}`);
      }
      if (res.status === 429) {
        throw new AIHttpError(429, `${engine.provider} rate limit reached: ${detail}`);
      }
      throw new AIHttpError(502, `${engine.provider} returned HTTP ${res.status}: ${detail}`);
    }

    const payload = JSON.parse(rawText) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{
            id: string;
            type?: string;
            function?: { name?: string; arguments?: string };
          }>;
        };
      }>;
    };

    const choiceMsg = payload.choices?.[0]?.message;
    if (!choiceMsg) {
      throw new AIHttpError(502, `${engine.provider} returned no message choices.`);
    }

    const toolCalls = Array.isArray(choiceMsg.tool_calls) ? choiceMsg.tool_calls : [];
    if (toolCalls.length > 0 && round < 3) {
      messages.push({
        role: 'assistant',
        content: choiceMsg.content ?? null,
        tool_calls: toolCalls,
      });

      for (const tc of toolCalls) {
        const fnName = tc.function?.name || '';
        toolsUsed.push(fnName);
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = tc.function?.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
        } catch {
          parsedArgs = {};
        }
        const toolResult = await executeBoundMcpTool(boundTools, fnName, parsedArgs);
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: toolResult,
        });
      }
      continue;
    }

    const content = typeof choiceMsg.content === 'string' ? choiceMsg.content.trim() : '';
    if (!content) {
      throw new AIHttpError(502, `${engine.provider} returned an empty response.`);
    }
    return { text: content, toolsUsed };
  }

  throw new AIHttpError(502, `${engine.provider} exceeded maximum MCP tool iterations.`);
}

export async function runUnifiedAI({
  engine: rawEngine,
  mcpServers = [],
  systemInstruction,
  userPrompt,
  jsonSchema,
  responseMode,
}: {
  engine?: EngineRequestConfig;
  mcpServers?: McpServerRef[];
  systemInstruction: string;
  userPrompt: string;
  jsonSchema?: Record<string, unknown>;
  responseMode: 'json' | 'text';
}): Promise<{
  text: string;
  json?: Record<string, unknown>;
  provider: ServerAIProvider;
  model: string;
  toolsUsed: string[];
}> {
  const engine = sanitizeEngine(rawEngine);

  if (engine.provider === 'antigravity') {
    throw new AIHttpError(
      402,
      'Antigravity Agent requires a paid Gemini API key (skipped during setup). Switch to Gemini Flash, ChatGPT, Groq, Ollama, or a Custom Agent + MCP Server.'
    );
  }

  const boundTools = await resolveBoundMcpTools(Array.isArray(mcpServers) ? mcpServers : []);
  const combinedSystem = [
    systemInstruction,
    engine.systemPrompt ? `Custom AI Instructions:\n${engine.systemPrompt}` : '',
    boundTools.length > 0
      ? `You have ${boundTools.length} active MCP tools available. Use them when helpful for precision coordinates, PBR materials, or triangle budgets.`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const result =
    engine.provider === 'gemini'
      ? await runGemini({
          model: engine.model,
          systemInstruction: combinedSystem,
          userPrompt,
          jsonSchema,
          responseMode,
          boundTools,
        })
      : await runOpenAICompat({
          engine,
          systemInstruction: combinedSystem,
          userPrompt,
          jsonSchema,
          responseMode,
          boundTools,
        });

  if (responseMode === 'json') {
    const json = extractJsonObject(result.text);
    return {
      text: result.text,
      json,
      provider: engine.provider,
      model: engine.model,
      toolsUsed: Array.from(new Set(result.toolsUsed)),
    };
  }

  return {
    text: result.text,
    provider: engine.provider,
    model: engine.model,
    toolsUsed: Array.from(new Set(result.toolsUsed)),
  };
}

export async function testEngineConnection(rawEngine?: EngineRequestConfig): Promise<{
  ok: boolean;
  message: string;
  discoveredModels?: string[];
}> {
  const engine = sanitizeEngine(rawEngine);

  if (engine.provider === 'antigravity') {
    return {
      ok: false,
      message: 'Antigravity requires a paid Gemini API key (skipped during setup).',
    };
  }

  if (engine.provider === 'gemini') {
    if (PAID_ONLY_GEMINI_MODELS.has(engine.model)) {
      return { ok: false, message: `Model ${engine.model} requires a paid Gemini key.` };
    }
    const ai = getGeminiClient();
    if (!ai) {
      return { ok: false, message: 'Add GEMINI_API_KEY in Settings > Secrets.' };
    }
    const ping = await ai.interactions.create({
      model: DEFAULT_GEMINI_MODELS.includes(engine.model) ? engine.model : 'gemini-helium',
      input: 'Reply with OK',
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });
    return {
      ok: Boolean(ping.output_text),
      message: `Connected to Google Gemini (${engine.model}).`,
      discoveredModels: DEFAULT_GEMINI_MODELS,
    };
  }

  if (engine.provider === 'ollama') {
    const rawBase = engine.baseUrl || 'http://localhost:11434';
    const check = validateSafeEndpointUrl(rawBase, { allowLocalhost: true });
    if (!check.ok) {
      return { ok: false, message: check.error };
    }
    const cleanBase = check.url.toString().replace(/\/+$/, '').replace(/\/v1$/, '');
    try {
      const tagsRes = await fetch(`${cleanBase}/api/tags`, { signal: AbortSignal.timeout(8000) });
      if (!tagsRes.ok) {
        return { ok: false, message: `Ollama responded with HTTP ${tagsRes.status}.` };
      }
      const data = (await tagsRes.json()) as { models?: Array<{ name?: string }> };
      const models = (data.models || []).map((m) => m.name).filter((n): n is string => Boolean(n));
      return {
        ok: true,
        message: models.length
          ? `Connected to Ollama! Found ${models.length} model(s).`
          : 'Connected to Ollama (no local models listed yet — run "ollama pull llama3.2").',
        discoveredModels: models,
      };
    } catch {
      return {
        ok: false,
        message: `Cannot reach Ollama at ${cleanBase}. Note: Cloud previews require an HTTPS tunnel (ngrok / Cloudflare Tunnel) to reach local Ollama.`,
      };
    }
  }

  const { endpointUrl, apiKey, extraHeaders } = resolveOpenAICompatEndpoint(engine);
  const modelsUrl = endpointUrl.replace(/\/chat\/completions$/, '/models');
  try {
    const res = await fetch(modelsUrl, {
      headers: {
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        ...(extraHeaders || {}),
      },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const data = (await res.json()) as { data?: Array<{ id?: string }> };
      const ids = (data.data || []).map((m) => m.id).filter((id): id is string => Boolean(id)).slice(0, 12);
      return {
        ok: true,
        message: `Connected to ${engine.provider}! Ready with ${engine.model}.`,
        discoveredModels: ids,
      };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: `Invalid API key for ${engine.provider}. Check Settings > Secrets.` };
    }
    return { ok: false, message: `${engine.provider} returned HTTP ${res.status}.` };
  } catch (err) {
    return {
      ok: false,
      message: `Connection failed: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}
