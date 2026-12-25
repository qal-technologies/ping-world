"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, AudioLines, Bell, Brain, Calculator, CheckCircle2, Clock3, Compass,
  FileText, FolderOpen, Globe, Grid2X2, Home, ImageIcon, Link2, Lock, Mail,
  MessageCircle, Palette, PenTool, QrCode, Search, Settings2, Trophy, Type, X, Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { tools } from "@ping-world/catalogue";
import type { ToolDefinition } from "@ping-world/catalogue";
import { PRODUCT } from "@ping-world/config";
import { DEFAULT_PREFERENCES, normalizePreferences } from "@ping-world/core";
import type { UserPreferences } from "@ping-world/core";
import { createBrowserPreferencesPort, createWebFeedbackPort, installWebFeedbackUnlock } from "@ping-world/platform-web";
import { InteractionProvider } from "./platform/InteractionProvider";
import WordCounterTool from "./tools/WordCounterTool";

const iconMap: Record<string, LucideIcon> = {
  "audio-lines": AudioLines, bell: Bell, brain: Brain, calculator: Calculator,
  compass: Compass, "file-text": FileText, globe: Globe, image: ImageIcon,
  link: Link2, lock: Lock, mail: Mail, "message-circle": MessageCircle,
  palette: Palette, "pen-tool": PenTool, "qr-code": QrCode, trophy: Trophy,
  type: Type, zap: Zap,
};

type Section = "overview" | "tools" | "workspace" | "settings";

const navigation: { id: Section; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", icon: Home },
  { id: "tools", label: "All tools", icon: Grid2X2 },
  { id: "workspace", label: "Workspace", icon: FolderOpen },
  { id: "settings", label: "Settings", icon: Settings2 },
];

function ToolMark({ tool }: { tool: ToolDefinition }) {
  const Icon = iconMap[tool.icon] ?? FileText;
  return <span className="tool-mark" style={{ color: tool.accent, background: `${tool.accent}18` }}><Icon size={19} strokeWidth={1.8} /></span>;
}

export default function App() {
  const [preferences, setPreferences] = useState<UserPreferences>(() => normalizePreferences(DEFAULT_PREFERENCES));
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const preferencesRef = useRef(preferences);
  const preferencesPort = useMemo(() => createBrowserPreferencesPort(), []);
  const feedback = useMemo(() => createWebFeedbackPort(() => preferencesRef.current), []);
  const [section, setSection] = useState<Section>("overview");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ToolDefinition | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void preferencesPort.load().then((value) => {
      if (active) {
        preferencesRef.current = value;
        setPreferences(value);
      }
    });
    const cleanup = installWebFeedbackUnlock(feedback);
    return () => { active = false; cleanup(); };
  }, [feedback, preferencesPort]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === "Escape" && selected) setSelected(null);
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [selected]);

  const persistPreferences = (next: UserPreferences) => {
    setPreferences(next);
    preferencesRef.current = next;
    setSettingsError(null);
    void preferencesPort.save(next).catch(() => setSettingsError("Your settings could not be saved on this device."));
  };

  const filteredTools = useMemo(() => tools.filter((tool) => {
    const term = query.trim().toLowerCase();
    return !term || [tool.title, tool.description, tool.category, tool.tag].some((value) => value.toLowerCase().includes(term));
  }), [query]);

  const title = section === "overview" ? "Your workspace" : navigation.find((item) => item.id === section)?.label ?? "Workspace";

  return (
    <InteractionProvider>
    <div className="desktop-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-symbol"><span /></div>
          <div><strong>{PRODUCT.name}</strong><small>{PRODUCT.tagline.toUpperCase()}</small></div>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button key={id} aria-current={section === id ? "page" : undefined} className={section === id ? "nav-item active" : "nav-item"} onClick={() => { feedback.vibrate?.(7); setSection(id); setSelected(null); }}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {id === "tools" && <span className="nav-count">{tools.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-card">
            <span className="status-dot" />
            <div><strong>Desktop workspace</strong><small>Native tools planned</small></div>
          </div>
          <div className="user-chip"><div className="user-avatar">PW</div><div><strong>{PRODUCT.developer.name}</strong><small>Personal workspace</small></div></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Ping World</span><span className="crumb-separator">/</span><strong>{selected?.title ?? title}</strong></div>
          <div className="topbar-actions">
            <div className="search-box"><Search size={16} /><input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tools..." aria-label="Search tools" /></div>
            <span className="icon-button" aria-hidden="true"><Bell size={17} /></span>
            <button className="icon-button" aria-label="Settings" onClick={() => setSection("settings")}><Settings2 size={17} /></button>
          </div>
        </header>

        <div className="content-scroll">
          {selected ? selected.id === "word-counter" ? (
            <WordCounterTool onBack={() => setSelected(null)} />
          ) : (
            <section className="detail-view">
              <button className="back-button" onClick={() => setSelected(null)}><ArrowLeft size={16} /> Back to tools</button>
              <div className="detail-card">
                <ToolMark tool={selected} />
                <span className="eyebrow">TOOL OVERVIEW</span>
                <h1>{selected.title}</h1>
                <p>{selected.description}</p>
                <div className="availability"><span className="availability-live">Web version available</span><span className="availability-planned">Desktop integration planned</span></div>
                <div className="notice-panel"><Clock3 size={18} /><div><strong>Desktop engine integration is next</strong><p>This workspace shell is ready. The tool's processing engine and native file workflows will be connected in a later implementation pass.</p></div></div>
              </div>
            </section>
          ) : section === "overview" || section === "tools" ? (
            <>
              <section className="welcome-row">
                <div><div className="eyebrow">YOUR DIGITAL WORKSPACE</div><h1>{section === "overview" ? "Everything, in its place." : "Explore your tools."}</h1><p>A focused workspace for creating, editing and getting things done.</p></div>
                <div className="date-chip"><span className="status-dot" /> Desktop workspace</div>
              </section>
              <section className="metrics-row">
                <div className="metric-card"><span className="metric-icon purple"><Grid2X2 size={17} /></span><div><strong>{tools.length}</strong><small>Tools in catalogue</small></div></div>
                <div className="metric-card"><span className="metric-icon cyan"><CheckCircle2 size={17} /></span><div><strong>Web</strong><small>Existing tools online</small></div></div>
                <div className="metric-card"><span className="metric-icon amber"><Clock3 size={17} /></span><div><strong>In progress</strong><small>Native integrations</small></div></div>
              </section>
              <section className="section-heading"><div><h2>{section === "overview" ? "Your tools" : "All tools"}</h2><p>Choose a tool to view its integration status.</p></div><span className="result-count">{filteredTools.length} tools</span></section>
              <div className="tool-grid">
                {filteredTools.map((tool) => (
                  <button className="tool-card" key={tool.id} onClick={() => { feedback.vibrate?.(10); setSelected(tool); }} aria-label={`${tool.title}. ${tool.platforms.desktop === "available" ? "Ready" : "Desktop integration planned"}.`}>
                    <div className="tool-card-top"><ToolMark tool={tool} /><span className={tool.platforms.desktop === "available" ? "status-pill live" : "status-pill planned"}>{tool.platforms.desktop === "available" ? "Ready" : "Planned"}</span></div>
                    <h3>{tool.title}</h3><p>{tool.description}</p>
                    <div className="tool-card-foot"><span>{tool.category}</span><span className="open-mark">↗</span></div>
                  </button>
                ))}
              </div>
            </>
          ) : section === "workspace" ? (
            <section className="empty-state"><span className="empty-icon"><FolderOpen size={25} /></span><h1>Your workspace is ready.</h1><p>Saved projects, recent files and ongoing tasks will appear here as their local engines are connected.</p><button className="primary-button" onClick={() => setSection("tools")}>Browse tools</button></section>
          ) : (
            <section className="settings-view">
              <div className="settings-heading"><span className="empty-icon"><Settings2 size={25} /></span><div><h1>Workspace settings</h1><p>Control feedback and privacy preferences for this device.</p></div></div>
              <button type="button" className="settings-row" aria-pressed={preferences.feedback.soundEnabled} onClick={() => persistPreferences({ ...preferences, feedback: { ...preferences.feedback, soundEnabled: !preferences.feedback.soundEnabled } })}><span><strong>Sound feedback</strong><small>Subtle Web Audio cues after the first user gesture.</small></span><b>{preferences.feedback.soundEnabled ? "ON" : "OFF"}</b></button>
              <button type="button" className="settings-row" aria-pressed={preferences.feedback.hapticsEnabled} onClick={() => persistPreferences({ ...preferences, feedback: { ...preferences.feedback, hapticsEnabled: !preferences.feedback.hapticsEnabled } })}><span><strong>Haptic feedback</strong><small>Use vibration when this device supports it.</small></span><b>{preferences.feedback.hapticsEnabled ? "ON" : "OFF"}</b></button>
              <button type="button" className="settings-row" aria-pressed={preferences.privacy.preferLocalProcessing} onClick={() => persistPreferences({ ...preferences, privacy: { ...preferences.privacy, preferLocalProcessing: !preferences.privacy.preferLocalProcessing } })}><span><strong>Prefer local processing</strong><small>Keep supported file and media work on this device.</small></span><b>{preferences.privacy.preferLocalProcessing ? "ON" : "OFF"}</b></button>
              <div className="settings-row"><span><strong>Appearance</strong><small>Current workspace theme</small></span><b>Ping World dark</b></div>
              {settingsError && <p className="settings-error" role="alert">{settingsError}</p>}
            </section>
          )}
          <footer className="footer-note"><span>{PRODUCT.name}</span><span>Hybrid workspace · {PRODUCT.version}</span></footer>
        </div>
      </main>
      {selected && <button className="detail-dismiss" aria-label="Close details" onClick={() => setSelected(null)}><X size={17} /></button>}
    </div>
    </InteractionProvider>
  );
}
