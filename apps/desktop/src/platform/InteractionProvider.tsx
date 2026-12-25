import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { RequestQueue } from "@ping-world/core";
import type { DialogResult, InteractionPort, DialogOptions } from "../../../../packages/contracts/src";

type Mode = "alert" | "confirm" | "prompt";
interface Request { mode: Mode; options: DialogOptions; }
interface ToastEntry { id: number; message: string; tone: "info" | "success" | "warning" | "error"; durationMs: number; }

const InteractionContext = createContext<InteractionPort | null>(null);

function cancelled(_request: Request): DialogResult {
  return { action: "cancel" };
}

function ToastCard({ toast, onDismiss }: { toast: ToastEntry; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), toast.durationMs);
    return () => window.clearTimeout(timer);
  }, [toast.id, toast.durationMs, onDismiss]);

  return (
    <div className={`pw-toast pw-toast--${toast.tone}`} role={toast.tone === "error" ? "alert" : "status"}>
      <span>{toast.message}</span>
      <button type="button" aria-label="Dismiss notification" onClick={() => onDismiss(toast.id)}>×</button>
    </div>
  );
}

/** Desktop renderer for the shared interaction contract. */
export function InteractionProvider({ children }: { children: ReactNode }) {
  const queueRef = useRef<RequestQueue<Request, DialogResult> | null>(null);
  if (!queueRef.current) queueRef.current = new RequestQueue(cancelled);
  const queue = queueRef.current;
  const [active, setActive] = useState(() => queue.getSnapshot());
  const [inputValue, setInputValue] = useState("");
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const nextToastId = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const toast = useCallback<InteractionPort["toast"]>((message, options) => {
    const id = nextToastId.current++;
    setToasts((current) => [...current.slice(-3), {
      id,
      message,
      tone: options?.tone ?? "info",
      durationMs: Math.max(1000, Math.min(10000, options?.durationMs ?? 3200)),
    }]);
  }, []);

  const enqueue = useCallback((mode: Mode, options: DialogOptions) => queue.enqueue({ mode, options }), [queue]);

  const interactions: InteractionPort = {
    alert: (options) => enqueue("alert", options).then(() => undefined),
    confirm: (options) => enqueue("confirm", options).then((result) => result.action === "confirm"),
    prompt: (options) => enqueue("prompt", options).then((result) => result.action === "submit" ? result.value : null),
    toast,
  };

  useEffect(() => {
    const sync = () => {
      const next = queue.getSnapshot();
      setActive(next);
      setInputValue(next?.options.mode === "prompt" ? next.options.options.initialValue ?? "" : "");
    };
    const unsubscribe = queue.subscribe(sync);
    sync();
    return () => { unsubscribe(); queue.cancelAll(); };
  }, [queue]);

  const finish = (result: DialogResult) => queue.settle(result);
  const current = active?.options;
  const mode = current?.mode ?? "alert";

  return (
    <InteractionContext.Provider value={interactions}>
      {children}
      <div className="pw-toast-stack" aria-live="polite" aria-relevant="additions removals">
        {toasts.map((item) => <ToastCard key={item.id} toast={item} onDismiss={dismissToast} />)}
      </div>
      {active && (
        <div className="pw-dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) finish({ action: "cancel" });
        }}>
          <section className="pw-dialog" role="dialog" aria-modal="true" aria-labelledby="pw-dialog-title" aria-describedby="pw-dialog-description"
            onKeyDown={(event) => {
              if (event.key === "Escape") finish({ action: "cancel" });
              if (event.key === "Enter" && mode !== "prompt") finish({ action: "confirm" });
            }}>
            <div className="pw-dialog-kicker">PING WORLD</div>
            <h2 id="pw-dialog-title">{current?.options.title ?? "Notice"}</h2>
            <p id="pw-dialog-description">{current?.options.message}</p>
            {mode === "prompt" && (
              <input autoFocus value={inputValue} onChange={(event) => setInputValue(event.target.value)}
                placeholder={current?.options.placeholder ?? ""} onKeyDown={(event) => {
                  if (event.key === "Enter") finish({ action: "submit", value: inputValue });
                }} />
            )}
            <div className="pw-dialog-actions">
              {mode !== "alert" && <button type="button" className="pw-dialog-secondary" onClick={() => finish({ action: "cancel" })}>{current?.options.cancelLabel ?? "Cancel"}</button>}
              <button type="button" className="pw-dialog-primary" onClick={() => finish(mode === "prompt" ? { action: "submit", value: inputValue } : { action: "confirm" })}>{current?.options.confirmLabel ?? "OK"}</button>
            </div>
          </section>
        </div>
      )}
    </InteractionContext.Provider>
  );
}

export function useInteractions(): InteractionPort {
  const context = useContext(InteractionContext);
  if (!context) throw new Error("useInteractions must be used within InteractionProvider");
  return context;
}
