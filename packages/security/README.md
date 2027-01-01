# @ping-world/security

Platform-neutral security signal collection and policy orchestration for Ping World and other applications.

The package deliberately does not contain quiz-specific behavior or platform APIs. Applications register adapters for browser, desktop, mobile, server or domain-specific signals, then attach policy rules that interpret those signals.

## Design principles

- **Signals are facts, not verdicts.** An adapter reports what its platform can actually observe. Policies decide how an application responds.
- **Capability-aware.** Each adapter declares its capabilities; unavailable capabilities should be omitted rather than simulated.
- **Domain-neutral.** Quiz integrity, file protection, account security, workflow controls and other products can share the same runtime.
- **Bounded.** Adapter count, policy count, event history, event metadata and policy evaluation time are capped.
- **Deterministic policies.** Rules run by descending priority; the first matching rule supplies the decision. If a matching rule throws, times out or returns an invalid decision, the engine returns `block` rather than silently allowing the action.
- **Privacy-aware events.** Event details accept only a small bounded set of primitive values. Never include passwords, tokens, raw clipboard contents, file contents or other secrets in signal metadata.
- **Lifecycle-safe.** Start/stop are repeatable, adapter cleanup is isolated, and dispose releases retained references.
- **Server authoritative.** Client-side signals and decisions are advisory. Sensitive authorization and final enforcement must be independently validated by trusted server/native code.

## Minimal example

```ts
import { SecurityEngine } from "@ping-world/security";

const security = new SecurityEngine({ sessionId: "workflow-123" });

security.registerAdapter({
  id: "app-lifecycle",
  capabilities: ["app.visibility", "app.focus"],
  connect(emit, signal) {
    const onHidden = () => emit({
      type: "visibility-hidden",
      source: "app-lifecycle",
      severity: "low",
    });
    // Bind platform events here and return their cleanup function.
    if (signal.aborted) return;
    return () => {
      // Remove only listeners installed by this adapter.
      void onHidden;
    };
  },
});

security.registerRule({
  id: "visibility-policy",
  priority: 10,
  matches: event => event.type === "visibility-hidden",
  evaluate: () => ({ outcome: "observe", reason: "Application visibility changed." }),
});

await security.start();
```

Adapters are registered before startup and can be removed or replaced after stopping. Policy rules can be added, replaced or removed while running; each event evaluates against a stable snapshot of the rules present when evaluation begins. Applications should create an engine per independently managed session or runtime, not as a process-wide mutable singleton.
