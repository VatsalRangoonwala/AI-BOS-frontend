import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { LoginForm } from "./login-form";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("LoginForm", () => {
  beforeEach(() => {
    pushMock.mockReset();
    useAuthStore.getState().reset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("displays verification prompt with email link on 403 email_not_verified", async () => {
    vi.spyOn(apiClient.auth, "login").mockRejectedValueOnce(
      new ApiError(403, { code: "email_not_verified", message: "Verify your email before signing in" })
    );

    render(<LoginForm />);

    fireEvent.change(screen.getByLabelText(/^Email/i), {
      target: { value: "unverified@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: "Password123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign in/i }));

    await waitFor(() => {
      expect(screen.getByText(/Verify your email before signing in/i)).toBeTruthy();
    });
    expect(screen.getByRole("link", { name: /Open verification/i }).getAttribute("href")).toBe(
      "/verify-email?email=unverified%40example.com"
    );
    expect(pushMock).not.toHaveBeenCalled();
  });
});
