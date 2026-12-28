import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { getClientIp, isRateLimited } from '@/lib/rate-limiter';
import { checkSharedRateLimit } from '@/lib/shared-rate-limiter';
import { readJsonObjectWithinLimit } from '@/lib/api-auth';
import { normalizeQuizCustomUrl, validateQuizDraft, type QuizDraftQuestion } from '@ping-world/core';
import { getRequestUser } from '@/lib/api-auth';
import { verifyQuizAccessToken } from '@/lib/quiz/private-access-token';
import {
  readQuizTierEntitlements,
  resolveQuizPrivacySettings,
} from '@/lib/quiz/quiz-privacy';
import { unpackPingWorldMediaUrl } from '@/lib/quiz/quiz-piping';
import { PRO_APPEARANCE } from '@ping-world/config';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const ip = getClientIp(request);
  if (isRateLimited(ip, 'api:public-quiz', 60, 60_000).limited) {
    return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
  }
  try {
    const { id } = await context.params;
    const ownerUsername = request.nextUrl.searchParams.get('owner');
    const isQuizUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        id,
      );
    if (!isQuizUuid && !ownerUsername)
      return NextResponse.json(
        { error: 'Assessment not found.' },
        { status: 404 },
      );
    const admin = getSupabaseAdmin();
    let query = admin.from('quizzes').select('*');
    if (isQuizUuid && !ownerUsername) {
      query = query.eq('id', id);
    } else {
      query = query.eq('custom_id', id);
      if (ownerUsername) {
        const { data: profile } = await admin
          .from('profiles')
          .select('id')
          .eq('username', ownerUsername)
          .maybeSingle();
        if (!profile?.id)
          return NextResponse.json(
            { error: 'Assessment not found.' },
            { status: 404 },
          );
        query = query.eq('user_id', profile.id);
      }
    }
    const { data: row, error } = await query.maybeSingle();
    if (
      error ||
      !row ||
      (row.expires_at && new Date(row.expires_at).getTime() < Date.now())
    ) {
      return NextResponse.json(
        { error: 'Assessment not found or expired.' },
        { status: 404 },
      );
    }
    const ownerEntitlements = await readQuizTierEntitlements(
      admin,
      row.user_id,
    );
    if (!isQuizUuid && !ownerEntitlements.pro) {
      return NextResponse.json(
        { error: 'This custom assessment URL is no longer active.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    let settings =
      row.settings && typeof row.settings === 'object' ? row.settings : {};
    settings = await resolveQuizPrivacySettings(
      admin,
      { id: row.id, user_id: row.user_id },
      settings,
      ownerEntitlements,
    );
    if (settings.moderationStatus === 'under_review') {
      return NextResponse.json(
        { error: 'This assessment is paused while it is reviewed.' },
        { status: 423, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const isPrivate = Boolean(settings.isPrivate);
    const accessToken = request.headers.get('x-quiz-access-token');
    const accessGranted =
      !isPrivate || Boolean(verifyQuizAccessToken(accessToken, row.id));
    if (isPrivate && !accessGranted) {
      return NextResponse.json(
        {
          code: 'PRIVATE_ACCESS_REQUIRED',
          error: 'Private assessment access is required.',
          quiz: {
            id: row.id,
            title: row.title || settings.title || 'Assessment',
            description: row.description || settings.description || '',
            type: row.type || settings.type || 'quiz',
            questions: [],
            isPrivate: true,
          },
        },
        { status: 423, headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    const questions = Array.isArray(row.questions) ? row.questions : [];
    const sanitizedQuestions = questions.map(
      (question: Record<string, unknown>) => {
        const maxSize =
          ownerEntitlements.pro ? 50
          : ownerEntitlements.quiz ? 15
          : 5;
        const configuredSize = Number(question.maxFileSize);
        const safeTypes =
          !ownerEntitlements.quiz ?
            (typeof question.allowedTypes === 'string' ?
              question.allowedTypes
                .split(',')
                .map((type) => type.trim())
                .filter(
                  (type) =>
                    type &&
                    type !== '.' &&
                    !type.toLowerCase().endsWith('.zip') &&
                    !type.toLowerCase().startsWith('video/') &&
                    !type.toLowerCase().startsWith('audio/'),
                )
                .join(',')
            : '') || 'image/*,.pdf,.doc,.docx,.txt,.json,application/json'
          : question.allowedTypes;
        return {
          ...question,
          ...(typeof safeTypes === 'string' ? { allowedTypes: safeTypes } : {}),
          maxFileSize: Math.min(
            Number.isFinite(configuredSize) && configuredSize > 0 ?
              configuredSize
            : maxSize,
            maxSize,
          ),
          correctIndex: null,
        };
      },
    );
    const columns = { ...row };
    delete columns.settings;
    delete columns.responses;
    delete columns.user_id;
    delete columns.custom_id;
    // Settings contain owner-only data (private-key hash, allowlist, moderation
    // metadata, etc.). Only expose quiz-taking settings and an access flag.
    const publicSettings = { ...settings } as Record<string, unknown>;
    delete publicSettings.privateKey;
    delete publicSettings.privateKeyHash;
    delete publicSettings.allowedParticipantUsernames;
    delete publicSettings.publicResponsesId;
    delete publicSettings.moderationStatus;
    delete publicSettings.moderationPausedAt;
    const publicAppearance =
      ownerEntitlements.pro &&
      typeof settings.publicAppearance === 'string' &&
      PRO_APPEARANCE.styles.some((style) => style.id === settings.publicAppearance)
        ? settings.publicAppearance
        : null;
    delete publicSettings.publicAppearance;
    const safeQuiz = {
      ...columns,
      ...publicSettings,
      id: row.id,
      title: row.title || settings.title || 'Assessment',
      description: row.description || settings.description || '',
      type: row.type || settings.type || 'quiz',
      questions: sanitizedQuestions,
      endScreen: row.endScreen || settings.endScreen,
      customUrl:
        ownerEntitlements.pro ?
          normalizeQuizCustomUrl(row.custom_id) ?? normalizeQuizCustomUrl(settings.customUrl) ?? ''
        : '',
      responsesPublicId:
        typeof settings.publicResponsesId === 'string' ?
          settings.publicResponsesId
        : '',
      isPrivate,
      accessGranted,
      fromPremium: ownerEntitlements.quiz,
      publicAppearance,
      responses: [],
    };
    return NextResponse.json(
      { quiz: safeQuiz },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    console.error('[api/quizzes] Public quiz read failed.');
    return NextResponse.json(
      { error: 'Assessment is temporarily unavailable.' },
      { status: 503 },
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const rateLimit = await checkSharedRateLimit(request, 'api:quiz-save', 30, 60_000);
  if (rateLimit.limited) {
    const retryAfter = Math.max(1, Math.ceil((rateLimit.reset - Date.now()) / 1000));
    return NextResponse.json(
      { error: 'Too many assessment saves. Try again shortly.', retryAfter },
      { status: 429, headers: { 'Retry-After': String(retryAfter), 'Cache-Control': 'no-store' } },
    );
  }

  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return NextResponse.json({ error: 'Invalid assessment.' }, { status: 400 });
    }

    const body = await readJsonObjectWithinLimit(request, 5 * 1024 * 1024);
    if (body.id !== id) {
      return NextResponse.json({ error: 'Assessment identity does not match the request.' }, { status: 400 });
    }

    const type = body.type === 'survey' ? 'survey' : body.type === 'quiz' ? 'quiz' : null;
    const questions = Array.isArray(body.questions) ? body.questions : [];
    if (!type || questions.length > 500) {
      return NextResponse.json({ error: 'Assessment type or question count is invalid.' }, { status: 422 });
    }

    const validation = validateQuizDraft({
      title: typeof body.title === 'string' ? body.title : '',
      type,
      questions: questions as QuizDraftQuestion[],
    });
    if (!validation.valid) {
      return NextResponse.json(
        { error: 'Review the assessment before saving.', issues: validation.issues.slice(0, 40) },
        { status: 422 },
      );
    }

    const customId = typeof body.custom_id === 'string' ? body.custom_id.trim().toLowerCase() : '';
    if (customId && !/^[a-z0-9_-]{3,40}$/.test(customId)) {
      return NextResponse.json({ error: 'Custom assessment links must be 3–40 letters, numbers, underscores or hyphens.' }, { status: 422 });
    }

    const admin = getSupabaseAdmin();
    const { data: existing, error: existingError } = await admin
      .from('quizzes')
      .select('id,user_id,settings')
      .eq('id', id)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing && existing.user_id !== user.id) {
      return NextResponse.json({ error: 'You cannot edit this assessment.' }, { status: 403 });
    }
    const ownerEntitlements = await readQuizTierEntitlements(admin, user.id);

    const incomingSettings =
      body.settings && typeof body.settings === 'object' && !Array.isArray(body.settings)
        ? { ...(body.settings as Record<string, unknown>) }
        : {};
    if (Object.prototype.hasOwnProperty.call(incomingSettings, 'customUrl')) {
      const normalizedCustomUrl = normalizeQuizCustomUrl(incomingSettings.customUrl);
      if (ownerEntitlements.pro && normalizedCustomUrl) {
        incomingSettings.customUrl = normalizedCustomUrl;
      } else {
        delete incomingSettings.customUrl;
      }
    }
    const selectedPublicAppearance = incomingSettings.publicAppearance;
    if (
      !ownerEntitlements.pro ||
      typeof selectedPublicAppearance !== 'string' ||
      !PRO_APPEARANCE.styles.some((style) => style.id === selectedPublicAppearance)
    ) {
      delete incomingSettings.publicAppearance;
    }
    // Moderation state is owned by the server. A stale offline draft must not
    // be able to unpause a quiz that was reported and paused for review.
    if (existing?.settings?.moderationStatus === 'under_review') {
      incomingSettings.moderationStatus = 'under_review';
      incomingSettings.moderationPausedAt = existing.settings.moderationPausedAt;
    } else {
      delete incomingSettings.moderationStatus;
      delete incomingSettings.moderationPausedAt;
    }

    const expiresAt = typeof body.expires_at === 'string' && body.expires_at
      ? new Date(body.expires_at)
      : null;
    if (body.expires_at && (!expiresAt || !Number.isFinite(expiresAt.getTime()))) {
      return NextResponse.json({ error: 'Assessment expiry must be a valid date.' }, { status: 422 });
    }

    const payload = {
      id,
      user_id: user.id,
      title: String(body.title).trim().slice(0, 200),
      description: typeof body.description === 'string' ? body.description.slice(0, 10_000) : '',
      type,
      questions,
      responses: Array.isArray(body.responses) ? body.responses.slice(0, 5000) : [],
      canGoBack: body.canGoBack !== false,
      showScore: body.showScore === true,
      hasTimer: typeof body.hasTimer === 'boolean' ? body.hasTimer : false,
      correctOption: body.correctOption === true,
      correctOptionDes: body.correctOptionDes === 'in-question' ? 'in-question' : 'in-result',
      randomizeOptions: body.randomizeOptions === true,
      randomizeQuestions: body.randomizeQuestions === true,
      allowRetry: body.allowRetry === true,
      enforceSecurity: body.enforceSecurity === true,
      enforceIdentity: body.enforceIdentity === true,
      endScreen: body.endScreen && typeof body.endScreen === 'object' && !Array.isArray(body.endScreen)
        ? body.endScreen
        : {},
      expires_at: expiresAt?.toISOString() ?? null,
      custom_id: customId || null,
      settings: incomingSettings,
      updated_at: new Date().toISOString(),
    };

    const { error: saveError } = await admin.from('quizzes').upsert(payload, { onConflict: 'id' });
    if (saveError) {
      if (saveError.code === '23505') {
        return NextResponse.json({ error: 'That custom assessment link is already in use.' }, { status: 409 });
      }
      if (saveError.code === '23514') {
        return NextResponse.json({ error: 'Your current plan has reached its saved-assessment limit.' }, { status: 403 });
      }
      throw saveError;
    }

    return NextResponse.json(
      { success: true, id, updatedAt: payload.updated_at },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof Error && error.message === 'PAYLOAD_TOO_LARGE') {
      return NextResponse.json({ error: 'Assessment is too large to save.' }, { status: 413 });
    }
    if (error instanceof Error && error.message === 'INVALID_BODY') {
      return NextResponse.json({ error: 'Assessment request must be a JSON object.' }, { status: 400 });
    }
    console.error('[api/quizzes] Save failed:', error instanceof Error ? error.message.slice(0, 300) : 'unknown');
    return NextResponse.json({ error: 'Could not save this assessment.' }, { status: 503 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401 },
    );
  try {
    const { id } = await context.params;
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        id,
      )
    ) {
      return NextResponse.json(
        { error: 'Invalid assessment.' },
        { status: 400 },
      );
    }
    const admin = getSupabaseAdmin();
    const { data: quiz, error: readError } = await admin
      .from('quizzes')
      .select('id,questions,settings')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (readError || !quiz)
      return NextResponse.json(
        { error: 'Assessment not found.' },
        { status: 404 },
      );
    const [
      { data: responses, error: responsesError },
      { data: attempts, error: attemptsError },
    ] = await Promise.all([
      admin.from('quiz_responses').select('answers').eq('quiz_id', id),
      admin.from('quiz_attempts').select('answers').eq('quiz_id', id),
    ]);
    if (responsesError || attemptsError) throw responsesError || attemptsError;
    const answerMediaPaths = (value: unknown): unknown[] => {
      if (!value || typeof value !== 'object') return [];
      const answer = value as { fileUrl?: unknown; answerHistory?: unknown };
      const history =
        Array.isArray(answer.answerHistory) ? answer.answerHistory : [];
      return [
        answer.fileUrl,
        ...history.flatMap((revision) =>
          revision && typeof revision === 'object' ?
            [(revision as { fileUrl?: unknown }).fileUrl]
          : [],
        ),
      ];
    };
    const responsePaths = (responses || []).flatMap(
      (row: { answers?: unknown }) =>
        Array.isArray(row.answers) ? row.answers.flatMap(answerMediaPaths) : [],
    );
    const attemptPaths = (attempts || []).flatMap(
      (row: { answers?: unknown }) =>
        row.answers && typeof row.answers === 'object' ?
          Object.entries(row.answers as Record<string, unknown>)
            .filter(([key]) => !key.startsWith('__'))
            .flatMap(([, answer]) => answerMediaPaths(answer))
        : [],
    );
    const questionPaths = (
      Array.isArray(quiz.questions) ?
        quiz.questions
      : []).flatMap((value: unknown) => {
      if (!value || typeof value !== 'object') return [];
      const question = value as {
        imageUrl?: unknown;
        uploadUrl?: unknown;
        options?: unknown;
      };
      const options = Array.isArray(question.options) ? question.options : [];
      return [
        question.imageUrl,
        question.uploadUrl,
        ...options.flatMap((option) =>
          option && typeof option === 'object' ?
            [
              (option as { imageUrl?: unknown }).imageUrl,
              (option as { uploadUrl?: unknown }).uploadUrl,
            ]
          : [],
        ),
      ];
    });
    const brandingPaths = [
      quiz.settings?.branding?.image,
      quiz.settings?.branding?.icon,
    ];
    const objectPath = (value: unknown, bucket: string) => {
      if (typeof value !== 'string' || value.startsWith('data:')) return null;
      const unpacked = unpackPingWorldMediaUrl(value).url || value;
      if (!unpacked.startsWith('http')) return unpacked;
      try {
        const path = new URL(unpacked).pathname;
        const marker = `/object/public/${bucket}/`;
        const signedMarker = `/object/sign/${bucket}/`;
        const index = Math.max(
          path.indexOf(marker),
          path.indexOf(signedMarker),
        );
        return index < 0 ? null : (
            decodeURIComponent(
              path.slice(
                index +
                  (path.startsWith(marker, index) ?
                    marker.length
                  : signedMarker.length),
              ),
            )
          );
      } catch {
        return null;
      }
    };
    const responseMedia = [...responsePaths, ...attemptPaths]
      .map((path) => objectPath(path, 'quiz-response-media'))
      .filter((path): path is string => Boolean(path?.startsWith(`${id}/`)));
    const setterMedia = [...questionPaths, ...brandingPaths]
      .map((path) => objectPath(path, 'quiz-media'))
      .filter((path): path is string =>
        Boolean(path?.startsWith(`${user.id}/${id}/`)),
      );
    if (responseMedia.length) {
      const { error } = await admin.storage
        .from('quiz-response-media')
        .remove([...new Set(responseMedia)]);
      if (error) throw error;
    }
    if (setterMedia.length) {
      const { error } = await admin.storage
        .from('quiz-media')
        .remove([...new Set(setterMedia)]);
      if (error) throw error;
    }
    const { error: notificationError } = await admin
      .from('notification_batches')
      .delete()
      .eq('resource_id', id);
    if (notificationError) throw notificationError;
    const { error: attemptDeleteError } = await admin
      .from('quiz_attempts')
      .delete()
      .eq('quiz_id', id);
    if (attemptDeleteError) throw attemptDeleteError;
    const { error: responseDeleteError } = await admin
      .from('quiz_responses')
      .delete()
      .eq('quiz_id', id);
    if (responseDeleteError) throw responseDeleteError;
    const { error } = await admin
      .from('quizzes')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);
    if (error) throw error;
    return NextResponse.json(
      { success: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error(
      '[api/quizzes] Delete failed:',
      error instanceof Error ? error.message : 'unknown',
    );
    return NextResponse.json(
      { error: 'Could not delete assessment.' },
      { status: 503 },
    );
  }
}
