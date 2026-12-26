'use client';

import { Card } from '@/components/ui/card';
import { BarChart2, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  QuizAnalytics,
  QuizAnalyticsQuestion,
} from '@ping-world/core';

interface QuizAnalyticsPanelQuiz {
  type?: string;
  surveyType?: string;
  questions: readonly QuizAnalyticsQuestion[];
  responsesActiveCount?: number;
  responsesPollTruncated?: boolean;
  responsesPollResults?: Array<{
    questionId: string;
    options: Array<{ label: string; votes: number }>;
  }>;
}

interface QuizAnalyticsPanelProps {
  quiz: QuizAnalyticsPanelQuiz;
  analytics: QuizAnalytics;
  showAnalytics: boolean;
  onToggle: () => void;
}

export function QuizAnalyticsPanel({
  quiz,
  analytics,
  showAnalytics,
  onToggle,
}: QuizAnalyticsPanelProps) {
  const {
    totalParticipants,
    totalPass,
    totalFail,
    timeouts,
    violations,
    completions,
    selfSubmits,
    quits,
    categoryStats,
    countriesCount,
    bestTaker,
    worstTaker,
    surveyStats,
    passPct,
    topFailedQuestion,
    mostAttemptedSurveyQ,
    mostSkippedSurveyQ,
    isQuizType,
    isPollType,
    isProTier,
  } = analytics;

  return (
                        <Card className='p-3 sm:p-4 bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl space-y-4 shadow-xl'>
                          <div className='flex items-center justify-between border-b border-white/5 p-1 pb-2'>
                            <span className='text-xs font-bold uppercase tracking-wider text-pw-primary flex items-center gap-2'>
                              <BarChart2 className='h-4 w-4' />{' '}
                              {isQuizType ?
                                'Quiz Analytics'
                              : 'Survey Response Analytics'}
                            </span>
  
                            <div className='flex items-center gap-2'>
                              <span className='text-[10px] font-mono text-pw-muted'>
                                {totalParticipants}{' '}
                                {isQuizType ? 'Takers' : 'Respondents'}
                              </span>
                              <ChevronDown
                                onClick={() => onToggle()}
                                className={cn(
                                  'cursor-pointer w-4 h-4 text-pw-muted hover:text-white transition-transform',
                                  showAnalytics && 'rotate-180',
                                )}
                              />
                            </div>
                          </div>
  
                          {showAnalytics && (
                            <div className='space-y-4 pt-1'>
                              {/* Quiz Type Specific Pass/Fail Analytics */}
                              {isQuizType ?
                                <>
                                  <div className='space-y-1.5'>
                                    <div className='flex justify-between text-xs font-mono font-bold'>
                                      <span className='text-pw-success'>
                                        {totalPass} Correct ({passPct}%)
                                      </span>
                                      <span className='text-pw-danger'>
                                        {totalFail} Failed ({100 - passPct}%)
                                      </span>
                                    </div>
                                    <div className='w-full bg-white/10 h-2.5 rounded-full overflow-hidden flex'>
                                      <div
                                        style={{ width: `${passPct}%` }}
                                        className='bg-pw-success h-full transition-all duration-300'
                                      />
                                      <div
                                        style={{ width: `${100 - passPct}%` }}
                                        className='bg-pw-danger h-full transition-all duration-300'
                                      />
                                    </div>
                                  </div>
  
                                  {/* Metrics Grid */}
                                  <div className='grid grid-cols-2 sm:grid-cols-5 gap-2 text-center'>
                                    <div className='p-2.5 bg-white/5 rounded-xl border border-white/5'>
                                      <span className='text-[8px] font-bold uppercase text-pw-muted block'>
                                        Full Finishes
                                      </span>
                                      <span className='text-lg font-bold font-mono text-pw-cyan'>
                                        {completions}
                                      </span>
                                    </div>
                                    <div className='p-2.5 bg-white/5 rounded-xl border border-white/5'>
                                      <span className='text-[8px] font-bold uppercase text-pw-muted block'>
                                        Timeouts
                                      </span>
                                      <span className='text-lg font-bold font-mono text-pw-warning'>
                                        {timeouts}
                                      </span>
                                    </div>
                                    <div className='p-2.5 bg-white/5 rounded-xl border border-white/5'>
                                      <span className='text-[8px] font-bold uppercase text-pw-muted block'>
                                        Violations
                                      </span>
                                      <span className='text-lg font-bold font-mono text-pw-danger'>
                                        {violations}
                                      </span>
                                    </div>
                                    <div className='p-2.5 bg-white/5 rounded-xl border border-white/5'>
                                      <span className='text-[8px] font-bold uppercase text-pw-muted block'>
                                        Self-Submits
                                      </span>
                                      <span className='text-lg font-bold font-mono text-pw-primary'>
                                        {selfSubmits}
                                      </span>
                                    </div>
                                    <div className='p-2.5 bg-white/5 rounded-xl border border-white/5'>
                                      <span className='text-[8px] font-bold uppercase text-pw-muted block'>
                                        Quits
                                      </span>
                                      <span className='text-lg font-bold font-mono text-pw-danger'>
                                        {quits}
                                      </span>
                                    </div>
                                  </div>
  
                                  {/* Participant Performance Leaders */}
                                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs'>
                                    <div className='p-2.5 rounded-xl bg-white/5 border border-white/5 space-y-1'>
                                      <span className='text-[9px] text-pw-muted uppercase font-bold block'>
                                        Top Scoring Participant
                                      </span>
                                      <span className='font-bold text-pw-success block truncate'>
                                        {bestTaker.name} ({bestTaker.score} pts)
                                      </span>
                                    </div>
                                    <div className='p-2.5 rounded-xl bg-white/5 border border-white/5 space-y-1'>
                                      <span className='text-[9px] text-pw-muted uppercase font-bold block'>
                                        Lowest Scoring Participant
                                      </span>
                                      <span className='font-bold text-pw-danger block truncate'>
                                        {worstTaker.name} ({worstTaker.score} pts)
                                      </span>
                                    </div>
                                  </div>
  
                                  {/* Most Failed Question & Top Wrong Choice */}
                                  {topFailedQuestion &&
                                    topFailedQuestion.incorrect > 0 && (
                                      <div className='p-3 rounded-xl bg-pw-danger/10 border border-pw-danger/20 text-xs space-y-1.5'>
                                        <span className='text-[9px] font-bold uppercase text-pw-danger block'>
                                          Most Missed Question
                                        </span>
                                        <p className='font-bold text-white line-clamp-1'>
                                          &quot;{topFailedQuestion.text}&quot;
                                        </p>
                                        <div className='flex items-center justify-between text-[10px] text-pw-muted font-mono flex-wrap gap-1'>
                                          <span>
                                            Missed {topFailedQuestion.incorrect}{' '}
                                            times out of{' '}
                                            {topFailedQuestion.correct +
                                              topFailedQuestion.incorrect}{' '}
                                            attempts
                                          </span>
                                          {Object.keys(
                                            topFailedQuestion.wrongChoices || {},
                                          ).length > 0 && (
                                            <span className='text-pw-danger font-bold'>
                                              Top Wrong Option:{' '}
                                              {
                                                Object.entries(
                                                  topFailedQuestion.wrongChoices,
                                                ).sort(
                                                  (a, b) =>
                                                    (b[1] as number) -
                                                    (a[1] as number),
                                                )[0][0]
                                              }
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    )}
  
                                  {/* Category Performance Analysis */}
                                  {Object.keys(categoryStats).length > 0 && (
                                    <div className='space-y-2 pt-2 border-t border-white/5'>
                                      <span className='text-[10px] font-bold uppercase tracking-wider text-pw-muted block'>
                                        Category Performance Analysis
                                      </span>
                                      <div className='space-y-1.5 max-h-36 overflow-y-auto custom-scrollbar pr-1'>
                                        {Object.entries(categoryStats).map(
                                          ([cat, stat]) => {
                                            const catPassPct =
                                              stat.attempts > 0 ?
                                                Math.round(
                                                  (stat.pass / stat.attempts) *
                                                    100,
                                                )
                                              : 0;
                                            return (
                                              <div
                                                key={cat}
                                                className='p-2 bg-white/5 rounded-xl flex items-center justify-between text-xs'>
                                                <span className='font-bold text-white uppercase text-[10px]'>
                                                  {cat}
                                                </span>
                                                <div className='flex items-center gap-3 font-mono text-[10px]'>
                                                  <span>
                                                    {stat.pass} Pass / {stat.fail}{' '}
                                                    Fail
                                                  </span>
                                                  <span
                                                    className={cn(
                                                      'font-bold',
                                                      catPassPct >= 50 ?
                                                        'text-pw-success'
                                                      : 'text-pw-danger',
                                                    )}>
                                                    {catPassPct}%
                                                  </span>
                                                </div>
                                              </div>
                                            );
                                          },
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </>
                              : /* Survey Specific Response Distribution & Averages */
                                <div className='space-y-3'>
                                  {isPollType && (
                                    <div className='space-y-2 rounded-xl border border-pw-primary/20 bg-pw-primary/5 p-3'>
                                      <div className='flex items-center justify-between'>
                                        <span className='text-xs font-bold text-pw-primary'>
                                          Poll results
                                        </span>
                                        <span className='text-[10px] text-pw-muted'>
                                          {quiz.responsesActiveCount ||
                                            0}{' '}
                                          live attempts excluded
                                        </span>
                                      </div>
                                      {quiz.responsesPollTruncated && (
                                        <p className='text-[10px] text-pw-muted'>
                                          Totals include the newest 1,000
                                          submitted votes.
                                        </p>
                                      )}
                                      {Object.entries(surveyStats).map(
                                        ([questionId, stat]) => {
                                          const serverPoll =
                                            quiz.responsesPollResults?.find(
                                              (result) =>
                                                result.questionId === questionId,
                                            );
                                          const votes =
                                            serverPoll ?
                                              serverPoll.options.map(
                                                (option) =>
                                                  [
                                                    option.label,
                                                    option.votes,
                                                  ] as [string, number],
                                              )
                                            : Object.entries(stat.votes).sort(
                                                (a, b) => b[1] - a[1],
                                              );
                                          const totalVotes = votes.reduce(
                                            (sum, [, count]) => sum + count,
                                            0,
                                          );
                                          return (
                                            <div
                                              key={questionId}
                                              className='border-t border-white/10 pt-2'>
                                              <p className='text-xs font-semibold'>
                                                {stat.text}
                                              </p>
                                              {votes.length ?
                                                <div className='mt-1 space-y-1'>
                                                  {votes.map(([label, count]) => (
                                                    <div
                                                      key={label}
                                                      className='flex justify-between gap-2 text-[10px]'>
                                                      <span>{label}</span>
                                                      <span className='text-pw-muted'>
                                                        {count} ·{' '}
                                                        {totalVotes ?
                                                          Math.round(
                                                            (count / totalVotes) *
                                                              100,
                                                          )
                                                        : 0}
                                                        %
                                                      </span>
                                                    </div>
                                                  ))}
                                                </div>
                                              : <p className='mt-1 text-[10px] text-pw-muted'>
                                                  No submitted votes yet.
                                                </p>
                                              }
                                            </div>
                                          );
                                        },
                                      )}
                                    </div>
                                  )}
                                  <div className='grid grid-cols-2 sm:grid-cols-5 gap-2 text-center'>
                                    <div className='p-2.5 bg-white/5 rounded-xl border border-white/5'>
                                      <span className='text-[8px] font-bold uppercase text-pw-muted block'>
                                        Completed
                                      </span>
                                      <span className='text-lg font-bold font-mono text-pw-cyan'>
                                        {completions}
                                      </span>
                                    </div>
                                    <div className='p-2.5 bg-white/5 rounded-xl border border-white/5'>
                                      <span className='text-[8px] font-bold uppercase text-pw-muted block'>
                                        Self-Submits
                                      </span>
                                      <span className='text-lg font-bold font-mono text-pw-primary'>
                                        {selfSubmits}
                                      </span>
                                    </div>
                                    <div className='p-2.5 bg-white/5 rounded-xl border border-white/5'>
                                      <span className='text-[8px] font-bold uppercase text-pw-muted block'>
                                        Timeouts
                                      </span>
                                      <span className='text-lg font-bold font-mono text-pw-warning'>
                                        {timeouts}
                                      </span>
                                    </div>
                                    <div className='p-2.5 bg-white/5 rounded-xl border border-white/5'>
                                      <span className='text-[8px] font-bold uppercase text-pw-muted block'>
                                        Violations
                                      </span>
                                      <span className='text-lg font-bold font-mono text-pw-danger'>
                                        {violations}
                                      </span>
                                    </div>
                                    <div className='p-2.5 bg-white/5 rounded-xl border border-white/5'>
                                      <span className='text-[8px] font-bold uppercase text-pw-muted block'>
                                        Quits
                                      </span>
                                      <span className='text-lg font-bold font-mono text-pw-danger'>
                                        {quits}
                                      </span>
                                    </div>
                                  </div>
  
                                  {/* Survey Most Attempted and Most Skipped Insights */}
                                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs'>
                                    {mostAttemptedSurveyQ && (
                                      <div className='p-2.5 rounded-xl bg-pw-success/10 border border-pw-success/20 space-y-1'>
                                        <span className='text-[9px] text-pw-success uppercase font-bold block'>
                                          Most Attempted Question
                                        </span>
                                        <p className='font-bold text-white line-clamp-1'>
                                          &quot;{mostAttemptedSurveyQ.text}&quot;
                                        </p>
                                        <span className='text-[10px] font-mono text-pw-muted block'>
                                          {mostAttemptedSurveyQ.attempts} out of{' '}
                                          {totalParticipants} respondents (
                                          {Math.round(
                                            (mostAttemptedSurveyQ.attempts /
                                              totalParticipants) *
                                              100,
                                          )}
                                          %)
                                        </span>
                                      </div>
                                    )}
                                    {mostSkippedSurveyQ && (
                                      <div className='p-2.5 rounded-xl bg-pw-warning/10 border border-pw-warning/20 space-y-1'>
                                        <span className='text-[9px] text-pw-warning uppercase font-bold block'>
                                          Most Skipped Question
                                        </span>
                                        <p className='font-bold text-white line-clamp-1'>
                                          &quot;{mostSkippedSurveyQ.text}&quot;
                                        </p>
                                        <span className='text-[10px] font-mono text-pw-muted block'>
                                          {mostSkippedSurveyQ.skipped} skipped (
                                          {Math.round(
                                            (mostSkippedSurveyQ.skipped /
                                              totalParticipants) *
                                              100,
                                          )}
                                          %)
                                        </span>
                                      </div>
                                    )}
                                  </div>
  
                                  <div className='space-y-2 pt-2 border-t border-white/5'>
                                    <span className='text-[10px] font-bold uppercase tracking-wider text-pw-muted block'>
                                      Survey Questions Overview (
                                      {quiz.questions.length})
                                    </span>
                                    <div className='space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar'>
                                      {quiz.questions.map(
                                        (quest, qIdx) => (
                                          <div
                                            key={quest.id}
                                            className='p-2 bg-white/5 rounded-xl text-xs flex items-center justify-between gap-2'>
                                            <div className='min-w-0 flex-1'>
                                              <p className='font-bold text-white truncate'>
                                                Q{qIdx + 1}: {quest.text}
                                              </p>
                                              <span className='text-[9px] text-pw-muted uppercase font-mono'>
                                                Type: {quest.type}
                                              </span>
                                            </div>
                                            {quest.category && (
                                              <span className='px-2 py-0.5 rounded-full text-[8px] font-bold uppercase bg-pw-primary/10 text-pw-primary border border-pw-primary/20 shrink-0'>
                                                {quest.category}
                                              </span>
                                            )}
                                          </div>
                                        ),
                                      )}
                                    </div>
                                  </div>
                                </div>
                              }
  
                              {/* Geographic Locations Breakdown Tags */}
                              {Object.keys(countriesCount).length > 0 && (
                                <div className='pt-2 border-t border-white/5 space-y-1.5'>
                                  <div className='flex items-center justify-between'>
                                    <span className='text-[10px] font-bold uppercase tracking-wider text-pw-muted block'>
                                      Participant Locations (
                                      {Object.keys(countriesCount).length})
                                    </span>
                                    {!isProTier && (
                                      <span className='text-[9px] text-pw-warning font-bold'>
                                        Upgrade to Pro for Specific Country
                                        Breakdown
                                      </span>
                                    )}
                                  </div>
                                  <div className='flex items-center flex-wrap gap-1.5'>
                                    {Object.entries(countriesCount).map(
                                      ([loc, cnt], i) => (
                                        <span
                                          key={loc + i}
                                          className='px-2.5 py-1 rounded-lg text-[10px] font-mono bg-white/5 border border-white/10 text-pw-cyan font-bold'>
                                          📍 {loc} ({cnt})
                                        </span>
                                      ),
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </Card>
  );
}
