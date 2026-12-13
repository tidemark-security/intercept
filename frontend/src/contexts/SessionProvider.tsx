import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { ApiError } from "@/types/generated/core/ApiError";
import { AuthenticationService } from "@/types/generated/services/AuthenticationService";
import {
  browserSupportsPasskeys,
  classifyPasskeyPromptError,
  getPasskeyAssertion,
} from "@/utils/webauthn";
import {
  LockoutResponse,
  PasskeyLoginResult,
  SessionContext,
  SessionContextValue,
  SessionProviderProps,
  SessionState,
  SessionAction,
  sessionInitialState,
} from "./sessionContext";

// The server asks clients to wait one second when authentication state is busy.
const sessionCheckRetryDelays = [1000, 2000];

async function checkSession(): Promise<SessionAction> {
  for (const retryDelay of [...sessionCheckRetryDelays, null]) {
    try {
      const response = await AuthenticationService.getSessionApiV1AuthSessionGet();
      return { type: "SET_AUTHENTICATED", payload: response };
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return { type: "SET_UNAUTHENTICATED" };
      }
      if (
        retryDelay === null ||
        (error instanceof ApiError && error.status < 500 && error.status !== 429)
      ) {
        break;
      }
      await new Promise((resolve) => window.setTimeout(resolve, retryDelay));
    }
  }
  return { type: "SESSION_CHECK_FAILED" };
}

const sessionReducer = (state: SessionState, action: SessionAction): SessionState => {
  switch (action.type) {
    case "START_SESSION_CHECK":
      return { ...sessionInitialState };
    case "SESSION_CHECK_FAILED":
      return { ...sessionInitialState, status: "unavailable" };
    case "START_AUTH":
      return {
        ...state,
        status: "authenticating",
        error: null,
      };
    case "SET_AUTHENTICATED":
      return {
        status: "authenticated",
        user: action.payload.user,
        session: action.payload.session,
        mustChangePassword: Boolean(action.payload.mustChangePassword),
        localCredentialManagementAllowed: action.payload.localCredentialManagementAllowed ?? true,
        passwordLoginAllowed:
          action.payload.passwordLoginAllowed
          ?? action.payload.localCredentialManagementAllowed
          ?? true,
        passkeyAllowed:
          action.payload.passkeyAllowed
          ?? action.payload.localCredentialManagementAllowed
          ?? true,
        apiKeyAllowed:
          action.payload.apiKeyAllowed
          ?? action.payload.localCredentialManagementAllowed
          ?? true,
        lockout: null,
        error: null,
      };
    case "SET_TIMELINE_DENSITY":
      return state.user?.id === action.userId
        ? { ...state, user: { ...state.user, default_timeline_density: action.density } }
        : state;
    case "SET_UNAUTHENTICATED":
      return {
        ...sessionInitialState,
        status: "unauthenticated",
        error: state.error, // Preserve error message for display
      };
    case "SET_ERROR":
      return {
        ...state,
        error: action.payload,
      };
    case "CLEAR_ERROR":
      return {
        ...state,
        error: null,
      };
    case "SET_LOCKOUT":
      return {
        ...state,
        status: "locked",
        lockout: action.payload,
      };
    case "CLEAR_LOCKOUT":
      return {
        ...state,
        lockout: null,
      };
    case "SET_MUST_CHANGE_PASSWORD":
      return {
        ...state,
        mustChangePassword: action.payload,
      };
    default:
      return state;
  }
};

export const SessionProvider = ({ children }: SessionProviderProps) => {
  const [state, dispatch] = useReducer(sessionReducer, sessionInitialState);
  const pendingSessionCheck = useRef<Promise<void> | null>(null);

  const refreshSession = useCallback(() => {
    if (pendingSessionCheck.current) {
      return pendingSessionCheck.current;
    }

    dispatch({ type: "START_SESSION_CHECK" });
    const request = checkSession().then((action) => {
      if (pendingSessionCheck.current === request) {
        pendingSessionCheck.current = null;
        dispatch(action);
      }
    });
    pendingSessionCheck.current = request;
    return request;
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const userId = state.user?.id;
  const actions = useMemo(() => {
    return {
      async login(credentials) {
        dispatch({ type: "START_AUTH" });
        try {
          const response = await AuthenticationService.loginApiV1AuthLoginPost({
            requestBody: credentials,
          });

          dispatch({
            type: "SET_AUTHENTICATED",
            payload: {
              user: response.user,
              session: response.session,
              mustChangePassword: response.mustChangePassword,
              localCredentialManagementAllowed: response.localCredentialManagementAllowed ?? true,
              passwordLoginAllowed: response.passwordLoginAllowed,
              passkeyAllowed: response.passkeyAllowed,
              apiKeyAllowed: response.apiKeyAllowed,
            },
          });
        } catch (error) {
          if (error instanceof ApiError) {
            if (error.status === 423) {
              dispatch({
                type: "SET_ERROR",
                payload: "Unable to sign in with the provided credentials.",
              });
              dispatch({ type: "SET_UNAUTHENTICATED" });
              return;
            }

            if (error.status === 401) {
              dispatch({
                type: "SET_ERROR",
                payload: "Unable to sign in with the provided credentials.",
              });
              dispatch({ type: "SET_UNAUTHENTICATED" });
              return;
            }

            if (error.status === 403) {
              dispatch({
                type: "SET_ERROR",
                payload: "Unable to sign in with the provided credentials.",
              });
              dispatch({ type: "SET_UNAUTHENTICATED" });
              return;
            }

            if (error.status === 429) {
              dispatch({
                type: "SET_ERROR",
                payload: "Too many login attempts. Please try again later.",
              });
              dispatch({ type: "SET_UNAUTHENTICATED" });
              return;
            }

            dispatch({
              type: "SET_ERROR",
              payload: error.body?.message || "Login failed. Please try again.",
            });
          } else {
            dispatch({
              type: "SET_ERROR",
              payload: "An unexpected error occurred. Please try again.",
            });
          }
          dispatch({ type: "SET_UNAUTHENTICATED" });
        }
      },
      async loginWithPasskey(username: string): Promise<PasskeyLoginResult> {
        dispatch({ type: "START_AUTH" });
        try {
          if (!browserSupportsPasskeys()) {
            dispatch({ type: "SET_UNAUTHENTICATED" });
            return "password_required";
          }

          const begin = await AuthenticationService.beginPasskeyAuthenticationApiV1AuthPasskeysAuthenticateOptionsPost({
            requestBody: { username },
          });

          let credential: Record<string, unknown>;
          try {
            credential = await getPasskeyAssertion(begin.options);
          } catch (passkeyError) {
            const promptError = classifyPasskeyPromptError(passkeyError);
            if (promptError === "cancelled") {
              dispatch({ type: "SET_UNAUTHENTICATED" });
              return "cancelled";
            }
            if (promptError === "unavailable") {
              dispatch({ type: "SET_UNAUTHENTICATED" });
              return "password_required";
            }
            throw passkeyError;
          }

          const response = await AuthenticationService.finishPasskeyAuthenticationApiV1AuthPasskeysAuthenticateVerifyPost({
            requestBody: {
              challenge: begin.challenge,
              credential,
            },
          });

          dispatch({
            type: "SET_AUTHENTICATED",
            payload: {
              user: response.user,
              session: response.session,
              mustChangePassword: response.mustChangePassword,
              localCredentialManagementAllowed: response.localCredentialManagementAllowed ?? true,
              passwordLoginAllowed: response.passwordLoginAllowed,
              passkeyAllowed: response.passkeyAllowed,
              apiKeyAllowed: response.apiKeyAllowed,
            },
          });
          return "authenticated";
        } catch (error) {
          if (error instanceof ApiError) {
            if (error.status === 404) {
              dispatch({ type: "CLEAR_ERROR" });
              dispatch({ type: "SET_UNAUTHENTICATED" });
              return "password_required";
            }
            dispatch({
              type: "SET_ERROR",
              payload: "Passkey sign-in failed. Please try again.",
            });
          } else if (error instanceof Error) {
            dispatch({ type: "SET_ERROR", payload: "Passkey sign-in failed. Please try again." });
          } else {
            dispatch({ type: "SET_ERROR", payload: "Passkey sign-in failed. Please try again." });
          }
          dispatch({ type: "SET_UNAUTHENTICATED" });
          return "failed";
        }
      },
      async logout() {
        try {
          await AuthenticationService.logoutApiV1AuthLogoutPost();
        } catch (error) {
          console.error("Logout error:", error);
        } finally {
          pendingSessionCheck.current = null;
          dispatch({ type: "SET_UNAUTHENTICATED" });
        }
      },
      refreshSession,
      async saveTimelineDensity(density) {
        if (!userId) throw new Error("Sign in to save your timeline density.");
        await AuthenticationService.setDefaultTimelineDensity({ requestBody: { default_timeline_density: density } });
        dispatch({ type: "SET_TIMELINE_DENSITY", userId, density });
      },
      resolveError() {
        dispatch({ type: "CLEAR_ERROR" });
      },
      acknowledgeLockout() {
        dispatch({ type: "CLEAR_LOCKOUT" });
      },
      setMustChangePassword(value: boolean) {
        dispatch({ type: "SET_MUST_CHANGE_PASSWORD", payload: value });
      },
    } satisfies Omit<SessionContextValue, keyof SessionState | "isAdmin" | "isAnalyst" | "isAuditor">;
  }, [refreshSession, userId]);

  const value = useMemo<SessionContextValue>(() => ({
    ...state,
    ...actions,
    isAdmin: state.user?.role === "ADMIN",
    isAnalyst: state.user?.role === "ANALYST",
    isAuditor: state.user?.role === "AUDITOR",
  }), [actions, state]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
};
