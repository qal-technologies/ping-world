import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View, Pressable } from "react-native";
import { ArrowLeft, Clock3, Hash, Type, FileText, Trash2 } from "lucide-react-native";
import { analyzeText } from "@ping-world/core";

const MAX_TEXT_LENGTH = 1_000_000;

function duration(seconds: number): string {
  if (!seconds) return "—";
  if (seconds < 60) return `~${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return remaining ? `~${minutes}m ${remaining}s` : `~${minutes}m`;
}

export default function WordCounterTool({ onBack }: { onBack: () => void }) {
  const [text, setText] = useState("");
  const deferredText = useDeferredValue(text);
  const stats = useMemo(() => analyzeText(deferredText), [deferredText]);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Pressable onPress={onBack} accessibilityRole="button" style={styles.back}><ArrowLeft size={16} color="#b8a4e8" /><Text style={styles.backText}>Back to tools</Text></Pressable>
      <Text style={styles.eyebrow}>CONTENT TOOL · LOCAL PROCESSING</Text>
      <Text style={styles.title}>Text analyzer</Text>
      <Text style={styles.subtitle}>Word counts, structure and reading estimates. Your text stays on this device.</Text>

      <View style={styles.editorCard}>
        <View style={styles.editorHeader}><Text style={styles.sectionTitle}>Your text</Text><Text style={styles.counter}>{text.length.toLocaleString()} / {MAX_TEXT_LENGTH.toLocaleString()}</Text></View>
        <TextInput
          value={text}
          onChangeText={setText}
          maxLength={MAX_TEXT_LENGTH}
          multiline
          textAlignVertical="top"
          placeholder="Paste or type your text here…"
          placeholderTextColor="#70799e"
          accessibilityLabel="Text to analyze"
          style={styles.input}
          autoCorrect
        />
        <View style={styles.editorFooter}><Text style={styles.muted}>{deferredText !== text ? "Updating…" : "Processed locally"}</Text><Text style={styles.muted}>{stats.letters} letters · {stats.numbers} numbers</Text></View>
      </View>

      <View style={styles.metrics}>
        <Metric icon={<Hash size={14} color="#b995ff" />} label="Words" value={stats.words} />
        <Metric icon={<Type size={14} color="#22d4fd" />} label="Characters" value={stats.characters} />
        <Metric icon={<FileText size={14} color="#b995ff" />} label="Sentences" value={stats.sentences} />
        <Metric icon={<FileText size={14} color="#22d4fd" />} label="Paragraphs" value={stats.paragraphs} />
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}><Clock3 size={15} color="#22d4fd" />  Time estimates</Text>
        <View style={styles.timeRow}><View><Text style={styles.muted}>Reading · 200 WPM</Text><Text style={styles.timeValue}>{duration(stats.readingTimeSeconds)}</Text></View><View><Text style={styles.muted}>Speaking · 130 WPM</Text><Text style={styles.timeValue}>{duration(stats.speakingTimeSeconds)}</Text></View></View>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Text structure</Text>
        <Stat label="Characters without spaces" value={stats.charactersWithoutWhitespace.toLocaleString()} />
        <Stat label="Average words per sentence" value={String(stats.averageWordsPerSentence)} />
        <Stat label="Longest sentence" value={`${stats.longestSentenceWords} words`} />
        <Stat label="Average word length" value={`${stats.averageWordLength} characters`} />
        <Stat label="Complexity estimate" value={stats.complexity} />
        <Text style={styles.footnote}>A lightweight structural estimate, not a formal readability score.</Text>
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Frequent terms</Text>
        {stats.topKeywords.length ? <View style={styles.keywords}>{stats.topKeywords.map((item) => <View key={item.word} style={styles.keyword}><Text style={styles.keywordText}>{item.word}</Text><Text style={styles.keywordCount}>{item.count}</Text></View>)}</View> : <Text style={styles.muted}>Frequent terms appear here as you type.</Text>}
      </View>

      <Pressable onPress={() => setText("")} disabled={!text} accessibilityRole="button" style={[styles.clearButton, !text && styles.disabled]}><Trash2 size={15} color="#d5c9ee" /><Text style={styles.clearText}>Clear text</Text></Pressable>
    </ScrollView>
  );
}

function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return <View style={styles.metric}><View style={styles.metricLabel}>{icon}<Text style={styles.muted}>{label}</Text></View><Text style={styles.metricValue}>{value.toLocaleString()}</Text></View>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return <View style={styles.stat}><Text style={styles.muted}>{label}</Text><Text style={styles.statValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 36, gap: 12 },
  back: { flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 8 },
  backText: { color: "#b8a4e8", fontSize: 11, fontWeight: "600" },
  eyebrow: { color: "#858eaf", fontSize: 9, fontWeight: "800", letterSpacing: 1.4, marginTop: 5 },
  title: { color: "#f8f9ff", fontSize: 27, fontWeight: "800", letterSpacing: -0.7 },
  subtitle: { color: "#929abc", fontSize: 11, lineHeight: 17, marginBottom: 5 },
  editorCard: { borderWidth: 1, borderColor: "rgba(143,151,255,.14)", borderRadius: 14, padding: 12, backgroundColor: "#090c23" },
  editorHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  sectionTitle: { color: "#f1f2ff", fontSize: 12, fontWeight: "700" },
  counter: { color: "#858eae", fontSize: 9 },
  input: { minHeight: 190, color: "#f8f9ff", fontSize: 12, lineHeight: 19, padding: 11, borderWidth: 1, borderColor: "rgba(143,151,255,.12)", borderRadius: 10, backgroundColor: "rgba(0,0,0,.18)" },
  editorFooter: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 5, marginTop: 9 },
  muted: { color: "#858eae", fontSize: 9, lineHeight: 14 },
  metrics: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8 },
  metric: { width: "48%", padding: 12, borderRadius: 12, borderWidth: 1, borderColor: "rgba(143,151,255,.12)", backgroundColor: "#090c23" },
  metricLabel: { flexDirection: "row", alignItems: "center", gap: 6 },
  metricValue: { color: "#f8f9ff", fontSize: 22, fontWeight: "800", marginTop: 7 },
  panel: { borderWidth: 1, borderColor: "rgba(143,151,255,.12)", borderRadius: 12, padding: 13, backgroundColor: "#090c23", gap: 11 },
  panelTitle: { color: "#e8eaff", fontSize: 12, fontWeight: "700", flexDirection: "row", alignItems: "center" },
  timeRow: { flexDirection: "row", justifyContent: "space-between" },
  timeValue: { color: "#f8f9ff", fontSize: 19, fontWeight: "800", marginTop: 4 },
  stat: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  statValue: { color: "#e8eaff", fontSize: 10, fontWeight: "700", textTransform: "capitalize" },
  footnote: { color: "#777f9f", fontSize: 9, lineHeight: 14 },
  keywords: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  keyword: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 9, borderWidth: 1, borderColor: "rgba(143,151,255,.14)", borderRadius: 8, backgroundColor: "rgba(255,255,255,.03)" },
  keywordText: { color: "#dce0f8", fontSize: 10 },
  keywordCount: { color: "#b995ff", fontSize: 10, fontWeight: "800" },
  clearButton: { minHeight: 42, borderWidth: 1, borderColor: "rgba(143,151,255,.16)", borderRadius: 10, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, backgroundColor: "rgba(255,255,255,.03)" },
  clearText: { color: "#d5c9ee", fontSize: 10, fontWeight: "700" },
  disabled: { opacity: 0.4 },
});
