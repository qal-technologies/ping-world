'use client';

import { useEffect, useMemo, useState } from 'react';
import { useNavigoRouter } from '@/lib/navigo';
import { ArrowLeft, Radio, Users, ListOrdered, ShieldCheck, LockKeyhole } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAppContext } from '@/context/AppContext';
import { HybridStorage } from '@/lib/storage-utils';
import { prepareQuizForLiveRoom, resolveLiveQuizRoomConfiguration, type PreparedLiveQuizSnapshot } from '@ping-world/core';
import type { Quiz } from '@ping-world/contracts';

type SetupState =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; message: string }
  | { status: 'ready'; quiz: Quiz; snapshot: PreparedLiveQuizSnapshot };

export default function QuizLiveWorkspacePage() {
  const router = useNavigoRouter();
  const { user, isLoading: isAuthLoading } = useAppContext();
  const [quizId, setQuizId] = useState('');
  const [setup, setSetup] = useState<SetupState>({ status: 'loading' });
  const [roomTitle, setRoomTitle] = useState('');
  const [questionTimer, setQuestionTimer] = useState('30');
  const [revealPolicy, setRevealPolicy] = useState<'host' | 'timer' | 'all_answered'>('host');
  const [advancePolicy, setAdvancePolicy] = useState<'host' | 'all_seen' | 'after_delay'>('host');
  const [purpose, setPurpose] = useState<'competition' | 'teaching' | 'examination'>('competition');
  const [leaderboardVisibility, setLeaderboardVisibility] = useState<'hidden' | 'participants' | 'host_only' | 'after_finish'>('participants');
  const [allowReactions, setAllowReactions] = useState(false);
  const [rankBySpeedOnTie, setRankBySpeedOnTie] = useState(false);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('quizId') || '';
    setQuizId(id);
    if (!id) setSetup({ status: 'empty' });
  }, []);

  useEffect(() => {
    if (isAuthLoading || !quizId) return;
    let active = true;
    const load = async () => {
      if (!user?.id) {
        setSetup({ status: 'error', message: 'Sign in with the account that owns this quiz to prepare a live room.' });
        return;
      }
      setSetup({ status: 'loading' });
      try {
        const quiz = await HybridStorage.getQuiz(quizId);
        if (!active) return;
        if (!quiz) {
          setSetup({ status: 'error', message: 'This quiz could not be found. Return to Quiz and refresh your saved assessments.' });
          return;
        }
        const ownerId = String((quiz as any).userId || (quiz as any).user_id || (quiz as any).ownerId || '');
        if (!ownerId || ownerId !== user.id) {
          setSetup({ status: 'error', message: 'Only the quiz owner can prepare this assessment for a live room.' });
          return;
        }
        if (!(quiz as any).is_synced) {
          setSetup({ status: 'error', message: 'Sync this quiz to your account before preparing a live room.' });
          return;
        }
        const prepared = prepareQuizForLiveRoom({
          id: quiz.id,
          title: quiz.title,
          description: quiz.description,
          type: quiz.type,
          questions: (quiz.questions || []) as Parameters<typeof prepareQuizForLiveRoom>[0]['questions'],
          questionGroupOrder: quiz.questionGroupOrder,
        });
        if (!prepared.ok) {
          setSetup({
            status: 'error',
            message:
              prepared.reason === 'branched_quiz_not_supported'
                ? 'This quiz contains branching or logic routes. Live rooms require every participant to follow the same question sequence, so remove branching before going live.'
                : 'This quiz is not ready for a live session. Check that it has a title and questions with unique IDs.',
          });
          return;
        }
        setRoomTitle(quiz.title);
        setSetup({ status: 'ready', quiz, snapshot: prepared.snapshot });
      } catch (error) {
        if (!active) return;
        setSetup({
          status: 'error',
          message: error instanceof Error ? error.message : 'Could not prepare this quiz for a live session.',
        });
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [isAuthLoading, quizId, user?.id]);

  const totalGroups = setup.status === 'ready' ? setup.snapshot.groups.length : 0;
  const timerSeconds = questionTimer.trim() ? Number(questionTimer) : null;
  const timerIsValid = timerSeconds === null || (Number.isInteger(timerSeconds) && timerSeconds >= 5 && timerSeconds <= 600);
  const revealLabel = revealPolicy === 'host' ? 'Host decides' : revealPolicy === 'timer' ? 'When timer ends' : 'When everyone answers';
  const advanceLabel = advancePolicy === 'host' ? 'Host decides' : advancePolicy === 'all_seen' ? 'When everyone has seen the answer' : 'After a short delay';
  const roomConfiguration = useMemo(() => {
    try {
      return {
        value: resolveLiveQuizRoomConfiguration({
          purpose,
          questionDurationSeconds: timerSeconds,
          revealPolicy,
          advancePolicy,
          leaderboardVisibility,
          allowReactions,
          rankBySpeedOnTie,
        }),
        error: null as string | null,
      };
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : 'The room settings are invalid.',
      };
    }
  }, [purpose, timerSeconds, revealPolicy, advancePolicy, leaderboardVisibility, allowReactions, rankBySpeedOnTie]);
  return (
    <main className='mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8'>
      <div className='mb-6 flex flex-wrap items-center justify-between gap-3'>
        <Button variant='ghost' onClick={() => router.push('/quiz')} className='gap-2 text-pw-muted hover:text-white'>
          <ArrowLeft className='h-4 w-4' /> Back to Quiz
        </Button>
        <div className='flex items-center gap-2 rounded-full border border-pw-primary/25 bg-pw-primary/10 px-3 py-1.5 text-xs font-semibold text-pw-primary'>
          <Radio className='h-4 w-4' /> Live Rooms
        </div>
      </div>

      <header className='mb-7 max-w-3xl'>
        <p className='mb-2 text-xs font-bold uppercase tracking-[0.18em] text-pw-cyan'>Quizzable · Live workspace</p>
        <h1 className='font-display text-3xl font-bold tracking-tight sm:text-4xl'>Prepare a live room</h1>
        <p className='mt-2 text-sm leading-6 text-pw-muted'>
          A separate workspace for hosted sessions, shared question progression and live audience controls. Your saved quiz remains unchanged.
        </p>
      </header>

      {setup.status === 'loading' && (
        <Card className='border-white/10 bg-pw-surface/60 p-6 text-sm text-pw-muted'>Loading quiz and preparing its shared question sequence…</Card>
      )}

      {setup.status === 'empty' && (
        <Card className='border-white/10 bg-pw-surface/60 p-6 sm:p-7'>
          <div className='flex items-start gap-3'>
            <Radio className='mt-0.5 h-5 w-5 shrink-0 text-pw-primary' />
            <div className='min-w-0'>
              <h2 className='font-semibold'>Choose an assessment to host</h2>
              <p className='mt-1 max-w-2xl text-sm leading-6 text-pw-muted'>
                Open Quiz, choose a synchronized assessment without branching, and use its Go Live action to prepare a shared session here. Saved quizzes remain unchanged.
              </p>
              <Button onClick={() => router.push('/quiz')} className='mt-4'>Browse quizzes</Button>
              <p className='mt-4 text-xs leading-5 text-pw-muted'>
                Room history and active-room management will appear here after persistent room storage and secure realtime access are connected.
              </p>
            </div>
          </div>
        </Card>
      )}

      {setup.status === 'error' && (
        <Card className='border-pw-danger/25 bg-pw-surface/60 p-6'>
          <div className='flex items-start gap-3'>
            <ShieldCheck className='mt-0.5 h-5 w-5 shrink-0 text-pw-danger' />
            <div>
              <h2 className='font-semibold'>Cannot prepare this live room</h2>
              <p className='mt-1 text-sm leading-6 text-pw-muted'>{setup.message}</p>
              <Button onClick={() => router.push('/quiz')} className='mt-4'>Return to Quiz</Button>
            </div>
          </div>
        </Card>
      )}

      {setup.status === 'ready' && (
        <div className='grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.72fr)]'>
          <section className='space-y-5'>
            <Card className='border-white/10 bg-pw-surface/60 p-5 sm:p-6'>
              <div className='mb-4 flex flex-wrap items-start justify-between gap-3'>
                <div>
                  <p className='text-xs font-semibold uppercase tracking-wider text-pw-muted'>Source assessment</p>
                  <h2 className='mt-1 text-xl font-bold'>{setup.quiz.title}</h2>
                  <p className='mt-1 text-sm text-pw-muted'>{setup.snapshot.questions.length} questions · {totalGroups} groups</p>
                </div>
                <span className='rounded-full border border-pw-success/25 bg-pw-success/10 px-2.5 py-1 text-xs font-semibold text-pw-success'>Sequence ready</span>
              </div>
              <label className='mb-2 block text-xs font-semibold text-pw-muted' htmlFor='live-room-title'>Room title</label>
              <Input id='live-room-title' value={roomTitle} onChange={(event) => setRoomTitle(event.target.value)} maxLength={100} />
              <div className='mt-5 space-y-2'>
                <div className='flex items-center justify-between gap-3'>
                  <h3 className='text-sm font-semibold'>Question sequence</h3>
                  <span className='text-xs text-pw-muted'>Shared order for all participants</span>
                </div>
                <ol className='space-y-2'>
                  {setup.snapshot.questions.map((question, index) => {
                    const group = setup.snapshot.groups.find((item) => item.questionIds.includes(question.id));
                    const isGroupStart = group?.startIndex === index;
                    return (
                      <li key={question.id} className='flex min-w-0 items-center gap-3 rounded-xl border border-white/8 bg-black/10 px-3 py-3'>
                        <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-pw-primary/12 font-mono text-xs text-pw-primary'>{index + 1}</span>
                        <div className='min-w-0 flex-1'>
                          <p className='truncate text-sm font-medium'>{question.text || 'Untitled question'}</p>
                          <p className='mt-0.5 text-xs text-pw-muted'>{group ? (isGroupStart ? `Group: ${group.id} · ${group.questionIds.length} questions` : `Group: ${group.id}`) : 'Standalone question'} · {question.type || 'Question'}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <p className='text-xs text-pw-muted'>Grouped questions are kept together. Their original relative order and answer associations are preserved.</p>
              </div>
            </Card>
          </section>

          <aside className='space-y-5'>
            <Card className='border-white/10 bg-pw-surface/60 p-5'>
              <h2 className='text-base font-bold'>Session settings</h2>
              <p className='mt-1 text-xs leading-5 text-pw-muted'>These settings are prepared here; they will be persisted when secure room creation is enabled.</p>
              <label className='mt-4 block text-xs font-semibold text-pw-muted' htmlFor='live-question-timer'>Default question timer (seconds)</label>
              <Input id='live-question-timer' inputMode='numeric' value={questionTimer} placeholder='Leave empty for no timer' onChange={(event) => {
                const next = event.target.value.replace(/[^0-9]/g, '').slice(0, 3);
                setQuestionTimer(next);
                if (!next && revealPolicy === 'timer') setRevealPolicy('host');
              }} />
              {!timerIsValid && <p className='mt-1 text-xs text-pw-danger'>Use a timer between 5 and 600 seconds, or leave it empty.</p>}
              <label className='mt-4 block text-xs font-semibold text-pw-muted' htmlFor='live-room-purpose'>Room purpose</label>
              <select id='live-room-purpose' value={purpose} onChange={(event) => {
                const next = event.target.value as typeof purpose;
                setPurpose(next);
                if (next === 'examination') {
                  setLeaderboardVisibility('hidden');
                  setAllowReactions(false);
                } else if (purpose === 'examination') {
                  setLeaderboardVisibility(next === 'teaching' ? 'host_only' : 'participants');
                  setAllowReactions(false);
                }
              }} className='mt-1 h-10 w-full rounded-lg border border-white/10 bg-pw-surface px-3 text-sm'>
                <option value='competition'>Competition</option>
                <option value='teaching'>Teaching</option>
                <option value='examination'>Examination</option>
              </select>
              <label className='mt-4 block text-xs font-semibold text-pw-muted' htmlFor='live-reveal-policy'>Answer reveal</label>
              <select id='live-reveal-policy' value={revealPolicy} onChange={(event) => setRevealPolicy(event.target.value as typeof revealPolicy)} className='mt-1 h-10 w-full rounded-lg border border-white/10 bg-pw-surface px-3 text-sm'>
                <option value='host'>Host decides</option>
                <option value='timer'>When timer ends</option>
                <option value='all_answered'>When everyone answers</option>
              </select>
              <label className='mt-4 block text-xs font-semibold text-pw-muted' htmlFor='live-advance-policy'>Next question</label>
              <select id='live-advance-policy' value={advancePolicy} onChange={(event) => setAdvancePolicy(event.target.value as typeof advancePolicy)} className='mt-1 h-10 w-full rounded-lg border border-white/10 bg-pw-surface px-3 text-sm'>
                <option value='host'>Host decides</option>
                <option value='all_seen'>When everyone has seen the answer</option>
                <option value='after_delay'>After a short delay</option>
              </select>
              <label className='mt-4 block text-xs font-semibold text-pw-muted' htmlFor='live-leaderboard-visibility'>Leaderboard visibility</label>
              <select id='live-leaderboard-visibility' value={leaderboardVisibility} onChange={(event) => setLeaderboardVisibility(event.target.value as typeof leaderboardVisibility)} className='mt-1 h-10 w-full rounded-lg border border-white/10 bg-pw-surface px-3 text-sm'>
                <option value='hidden'>Hidden</option>
                <option value='participants' disabled={purpose === 'examination'}>Visible to participants</option>
                <option value='host_only'>Host only</option>
                <option value='after_finish'>After the room finishes</option>
              </select>
              <label className='mt-4 flex items-center gap-2 text-sm text-pw-muted' htmlFor='live-reactions'>
                <input id='live-reactions' type='checkbox' checked={allowReactions} disabled onChange={(event) => setAllowReactions(event.target.checked)} />
                Allow participant reactions (realtime adapter pending)
              </label>
              <label className='mt-3 flex items-center gap-2 text-sm text-pw-muted' htmlFor='live-speed-tie'>
                <input id='live-speed-tie' type='checkbox' checked={rankBySpeedOnTie} onChange={(event) => setRankBySpeedOnTie(event.target.checked)} />
                Use response time to break score ties
              </label>
              <div className='mt-5 rounded-xl border border-white/10 bg-black/10 p-3'>
                <p className='text-xs font-semibold uppercase tracking-wider text-pw-muted'>Configuration preview</p>
                <p className='mt-2 text-sm font-semibold'>{roomTitle.trim() || setup.quiz.title}</p>
                <p className='mt-1 text-xs text-pw-muted'>Timer: {timerSeconds === null ? 'Off' : timerIsValid ? `${timerSeconds} seconds` : 'Invalid'} · Reveal: {revealLabel}</p>
                <p className='mt-1 text-xs text-pw-muted'>Progression: {advanceLabel}</p>
                <p className='mt-1 text-xs text-pw-muted'>Purpose: {purpose} · Leaderboard: {leaderboardVisibility} · Reactions: {allowReactions ? 'On' : 'Off'}</p>
                <p className='mt-1 text-xs text-pw-muted'>Score tie-break: {rankBySpeedOnTie ? 'Response time' : 'Dense score ties'}</p>
                {roomConfiguration.error && <p className='mt-2 text-xs text-pw-danger'>{roomConfiguration.error}</p>}
              </div>
              <div id='live-room-creation-status' className='mt-5 rounded-xl border border-pw-warning/20 bg-pw-warning/5 p-3'>
                <div className='flex items-start gap-2'>
                  <LockKeyhole className='mt-0.5 h-4 w-4 shrink-0 text-pw-warning' />
                  <p className='text-xs leading-5 text-pw-muted'>Room creation is not activated yet. Persistent room storage, host authorization and private realtime transport must be connected before participants can join safely.</p>
                </div>
              </div>
              <Button disabled className='mt-4 w-full gap-2' aria-describedby='live-room-creation-status' title='Live room creation will be enabled after secure room persistence and realtime access are implemented.'>
                <Radio className='h-4 w-4' /> Create live room
              </Button>
            </Card>
            <div className='grid grid-cols-2 gap-3'>
              <Card className='border-white/10 bg-pw-surface/50 p-4'>
                <Users className='mb-2 h-5 w-5 text-pw-cyan' />
                <p className='text-sm font-semibold'>Host + audience</p>
                <p className='mt-1 text-xs text-pw-muted'>Separate permissions and views</p>
              </Card>
              <Card className='border-white/10 bg-pw-surface/50 p-4'>
                <ListOrdered className='mb-2 h-5 w-5 text-pw-primary' />
                <p className='text-sm font-semibold'>Shared sequence</p>
                <p className='mt-1 text-xs text-pw-muted'>Stable question and group indices</p>
              </Card>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
