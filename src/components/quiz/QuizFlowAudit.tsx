'use client';

import { useMemo, useState } from 'react';
import {
  analyzeQuizFlow,
  type QuizDraftQuestion,
} from '@ping-world/core';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, GitBranch } from 'lucide-react';

interface QuizFlowAuditProps {
  questions: readonly QuizDraftQuestion[];
}

export default function QuizFlowAudit({ questions }: QuizFlowAuditProps) {
  const [expanded, setExpanded] = useState(false);
  const analysis = useMemo(() => analyzeQuizFlow(questions), [questions]);
  const questionById = useMemo(
    () => new Map(questions.map((question) => [String(question.id ?? ''), question])),
    [questions],
  );
  const hasIssues = analysis.hasCycle || analysis.unreachableQuestionIds.length > 0;

  return (
    <section
      aria-labelledby='quiz-flow-audit-title'
      className='rounded-2xl border border-white/10 bg-white/[0.035] p-4 space-y-3'
    >
      <div className='flex items-center justify-between gap-3'>
        <div className='flex min-w-0 items-center gap-2'>
          <GitBranch className='h-4 w-4 shrink-0 text-pw-primary' />
          <div className='min-w-0'>
            <h3 id='quiz-flow-audit-title' className='text-xs font-bold text-pw-text'>
              Logic & flow check
            </h3>
            <p className='text-[10px] text-pw-muted'>
              {analysis.edges.length} possible transitions · {questions.length} questions
            </p>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold ${hasIssues ? 'bg-amber-400/10 text-amber-300' : 'bg-emerald-400/10 text-emerald-300'}`}
          role='status'
        >
          {hasIssues ? <AlertTriangle className='h-3 w-3' /> : <CheckCircle2 className='h-3 w-3' />}
          {hasIssues ? 'Needs attention' : 'No structural issues'}
        </span>
      </div>

      {analysis.hasCycle && (
        <p className='rounded-lg border border-amber-400/20 bg-amber-400/5 p-2 text-[11px] leading-relaxed text-amber-200'>
          A route can return to an earlier question and create a loop. Review the branching destinations before saving.
        </p>
      )}
      {analysis.unreachableQuestionIds.length > 0 && (
        <p className='rounded-lg border border-amber-400/20 bg-amber-400/5 p-2 text-[11px] leading-relaxed text-amber-200'>
          These questions cannot be reached from the start: {analysis.unreachableQuestionIds.join(', ')}.
        </p>
      )}
      {!hasIssues && (
        <p className='text-[11px] leading-relaxed text-pw-muted'>
          Every question is reachable from the start and the possible transitions contain no structural cycle. Preview the assessment to verify each answer-dependent route.
        </p>
      )}

      <button
        type='button'
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className='inline-flex min-h-8 items-center gap-1.5 text-[11px] font-semibold text-pw-primary hover:text-pw-text'
      >
        {expanded ? 'Hide flow details' : 'Inspect flow'}
        {expanded ? <ChevronUp className='h-3.5 w-3.5' /> : <ChevronDown className='h-3.5 w-3.5' />}
      </button>

      {expanded && (
        <ol className='space-y-2 border-t border-white/10 pt-3'>
          {questions.map((question, index) => {
            const id = String(question.id ?? '');
            const outgoing = analysis.edges.filter((edge) => edge.from === id);
            const unreachable = analysis.unreachableQuestionIds.includes(id);
            return (
              <li
                key={id || index}
                className={`rounded-lg border p-2.5 ${unreachable ? 'border-amber-400/25 bg-amber-400/5' : 'border-white/5 bg-black/10'}`}
              >
                <div className='flex items-start justify-between gap-3'>
                  <div className='min-w-0'>
                    <p className='text-[10px] font-mono text-pw-muted'>
                      {index === 0 ? 'START' : `QUESTION ${index + 1}`} · {id || 'missing ID'}
                    </p>
                    <p className='mt-0.5 truncate text-xs font-medium text-pw-text'>
                      {String(question.text ?? '').trim() || 'Logic step'}
                    </p>
                  </div>
                  {unreachable && <span className='text-[9px] font-bold text-amber-300'>UNREACHABLE</span>}
                </div>
                <div className='mt-2 flex flex-wrap gap-1.5'>
                  {outgoing.length ? outgoing.map((edge) => {
                    const target = questionById.get(edge.to);
                    const targetIndex = questions.findIndex((item) => String(item.id) === edge.to);
                    return (
                      <span
                        key={edge.to}
                        className='rounded-md bg-pw-primary/10 px-2 py-1 text-[9px] text-pw-muted'
                      >
                        {edge.kind === 'next' ? 'Next' : 'Branch'} → Q{targetIndex + 1}: {String(target?.text ?? '').slice(0, 32) || edge.to}
                      </span>
                    );
                  }) : (
                    <span className='text-[9px] text-pw-muted'>No outgoing question route · ends here</span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
