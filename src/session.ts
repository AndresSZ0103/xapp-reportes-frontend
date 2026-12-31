import { useCallback, useEffect, useState } from "react";
import { del, get, set } from "idb-keyval";
import { revokeSession, sessionDeadline, SessionExpired } from "./api";

const key = "xapp-reportes:session";
const expired = "Tu sesión expiró. Vuelve a ingresar.";

async function readToken() {
  try {
    const token = sessionStorage.getItem(key);
    if (token) return token;
  } catch {
    // Some browsers disable tab storage in private mode.
  }
  const token = await get<string>(key).catch(() => undefined);
  return typeof token === "string" ? token : "";
}

async function saveToken(token: string, remember: boolean) {
  try {
    if (remember) {
      await set(key, token);
      sessionStorage.removeItem(key);
    } else {
      await del(key).catch(() => {});
      sessionStorage.setItem(key, token);
    }
  } catch {
    // A blocked storage API must still allow a session in memory.
    try {
      sessionStorage.setItem(key, token);
    } catch {
      return;
    }
  }
}

async function clearToken() {
  try {
    sessionStorage.removeItem(key);
  } finally {
    await del(key);
  }
}

type Session =
  | { status: "checking" | "closing" }
  | { status: "retry"; token: string }
  | { status: "login"; message: string }
  | { status: "active"; token: string; deadline: number };

export function useSession() {
  const [session, setSession] = useState<Session>({ status: "checking" });
  const logout = useCallback((message = "") => {
    setSession({ status: "closing" });
    void clearToken()
      .catch(() => {})
      .then(() => setSession({ status: "login", message }));
  }, []);

  const activate = useCallback(
    async (token: string) => {
      try {
        const deadline = await sessionDeadline(token);
        setSession({ status: "active", token, deadline });
      } catch (error) {
        if (error instanceof SessionExpired) logout(expired);
        else setSession({ status: "retry", token });
      }
    },
    [logout],
  );

  useEffect(() => {
    void readToken().then((token) => {
      if (token) return activate(token);
      setSession({ status: "login", message: "" });
    });
  }, [activate]);

  useEffect(() => {
    if (session.status !== "active") return;
    const { deadline } = session;
    let timer: number;
    function check() {
      const remaining = deadline - Date.now();
      if (remaining <= 0) logout(expired);
      else timer = window.setTimeout(check, Math.min(remaining, 2147483647));
    }
    check();
    return () => window.clearTimeout(timer);
  }, [session, logout]);

  async function signIn(token: string, remember: boolean) {
    await saveToken(token, remember);
    await activate(token);
  }

  function signOut() {
    if (session.status === "active" || session.status === "retry")
      void revokeSession(session.token).catch(() => {});
    logout();
  }

  return {
    session,
    signIn,
    signOut,
    logout,
    retry: () => {
      if (session.status !== "retry") return;
      setSession({ status: "checking" });
      void activate(session.token);
    },
  };
}
