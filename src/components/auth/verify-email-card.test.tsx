import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { VerifyEmailCard } from "./verify-email-card";

let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useSearchParams: () => mockSearchParams,
}));

describe("VerifyEmailCard", () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams("email=asha%40example.com");
    useAuthStore.getState().reset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("resends verification email when authenticated", async () => {
    const resendSpy = vi.spyOn(apiClient.auth, "resendVerification").mockResolvedValueOnce({
      message: "If your email is not yet verified, a verification link has been sent",
    });

    render(<VerifyEmailCard />);

    fireEvent.click(screen.getByRole("button", { name: /Resend verification email/i }));

    await waitFor(() => {
      expect(screen.getByText(/Verification email requested/i)).toBeTruthy();
    });
    expect(resendSpy).toHaveBeenCalledWith("asha@example.com");
    expect(screen.getByText(/If your email is not yet verified/i)).toBeTruthy();
  });

  it("prompts for email when query email is missing and sends typed email", async () => {
    mockSearchParams = new URLSearchParams();
    const resendSpy = vi.spyOn(apiClient.auth, "resendVerification").mockResolvedValueOnce({
      message: "If your email is not yet verified, a verification link has been sent",
    });

    render(<VerifyEmailCard />);

    fireEvent.click(screen.getByRole("button", { name: /Resend verification email/i }));
    await waitFor(() => {
      expect(screen.getByText(/Enter your email address/i)).toBeTruthy();
    });
    expect(resendSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Account email/i), {
      target: { value: "manual@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Resend verification email/i }));

    await waitFor(() => {
      expect(resendSpy).toHaveBeenCalledWith("manual@example.com");
    });
  });

  it("links to sign-in after verification when unauthenticated", async () => {
    mockSearchParams = new URLSearchParams("email=asha%40example.com&token=tok_valid_123456");
    vi.spyOn(apiClient.auth, "verifyEmail").mockResolvedValueOnce({
      message: "Email verified",
    });

    render(<VerifyEmailCard />);

    await waitFor(() => {
      expect(screen.getByText(/Email verified successfully/i)).toBeTruthy();
    });
    expect(screen.getByRole("link", { name: /Continue to sign in/i }).getAttribute("href")).toBe(
      "/login?redirect=%2Fonboarding"
    );
  });

  it("prompts to sign in when resend returns 401", async () => {
    vi.spyOn(apiClient.auth, "resendVerification").mockRejectedValueOnce(
      new ApiError(401, { code: "unauthorized", message: "Authentication required" })
    );

    render(<VerifyEmailCard />);

    fireEvent.click(screen.getByRole("button", { name: /Resend verification email/i }));

    await waitFor(() => {
      expect(screen.getByText(/Sign in to resend link/i)).toBeTruthy();
    });
    expect(screen.getByRole("link", { name: /Go to sign in/i }).getAttribute("href")).toBe("/login");
  });
});
