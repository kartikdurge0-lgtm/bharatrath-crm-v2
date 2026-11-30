import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { supabase } from "../lib/supabase";
import { playSound, speak } from "../audio/soundManager";

export default function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState("");

  const playLoginGreeting = () => {
    const hour = new Date().getHours();

    const greeting =
      hour < 12
        ? "Good morning"
        : hour < 17
          ? "Good afternoon"
          : "Good evening";

    void playSound("notification").catch((err) => {
      console.warn("[CRM Audio] Greeting chime failed:", err);
    });

    speak(`${greeting}. Welcome to भारत रथ CRM.`, {
      rate: 0.9,
      pitch: 1.05,
      volume: 0.9,
    });
  };

  useEffect(() => {
    let mounted = true;

    const finishLogin = async () => {
      try {
        const url = new URL(window.location.href);

        const oauthError = url.searchParams.get("error");
        const oauthErrorCode = url.searchParams.get("error_code");
        const oauthErrorDescription = url.searchParams.get("error_description");

        if (oauthError || oauthErrorDescription) {
          console.error("[CRM Auth] OAuth error:", {
            oauthError,
            oauthErrorCode,
            oauthErrorDescription,
          });

          if (mounted) {
            setError(
              oauthErrorDescription ||
                oauthErrorCode ||
                oauthError ||
                "Google login failed.",
            );
          }

          return;
        }

        const code = url.searchParams.get("code");
        const flowId = url.searchParams.get("sb_flow_id");

        if (code) {
          const result = flowId
            ? await supabase.auth.exchangeCodeForSession(code, {
                flowId,
              })
            : await supabase.auth.exchangeCodeForSession(code);

          const { data, error: exchangeError } = result;

          if (exchangeError) {
            console.error("[CRM Auth] Code exchange failed:", exchangeError);

            if (mounted) {
              setError(
                exchangeError.message || "Unable to create login session.",
              );
            }

            return;
          }

          if (!data.session) {
            if (mounted) {
              setError("Login session could not be created.");
            }

            return;
          }

          window.history.replaceState({}, document.title, "/auth/callback");

          if (mounted) {
            playLoginGreeting();
            navigate("/", { replace: true });
          }

          return;
        }

        const hashParams = new URLSearchParams(
          window.location.hash.substring(1),
        );

        const accessToken = hashParams.get("access_token");
        const refreshToken = hashParams.get("refresh_token");

        if (accessToken && refreshToken) {
          const { data, error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          if (sessionError) {
            console.error("[CRM Auth] Hash session failed:", sessionError);

            if (mounted) {
              setError(
                sessionError.message || "Unable to create login session.",
              );
            }

            return;
          }

          if (!data.session) {
            if (mounted) {
              setError("Login session could not be created.");
            }

            return;
          }

          window.history.replaceState({}, document.title, "/auth/callback");

          if (mounted) {
            playLoginGreeting();
            navigate("/", { replace: true });
          }

          return;
        }

        const { data: sessionData, error: sessionError } =
          await supabase.auth.getSession();

        if (!mounted) return;

        if (sessionError) {
          console.error("[CRM Auth] Session retrieval failed:", sessionError);

          setError(sessionError.message || "Unable to retrieve login session.");

          return;
        }

        if (sessionData.session) {
          playLoginGreeting();
          navigate("/", { replace: true });
          return;
        }

        setError(
          "Login session could not be created. Please try signing in again.",
        );
      } catch (err) {
        console.error("[CRM Auth] Callback failed:", err);

        if (mounted) {
          setError(
            err instanceof Error
              ? err.message
              : "Login session could not be created.",
          );
        }
      }
    };

    void finishLogin();

    return () => {
      mounted = false;
    };
  }, [navigate]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-bold text-red-700">Login failed</h1>

          <p className="mt-3 break-words text-sm leading-6 text-slate-600">
            {error}
          </p>

          <button
            type="button"
            onClick={() => navigate("/login", { replace: true })}
            className="mt-6 rounded-lg bg-green-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-700"
          >
            Back to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="text-center">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-green-600" />

        <p className="text-sm text-slate-500">Completing sign in...</p>
      </div>
    </div>
  );
}
