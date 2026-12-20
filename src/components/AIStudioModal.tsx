import { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Cpu,
  Hammer,
  Layers,
  Loader2,
  Palette,
  Plus,
  Replace,
  Send,
  Share2,
  Sparkles,
  Sun,
  Wand2,
  Wrench,
  X,
} from 'lucide-react';
import { BlueprintPreview } from './BlueprintPreview';
import { EnginesMcpTab } from './EnginesMcpTab';
import {
  loadActiveEngineId,
  loadEngines,
  loadMcpServers,
  PROVIDER_BADGES,
  saveActiveEngineId,
  saveEngines,
  saveMcpServers,
  type AIEngineConfig,
  type McpServerConfig,
  type ProviderReadinessMap,
} from '../lib/aiEngines';
import type { AssetBlueprint } from '../lib/blueprint';
import type {
  EnvironmentPreset,
  ObjectMaterial,
  StackModifierType,
  ThreePointLightRig,
} from '../types';

export interface AIMaterialSwatch {
  color: string;
  roughness: number;
  metalness: number;
  preset: NonNullable<ObjectMaterial['preset']>;
  clearcoat: number;
  emissive: string;
  emissiveIntensity: number;
  flatShading: boolean;
}

export interface AIMaterialPalette {
  name: string;
  description: string;
  primary: AIMaterialSwatch;
  secondary: AIMaterialSwatch;
  accent: AIMaterialSwatch;
}

export interface AILightingRig {
  name: string;
  description: string;
  environment: EnvironmentPreset;
  backgroundHex: string;
  exposure: number;
  envMapIntensity: number;
  bloomEnabled: boolean;
  bloomStrength: number;
  lights: ThreePointLightRig;
}

export interface AIModifierSuggestion {
  type: StackModifierType;
  amount: number;
  count?: number;
  axis?: 'x' | 'y' | 'z';
}

export interface AIModifierStack {
  name: string;
  description: string;
  modifiers: AIModifierSuggestion[];
}

type AITab = 'build' | 'materials' | 'lighting' | 'modifiers' | 'crew' | 'engines';
type AIPersona = 'architect' | 'sculptor' | 'lookdev' | 'animator' | 'custom';

interface AIResultMeta {
  provider: string;
  model: string;
  toolsUsed?: string[];
}

interface ChatMessage {
  role: 'user' | 'assistant';
  persona?: AIPersona;
  label?: string;
  text: string;
  meta?: AIResultMeta;
}

interface AIStudioModalProps {
  open: boolean;
  sceneContext: string;
  objectNames: string[];
  selectedObjectName: string | null;
  onClose: () => void;
  onApplyBlueprint: (blueprint: AssetBlueprint, replaceScene: boolean) => void;
  onShareBlueprint: (blueprint: AssetBlueprint) => void;
  onApplyMaterials: (palette: AIMaterialPalette, scope: 'selected' | 'all') => void;
  onApplyLighting: (rig: AILightingRig) => void;
  onApplyModifiers: (stack: AIModifierStack) => void;
}

const BUILD_IDEAS = [
  'Medieval watchtower with glowing lantern',
  'Cute rounded robot helper',
  'Cozy campfire with logs and stones',
  'Sci-fi hover drone',
  'Japanese torii gate',
  'Floating crystal shrine',
];

const MATERIAL_IDEAS = [
  'Weathered pirate oak, iron & brass',
  'Brushed titanium cyberpunk neon',
  'Pastel matte ceramic toys',
  'Ancient mossy temple stone & gold',
];

const LIGHTING_IDEAS = [
  'Warm cozy bakery morning',
  'Dramatic moonlit rooftop',
  'Clean Apple-style product studio',
  'Golden desert sunset rim light',
];

const MODIFIER_IDEAS = [
  'Smooth rounded armor plating',
  'Symmetrical mirrored wings',
  'Twisted fantasy spire',
  'Repeated fence array along X',
];

const STYLES = ['stylized', 'low-poly', 'realistic', 'sci-fi', 'fantasy'] as const;

const PERSONAS: Array<{ id: AIPersona; label: string; blurb: string; starter: string }> = [
  {
    id: 'architect',
    label: 'Architect',
    blurb: 'Forms, proportions & hard-surface',
    starter: 'Architect AI ready — ask me how to block out buildings, vehicles, props, or modifier workflows.',
  },
  {
    id: 'sculptor',
    label: 'Sculptor',
    blurb: 'Clay brushes, masks & organic shapes',
    starter: 'Sculptor AI ready — tell me what character, creature, or terrain you want to carve and smooth.',
  },
  {
    id: 'lookdev',
    label: 'Look-Dev',
    blurb: 'PBR materials, color & lighting',
    starter: 'Look-Dev AI ready — ask for color harmony, metal/roughness settings, or zero-glare lighting tips.',
  },
  {
    id: 'animator',
    label: 'Animator',
    blurb: 'Keyframes, Roblox & Blender export',
    starter: 'Animator AI ready — ask about Timeline loops, triangle budgets, or GLB/OBJ/Blender script export.',
  },
];

export function AIStudioModal({
  open,
  sceneContext,
  objectNames,
  selectedObjectName,
  onClose,
  onApplyBlueprint,
  onShareBlueprint,
  onApplyMaterials,
  onApplyLighting,
  onApplyModifiers,
}: AIStudioModalProps) {
  const [tab, setTab] = useState<AITab>('build');
  const [error, setError] = useState<string | null>(null);

  // Multi-AI Engine & MCP state
  const [engines, setEngines] = useState<AIEngineConfig[]>(() => loadEngines());
  const [activeEngineId, setActiveEngineId] = useState<string>(() => loadActiveEngineId());
  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>(() => loadMcpServers());
  const [readiness, setReadiness] = useState<ProviderReadinessMap | null>(null);

  // Build AI state
  const [buildPrompt, setBuildPrompt] = useState('');
  const [style, setStyle] = useState<(typeof STYLES)[number]>('stylized');
  const [buildLoading, setBuildLoading] = useState(false);
  const [generated, setGenerated] = useState<AssetBlueprint | null>(null);
  const [buildMeta, setBuildMeta] = useState<AIResultMeta | null>(null);

  // Material AI state
  const [matPrompt, setMatPrompt] = useState('');
  const [matLoading, setMatLoading] = useState(false);
  const [matResult, setMatResult] = useState<AIMaterialPalette | null>(null);
  const [matMeta, setMatMeta] = useState<AIResultMeta | null>(null);

  // Lighting AI state
  const [lightPrompt, setLightPrompt] = useState('');
  const [lightLoading, setLightLoading] = useState(false);
  const [lightResult, setLightResult] = useState<AILightingRig | null>(null);
  const [lightMeta, setLightMeta] = useState<AIResultMeta | null>(null);

  // Modifier AI state
  const [modPrompt, setModPrompt] = useState('');
  const [modLoading, setModLoading] = useState(false);
  const [modResult, setModResult] = useState<AIModifierStack | null>(null);
  const [modMeta, setModMeta] = useState<AIResultMeta | null>(null);

  // AI Crew chat state
  const [persona, setPersona] = useState<AIPersona>('architect');
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', persona: 'architect', text: PERSONAS[0].starter },
  ]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch('/api/ai/providers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.providers) {
          setReadiness(data.providers as ProviderReadinessMap);
        }
      })
      .catch(() => {
        // Provider readiness is non-critical; fallback UI handles missing data.
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const selectableEngines = useMemo(
    () => engines.filter((e) => !e.requiresPaidKey),
    [engines]
  );

  const activeEngine = useMemo(
    () =>
      selectableEngines.find((e) => e.id === activeEngineId) ||
      selectableEngines[0] ||
      engines[0],
    [selectableEngines, activeEngineId, engines]
  );

  const enabledMcpServers = useMemo(
    () => mcpServers.filter((s) => s.enabled),
    [mcpServers]
  );

  const totalMcpToolCount = useMemo(
    () => enabledMcpServers.reduce((sum, s) => sum + s.tools.length, 0),
    [enabledMcpServers]
  );

  const handleSelectEngine = (id: string) => {
    setActiveEngineId(id);
    saveActiveEngineId(id);
    setError(null);
  };

  const handleUpdateEngine = (id: string, patch: Partial<AIEngineConfig>) => {
    setEngines((prev) => {
      const next = prev.map((e) => (e.id === id ? { ...e, ...patch } : e));
      saveEngines(next);
      return next;
    });
  };

  const handleAddEngine = (engine: AIEngineConfig) => {
    setEngines((prev) => {
      const next = [...prev, engine];
      saveEngines(next);
      return next;
    });
  };

  const handleDeleteEngine = (id: string) => {
    setEngines((prev) => {
      const next = prev.filter((e) => e.id !== id);
      saveEngines(next);
      if (activeEngineId === id) {
        const fallback = next.find((e) => !e.requiresPaidKey)?.id || 'gemini-flash';
        setActiveEngineId(fallback);
        saveActiveEngineId(fallback);
      }
      return next;
    });
  };

  const handleToggleMcp = (id: string) => {
    setMcpServers((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s));
      saveMcpServers(next);
      return next;
    });
  };

  const handleAddMcpServer = (server: McpServerConfig) => {
    setMcpServers((prev) => {
      const next = [...prev, server];
      saveMcpServers(next);
      return next;
    });
  };

  const handleUpdateMcpServer = (id: string, patch: Partial<McpServerConfig>) => {
    setMcpServers((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, ...patch } : s));
      saveMcpServers(next);
      return next;
    });
  };

  const handleDeleteMcpServer = (id: string) => {
    setMcpServers((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveMcpServers(next);
      return next;
    });
  };

  if (!open) return null;

  const requestEnvelope = {
    engine: activeEngine
      ? {
          id: activeEngine.id,
          name: activeEngine.name,
          provider: activeEngine.provider,
          model: activeEngine.model,
          baseUrl: activeEngine.baseUrl,
          systemPrompt: activeEngine.systemPrompt,
        }
      : undefined,
    mcpServers: enabledMcpServers.map((s) => ({
      id: s.id,
      name: s.name,
      url: s.url,
    })),
  };

  const postJson = async <T,>(url: string, body: Record<string, unknown>): Promise<T | null> => {
    setError(null);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, ...requestEnvelope }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'AI request failed. Please try again.');
        return null;
      }
      return data as T;
    } catch {
      setError('Network error reaching AI server. Please check your connection.');
      return null;
    }
  };

  const handleGenerateBuild = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? buildPrompt).trim();
    if (!text || buildLoading) return;
    if (overridePrompt) setBuildPrompt(overridePrompt);
    setBuildLoading(true);
    const data = await postJson<{ blueprint: AssetBlueprint; aiMeta?: AIResultMeta }>('/api/ai/build', {
      prompt: text,
      style,
      sceneContext,
    });
    if (data?.blueprint) {
      setGenerated(data.blueprint);
      setBuildMeta(data.aiMeta || null);
    }
    setBuildLoading(false);
  };

  const handleGenerateMaterials = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? matPrompt).trim();
    if (!text || matLoading) return;
    if (overridePrompt) setMatPrompt(overridePrompt);
    setMatLoading(true);
    const data = await postJson<{ palette: AIMaterialPalette; aiMeta?: AIResultMeta }>('/api/ai/material', {
      prompt: text,
      objectNames,
    });
    if (data?.palette) {
      setMatResult(data.palette);
      setMatMeta(data.aiMeta || null);
    }
    setMatLoading(false);
  };

  const handleGenerateLighting = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? lightPrompt).trim();
    if (!text || lightLoading) return;
    if (overridePrompt) setLightPrompt(overridePrompt);
    setLightLoading(true);
    const data = await postJson<{ rig: AILightingRig; aiMeta?: AIResultMeta }>('/api/ai/lighting', {
      prompt: text,
    });
    if (data?.rig) {
      setLightResult(data.rig);
      setLightMeta(data.aiMeta || null);
    }
    setLightLoading(false);
  };

  const handleGenerateModifiers = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? modPrompt).trim();
    if (!text || modLoading) return;
    if (overridePrompt) setModPrompt(overridePrompt);
    setModLoading(true);
    const data = await postJson<{ stack: AIModifierStack; aiMeta?: AIResultMeta }>('/api/ai/modifiers', {
      prompt: text,
      objectName: selectedObjectName || 'selected mesh',
    });
    if (data?.stack) {
      setModResult(data.stack);
      setModMeta(data.aiMeta || null);
    }
    setModLoading(false);
  };

  const handleSelectPersona = (next: AIPersona, customEngine?: AIEngineConfig) => {
    setPersona(next);
    setError(null);
    if (customEngine) {
      handleSelectEngine(customEngine.id);
      setMessages([
        {
          role: 'assistant',
          persona: 'custom',
          label: customEngine.name,
          text: `${customEngine.name} ready (${PROVIDER_BADGES[customEngine.provider].short} · ${customEngine.model}). Ask me anything!`,
        },
      ]);
      return;
    }
    const found = PERSONAS.find((p) => p.id === next) || PERSONAS[0];
    setMessages([{ role: 'assistant', persona: next, text: found.starter }]);
  };

  const handleSendChat = async () => {
    const text = chatInput.trim();
    if (!text || chatLoading) return;
    setChatInput('');
    const nextHistory: ChatMessage[] = [...messages, { role: 'user', text }];
    setMessages(nextHistory);
    setChatLoading(true);
    const data = await postJson<{ reply: string; aiMeta?: AIResultMeta }>('/api/ai/assistant', {
      message: text,
      persona,
      sceneContext,
      history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
    });
    if (data?.reply) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          persona,
          label: persona === 'custom' ? activeEngine?.name : undefined,
          text: data.reply,
          meta: data.aiMeta,
        },
      ]);
    }
    setChatLoading(false);
  };

  const TABS: Array<{ id: AITab; label: string; Icon: typeof Wand2 }> = [
    { id: 'build', label: 'Build', Icon: Wand2 },
    { id: 'materials', label: 'Materials', Icon: Palette },
    { id: 'lighting', label: 'Lighting', Icon: Sun },
    { id: 'modifiers', label: 'Modifiers', Icon: Layers },
    { id: 'crew', label: 'AI Crew', Icon: Bot },
    { id: 'engines', label: 'Engines & MCP', Icon: Cpu },
  ];

  const renderAttribution = (meta: AIResultMeta | null) => {
    if (!meta) return null;
    return (
      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
        <span>{meta.provider} · {meta.model}</span>
        {meta.toolsUsed && meta.toolsUsed.length > 0 && (
          <span className="flex items-center gap-1" style={{ color: 'var(--accent)' }}>
            <Wrench className="w-3 h-3" /> {meta.toolsUsed.join(', ')}
          </span>
        )}
      </div>
    );
  };

  const renderSwatch = (label: string, swatch: AIMaterialSwatch) => (
    <div
      key={label}
      className="rounded-xl border p-2.5 flex flex-col gap-1.5"
      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
    >
      <div
        className="h-10 w-full rounded-lg border"
        style={{
          background:
            swatch.emissiveIntensity > 0.1
              ? `radial-gradient(circle at 35% 30%, ${swatch.emissive}, ${swatch.color})`
              : `radial-gradient(circle at 32% 28%, color-mix(in srgb, white ${Math.round((1 - swatch.roughness) * 55)}%, ${swatch.color}), ${swatch.color})`,
          borderColor: 'var(--border-strong)',
        }}
      />
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-semibold capitalize">{label}</span>
        <span className="font-mono uppercase opacity-70">{swatch.color}</span>
      </div>
      <div className="text-[9.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
        R {swatch.roughness} · M {swatch.metalness} · {swatch.preset}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="MeshBridge AI Suite"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl border overflow-hidden studio-pop"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-overlay)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="px-3.5 py-2 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2 shrink-0">
            <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span className="text-xs font-bold">AI Suite</span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto studio-scroll">
            {TABS.map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => { setTab(id); setError(null); }}
                  className="h-7 px-2.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  <Icon className="w-3 h-3" /> {label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-label="Close AI Suite"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer shrink-0 studio-btn-hover"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active AI Switcher Bar */}
        <div
          className="px-3.5 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider shrink-0" style={{ color: 'var(--text-muted)' }}>
              Active AI
            </span>
            <select
              aria-label="Select active AI engine"
              value={activeEngine?.id || 'gemini-flash'}
              onChange={(e) => handleSelectEngine(e.target.value)}
              className="h-9 min-w-[140px] max-w-[260px] flex-1 rounded-xl border px-2.5 text-[11px] font-semibold outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {selectableEngines.map((eng) => {
                const st = readiness?.[eng.provider];
                const readySuffix =
                  st && !st.configured && st.secretName ? ' (Needs Secret)' : '';
                return (
                  <option key={eng.id} value={eng.id}>
                    {eng.name} · {eng.model}{readySuffix}
                  </option>
                );
              })}
            </select>
          </div>

          <button
            type="button"
            onClick={() => { setTab('engines'); setError(null); }}
            className="min-h-[36px] px-2.5 rounded-xl border text-[10.5px] font-semibold flex items-center gap-1.5 cursor-pointer studio-btn-hover shrink-0"
            style={{
              borderColor: tab === 'engines' ? 'var(--accent)' : 'var(--border-hairline)',
              backgroundColor: tab === 'engines' ? 'var(--accent-soft)' : 'var(--bg-input)',
              color: tab === 'engines' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Wrench className="w-3 h-3" />
            Antigravity Bridge · {totalMcpToolCount} MCP · Add AI
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-3.5 flex flex-col gap-3">
          {error && (
            <div
              className="rounded-xl border px-3 py-2 text-[11px]"
              style={{
                borderColor: 'var(--danger)',
                backgroundColor: 'color-mix(in srgb, var(--danger) 12%, transparent)',
              }}
            >
              {error}
            </div>
          )}

          {/* BUILD AI */}
          {tab === 'build' && (
            <>
              <div className="flex flex-col gap-2">
                <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Builder AI — Describe any 3D object to create
                </label>
                <textarea
                  value={buildPrompt}
                  onChange={(e) => setBuildPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      void handleGenerateBuild();
                    }
                  }}
                  placeholder="e.g. A stylized lighthouse on a rocky island with a warm glowing beacon..."
                  rows={3}
                  maxLength={500}
                  className="w-full rounded-xl border px-3 py-2 text-xs resize-none outline-none"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Style:</span>
                  {STYLES.map((s) => {
                    const active = style === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStyle(s)}
                        className="h-6 px-2 rounded-lg border text-[10px] capitalize cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                          color: active ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={buildLoading || buildPrompt.trim().length < 2}
                  onClick={() => void handleGenerateBuild()}
                  className="h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 disabled:opacity-45"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  {buildLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                  {buildLoading ? 'Designing 3D parts...' : 'Generate 3D Model'}
                </button>
              </div>

              {!generated && (
                <div className="flex flex-wrap gap-1.5">
                  {BUILD_IDEAS.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      disabled={buildLoading}
                      onClick={() => void handleGenerateBuild(idea)}
                      className="px-2.5 py-1.5 rounded-lg border text-[10px] cursor-pointer studio-btn-hover disabled:opacity-45"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              )}

              {generated && (
                <div
                  className="rounded-2xl border overflow-hidden grid grid-cols-1 sm:grid-cols-[152px_1fr]"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-input)' }}
                >
                  <BlueprintPreview
                    parts={generated.parts}
                    accentColor={generated.accentColor}
                    className="h-36 sm:h-full border-b sm:border-b-0 sm:border-r"
                  />
                  <div className="p-3 flex flex-col gap-2 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold truncate">{generated.title}</h3>
                      <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded shrink-0" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                        {generated.parts.length} parts
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                      {generated.description}
                    </p>
                    {generated.tips && generated.tips.length > 0 && (
                      <ul className="space-y-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {generated.tips.map((t, i) => <li key={i}>• {t}</li>)}
                      </ul>
                    )}
                    {renderAttribution(buildMeta)}
                    <div className="flex flex-wrap gap-1.5 pt-1 mt-auto">
                      <button
                        type="button"
                        onClick={() => { onApplyBlueprint(generated, false); onClose(); }}
                        className="h-8 px-3 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:brightness-110"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                      <button
                        type="button"
                        onClick={() => { onApplyBlueprint(generated, true); onClose(); }}
                        className="h-8 px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer studio-btn-hover"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        <Replace className="w-3 h-3" /> Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => { onShareBlueprint(generated); onClose(); }}
                        className="h-8 px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer studio-btn-hover"
                        style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                      >
                        <Share2 className="w-3 h-3" /> Share
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* MATERIALS AI */}
          {tab === 'materials' && (
            <>
              <div className="flex flex-col gap-2">
                <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Material Artist AI — Generate a PBR color & texture palette
                </label>
                <div className="flex gap-1.5">
                  <input
                    value={matPrompt}
                    onChange={(e) => setMatPrompt(e.target.value)}
                    placeholder="e.g. Ancient mossy stone with brushed gold trim..."
                    maxLength={400}
                    className="flex-1 h-9 rounded-xl border px-3 text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    disabled={matLoading || matPrompt.trim().length < 2}
                    onClick={() => void handleGenerateMaterials()}
                    className="h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-45"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    {matLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Palette className="w-3.5 h-3.5" />}
                    Create
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MATERIAL_IDEAS.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      disabled={matLoading}
                      onClick={() => void handleGenerateMaterials(idea)}
                      className="px-2.5 py-1 rounded-lg border text-[10px] cursor-pointer studio-btn-hover disabled:opacity-45"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>

              {matResult && (
                <div className="flex flex-col gap-2.5 pt-1">
                  <div>
                    <h3 className="text-xs font-bold">{matResult.name}</h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{matResult.description}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {renderSwatch('primary', matResult.primary)}
                    {renderSwatch('secondary', matResult.secondary)}
                    {renderSwatch('accent', matResult.accent)}
                  </div>
                  {renderAttribution(matMeta)}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => { onApplyMaterials(matResult, 'all'); onClose(); }}
                      className="h-8 px-3 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:brightness-110"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      <Check className="w-3.5 h-3.5" /> Apply to Whole Scene
                    </button>
                    {selectedObjectName && (
                      <button
                        type="button"
                        onClick={() => { onApplyMaterials(matResult, 'selected'); onClose(); }}
                        className="h-8 px-3 rounded-xl border text-[11px] font-medium cursor-pointer studio-btn-hover"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        Apply to {selectedObjectName}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* LIGHTING AI */}
          {tab === 'lighting' && (
            <>
              <div className="flex flex-col gap-2">
                <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Lighting Director AI — Set a custom zero-glare studio mood
                </label>
                <div className="flex gap-1.5">
                  <input
                    value={lightPrompt}
                    onChange={(e) => setLightPrompt(e.target.value)}
                    placeholder="e.g. Moody rain-soaked cyberpunk alley..."
                    maxLength={400}
                    className="flex-1 h-9 rounded-xl border px-3 text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    disabled={lightLoading || lightPrompt.trim().length < 2}
                    onClick={() => void handleGenerateLighting()}
                    className="h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-45"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    {lightLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sun className="w-3.5 h-3.5" />}
                    Light
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {LIGHTING_IDEAS.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      disabled={lightLoading}
                      onClick={() => void handleGenerateLighting(idea)}
                      className="px-2.5 py-1 rounded-lg border text-[10px] cursor-pointer studio-btn-hover disabled:opacity-45"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>

              {lightResult && (
                <div
                  className="rounded-2xl border p-3 flex flex-col gap-2.5"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold">{lightResult.name}</h3>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{lightResult.description}</p>
                    </div>
                    <span className="w-8 h-8 rounded-lg border shrink-0" style={{ backgroundColor: lightResult.backgroundHex, borderColor: 'var(--border-strong)' }} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[10px]">
                    {([
                      ['Key', lightResult.lights.keyColor, lightResult.lights.keyIntensity],
                      ['Fill', lightResult.lights.fillColor, lightResult.lights.fillIntensity],
                      ['Rim', lightResult.lights.rimColor, lightResult.lights.rimIntensity],
                    ] as const).map(([label, col, intensity]) => (
                      <div key={label} className="rounded-lg border p-2 flex items-center gap-2" style={{ borderColor: 'var(--border-hairline)' }}>
                        <span className="w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: col }} />
                        <div>
                          <div className="font-semibold">{label}</div>
                          <div className="font-mono opacity-75">{intensity}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  {renderAttribution(lightMeta)}
                  <button
                    type="button"
                    onClick={() => { onApplyLighting(lightResult); onClose(); }}
                    className="h-8 px-3 self-start rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:brightness-110"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <Check className="w-3.5 h-3.5" /> Apply Lighting Rig
                  </button>
                </div>
              )}
            </>
          )}

          {/* MODIFIERS AI */}
          {tab === 'modifiers' && (
            <>
              <div className="flex flex-col gap-2">
                <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Modifier AI — Target: <span style={{ color: 'var(--accent)' }}>{selectedObjectName || 'None selected'}</span>
                </label>
                <div className="flex gap-1.5">
                  <input
                    value={modPrompt}
                    onChange={(e) => setModPrompt(e.target.value)}
                    placeholder="e.g. Round the corners, mirror along X, and taper the top..."
                    maxLength={400}
                    className="flex-1 h-9 rounded-xl border px-3 text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    disabled={modLoading || modPrompt.trim().length < 2}
                    onClick={() => void handleGenerateModifiers()}
                    className="h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-45"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    {modLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Hammer className="w-3.5 h-3.5" />}
                    Stack
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MODIFIER_IDEAS.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      disabled={modLoading}
                      onClick={() => void handleGenerateModifiers(idea)}
                      className="px-2.5 py-1 rounded-lg border text-[10px] cursor-pointer studio-btn-hover disabled:opacity-45"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>

              {modResult && (
                <div
                  className="rounded-2xl border p-3 flex flex-col gap-2"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)' }}
                >
                  <div>
                    <h3 className="text-xs font-bold">{modResult.name}</h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{modResult.description}</p>
                  </div>
                  <div className="space-y-1">
                    {modResult.modifiers.map((m, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border px-2.5 py-1.5 flex items-center justify-between text-[11px]"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}
                      >
                        <span className="font-semibold capitalize">{idx + 1}. {m.type}</span>
                        <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          amt {m.amount}{m.count ? ` · ×${m.count}` : ''}{m.axis ? ` · ${m.axis.toUpperCase()}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                  {renderAttribution(modMeta)}
                  <button
                    type="button"
                    disabled={!selectedObjectName}
                    onClick={() => { onApplyModifiers(modResult); onClose(); }}
                    className="h-8 px-3 self-start rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:brightness-110 disabled:opacity-45"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <Check className="w-3.5 h-3.5" /> Apply to {selectedObjectName || 'Object'}
                  </button>
                </div>
              )}
            </>
          )}

          {/* AI CREW (4 specialized personas) */}
          {tab === 'crew' && (
            <div className="flex flex-col gap-2.5 flex-1 min-h-[280px]">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {PERSONAS.map((p) => {
                  const active = persona === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPersona(p.id)}
                      className="min-h-[44px] rounded-xl border px-2.5 py-1.5 text-left cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                      }}
                    >
                      <div className="text-[11px] font-bold" style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}>
                        {p.label}
                      </div>
                      <div className="text-[9.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {p.blurb}
                      </div>
                    </button>
                  );
                })}
                {engines
                  .filter((e) => e.isCustomAgent)
                  .map((ce) => {
                    const active = persona === 'custom' && activeEngine?.id === ce.id;
                    return (
                      <button
                        key={ce.id}
                        type="button"
                        onClick={() => handleSelectPersona('custom', ce)}
                        className="min-h-[44px] rounded-xl border px-2.5 py-1.5 text-left cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                        }}
                      >
                        <div className="text-[11px] font-bold truncate" style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}>
                          {ce.name}
                        </div>
                        <div className="text-[9.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {PROVIDER_BADGES[ce.provider].short} · Custom
                        </div>
                      </button>
                    );
                  })}
              </div>

              <div className="flex-1 overflow-y-auto studio-scroll space-y-2 pr-1 max-h-[42vh]">
                {messages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className="max-w-[85%] rounded-2xl px-3 py-2 text-[11px] leading-relaxed whitespace-pre-wrap"
                      style={{
                        backgroundColor: m.role === 'user' ? 'var(--accent)' : 'var(--bg-elevated)',
                        color: m.role === 'user' ? 'var(--accent-fg)' : 'var(--text-primary)',
                      }}
                    >
                      {m.role === 'assistant' && (
                        <div className="flex items-center gap-1 mb-0.5 text-[9.5px] font-semibold opacity-75 capitalize">
                          <Bot className="w-3 h-3" /> {m.label || `${m.persona || persona} AI`}
                        </div>
                      )}
                      {m.text}
                      {m.meta && (
                        <div className="mt-1 opacity-75">
                          {renderAttribution(m.meta)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex items-center gap-1.5 text-[11px] px-2" style={{ color: 'var(--text-muted)' }}>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Thinking via {activeEngine?.name}...
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendChat();
                }}
                className="flex items-center gap-1.5 pt-2 border-t"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Ask ${
                    persona === 'custom'
                      ? activeEngine?.name || 'Custom AI'
                      : `${PERSONAS.find((p) => p.id === persona)?.label || 'Architect'} AI`
                  }...`}
                  maxLength={800}
                  className="flex-1 min-h-[44px] rounded-xl border px-3 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                />
                <button
                  type="submit"
                  disabled={chatLoading || !chatInput.trim()}
                  aria-label="Send message"
                  className="w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer disabled:opacity-45 shrink-0"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {/* ENGINES & MCP MANAGER */}
          {tab === 'engines' && (
            <EnginesMcpTab
              engines={engines}
              activeEngineId={activeEngine?.id || 'gemini-flash'}
              mcpServers={mcpServers}
              readiness={readiness}
              onSelectEngine={handleSelectEngine}
              onUpdateEngine={handleUpdateEngine}
              onAddEngine={handleAddEngine}
              onDeleteEngine={handleDeleteEngine}
              onToggleMcp={handleToggleMcp}
              onAddMcpServer={handleAddMcpServer}
              onUpdateMcpServer={handleUpdateMcpServer}
              onDeleteMcpServer={handleDeleteMcpServer}
            />
          )}
        </div>
      </div>
    </div>
  );
}
