"use client";

import * as React from "react";
import { toast } from "sonner";
import { PasscodeModal } from "@/components/auth/passcode-modal";

type PasscodeState = {
  required: boolean;
  unlocked: boolean;
  loading: boolean;
};

type PasscodeContextValue = PasscodeState & {
  open: () => void;
  refresh: () => Promise<void>;
};

const PasscodeContext = React.createContext<PasscodeContextValue | null>(null);

export function usePasscode() {
  const context = React.useContext(PasscodeContext);
  if (!context) {
    throw new Error("usePasscode must be used inside <PasscodeProvider>");
  }
  return context;
}

/** Only these same-origin endpoints are allowed to trigger the gate. */
const GATED_PATHS = [
  /^\/api\/briefing\/?$/,
  /^\/api\/atoms(?:\/|$)/,
  /^\/api\/ocr(?:\/|$)/,
  /^\/api\/trips(?:\/|$)/,
  /^\/api\/ai\/test\/?$/,
  /^\/api\/ai\/config\/?$/,
] as const;

function isGatedInput(input: RequestInfo | URL): boolean {
  try {
    const raw =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return false;
    return GATED_PATHS.some((pattern) => pattern.test(url.pathname));
  } catch {
    return false;
  }
}

type PatchedWindow = Window & {
  __terramindPasscodeFetch?: typeof fetch;
};

export function PasscodeProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<PasscodeState>({
    required: false,
    unlocked: true,
    loading: true,
  });
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(0);

  const waiters = React.useRef<Array<(ok: boolean) => void>>([]);

  const refresh = React.useCallback(async () => {
    try {
      const response = await fetch("/api/auth/passcode", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const data = (await response.json()) as Partial<PasscodeState>;
      setState({
        required: Boolean(data.required),
        unlocked: Boolean(data.unlocked),
        loading: false,
      });
    } catch {
      // Fail-open on the UI side; a real 401 still opens the modal.
      setState({ required: false, unlocked: true, loading: false });
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const settle = React.useCallback((ok: boolean) => {
    const current = waiters.current;
    waiters.current = [];
    for (const resolve of current) resolve(ok);
  }, []);

  const openModal = React.useCallback(() => {
    setError(null);
    setOpen(true);
  }, []);

  const cancel = React.useCallback(() => {
    setOpen(false);
    setError(null);
    setPending(0);
    // Unblock any waiting request so callers receive the original 401.
    settle(false);
  }, [settle]);

  const submit = React.useCallback(
    async (passcode: string): Promise<{ ok: boolean; message?: string }> => {
      setPending((value) => value + 1);
      try {
        const response = await fetch("/api/auth/passcode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ passcode }),
        });
        const data = (await response.json().catch(() => null)) as
          | { message?: string; required?: boolean }
          | null;
        if (!response.ok) {
          const message = data?.message ?? "口令校验失败，请重试";
          setError(message);
          return { ok: false, message };
        }
        setState({ required: true, unlocked: true, loading: false });
        setError(null);
        setOpen(false);
        toast.success("已解锁内测功能", {
          description: "本设备 30 天内无需再次输入口令。",
        });
        settle(true);
        return { ok: true };
      } catch {
        const message = "网络异常，无法校验口令";
        setError(message);
        return { ok: false, message };
      } finally {
        setPending((value) => Math.max(0, value - 1));
      }
    },
    [settle],
  );

  const lock = React.useCallback(async () => {
    try {
      await fetch("/api/auth/passcode", { method: "DELETE" });
    } catch {
      /* clearing client state is still useful */
    }
    setState((current) => ({ ...current, unlocked: false }));
    setError(null);
    toast.message("已锁定此设备", {
      description: "下次生成 AI 内容时需要重新输入口令。",
    });
  }, []);

  /**
   * Transparent fetch interception: any 401 `PASSCODE_REQUIRED` opens the
   * modal, waits for a successful unlock, then replays the exact request.
   * Components therefore need zero passcode-specific code.
   */
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const scope = window as PatchedWindow;
    if (scope.__terramindPasscodeFetch) return;

    const original = window.fetch.bind(window);

    const wrapped: typeof fetch = async (input, init) => {
      let response = await original(input, init);
      if (response.status !== 401 || !isGatedInput(input)) return response;

      const data = (await response
        .clone()
        .json()
        .catch(() => null)) as { error?: string } | null;
      if (data?.error !== "PASSCODE_REQUIRED") return response;

      setState((current) => ({
        ...current,
        required: true,
        unlocked: false,
        loading: false,
      }));
      setError(null);
      setOpen(true);

      const ok = await new Promise<boolean>((resolve) => {
        waiters.current.push(resolve);
      });
      if (!ok) return response;

      response = await original(input, init);
      return response;
    };

    scope.__terramindPasscodeFetch = wrapped;
    window.fetch = wrapped;

    return () => {
      if (scope.__terramindPasscodeFetch === wrapped) {
        window.fetch = original;
        delete scope.__terramindPasscodeFetch;
      }
    };
  }, []);

  const value = React.useMemo<PasscodeContextValue>(
    () => ({
      ...state,
      open: openModal,
      refresh,
    }),
    [state, openModal, refresh],
  );

  return (
    <PasscodeContext.Provider value={value}>
      {children}
      <PasscodeModal
        open={open}
        unlocked={state.unlocked}
        error={error}
        pending={pending > 0}
        onCancel={cancel}
        onSubmit={submit}
        onLock={() => void lock()}
      />
    </PasscodeContext.Provider>
  );
}
