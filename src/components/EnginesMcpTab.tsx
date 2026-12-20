import { useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Lock,
  Plug,
  Plus,
  RefreshCw,
  Rocket,
  Server,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  buildAntigravityPromptSnippet,
  buildExternalMcpClientSnippet,
  getBridgeSessionId,
  PROVIDER_BADGES,
  type AIEngineConfig,
  type AIProviderId,
  type McpServerConfig,
  type ProviderReadinessMap,
} from '../lib/aiEngines';

interface EnginesMcpTabProps {
  engines: AIEngineConfig[];
  activeEngineId: string;
  mcpServers: McpServerConfig[];
  readiness: ProviderReadinessMap | null;
  onSelectEngine: (id: string) => void;
  onUpdateEngine: (id: string, patch: Partial<AIEngineConfig>) => void;
  onAddEngine: (engine: AIEngineConfig) => void;
  onDeleteEngine: (id: string) => void;
  onToggleMcp: (id: string) => void;
  onAddMcpServer: (server: McpServerConfig) => void;
  onUpdateMcpServer: (id: string, patch: Partial<McpServerConfig>) => void;
  onDeleteMcpServer: (id: string) => void;
}

type AddAiMode = 'endpoint' | 'agent';

export function EnginesMcpTab({
  engines,
  activeEngineId,
  mcpServers,
  readiness,
  onSelectEngine,
  onUpdateEngine,
  onAddEngine,
  onDeleteEngine,
  onToggleMcp,
  onAddMcpServer,
  onUpdateMcpServer,
  onDeleteMcpServer,
}: EnginesMcpTabProps) {
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string; models?: string[] }>>({});

  // Add AI form state
  const [showAddAi, setShowAddAi] = useState(false);
  const [addMode, setAddMode] = useState<AddAiMode>('endpoint');
  const [newAiName, setNewAiName] = useState('');
  const [newAiProvider, setNewAiProvider] = useState<AIProviderId>('ollama');
  const [newAiModel, setNewAiModel] = useState('llama3.2');
  const [newAiUrl, setNewAiUrl] = useState('http://localhost:11434');
  const [newAiPrompt, setNewAiPrompt] = useState('');
  const [newAiDesc, setNewAiDesc] = useState('');

  // Add MCP form state
  const [showAddMcp, setShowAddMcp] = useState(false);
  const [newMcpName, setNewMcpName] = useState('');
  const [newMcpUrl, setNewMcpUrl] = useState('');
  const [mcpConnecting, setMcpConnecting] = useState(false);
  const [mcpError, setMcpError] = useState<string | null>(null);
  const [inspectingMcpId, setInspectingMcpId] = useState<string | null>(null);
  const [expandedToolsId, setExpandedToolsId] = useState<string | null>('mcp-meshbridge-3d');
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [spawningTest, setSpawningTest] = useState(false);
  const [bridgeNote, setBridgeNote] = useState<string | null>(null);
  const bridgeSessionId = getBridgeSessionId();

  const handleTestEngine = async (engine: AIEngineConfig) => {
    if (testingId) return;
    setTestingId(engine.id);
    try {
      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engine }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        discoveredModels?: string[];
      };
      setTestResults((prev) => ({
        ...prev,
        [engine.id]: {
          ok: Boolean(res.ok && data.ok),
          message: data.message || data.error || 'Connection check finished.',
          models: Array.isArray(data.discoveredModels) ? data.discoveredModels : undefined,
        },
      }));
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [engine.id]: { ok: false, message: 'Network error testing engine.' },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const openPresetFreeAgent = () => {
    setShowAddAi(true);
    setAddMode('agent');
    setNewAiName('Free Tool-Use Agent');
    setNewAiProvider('gemini');
    setNewAiModel('gemini-helium');
    setNewAiDesc('Multi-step 3D architect powered by MeshBridge MCP tools');
    setNewAiPrompt(
      'Think step by step, call MCP geometry and PBR tools before finalizing parts, and optimize triangle counts for smooth mobile & Roblox performance.'
    );
  };

  const handleCreateAi = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newAiName.trim();
    const cleanModel = newAiModel.trim();
    if (!cleanName || !cleanModel) return;

    const id = `${addMode === 'agent' ? 'agent' : 'custom'}-${Date.now().toString(36)}`;
    const engine: AIEngineConfig = {
      id,
      name: cleanName.slice(0, 40),
      provider: newAiProvider,
      model: cleanModel.slice(0, 100),
      baseUrl:
        newAiProvider === 'ollama' || newAiProvider === 'custom'
          ? newAiUrl.trim().slice(0, 300) || undefined
          : undefined,
      systemPrompt: newAiPrompt.trim().slice(0, 800) || undefined,
      description:
        newAiDesc.trim().slice(0, 140) ||
        (addMode === 'agent'
          ? `Custom specialist powered by ${PROVIDER_BADGES[newAiProvider].short}`
          : `Custom ${PROVIDER_BADGES[newAiProvider].short} connection`),
      isBuiltIn: false,
      isCustomAgent: addMode === 'agent',
    };

    onAddEngine(engine);
    onSelectEngine(id);
    setShowAddAi(false);
    setNewAiName('');
    setNewAiPrompt('');
    setNewAiDesc('');
  };

  const handleAddMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = newMcpUrl.trim();
    if (!cleanUrl || mcpConnecting) return;
    setMcpError(null);
    setMcpConnecting(true);

    try {
      const res = await fetch('/api/mcp/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cleanUrl }),
      });
      const data = (await res.json()) as {
        serverName?: string;
        tools?: Array<{ name: string; description?: string }>;
        error?: string;
      };
      if (!res.ok) {
        setMcpError(data.error || 'Could not connect to that MCP server.');
        setMcpConnecting(false);
        return;
      }

      const id = `mcp-${Date.now().toString(36)}`;
      onAddMcpServer({
        id,
        name: (newMcpName.trim() || data.serverName || 'External MCP').slice(0, 48),
        url: cleanUrl,
        enabled: true,
        isBuiltIn: false,
        status: 'connected',
        tools: Array.isArray(data.tools) ? data.tools : [],
        lastCheckedAt: Date.now(),
      });
      setExpandedToolsId(id);
      setShowAddMcp(false);
      setNewMcpName('');
      setNewMcpUrl('');
    } catch {
      setMcpError('Network error reaching MCP inspection endpoint.');
    } finally {
      setMcpConnecting(false);
    }
  };

  const handleRefreshMcp = async (srv: McpServerConfig) => {
    if (inspectingMcpId) return;
    setInspectingMcpId(srv.id);
    try {
      const res = await fetch('/api/mcp/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: srv.url }),
      });
      const data = (await res.json()) as {
        tools?: Array<{ name: string; description?: string }>;
        error?: string;
      };
      if (res.ok) {
        onUpdateMcpServer(srv.id, {
          status: 'connected',
          errorMessage: undefined,
          tools: Array.isArray(data.tools) ? data.tools : [],
          lastCheckedAt: Date.now(),
        });
      } else {
        onUpdateMcpServer(srv.id, {
          status: 'error',
          errorMessage: data.error || 'Inspection failed',
        });
      }
    } catch {
      onUpdateMcpServer(srv.id, {
        status: 'error',
        errorMessage: 'Network error inspecting MCP server',
      });
    } finally {
      setInspectingMcpId(null);
    }
  };

  const handleCopyMcpSnippet = async () => {
    try {
      const snippet = buildExternalMcpClientSnippet(window.location.origin, bridgeSessionId);
      await navigator.clipboard.writeText(snippet);
      setCopiedConfig(true);
      window.setTimeout(() => setCopiedConfig(false), 2000);
    } catch {
      // Clipboard fallback ignored if blocked.
    }
  };

  const handleCopyAntigravityPrompt = async () => {
    try {
      const promptText = buildAntigravityPromptSnippet(window.location.origin, bridgeSessionId);
      await navigator.clipboard.writeText(promptText);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // Clipboard fallback ignored if blocked.
    }
  };

  const handleTestLiveSpawn = async () => {
    if (spawningTest) return;
    setSpawningTest(true);
    setBridgeNote(null);
    try {
      const res = await fetch(`/api/antigravity/build?session=${encodeURIComponent(bridgeSessionId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Antigravity Beacon',
          description: 'Live MCP test prop spawned directly via Antigravity bridge.',
          category: 'props',
          parts: [
            { name: 'Stone Pedestal', shape: 'cylinder', position: [0, 0.25, 0], scale: [1.1, 0.5, 1.1], color: '#5f6875', roughness: 0.84, metalness: 0.05, preset: 'stone', flatShading: true },
            { name: 'Brass Collar', shape: 'torus', position: [0, 0.52, 0], rotation: [90, 0, 0], scale: [0.46, 0.46, 0.2], color: '#c4964c', roughness: 0.3, metalness: 0.88, preset: 'brass' },
            { name: 'Crystal Core', shape: 'icosahedron', position: [0, 0.95, 0], scale: [0.44, 0.62, 0.44], color: '#45b7ff', roughness: 0.22, metalness: 0.12, emissive: '#38bdf8', emissiveIntensity: 0.6, clearcoat: 0.7, flatShading: true },
          ],
        }),
      });
      const data = (await res.json()) as { ok?: boolean; deliveredToViewports?: number; error?: string };
      if (res.ok && data.ok) {
        setBridgeNote(
          data.deliveredToViewports && data.deliveredToViewports > 0
            ? `Spawned live in your viewport (${bridgeSessionId})!`
            : 'Sent to live bridge.'
        );
      } else {
        setBridgeNote(data.error || 'Could not test live bridge.');
      }
    } catch {
      setBridgeNote('Network error reaching live bridge.');
    } finally {
      setSpawningTest(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Antigravity Live Build Bridge Card */}
      <div
        className="rounded-2xl border p-3.5 flex flex-col gap-2.5"
        style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <Rocket className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              Antigravity Live Bridge (Free MCP)
            </h3>
            <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-secondary)' }}>
              Let Antigravity IDE or external agents build 3D models, lighting, and materials directly inside your open viewport — zero paid key required.
            </p>
          </div>
          <span
            className="text-[10px] font-mono font-semibold px-2 py-1 rounded-lg border shrink-0"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}
          >
            Session: {bridgeSessionId}
          </span>
        </div>

        <div
          className="text-[10px] font-mono truncate rounded-xl border px-2.5 py-1.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
        >
          {typeof window !== 'undefined'
            ? `${window.location.origin}/api/mcp/meshbridge?session=${bridgeSessionId}`
            : `/api/mcp/meshbridge?session=${bridgeSessionId}`}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleCopyMcpSnippet()}
            className="min-h-[44px] px-3 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer studio-btn-hover"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
          >
            {copiedConfig ? <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} /> : <Copy className="w-3.5 h-3.5" />}
            {copiedConfig ? 'Copied MCP Config' : 'Copy Antigravity MCP Config'}
          </button>

          <button
            type="button"
            onClick={() => void handleCopyAntigravityPrompt()}
            className="min-h-[44px] px-3 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer studio-btn-hover"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
          >
            {copiedPrompt ? <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} /> : <Copy className="w-3.5 h-3.5" />}
            {copiedPrompt ? 'Copied Build Prompt' : 'Copy Build Prompt'}
          </button>

          <button
            type="button"
            disabled={spawningTest}
            onClick={() => void handleTestLiveSpawn()}
            className="min-h-[44px] px-3.5 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer hover:brightness-110 disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {spawningTest ? 'Spawning...' : 'Test Live Spawn'}
          </button>
        </div>

        {bridgeNote && (
          <div className="text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
            {bridgeNote}
          </div>
        )}
      </div>

      {/* Header + Add AI CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            AI Engines &amp; Custom Specialists
          </h3>
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Switch engines anytime for Build, Materials, Lighting, Modifiers &amp; Crew. Cloud keys live in Settings &gt; Secrets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddAi((v) => !v)}
          className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:brightness-110 shrink-0"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
        >
          <Plus className="w-3.5 h-3.5" /> Add AI
        </button>
      </div>

      {/* Add AI / Custom Agent Drawer */}
      {showAddAi && (
        <form
          onSubmit={handleCreateAi}
          className="rounded-2xl border p-3.5 flex flex-col gap-2.5"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--accent)' }}
        >
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setAddMode('endpoint');
                setNewAiProvider('ollama');
                setNewAiModel('llama3.2');
              }}
              className="min-h-[44px] rounded-xl border px-2.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: addMode === 'endpoint' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                borderColor: addMode === 'endpoint' ? 'var(--accent)' : 'var(--border-hairline)',
                color: addMode === 'endpoint' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              Ollama / Custom URL
            </button>
            <button
              type="button"
              onClick={() => {
                setAddMode('agent');
                setNewAiProvider('gemini');
                setNewAiModel('gemini-helium');
              }}
              className="min-h-[44px] rounded-xl border px-2.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: addMode === 'agent' ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                borderColor: addMode === 'agent' ? 'var(--accent)' : 'var(--border-hairline)',
                color: addMode === 'agent' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              Custom AI Specialist
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Display Name
              </label>
              <input
                required
                value={newAiName}
                onChange={(e) => setNewAiName(e.target.value)}
                placeholder={addMode === 'agent' ? 'e.g. Low-Poly Vehicle Bot' : 'e.g. Home Ollama Qwen'}
                maxLength={40}
                className="min-h-[44px] rounded-xl border px-3 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Provider Backend
              </label>
              <select
                value={newAiProvider}
                onChange={(e) => {
                  const p = e.target.value as AIProviderId;
                  setNewAiProvider(p);
                  const defaults = readiness?.[p]?.defaultModels;
                  if (defaults?.[0]) setNewAiModel(defaults[0]);
                }}
                className="min-h-[44px] rounded-xl border px-2.5 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
              >
                {addMode === 'agent' && <option value="gemini">Google Gemini (Built-in)</option>}
                {addMode === 'agent' && <option value="openai">ChatGPT (OPENAI_API_KEY secret)</option>}
                {addMode === 'agent' && <option value="groq">Groq Cloud (GROQ_API_KEY secret)</option>}
                {addMode === 'agent' && <option value="openrouter">OpenRouter (OPENROUTER_API_KEY secret)</option>}
                <option value="ollama">Ollama (Free Local / Tunneled URL)</option>
                <option value="custom">Custom OpenAI-Compatible URL</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Model ID
              </label>
              <input
                required
                value={newAiModel}
                onChange={(e) => setNewAiModel(e.target.value)}
                placeholder="e.g. llama3.2, gpt-4o-mini, gemini-helium"
                maxLength={100}
                className="min-h-[44px] rounded-xl border px-3 text-xs font-mono outline-none"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
              />
            </div>

            {(newAiProvider === 'ollama' || newAiProvider === 'custom') && (
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Server URL (No Key Required for Ollama)
                </label>
                <input
                  required
                  value={newAiUrl}
                  onChange={(e) => setNewAiUrl(e.target.value)}
                  placeholder="http://localhost:11434 or https://your-tunnel.trycloudflare.com"
                  maxLength={300}
                  className="min-h-[44px] rounded-xl border px-3 text-xs font-mono outline-none"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
                />
              </div>
            )}

            {addMode === 'agent' && newAiProvider !== 'ollama' && newAiProvider !== 'custom' && (
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Short Specialty
                </label>
                <input
                  value={newAiDesc}
                  onChange={(e) => setNewAiDesc(e.target.value)}
                  placeholder="e.g. Stylized game-ready props"
                  maxLength={140}
                  className="min-h-[44px] rounded-xl border px-3 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
                />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Custom Instructions / System Prompt (Optional)
            </label>
            <textarea
              rows={2}
              value={newAiPrompt}
              onChange={(e) => setNewAiPrompt(e.target.value)}
              placeholder="e.g. Always keep parts clean low-poly for mobile FPS and favor warm wood and brass palettes."
              maxLength={800}
              className="rounded-xl border px-3 py-2 text-xs resize-none outline-none"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
            />
          </div>

          {(newAiProvider === 'ollama' || newAiProvider === 'custom') && (
            <p className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
              Tip: Cloud previews cannot reach your computer&apos;s private localhost directly unless exposed with an HTTPS tunnel (like Cloudflare Tunnel or ngrok). Running MeshBridge locally connects straight to localhost:11434.
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddAi(false)}
              className="min-h-[44px] px-3 rounded-xl border text-xs cursor-pointer studio-btn-hover"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:brightness-110"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <Check className="w-3.5 h-3.5" /> Save &amp; Activate
            </button>
          </div>
        </form>
      )}

      {/* Engines List */}
      <div className="grid grid-cols-1 gap-2">
        {engines.map((eng) => {
          const isActive = eng.id === activeEngineId;
          const status = readiness?.[eng.provider];
          const isLocked = Boolean(eng.requiresPaidKey);
          const needsSecret = !isLocked && status && !status.configured && status.secretName;
          const modelSuggestions = status?.defaultModels || [];
          const ping = testResults[eng.id];

          return (
            <div
              key={eng.id}
              className="rounded-2xl border p-3 flex flex-col gap-2 transition-colors"
              style={{
                backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--bg-input)',
                borderColor: isActive ? 'var(--accent)' : 'var(--border-hairline)',
                opacity: isLocked ? 0.85 : 1,
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {eng.isCustomAgent ? (
                      <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                    ) : isLocked ? (
                      <Lock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                    ) : (
                      <Bot className="w-3.5 h-3.5 shrink-0" style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)' }} />
                    )}
                    <span className="text-xs font-bold">{eng.name}</span>
                    <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                      · {PROVIDER_BADGES[eng.provider]?.label || eng.provider}
                    </span>
                  </div>
                  <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-secondary)' }}>
                    {eng.description}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isLocked ? (
                    <button
                      type="button"
                      onClick={openPresetFreeAgent}
                      className="min-h-[44px] px-3 rounded-xl border text-[11px] font-semibold cursor-pointer studio-btn-hover"
                      style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                    >
                      Clone Free + MCP
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleTestEngine(eng)}
                        disabled={testingId === eng.id}
                        className="min-h-[44px] px-2.5 rounded-xl border text-[11px] font-medium flex items-center gap-1 cursor-pointer studio-btn-hover disabled:opacity-50"
                        style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
                      >
                        <Activity className={`w-3.5 h-3.5 ${testingId === eng.id ? 'animate-pulse' : ''}`} />
                        Test
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectEngine(eng.id)}
                        className="min-h-[44px] px-3.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:brightness-110"
                        style={{
                          backgroundColor: isActive ? 'var(--accent)' : 'var(--bg-elevated)',
                          color: isActive ? 'var(--accent-fg)' : 'var(--text-primary)',
                        }}
                      >
                        {isActive && <Check className="w-3.5 h-3.5" />}
                        {isActive ? 'Active' : 'Use'}
                      </button>
                    </>
                  )}
                  {!eng.isBuiltIn && (
                    <button
                      type="button"
                      aria-label={`Remove ${eng.name}`}
                      onClick={() => onDeleteEngine(eng.id)}
                      className="min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer studio-btn-hover"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--danger)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {!isLocked && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>Model:</span>
                    {modelSuggestions.length > 0 && eng.provider !== 'ollama' && eng.provider !== 'custom' ? (
                      <select
                        value={modelSuggestions.includes(eng.model) ? eng.model : '__custom__'}
                        onChange={(e) => {
                          if (e.target.value !== '__custom__') {
                            onUpdateEngine(eng.id, { model: e.target.value });
                          }
                        }}
                        className="h-9 flex-1 rounded-lg border px-2 text-[11px] font-mono outline-none"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      >
                        {modelSuggestions.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                        {!modelSuggestions.includes(eng.model) && (
                          <option value="__custom__">{eng.model}</option>
                        )}
                      </select>
                    ) : (
                      <input
                        value={eng.model}
                        onChange={(e) => onUpdateEngine(eng.id, { model: e.target.value })}
                        placeholder="model id"
                        className="h-9 flex-1 rounded-lg border px-2 text-[11px] font-mono outline-none"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      />
                    )}
                  </div>

                  {(eng.provider === 'ollama' || eng.provider === 'custom') && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>URL:</span>
                      <input
                        value={eng.baseUrl || ''}
                        onChange={(e) => onUpdateEngine(eng.id, { baseUrl: e.target.value })}
                        placeholder="http://localhost:11434"
                        className="h-9 flex-1 rounded-lg border px-2 text-[11px] font-mono outline-none"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      />
                    </div>
                  )}

                  {needsSecret && (
                    <div className="flex items-center text-[10.5px]" style={{ color: 'var(--accent)' }}>
                      Add <code className="font-mono mx-1">{status.secretName}</code> in Settings &gt; Secrets to enable
                    </div>
                  )}
                </div>
              )}

              {ping && (
                <div
                  className="text-[10.5px] rounded-xl border px-2.5 py-1.5"
                  style={{
                    borderColor: ping.ok ? 'var(--accent)' : 'var(--danger)',
                    backgroundColor: 'var(--bg-surface)',
                    color: ping.ok ? 'var(--text-primary)' : 'var(--danger)',
                  }}
                >
                  <div>{ping.message}</div>
                  {ping.models && ping.models.length > 0 && eng.provider === 'ollama' && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {ping.models.slice(0, 8).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onUpdateEngine(eng.id, { model: m })}
                          className="px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-elevated)' }}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* MCP SERVERS SECTION */}
      <div className="pt-2 border-t flex flex-col gap-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              MCP Servers (Free Tool Bridge)
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Connect Streamable HTTP MCP servers so any active AI can call real 3D geometry, PBR, or custom tools.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowAddMcp((v) => !v);
              setMcpError(null);
            }}
            className="min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer studio-btn-hover shrink-0"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            <Plug className="w-3.5 h-3.5" /> Add MCP Server
          </button>
        </div>

        {showAddMcp && (
          <form
            onSubmit={(e) => void handleAddMcp(e)}
            className="rounded-2xl border p-3.5 flex flex-col gap-2.5"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--accent)' }}
          >
            {mcpError && (
              <div
                className="rounded-xl border px-3 py-2 text-[11px]"
                style={{
                  borderColor: 'var(--danger)',
                  backgroundColor: 'color-mix(in srgb, var(--danger) 12%, transparent)',
                }}
              >
                {mcpError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  MCP Server Name
                </label>
                <input
                  value={newMcpName}
                  onChange={(e) => setNewMcpName(e.target.value)}
                  placeholder="e.g. Blender Assets MCP"
                  maxLength={48}
                  className="min-h-[44px] rounded-xl border px-3 text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  MCP Endpoint URL
                </label>
                <input
                  required
                  value={newMcpUrl}
                  onChange={(e) => setNewMcpUrl(e.target.value)}
                  placeholder="https://example.com/mcp or http://localhost:8080/mcp"
                  maxLength={300}
                  className="min-h-[44px] rounded-xl border px-3 text-xs font-mono outline-none"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddMcp(false)}
                className="min-h-[44px] px-3 rounded-xl border text-xs cursor-pointer studio-btn-hover"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={mcpConnecting || !newMcpUrl.trim()}
                className="min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:brightness-110 disabled:opacity-45"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <Plug className="w-3.5 h-3.5" />
                {mcpConnecting ? 'Discovering Tools...' : 'Connect & Discover'}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          {mcpServers.map((srv) => {
            const expanded = expandedToolsId === srv.id;
            return (
              <div
                key={srv.id}
                className="rounded-2xl border p-3 flex flex-col gap-2"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: srv.enabled ? 'var(--border-strong)' : 'var(--border-hairline)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold truncate">{srv.name}</span>
                      <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                        {srv.tools.length} tool{srv.tools.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono truncate" style={{ color: 'var(--text-muted)' }}>
                      {srv.url}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedToolsId(expanded ? null : srv.id)}
                      aria-label="Inspect MCP tools"
                      className="min-h-[44px] px-2.5 rounded-xl border text-[11px] flex items-center gap-1 cursor-pointer studio-btn-hover"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                    >
                      <Wrench className="w-3 h-3" />
                      Tools
                      {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>

                    {!srv.isBuiltIn && (
                      <button
                        type="button"
                        aria-label="Refresh MCP tools"
                        disabled={inspectingMcpId === srv.id}
                        onClick={() => void handleRefreshMcp(srv)}
                        className="min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer studio-btn-hover disabled:opacity-45"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${inspectingMcpId === srv.id ? 'animate-spin' : ''}`} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleMcp(srv.id)}
                      className="min-h-[44px] px-3 rounded-xl text-[11px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor: srv.enabled ? 'var(--accent)' : 'var(--bg-elevated)',
                        color: srv.enabled ? 'var(--accent-fg)' : 'var(--text-muted)',
                      }}
                    >
                      {srv.enabled ? 'On' : 'Off'}
                    </button>

                    {!srv.isBuiltIn && (
                      <button
                        type="button"
                        aria-label={`Remove ${srv.name}`}
                        onClick={() => onDeleteMcpServer(srv.id)}
                        className="min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer studio-btn-hover"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--danger)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {srv.errorMessage && (
                  <div className="text-[10.5px]" style={{ color: 'var(--danger)' }}>
                    {srv.errorMessage}
                  </div>
                )}

                {expanded && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {srv.tools.map((t) => (
                      <div
                        key={t.name}
                        className="rounded-xl border px-2.5 py-2"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                      >
                        <div className="text-[10.5px] font-mono font-semibold" style={{ color: 'var(--accent)' }}>
                          {t.name}
                        </div>
                        {t.description && (
                          <div className="text-[10px] leading-snug mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {t.description}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Copy MeshBridge MCP Endpoint Config */}
        <div
          className="rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-input)' }}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-semibold">Direct MCP Endpoint (8 Free 3D + Live Scene Tools)</div>
            <div className="text-[10px] font-mono truncate" style={{ color: 'var(--text-muted)' }}>
              {typeof window !== 'undefined'
                ? `${window.location.origin}/api/mcp/meshbridge?session=${bridgeSessionId}`
                : `/api/mcp/meshbridge?session=${bridgeSessionId}`}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyMcpSnippet()}
            className="min-h-[44px] px-3 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer studio-btn-hover"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
          >
            {copiedConfig ? <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} /> : <Copy className="w-3.5 h-3.5" />}
            {copiedConfig ? 'Copied Config' : 'Copy MCP Config'}
          </button>
        </div>
      </div>
    </div>
  );
}
