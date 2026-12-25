import { useEffect, useMemo, useState } from "react";
import {
  FlatList, Pressable, StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  Activity, Bell, Brain, Calculator, Compass, FileText, FolderOpen, Globe,
  Grid2X2, Home, Image as ImageIcon, Link2, Lock, Mail, MessageCircle,
  Palette, PenTool, QrCode, Search, Settings2, Trophy, Type, X, Zap,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { tools } from "@ping-world/catalogue";
import { DEFAULT_PREFERENCES, normalizePreferences, resolveAdaptiveLayout } from "@ping-world/core";
import type { UserPreferences } from "../../packages/core/src/preferences";
import type { RuntimeCapabilities } from "@ping-world/core";
import { brand } from "@ping-world/tokens";
import { PRODUCT } from "@ping-world/config";
import type { ToolDefinition } from "@ping-world/catalogue";
import { createMobileFeedbackPort } from "./src/platform/feedback";
import { mobilePreferences } from "./src/platform/preferences";
import type { FeedbackPort } from "../../packages/contracts/src";
import { InteractionProvider } from "./src/platform/InteractionProvider";

const iconMap: Record<string, LucideIcon> = {
  "audio-lines": Activity, bell: Bell, brain: Brain, calculator: Calculator,
  compass: Compass, "file-text": FileText, globe: Globe, image: ImageIcon,
  link: Link2, lock: Lock, mail: Mail, "message-circle": MessageCircle,
  palette: Palette, "pen-tool": PenTool, "qr-code": QrCode, trophy: Trophy,
  type: Type, zap: Zap,
};

type Tab = "home" | "tools" | "library" | "settings";
const MOBILE_RUNTIME: RuntimeCapabilities = {
  platform: "mobile",
  available: new Set(),
  reducedMotion: false,
  reducedTransparency: false,
  memoryClass: "standard",
  input: new Set<"touch" | "pointer" | "keyboard" | "pen">(["touch"]),
};

const tabs: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "tools", label: "Tools", icon: Grid2X2 },
  { id: "library", label: "Library", icon: FolderOpen },
  { id: "settings", label: "Settings", icon: Settings2 },
];

function ToolCard({ tool, onPress, width, feedback }: { tool: ToolDefinition; onPress: () => void; width: number; feedback: FeedbackPort }) {
  const Icon = iconMap[tool.icon] ?? FileText;
  const ready = tool.platforms.mobile === "available";
  return (
    <Pressable onPress={() => { feedback.vibrate?.(10); onPress(); }} accessibilityRole="button" accessibilityLabel={`${tool.title}. ${ready ? "Ready" : "Planned"}.`} accessibilityHint="Opens this tool integration overview." style={({ pressed }) => [styles.toolCard, { width }, pressed && styles.pressed]}>
      <View style={styles.toolCardTop}>
        <View style={[styles.toolIcon, { backgroundColor: `${tool.accent}20` }]}>
          <Icon size={19} color={tool.accent} strokeWidth={1.8} />
        </View>
        <View style={[styles.statusPill, ready ? styles.statusReady : styles.statusPlanned]}>
          <Text style={[styles.statusText, ready ? styles.readyText : styles.plannedText]}>{ready ? "READY" : "PLANNED"}</Text>
        </View>
      </View>
      <Text numberOfLines={1} style={styles.toolTitle}>{tool.title}</Text>
      <Text numberOfLines={2} style={styles.toolDescription}>{tool.description}</Text>
      <Text style={styles.toolCategory}>{tool.category.toUpperCase()}</Text>
    </Pressable>
  );
}

function AppContent() {
  const { width, height } = useWindowDimensions();
  const layout = resolveAdaptiveLayout({ width, height }, MOBILE_RUNTIME);
  const [tab, setTab] = useState<Tab>("home");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ToolDefinition | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(() => normalizePreferences(DEFAULT_PREFERENCES));
  const mobileFeedback = useMemo(() => createMobileFeedbackPort(() => preferences), [preferences]);

  useEffect(() => {
    let active = true;
    void mobilePreferences.load().then((value) => {
      if (active) setPreferences(value);
    });
    return () => { active = false; };
  }, []);
  const columns = layout.columns;
  const horizontalPadding = width >= 700 ? 28 : 18;
  const gap = 11;
  const cardWidth = (width - horizontalPadding * 2 - gap * (columns - 1)) / columns;

  const visibleTools = useMemo(() => tools.filter((tool) => {
    const term = query.trim().toLowerCase();
    return !term || [tool.title, tool.description, tool.category, tool.tag].some((value) => value.toLowerCase().includes(term));
  }), [query]);

  const renderTool = ({ item }: { item: ToolDefinition }) => (
    <ToolCard tool={item} width={cardWidth} feedback={mobileFeedback} onPress={() => setSelected(item)} />
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}><Globe size={19} color="#c4a6ff" /></View>
          <View><Text style={styles.brandName}>{PRODUCT.name}</Text><Text style={styles.brandTag}>YOUR WORLD OF TOOLS</Text></View>
        </View>
        <View style={styles.bellButton} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Bell size={18} color="#aeb5d3" /></View>
      </View>

      {selected ? (
        <View style={styles.detail}>
          <Pressable style={styles.backButton} onPress={() => setSelected(null)}><X size={16} color="#aeb5d3" /><Text style={styles.backText}>Close tool overview</Text></Pressable>
          <View style={[styles.toolIcon, styles.detailIcon, { backgroundColor: `${selected.accent}20` }]}>
            {(() => { const Icon = iconMap[selected.icon] ?? FileText; return <Icon size={25} color={selected.accent} />; })()}
          </View>
          <Text style={styles.eyebrow}>TOOL OVERVIEW</Text>
          <Text style={styles.detailTitle}>{selected.title}</Text>
          <Text style={styles.detailDescription}>{selected.description}</Text>
          <View style={styles.detailNotice}>
            <Text style={styles.detailNoticeTitle}>Mobile integration is in progress</Text>
            <Text style={styles.detailNoticeText}>The mobile workspace is being established first. This tool will become available here as its native workflow and processing engine are connected.</Text>
          </View>
          <Text style={styles.detailFoot}>The existing web version remains available.</Text>
        </View>
      ) : tab === "home" || tab === "tools" ? (
        <>
          <View style={styles.hero}>
            <Text style={styles.eyebrow}>YOUR DIGITAL WORKSPACE</Text>
            <Text style={styles.heroTitle}>{tab === "home" ? "Make room for more." : "Explore your tools."}</Text>
            <Text style={styles.heroSubtitle}>Create, edit and get things done, wherever you are.</Text>
          </View>
          <View style={styles.searchWrap}>
            <Search size={17} color="#7f88ad" />
            <TextInput value={query} onChangeText={setQuery} placeholder="Search tools and utilities" accessibilityLabel="Search tools and utilities" placeholderTextColor="#777f9f" style={styles.searchInput} returnKeyType="search" />
            {query.length > 0 && <Pressable onPress={() => setQuery("")}><X size={16} color="#8e96b7" /></Pressable>}
          </View>
          <View style={styles.sectionHeader}>
            <View><Text style={styles.sectionTitle}>All tools</Text><Text style={styles.sectionSubtitle}>Your tools, in one place</Text></View>
            <Text style={styles.countText}>{visibleTools.length} TOOLS</Text>
          </View>
          <FlatList
            style={{ flex: 1 }}
            key={columns}
            data={visibleTools}
            keyExtractor={(item) => item.id}
            renderItem={renderTool}
            numColumns={columns}
            columnWrapperStyle={columns > 1 ? { gap, paddingHorizontal: horizontalPadding } : undefined}
            contentContainerStyle={{ paddingHorizontal: columns === 1 ? horizontalPadding : 0, paddingBottom: 28, gap }}
            showsVerticalScrollIndicator={false}
          />
        </>
      ) : tab === "library" ? (
        <View style={styles.emptyState}><FolderOpen size={28} color="#b18aff" /><Text style={styles.emptyTitle}>Your library</Text><Text style={styles.emptyText}>Saved projects, recent files and exports will appear here when local storage and file workflows are connected.</Text></View>
      ) : (
        <View style={styles.emptyState}><Settings2 size={28} color="#b18aff" /><Text style={styles.emptyTitle}>Settings</Text><Text style={styles.emptyText}>Appearance, privacy, storage, device capabilities and accessibility controls are being prepared.</Text><Text style={styles.settingValue}>Theme · {preferences.appearance.theme}</Text><Text style={styles.settingValue}>Sound · {preferences.feedback.soundEnabled ? "On" : "Off"}</Text><Text style={styles.settingValue}>Haptics · {preferences.feedback.hapticsEnabled ? "On" : "Off"}</Text><Text style={styles.settingValue}>Processing · Local-first when supported</Text></View>
      )}

      {!selected && (
        <View style={styles.bottomTabs}>
          {tabs.map(({ id, label, icon: Icon }) => (
            <Pressable key={id} onPress={() => { mobileFeedback.vibrate?.(6); setTab(id); setQuery(""); }} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} style={styles.tabButton}>
              <Icon size={19} color={tab === id ? "#b995ff" : "#7780a3"} />
              <Text style={[styles.tabLabel, tab === id && styles.tabLabelActive]}>{label}</Text>
              {tab === id && <View style={styles.tabIndicator} />}
            </Pressable>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><InteractionProvider><AppContent /></InteractionProvider></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: brand.color.background },
  header: { minHeight: 64, paddingHorizontal: 19, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "rgba(143,151,255,.12)" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: { width: 34, height: 34, borderRadius: 11, borderWidth: 1, borderColor: "rgba(152,92,255,.55)", backgroundColor: "rgba(152,92,255,.16)", alignItems: "center", justifyContent: "center" },
  brandName: { color: brand.color.text, fontSize: 16, fontWeight: "700" },
  brandTag: { color: "#777fa7", fontSize: 7, letterSpacing: 1.4, marginTop: 2 },
  bellButton: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: "rgba(143,151,255,.14)", alignItems: "center", justifyContent: "center" },
  hero: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 18 },
  eyebrow: { color: "#858eaf", fontSize: 9, fontWeight: "700", letterSpacing: 1.7 },
  heroTitle: { color: brand.color.text, fontSize: 28, fontWeight: "800", letterSpacing: -1, marginTop: 8 },
  heroSubtitle: { color: "#929abc", fontSize: 11, marginTop: 6 },
  searchWrap: { height: 43, marginHorizontal: 19, paddingHorizontal: 12, borderWidth: 1, borderColor: "rgba(143,151,255,.15)", borderRadius: 11, flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: "rgba(255,255,255,.025)" },
  searchInput: { flex: 1, color: "#f8f9ff", fontSize: 11, paddingVertical: 0 },
  sectionHeader: { paddingHorizontal: 20, paddingTop: 23, paddingBottom: 12, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  sectionTitle: { color: brand.color.text, fontSize: 16, fontWeight: "700" },
  sectionSubtitle: { color: "#7f87a9", fontSize: 9, marginTop: 3 },
  countText: { color: "#838bab", fontSize: 8, letterSpacing: 1 },
  toolCard: { minHeight: 148, padding: 13, borderRadius: 13, borderWidth: 1, borderColor: "rgba(143,151,255,.13)", backgroundColor: "#090c23" },
  pressed: { opacity: 0.78, transform: [{ scale: 0.985 }] },
  toolCardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  toolIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  statusPill: { borderRadius: 20, paddingHorizontal: 7, paddingVertical: 4 },
  statusReady: { backgroundColor: "rgba(34,201,133,.12)" },
  statusPlanned: { backgroundColor: "rgba(152,92,255,.14)" },
  statusText: { fontSize: 7, fontWeight: "700", letterSpacing: .5 },
  readyText: { color: "#4de1a2" },
  plannedText: { color: "#c0a8f4" },
  toolTitle: { color: "#f1f2ff", fontSize: 11, fontWeight: "700" },
  toolDescription: { color: "#858eae", fontSize: 8, lineHeight: 13, marginTop: 5 },
  toolCategory: { color: "#70799d", fontSize: 7, letterSpacing: 1, marginTop: 10 },
  bottomTabs: { minHeight: 62, borderTopWidth: 1, borderTopColor: "rgba(143,151,255,.14)", backgroundColor: "#050719", flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingBottom: 2 },
  tabButton: { minWidth: 58, height: 54, alignItems: "center", justifyContent: "center", gap: 4 },
  tabLabel: { color: "#7780a3", fontSize: 8, fontWeight: "600" },
  tabLabelActive: { color: brand.color.primary },
  tabIndicator: { position: "absolute", top: 0, width: 24, height: 2, borderRadius: 2, backgroundColor: brand.color.primary },
  detail: { flex: 1, paddingHorizontal: 22, paddingTop: 24 },
  backButton: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 26 },
  backText: { color: "#aeb5d3", fontSize: 10 },
  detailIcon: { width: 48, height: 48, borderRadius: 14, marginBottom: 20 },
  detailTitle: { color: "#f8f9ff", fontSize: 27, fontWeight: "800", marginTop: 9 },
  detailDescription: { color: "#929abc", fontSize: 12, lineHeight: 19, marginTop: 8 },
  detailNotice: { marginTop: 28, padding: 15, borderRadius: 12, borderWidth: 1, borderColor: "rgba(152,92,255,.25)", backgroundColor: "rgba(152,92,255,.08)" },
  detailNoticeTitle: { color: "#e1d5ff", fontSize: 11, fontWeight: "700" },
  detailNoticeText: { color: "#a4a9c5", fontSize: 10, lineHeight: 16, marginTop: 6 },
  detailFoot: { color: "#747d9e", fontSize: 9, marginTop: 18 },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 35, gap: 12 },
  emptyTitle: { color: "#f8f9ff", fontSize: 21, fontWeight: "800" },
  emptyText: { color: "#929abc", fontSize: 11, lineHeight: 18, textAlign: "center" },
  settingValue: { width: "100%", color: "#b8bfdb", fontSize: 10, padding: 13, borderTopWidth: 1, borderTopColor: "rgba(143,151,255,.12)" },
});
