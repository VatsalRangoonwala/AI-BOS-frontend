import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiClient } from "@/lib/api-client";
import { VerifyEmailCard } from "./verify-email-card";

let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useSearchParams: () => mockSearchParams,
}));

describe("VerifyEmailCard", () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams("email=asha%40example.com");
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
    expect(resendSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/If your email is not yet verified/i)).toBeTruthy();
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
