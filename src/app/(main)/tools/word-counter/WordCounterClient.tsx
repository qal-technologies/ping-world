"use client";

import { useDeferredValue, useMemo, useState } from "react";
import {
  AlignLeft,
  BookOpen,
  Clock,
  Copy,
  FileText,
  Hash,
  Sparkles,
  Trash2,
  Type as TypeIcon,
} from "lucide-react";
import { analyzeText } from "@ping-world/core";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import {cn} from "@/lib/utils";
import { NavigoLink as Link } from '@/lib/navigo';


const MAX_TEXT_LENGTH = 1_000_000;

function formatDuration(seconds: number): string {
  if (seconds === 0) return "—";
  if (seconds < 60) return `~${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return remainingSeconds ? `~${minutes}m ${remainingSeconds}s` : `~${minutes}m`;
}

export default function WordCounterPage() {
  const [text, setText] = useState("");
  const analysisText = useDeferredValue(text);
  const isAnalyzing = analysisText !== text;
  const stats = useMemo(() => analyzeText(analysisText), [analysisText]);

  const handleClear = () => {
    setText("");
    toast.success("Text cleared.");
  };

  const handleCopySummary = async () => {
    const summary = [
      `Words: ${stats.words}`,
      `Characters: ${stats.characters}`,
      `Characters without whitespace: ${stats.charactersWithoutWhitespace}`,
      `Sentences: ${stats.sentences}`,
      `Paragraphs: ${stats.paragraphs}`,
      `Estimated reading time: ${formatDuration(stats.readingTimeSeconds)}`,
      `Estimated speaking time: ${formatDuration(stats.speakingTimeSeconds)}`,
      `Average words per sentence: ${stats.averageWordsPerSentence}`,
      `Text complexity estimate: ${stats.complexity}`,
      `Frequent terms: ${stats.topKeywords.map((item) => `${item.word} (${item.count})`).join(", ") || "—"}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(summary);
      toast.success("Analysis summary copied.");
    } catch {
      toast.error("Clipboard access was unavailable.");
    }
  };

  const complexityLabel = stats.complexity[0].toUpperCase() + stats.complexity.slice(1);

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 min-h-[calc(100vh-64px)] pb-16">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Link
            className='badge mb-3'
            href='/tools?category=content'>
            <FileText className='h-3.5 w-3.5' />
            Utility
          </Link>
          <h1 className='text-3xl md:text-5xl font-extrabold font-display leading-tight mb-4'>
            Word <span className='gradient-text'>Analyzer.</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-pw-muted">
            Unicode-aware word, character and structure analysis. Your text is processed locally in this workspace.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={handleCopySummary}
            disabled={!text.trim()}
            className="h-9 gap-2 border-white/10 bg-white/5 px-3 text-xs"
          >
            <Copy className="h-3.5 w-3.5" /> Copy analysis
          </Button>
          <Button
            variant="outline"
            onClick={handleClear}
            disabled={!text}
            className="h-9 gap-2 border-white/10 bg-white/5 px-3 text-xs"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(19rem,1fr)]">
        <Card className="card-glow min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <label htmlFor="text-analysis-input" className="flex items-center gap-2 text-sm font-semibold">
              <AlignLeft className="h-4 w-4 text-pw-primary" /> Your text
            </label>
            <span className="text-[10px] tabular-nums text-pw-muted">
              {text.length.toLocaleString()} / {MAX_TEXT_LENGTH.toLocaleString()}
            </span>
          </div>
          <textarea
            id="text-analysis-input"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MAX_TEXT_LENGTH}
            placeholder="Paste or type your content here…"
            spellCheck
            className="min-h-[22rem] w-full resize-y rounded-xl border border-white/[0.08] bg-black/20 p-3 text-sm leading-relaxed text-pw-text placeholder:text-pw-muted/50 focus:border-pw-primary/50 focus:outline-none focus:ring-2 focus:ring-pw-primary/15 sm:min-h-[30rem]"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-pw-muted">
            <span>{isAnalyzing ? "Updating analysis…" : "Analysis stays on this device."}</span>
            <span>{stats.letters.toLocaleString()} letters · {stats.numbers.toLocaleString()} numbers</span>
          </div>
        </Card>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Words", value: stats.words, icon: Hash },
              { label: "Characters", value: stats.characters, icon: TypeIcon },
              { label: "Sentences", value: stats.sentences, icon: AlignLeft },
              { label: "Paragraphs", value: stats.paragraphs, icon: BookOpen },
            ].map((metric) => {
              const Icon = metric.icon;
              return (
                <Card key={metric.label} className="min-w-0 border-white/[0.07] bg-white/[0.025] p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-pw-muted">
                    <Icon className="h-3.5 w-3.5" /> {metric.label}
                  </div>
                  <div className="text-2xl font-bold tabular-nums text-pw-text">{metric.value.toLocaleString()}</div>
                </Card>
              );
            })}
          </div>

          <Card className="border-white/[0.07] bg-white/[0.025] p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
              <Clock className="h-4 w-4 text-pw-secondary" /> Time estimates
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[10px] text-pw-muted">Reading · 200 WPM</p>
                <p className="mt-1 text-lg font-bold tabular-nums">{formatDuration(stats.readingTimeSeconds)}</p>
              </div>
              <div>
                <p className="text-[10px] text-pw-muted">Speaking · 130 WPM</p>
                <p className="mt-1 text-lg font-bold tabular-nums">{formatDuration(stats.speakingTimeSeconds)}</p>
              </div>
            </div>
          </Card>

          <Card className="border-white/[0.07] bg-white/[0.025] p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
              <Sparkles className="h-4 w-4 text-pw-primary" /> Text structure
            </h2>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-pw-muted">Characters excluding whitespace</span>
                <strong className="tabular-nums">{stats.charactersWithoutWhitespace.toLocaleString()}</strong>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-pw-muted">Average words per sentence</span>
                <strong className="tabular-nums">{stats.averageWordsPerSentence}</strong>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-pw-muted">Longest sentence</span>
                <strong className="tabular-nums">{stats.longestSentenceWords} words</strong>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-pw-muted">Average word length</span>
                <strong className="tabular-nums">{stats.averageWordLength} characters</strong>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-pw-muted">Complexity estimate</span>
                <strong className={cn(
                  "capitalize",
                  stats.complexity === "simple" && "text-pw-success",
                  stats.complexity === "moderate" && "text-pw-warning",
                  stats.complexity === "complex" && "text-pw-danger",
                )}>{complexityLabel}</strong>
              </div>
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-pw-muted">
              Complexity is a lightweight structural estimate, not a formal readability or grade-level score.
            </p>
          </Card>

          <Card className="border-white/[0.07] bg-white/[0.025] p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
              <Hash className="h-4 w-4 text-pw-secondary" /> Frequent terms
            </h2>
            {stats.topKeywords.length ? (
              <div className="flex flex-wrap gap-2">
                {stats.topKeywords.map((item) => (
                  <span key={item.word} className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px]">
                    {item.word} <strong className="ml-1 text-pw-primary">{item.count}</strong>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-pw-muted">Frequent terms appear here as you type.</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

