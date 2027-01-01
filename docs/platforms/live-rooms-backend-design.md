# Live Rooms — Backend and Realtime Design

Status: implementation blueprint; no production schema changes have been applied.

## Current project constraints verified 2026-12-26

- The connected Supabase project is active and uses PostgreSQL 17.
- There are no `live_quiz_*` tables yet.
- The `supabase_realtime` publication currently contains only `public.notification_batches`; quiz attempts and responses are not in that publication.
- `public.quiz_attempts` has RLS enabled but no policies. It is not a safe participant transport or a room store.
- Existing quiz tables are protected by owner-oriented policies. `quiz_responses` permits public inserts, which is not an adequate authorization model for live-room membership, host edits or private answer reads.
- No room tables exist, and no room-specific policy was found on `realtime.messages`.
- The Supabase database advisor also reports existing RLS-enabled tables without policies (`quiz_attempts`, `quiz_reports`, `notification_presence`, `transactional_email_events`); these require a separate review and must not be repurposed as live-room storage.
- No database DDL, RLS policy, publication or Realtime setting has been changed as part of this work.
- The current working environment has no Supabase CLI and no local repository checkout. Per the Supabase migration workflow, schema work remains blocked until a CLI-generated migration can be created and reviewed; production SQL execution is not an acceptable substitute.

## Realtime design

Use an authoritative REST/API snapshot plus private Realtime Broadcast and Presence.

- The database is the source of truth for room phase, current question, deadline, revisions, participant membership, answers and score totals.
- REST returns a host-safe or participant-safe projection according to the authenticated room role.
- Private channel topics are room-ID based, never join-code based. The room UUID is an identifier, not an access credential.
- RLS on `realtime.messages` must authorize room membership and permitted extensions/actions. The project's private-channel setting must be reviewed before launch; client channels must set `private: true`.
- Presence is ephemeral and reports connection state only. It must not decide answer completion, scoring, timer expiry or room progression.
- Broadcast only meaningful transitions after the corresponding database transaction commits. Include the monotonic room sequence and revisions in every event.
- On reconnect or a sequence gap, clients fetch a fresh REST snapshot and ignore duplicate/out-of-order events.
- Do not broadcast per-second countdown updates or write countdown ticks to Postgres. Persist server deadlines; clients render a countdown from the deadline.
- Do not add quiz tables to Postgres Changes as a shortcut. Supabase recommends Broadcast for scalable, secured application events; Postgres Changes performs authorization work per subscriber.

## Proposed data model

The migration should be created only after the Supabase CLI workflow is available and reviewed in an isolated migration environment.

### `live_quiz_rooms`

- `id` UUID primary key.
- `host_id` UUID FK to `auth.users`.
- `source_quiz_id` UUID FK to `public.quizzes`.
- `title`, `status`, `purpose`.
- `join_code_hash` only; never persist or log the raw join code.
- `host_snapshot` JSONB containing the prepared ordered questions and answer/evaluation keys; host/server only.
- `question_order` JSONB array of stable question IDs.
- `current_question_id`, `current_question_index`, `question_started_at`, `question_ends_at`, `answer_revealed_at`.
- `sequence`, `content_revision`, `settings_revision`.
- `settings`, `features`, `created_at`, `updated_at`, `expires_at`.

### `live_quiz_participants`

- `id` UUID primary key.
- `room_id` FK, `auth_user_id` nullable FK to `auth.users` (including anonymous-auth identities if the guest flow adopts Supabase anonymous sign-in).
- `display_name`, `status`, `joined_at`, `last_seen_at`, `left_at`.
- `score`, `score_possible`, `answered_count`, `duration_ms`.
- Unique membership constraints appropriate to the chosen authenticated/guest identity model.
- Never trust a participant ID, role, score or membership status supplied by the browser.

### `live_quiz_answers`

- `id` UUID primary key, `room_id`, `participant_id`, `question_id`.
- `answer` JSONB, `answer_revision`, `idempotency_key`, `submitted_at`.
- Unique idempotency constraint scoped to room and participant.
- A unique room/participant/question constraint unless answer revision policy is explicitly enabled.
- Participant reads are limited to their own submission status; raw answer reads remain host/server-only until the reveal policy permits a safe projection.

### `live_quiz_seen`

- `room_id`, `participant_id`, `question_id`, `seen_at`.
- Unique `(room_id, participant_id, question_id)`.
- Only accept acknowledgements after the server has moved the current question into reveal.

### `live_quiz_commands` / audit trail

- Store idempotency key, room ID, actor ID, expected revision, applied revision, command type and timestamp.
- Keep sensitive answer payloads out of event/audit metadata.
- Enforce command idempotency and revision comparison transactionally.

Chat should be a separately provisioned capability with message moderation, retention and abuse controls; it must not be enabled just because the room has a chat flag.

## RLS and access model

Every new public-schema table must have RLS enabled and explicit policies. No broad `TO authenticated` policy is sufficient by itself.

- Hosts can read and mutate only rooms where `host_id = auth.uid()`, with both `USING` and `WITH CHECK` on updates.
- Participants can read only a participant-safe room projection after their membership is verified for that room.
- Participants cannot select `host_snapshot`, correct answers, scoring keys, other participants' raw answers or host command/audit rows.
- Participants may submit only for their own verified membership and only for the current active question; the API validates phase, deadline, question ID, payload size and idempotency in a transaction.
- Participants may acknowledge seen only for the currently revealed question.
- Feature requests are scoped to the requesting participant; only the host can approve or deny, and approval cannot enable an unavailable adapter.
- Anonymous-auth sessions must be distinguished from ordinary authenticated users where policy decisions require it. Do not use user-editable `user_metadata` as an authorization claim.
- Private Broadcast/Presence authorization checks room membership through indexed predicates. Clients cannot publish authoritative room state events.
- Service credentials remain server-only and are never exposed in `NEXT_PUBLIC_*` variables.

## API transaction boundaries

1. **Create room:** authenticate host, load owned/synced quiz, prepare snapshot with `prepareQuizForLiveRoom`, reject branching/invalid question IDs, generate high-entropy join code, persist only its hash, initialize state and return the raw code once to the host.
2. **Join room:** resolve join code server-side, rate-limit attempts, create/restore membership, return participant-safe snapshot and private-channel authorization.
3. **Host transition:** lock room row, verify host and expected sequence/revision, run pure runtime transition, persist state + event sequence atomically, commit, then Broadcast.
4. **Answer submission:** derive participant from session membership, lock/check active room question and deadline, run `recordLiveQuizAnswer`, persist idempotently, update answer progress/score server-side, commit, then Broadcast safe counts only.
5. **Reveal/advance:** evaluate the configured reveal/advance policy from persisted active participants and server time; lock and transition once; return answer content only in host view and after reveal in participant view.
6. **Live edit:** run `applyLiveQuizHostEdit` under a transaction with expected content/settings revisions and idempotency key. Persist question history and recompute any affected score projections before broadcasting.
7. **Reconnect:** fetch snapshot, compare sequence, then subscribe to the private channel. Broadcast is an event transport, not the durable state store.

## Current Supabase Realtime SDK note

Realtime Replay became generally available in December 2026 and can persist private-channel Broadcast messages for up to 72 hours. The installed Ping World dependency currently declares `@supabase/supabase-js ^2.107.0`; Replay requires `2.119.0+`. Do not build on Replay until the lockfile is intentionally updated and compatibility-tested. Quiz room recovery should use REST snapshots and sequence reconciliation regardless.

References:
- https://supabase.com/docs/guides/realtime/authorization
- https://supabase.com/docs/guides/realtime/broadcast
- https://supabase.com/docs/guides/realtime/subscribing-to-database-changes
- https://supabase.com/changelog/realtime-replay-ga
