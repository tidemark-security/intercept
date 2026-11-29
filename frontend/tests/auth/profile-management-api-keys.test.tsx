import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../src/types/generated/core/ApiError";
import ProfileManagement from "../../src/pages/ProfileManagement";
import { ApiKeysService } from "../../src/types/generated/services/ApiKeysService";
import { AuthenticationService } from "../../src/types/generated/services/AuthenticationService";
import { AccountThemeProvider } from "../../src/contexts/ThemeContext";
import { type SessionContextValue } from "../../src/contexts/sessionContext";
import { renderWithProviders } from "../test-utils";

const mockSessionValue: SessionContextValue = {
  status: "authenticated",
  user: { id: "user-1", username: "analyst", role: "ANALYST", status: "ACTIVE" },
  session: null,
  mustChangePassword: false,
  lockout: null,
  error: null,
  login: vi.fn().mockResolvedValue(undefined),
  loginWithPasskey: vi.fn().mockResolvedValue("failed"),
  logout: vi.fn().mockResolvedValue(undefined),
  refreshSession: vi.fn().mockResolvedValue(undefined),
  resolveError: vi.fn(),
  acknowledgeLockout: vi.fn(),
  saveTimelineDensity: vi.fn(),
  setMustChangePassword: vi.fn(),
  isAdmin: false,
  isAnalyst: true,
  isAuditor: false,
};

const renderPage = () => {
  return renderWithProviders(
    <AccountThemeProvider><ProfileManagement /></AccountThemeProvider>,
    { sessionValue: mockSessionValue },
  );
};

const showToast = vi.fn();

vi.mock("@/contexts/ToastContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/contexts/ToastContext")>();
  return {
    ...actual,
    useToast: () => ({ showToast }),
  };
});

vi.mock("@/types/generated/services/AuthenticationService", () => ({
  AuthenticationService: {
    listOwnPasskeysApiV1AuthPasskeysGet: vi.fn(),
    changePasswordApiV1AuthPasswordChangePost: vi.fn(),
    beginPasskeyRegistrationApiV1AuthPasskeysRegisterOptionsPost: vi.fn(),
    finishPasskeyRegistrationApiV1AuthPasskeysRegisterVerifyPost: vi.fn(),
    renameOwnPasskeyApiV1AuthPasskeysPasskeyIdPatch: vi.fn(),
    revokeOwnPasskeyApiV1AuthPasskeysPasskeyIdDelete: vi.fn(),
  },
}));

vi.mock("@/types/generated/services/McpOauthService", () => ({
  McpOauthService: { listConnectedMcpClientsApiV1McpOauthClientsGet: vi.fn().mockResolvedValue([]) },
}));

vi.mock("@/types/generated/services/PersonalThemesService", () => ({
  PersonalThemesService: { listPersonalThemes: vi.fn().mockResolvedValue([]) },
}));

vi.mock("@/types/generated/services/ApiKeysService", () => ({
  ApiKeysService: {
    listApiKeysApiV1ApiKeysGet: vi.fn(),
    createApiKeyApiV1ApiKeysPost: vi.fn(),
    revokeApiKeyApiV1ApiKeysApiKeyIdDelete: vi.fn(),
  },
}));

describe("ProfileManagement API keys", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(AuthenticationService.listOwnPasskeysApiV1AuthPasskeysGet).mockResolvedValue([]);

    vi.mocked(ApiKeysService.listApiKeysApiV1ApiKeysGet).mockResolvedValue([
      {
        id: "key-1",
        user_id: "user-1",
        name: "primary-key",
        prefix: "ik_live_abc",
        expires_at: "2030-01-01T00:00:00Z",
        scopes: ["api:read"],
        last_used_at: null,
        revoked_at: null,
        created_at: "2026-01-01T00:00:00Z",
      },
    ]);
  });

  it("loads and displays own API keys", async () => {
    renderPage();

    await waitFor(() => {
      expect(ApiKeysService.listApiKeysApiV1ApiKeysGet).toHaveBeenCalledWith({
        includeRevoked: true,
      });
    });

    expect(await screen.findByText("primary-key")).toBeInTheDocument();
  });

  it("recovers from a busy session without showing a profile load error", async () => {
    const url = "/api/v1/api-keys";
    const list = vi.mocked(ApiKeysService.listApiKeysApiV1ApiKeysGet);
    list.mockRejectedValueOnce(new ApiError(
      { method: "GET", url },
      { url, ok: false, status: 503, statusText: "Service Unavailable", body: { detail: "Authentication state is busy; retry the request" } },
      "Service Unavailable",
    ));
    renderPage();
    expect(await screen.findByText("primary-key", {}, { timeout: 4000 })).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
    expect(showToast).not.toHaveBeenCalled();
  });

  it("keeps a failed list distinct from an empty list and allows retrying", async () => {
    vi.mocked(ApiKeysService.listApiKeysApiV1ApiKeysGet).mockRejectedValueOnce(new Error("Could not connect"));
    renderPage();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load API keys");
    expect(screen.queryByText("No API keys registered yet.")).not.toBeInTheDocument();
    await userEvent.click(within(alert).getByRole("button", { name: /retry$/i }));
    expect(await screen.findByText("primary-key")).toBeInTheDocument();
  });

  it("creates an API key for self without user_id", async () => {
    vi.mocked(ApiKeysService.createApiKeyApiV1ApiKeysPost).mockResolvedValue({
      id: "key-2",
      user_id: "user-1",
      name: "new-key",
      prefix: "ik_live_xyz",
      expires_at: "2030-02-01T00:00:00Z",
      scopes: ["api:read"],
      last_used_at: null,
      revoked_at: null,
      created_at: "2026-02-01T00:00:00Z",
      key: "ik_live_xyz_secret",
    });

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: /create new api key/i }));
    await user.type(screen.getByPlaceholderText("Automation Key"), "new-key");
    await user.click(screen.getByRole("button", { name: /create key/i }));

    await waitFor(() => {
      expect(ApiKeysService.createApiKeyApiV1ApiKeysPost).toHaveBeenCalledTimes(1);
    });

    const createCallArg = vi.mocked(ApiKeysService.createApiKeyApiV1ApiKeysPost).mock.calls[0]?.[0];
    expect(createCallArg?.requestBody.name).toBe("new-key");
    expect(createCallArg?.requestBody.expires_at).toBeTruthy();
    expect(createCallArg?.requestBody.scopes).toEqual(["api:read"]);
    expect(createCallArg?.requestBody).not.toHaveProperty("user_id");
  });

  it("shows the backend expiration limit in the open drawer and keeps the entered name", async () => {
    const message = "Expiration date cannot exceed 90 days";
    const url = "/api/v1/api-keys";
    vi.mocked(ApiKeysService.createApiKeyApiV1ApiKeysPost).mockRejectedValueOnce(
      new ApiError(
        { method: "POST", url },
        { url, ok: false, status: 400, statusText: "Bad Request", body: { detail: { message, fields: [] } } },
        "Bad Request",
      ),
    );

    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: /create new api key/i }));
    const drawer = within(await screen.findByRole("dialog"));
    await user.type(drawer.getByPlaceholderText("Automation Key"), "Langflow");
    await user.click(drawer.getByRole("button", { name: /create key/i }));

    expect(await drawer.findByRole("alert")).toHaveTextContent(message);
    expect(drawer.getByPlaceholderText("Automation Key")).toHaveValue("Langflow");
  });

  it("revokes an existing own API key", async () => {
    vi.mocked(ApiKeysService.revokeApiKeyApiV1ApiKeysApiKeyIdDelete).mockResolvedValue(undefined);

    const user = userEvent.setup();
    renderPage();

    const keyName = await screen.findByText("primary-key");
    let cardContainer: HTMLElement | null = keyName.parentElement;
    while (cardContainer && cardContainer.querySelectorAll("button").length === 0) {
      cardContainer = cardContainer.parentElement;
    }

    const revokeButton = cardContainer?.querySelector("button");
    if (!revokeButton) {
      throw new Error("Could not find revoke API key button");
    }

    await user.click(revokeButton as HTMLButtonElement);

    await waitFor(() => {
      expect(ApiKeysService.revokeApiKeyApiV1ApiKeysApiKeyIdDelete).toHaveBeenCalledWith({
        apiKeyId: "key-1",
      });
    });
  });
});
