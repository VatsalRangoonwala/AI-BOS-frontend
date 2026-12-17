import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/lib/stores/auth-store";
import { AuthGuard } from "./auth-guard";

const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
  usePathname: () => "/dashboard",
}));

describe("AuthGuard", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    useAuthStore.getState().reset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("redirects unverified users to /verify-email and never renders protected children", async () => {
    useAuthStore.setState({
      user: {
        id: "usr-1",
        email: "unverified@example.com",
        fullName: "Unverified User",
        status: "unverified",
        verifiedAt: null,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      isAuthenticated: true,
      isLoading: false,
      isInitialized: true,
    });

    render(
      <AuthGuard>
        <div>Secret Dashboard</div>
      </AuthGuard>
    );

    expect(screen.queryByText("Secret Dashboard")).toBeNull();
    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/verify-email?email=unverified%40example.com");
    });
  });

  it("renders protected children for verified active users", () => {
    useAuthStore.setState({
      user: {
        id: "usr-2",
        email: "verified@example.com",
        fullName: "Verified User",
        status: "active",
        verifiedAt: "2026-01-02T00:00:00Z",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-02T00:00:00Z",
      },
      isAuthenticated: true,
      isLoading: false,
      isInitialized: true,
    });

    render(
      <AuthGuard>
        <div>Secret Dashboard</div>
      </AuthGuard>
    );

    expect(screen.getByText("Secret Dashboard")).toBeTruthy();
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
