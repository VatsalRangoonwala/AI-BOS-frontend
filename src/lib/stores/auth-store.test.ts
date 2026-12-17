import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { apiClient, getStoredActiveBusinessId, clearStoredActiveBusinessId } from "@/lib/api-client";
import { useAuthStore } from "./auth-store";

describe("useAuthStore", () => {
  beforeEach(() => {
    clearStoredActiveBusinessId();
    useAuthStore.getState().reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("initializes with default empty unauthenticated state", () => {
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.memberships).toEqual([]);
    expect(state.activeBusinessId).toBeNull();
    expect(state.activeBusiness).toBeNull();
    expect(state.isAuthenticated).toBe(false);
  });

  it("sets user and updates isAuthenticated flag", () => {
    const mockUser = {
      id: "usr_100",
      email: "retailer@example.com",
      fullName: "Anand Retail",
      status: "active" as const,
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    };

    useAuthStore.getState().setUser(mockUser);
    expect(useAuthStore.getState().user?.fullName).toBe("Anand Retail");
    expect(useAuthStore.getState().isAuthenticated).toBe(true);

    useAuthStore.getState().setUser(null);
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it("manages memberships and active business resolution", () => {
    const mockMemberships = [
      {
        businessId: "biz_1",
        businessName: "Mumbai Flagship Store",
        role: "owner" as const,
        status: "active" as const,
      },
      {
        businessId: "biz_2",
        businessName: "Pune Outlet",
        role: "admin" as const,
        status: "active" as const,
      },
    ];

    useAuthStore.getState().setMemberships(mockMemberships);
    useAuthStore.getState().setActiveBusinessId("biz_1");

    let state = useAuthStore.getState();
    expect(state.activeBusiness?.businessName).toBe("Mumbai Flagship Store");

    useAuthStore.getState().switchBusiness("biz_2");
    state = useAuthStore.getState();
    expect(state.activeBusinessId).toBe("biz_2");
    expect(state.activeBusiness?.businessName).toBe("Pune Outlet");
  });

  it("resets store state cleanly", () => {
    useAuthStore.getState().setUser({
      id: "usr_1",
      email: "user@test.com",
      fullName: "Test",
      status: "active",
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    });
    useAuthStore.getState().setActiveBusinessId("biz_1");

    useAuthStore.getState().reset();
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.activeBusinessId).toBeNull();
    expect(state.isAuthenticated).toBe(false);
  });

  it("syncs stored active business id during refreshProfile", async () => {
    const getMeSpy = vi.spyOn(apiClient.auth, "getMe").mockResolvedValueOnce({
      user: {
        id: "usr_1",
        email: "user@test.com",
        fullName: "Test User",
        status: "active",
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      },
      memberships: [
        {
          businessId: "biz_new",
          businessName: "Invited Store",
          role: "admin",
          status: "active",
        },
      ],
    });

    await useAuthStore.getState().refreshProfile();

    expect(getMeSpy).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().activeBusinessId).toBe("biz_new");
    expect(getStoredActiveBusinessId()).toBe("biz_new");

    getMeSpy.mockResolvedValueOnce({
      user: {
        id: "usr_1",
        email: "user@test.com",
        fullName: "Test User",
        status: "active",
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      },
      memberships: [],
    });

    await useAuthStore.getState().refreshProfile();
    expect(useAuthStore.getState().activeBusinessId).toBeNull();
    expect(getStoredActiveBusinessId()).toBeNull();
  });

  it("keeps state unauthenticated on register when email verification is required", async () => {
    const registerSpy = vi.spyOn(apiClient.auth, "register").mockResolvedValueOnce({
      verificationRequired: true,
      message: "Verify your email",
      user: {
        id: "usr_unverified",
        email: "new@example.com",
        fullName: "New Owner",
        status: "unverified",
        verifiedAt: null,
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      },
    });
    const getMeSpy = vi.spyOn(apiClient.auth, "getMe");

    await useAuthStore.getState().register({
      email: "new@example.com",
      password: "Password123!",
      fullName: "New Owner",
    });

    expect(registerSpy).toHaveBeenCalledTimes(1);
    expect(getMeSpy).not.toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().isInitialized).toBe(true);
  });

  it("clears authentication when getMe returns an unverified user", async () => {
    vi.spyOn(apiClient.auth, "getMe").mockResolvedValueOnce({
      user: {
        id: "usr_unverified",
        email: "stale@example.com",
        fullName: "Stale User",
        status: "unverified",
        verifiedAt: null,
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      },
      memberships: [],
    });

    await useAuthStore.getState().initialize();

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().isInitialized).toBe(true);
  });
});
