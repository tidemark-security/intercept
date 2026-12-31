import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountThemeProvider, ThemeProvider } from "@/contexts/ThemeContext";
import { initialDraft, presets } from "@/theme/palette";
import { readAccountPalette } from "@/theme/palettePreference";
import { formatThemeDocument } from "@/theme/themeDocument";
import { ThemeJsonForm } from "./ThemeJsonForm";

const accountId = "profile-account";

vi.mock("@/contexts/sessionContext", () => ({
  useSession: () => ({ status: "authenticated", user: { id: accountId } }),
}));

function renderForm() {
  return render(
    <ThemeProvider initialThemePreference="dark">
      <AccountThemeProvider>
        <ThemeJsonForm />
      </AccountThemeProvider>
    </ThemeProvider>,
  );
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-palette");
  document.documentElement.removeAttribute("style");
});

describe("Profile theme JSON", () => {
  it("reports parser errors and only applies valid JSON on submit", () => {
    renderForm();
    const input = screen.getByRole("textbox", { name: "Theme JSON" });
    const apply = screen.getByRole("button", { name: /Apply$/ });
    const theme = formatThemeDocument({ method: "guided", draft: initialDraft(presets[1]) });

    expect(apply).toBeDisabled();
    fireEvent.change(input, { target: { value: '{"version":' } });
    fireEvent.click(apply);
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid JSON");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(readAccountPalette(accountId)).toBeNull();
    expect(document.documentElement).not.toHaveAttribute("data-palette");

    fireEvent.change(input, { target: { value: theme } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute("data-palette");
    fireEvent.click(apply);
    expect(screen.getByRole("status", { name: "" })).toHaveTextContent("Theme applied");
    expect(readAccountPalette(accountId)).toBe(theme);
    expect(document.documentElement.style.getPropertyValue("--color-brand-primary")).toBe("181 160 255");

    fireEvent.change(input, { target: { value: theme.replace('"version": 1', '"version": 2') } });
    fireEvent.click(apply);
    expect(screen.getByRole("alert")).toHaveTextContent("Unsupported theme version");
    expect(readAccountPalette(accountId)).toBe(theme);
    expect(document.documentElement.style.getPropertyValue("--color-brand-primary")).toBe("181 160 255");
  });

  it("shows the active document when reopened and resets the saved theme", () => {
    const theme = formatThemeDocument({ method: "tokens", draft: initialDraft(presets[2]) });
    const form = renderForm();
    fireEvent.change(screen.getByRole("textbox", { name: "Theme JSON" }), { target: { value: theme } });
    fireEvent.click(screen.getByRole("button", { name: /Apply$/ }));
    form.unmount();

    renderForm();
    const input = screen.getByRole("textbox", { name: "Theme JSON" });
    expect(input).toHaveValue(theme);
    const reset = screen.getByRole("button", { name: /Reset theme$/ });
    fireEvent.click(reset);
    expect(input).toHaveValue("");
    expect(reset).toBeDisabled();
    expect(screen.getByRole("status", { name: "" })).toHaveTextContent("Restored the Intercept theme.");
    expect(readAccountPalette(accountId)).toBeNull();
    expect(document.documentElement).not.toHaveAttribute("data-palette");
  });
});
