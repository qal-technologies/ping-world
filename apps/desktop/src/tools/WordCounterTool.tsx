"use client";

import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Clock3, Copy, FileText, Hash, Type, Trash2 } from "lucide-react";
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
  const [notice, setNotice] = useState("");
  const deferredText = useDeferredValue(text);
  const stats = useMemo(() => analyzeText(deferredText), [deferredText]);

  const copySummary = async () => {
    const summary = [
      `Words: ${stats.words}`,
      `Characters: ${stats.characters}`,
      `Characters without whitespace: ${stats.charactersWithoutWhitespace}`,
      `Sentences: ${stats.sentences}`,
      `Paragraphs: ${stats.paragraphs}`,
      `Reading time: ${duration(stats.readingTimeSeconds)}`,
      `Speaking time: ${duration(stats.speakingTimeSeconds)}`,
      `Average words per sentence: ${stats.averageWordsPerSentence}`,
      `Complexity estimate: ${stats.complexity}`,
      `Frequent terms: ${stats.topKeywords.map(({ word, count }) => `${word} (${count})`).join(", ") || "—"}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(summary);
      setNotice("Analysis copied to clipboard.");
    } catch {
      setNotice("Clipboard access is unavailable in this session.");
    }
  };

  return (
    <section className="detail-view word-counter-workspace">
      <button className="back-button" onClick={onBack}><ArrowLeft size={16} /> Back to tools</button>
      <div className="word-counter-heading">
        <div className="eyebrow">CONTENT TOOL · LOCAL PROCESSING</div>
        <h1>Text analyzer</h1>
        <p>Inspect word count, structure and reading estimates as you write. Your text stays on this device.</p>
      </div>
      <div className="word-counter-layout">
        <section className="word-counter-editor">
          <div className="word-counter-label"><label htmlFor="desktop-word-counter">Your text</label><span>{text.length.toLocaleString()} / {MAX_TEXT_LENGTH.toLocaleString()}</span></div>
          <textarea id="desktop-word-counter" value={text} maxLength={MAX_TEXT_LENGTH} onChange={(event) => setText(event.target.value)} placeholder="Paste or type your text here…" spellCheck />
          <div className="word-counter-editor-foot"><span>{deferredText !== text ? "Updating analysis…" : "Processed locally"}</span><span>{stats.letters.toLocaleString()} letters · {stats.numbers.toLocaleString()} numbers</span></div>
        </section>
        <aside className="word-counter-results">
          <div className="word-counter-actions">
            <button onClick={() => void copySummary()} disabled={!text.trim()}><Copy size={14} /> Copy analysis</button>
            <button onClick={() => { setText(""); setNotice("Text cleared."); }} disabled={!text}><Trash2 size={14} /> Clear</button>
          </div>
          <div className="word-counter-metrics">
            <Metric icon={<Hash size={14} />} label="Words" value={stats.words} />
            <Metric icon={<Type size={14} />} label="Characters" value={stats.characters} />
            <Metric icon={<FileText size={14} />} label="Sentences" value={stats.sentences} />
            <Metric icon={<FileText size={14} />} label="Paragraphs" value={stats.paragraphs} />
          </div>
          <div className="word-counter-panel">
            <h2><Clock3 size={15} /> Time estimates</h2>
            <div className="word-counter-time-grid"><div><small>Reading · 200 WPM</small><strong>{duration(stats.readingTimeSeconds)}</strong></div><div><small>Speaking · 130 WPM</small><strong>{duration(stats.speakingTimeSeconds)}</strong></div></div>
          </div>
          <div className="word-counter-panel">
            <h2>Text structure</h2>
            <Stat label="Characters without spaces" value={stats.charactersWithoutWhitespace.toLocaleString()} />
            <Stat label="Average words per sentence" value={stats.averageWordsPerSentence.toString()} />
            <Stat label="Longest sentence" value={`${stats.longestSentenceWords} words`} />
            <Stat label="Average word length" value={`${stats.averageWordLength} characters`} />
            <Stat label="Complexity estimate" value={stats.complexity} />
            <p className="word-counter-footnote">A lightweight structural estimate, not a formal readability score.</p>
          </div>
          <div className="word-counter-panel">
            <h2>Frequent terms</h2>
            {stats.topKeywords.length ? <div className="word-counter-keywords">{stats.topKeywords.map((item) => <span key={item.word}>{item.word} <b>{item.count}</b></span>)}</div> : <p className="word-counter-empty">Frequent terms will appear as you type.</p>}
          </div>
          {notice && <p className="word-counter-notice" role="status">{notice}</p>}
        </aside>
      </div>
    </section>
  );
}

function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return <div className="word-counter-metric"><span>{icon}{label}</span><strong>{value.toLocaleString()}</strong></div>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="word-counter-stat"><span>{label}</span><strong>{value}</strong></div>;
}
