import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from "react-native";
import { RequestQueue } from "../../../../packages/core/src/requestQueue";
import type { DialogOptions, DialogResult, InteractionPort } from "../../../../packages/contracts/src";

type Mode = "alert" | "confirm" | "prompt";
interface Request { mode: Mode; options: DialogOptions; }
interface ToastEntry { id: number; message: string; tone: "info" | "success" | "warning" | "error"; durationMs: number; }

const InteractionContext = createContext<InteractionPort | null>(null);
const cancelRequest = (_request: Request): DialogResult => ({ action: "cancel" });

function ToastCard({ toast, onDismiss }: { toast: ToastEntry; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), toast.durationMs);
    return () => clearTimeout(timer);
  }, [toast.id, toast.durationMs, onDismiss]);

  return (
    <View style={[styles.toast, toast.tone === "error" && styles.toastError, toast.tone === "success" && styles.toastSuccess]}>
      <Text accessibilityRole={toast.tone === "error" ? "alert" : "text"} style={styles.toastText}>{toast.message}</Text>
      <Pressable onPress={() => onDismiss(toast.id)} accessibilityRole="button" accessibilityLabel="Dismiss notification" hitSlop={10}>
        <Text style={styles.toastClose}>×</Text>
      </Pressable>
    </View>
  );
}

/** Touch-first native renderer for the shared interaction contract. */
export function InteractionProvider({ children }: { children: ReactNode }) {
  const queueRef = useRef<RequestQueue<Request, DialogResult> | null>(null);
  if (!queueRef.current) queueRef.current = new RequestQueue(cancelRequest);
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
    setToasts((current) => [...current.slice(-2), {
      id,
      message,
      tone: options?.tone ?? "info",
      durationMs: Math.max(1000, Math.min(10000, options?.durationMs ?? 3000)),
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

  const current = active?.options;
  const mode = current?.mode ?? "alert";
  const finish = (result: DialogResult) => queue.settle(result);

  return (
    <InteractionContext.Provider value={interactions}>
      {children}
      <View pointerEvents="box-none" style={styles.toastStack} accessibilityLiveRegion="polite">
        {toasts.map((item) => <ToastCard key={item.id} toast={item} onDismiss={dismissToast} />)}
      </View>
      <Modal transparent visible={Boolean(active)} animationType="fade" onRequestClose={() => { finish({ action: "cancel" }); }}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.backdrop}>
          <View style={styles.dialog} accessibilityRole="alert" accessibilityLabel={current?.options.title ?? "Notice"}>
            <Text style={styles.kicker}>PING WORLD</Text>
            <Text style={styles.title}>{current?.options.title ?? "Notice"}</Text>
            <Text style={styles.message}>{current?.options.message}</Text>
            {mode === "prompt" && (
              <TextInput autoFocus value={inputValue} onChangeText={setInputValue} placeholder={current?.options.placeholder ?? ""}
                placeholderTextColor="#7881a4" style={styles.input} returnKeyType="done"
                onSubmitEditing={() => { finish({ action: "submit", value: inputValue }); }} />
            )}
            <View style={styles.actions}>
              {mode !== "alert" && <Pressable style={styles.secondary} onPress={() => finish({ action: "cancel" })}><Text style={styles.secondaryText}>{current?.options.cancelLabel ?? "Cancel"}</Text></Pressable>}
              <Pressable style={styles.primary} onPress={() => finish(mode === "prompt" ? { action: "submit", value: inputValue } : { action: "confirm" })}><Text style={styles.primaryText}>{current?.options.confirmLabel ?? "OK"}</Text></Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </InteractionContext.Provider>
  );
}

export function useInteractions(): InteractionPort {
  const context = useContext(InteractionContext);
  if (!context) throw new Error("useInteractions must be used within InteractionProvider");
  return context;
}

const styles = StyleSheet.create({
  toastStack: { position: "absolute", left: 14, right: 14, bottom: 82, zIndex: 30, gap: 8 },
  toast: { minHeight: 42, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: "rgba(143,151,255,.22)", backgroundColor: "#101631", flexDirection: "row", alignItems: "center", gap: 10 },
  toastError: { borderColor: "rgba(255,92,122,.45)" },
  toastSuccess: { borderColor: "rgba(34,201,133,.4)" },
  toastText: { flex: 1, color: "#f5f6ff", fontSize: 11 },
  toastClose: { color: "#9da6c7", fontSize: 19, paddingHorizontal: 4 },
  backdrop: { flex: 1, padding: 22, backgroundColor: "rgba(1,3,17,.76)", alignItems: "center", justifyContent: "center" },
  dialog: { width: "100%", maxWidth: 440, padding: 19, borderRadius: 18, borderWidth: 1, borderColor: "rgba(143,151,255,.2)", backgroundColor: "#090e25" },
  kicker: { color: "#a98aff", fontSize: 8, fontWeight: "700", letterSpacing: 1.7 },
  title: { color: "#f8f9ff", fontSize: 19, fontWeight: "800", marginTop: 10 },
  message: { color: "#a8afca", fontSize: 12, lineHeight: 18, marginTop: 8 },
  input: { minHeight: 43, marginTop: 16, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: "rgba(143,151,255,.22)", color: "#f8f9ff", backgroundColor: "#05091b", fontSize: 12 },
  actions: { flexDirection: "row", justifyContent: "flex-end", flexWrap: "wrap", gap: 9, marginTop: 20 },
  secondary: { minHeight: 38, justifyContent: "center", paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: "rgba(143,151,255,.2)" },
  secondaryText: { color: "#c1c7de", fontSize: 11, fontWeight: "600" },
  primary: { minHeight: 38, justifyContent: "center", paddingHorizontal: 16, borderRadius: 10, backgroundColor: "#8050df" },
  primaryText: { color: "#fff", fontSize: 11, fontWeight: "700" },
});
