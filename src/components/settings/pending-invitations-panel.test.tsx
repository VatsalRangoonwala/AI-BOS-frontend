import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/providers/toast-provider";
import { ApiError, apiClient, type PendingInvitation } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { BusinessSettingsView } from "./business-settings-view";
import { IntegrationsGrid } from "./integrations-grid";
import { PendingInvitationsPanel } from "./pending-invitations-panel";

function renderWithProviders(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>
  );
}

describe("Settings invitations, business RBAC, and SMS integrations", () => {
  const userObj = {
    id: "usr-1",
    email: "member@example.com",
    fullName: "Neha Sharma",
    status: "active" as const,
    createdAt: "2026-08-01T00:00:00Z",
    updatedAt: "2026-08-01T00:00:00Z",
  };

  const pendingInv: PendingInvitation = {
    id: "inv-111",
    businessId: "biz-999",
    businessName: "Metro Electronics",
    role: "admin",
    status: "invited",
    invitedAt: "2026-12-16T00:00:00Z",
    createdAt: "2026-12-16T00:00:00Z",
  };

  beforeEach(() => {
    useAuthStore.setState({
      user: userObj,
      memberships: [],
      activeBusinessId: null,
      activeBusiness: null,
      isAuthenticated: true,
      isLoading: false,
      isInitialized: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAuthStore.getState().reset();
  });

  it("lists and accepts pending invitations, refreshing profile and switching active business", async () => {
    vi.spyOn(apiClient.auth, "listInvitations").mockResolvedValue({
      invitations: [pendingInv],
    });
    const acceptSpy = vi.spyOn(apiClient.auth, "acceptInvitation").mockResolvedValueOnce({
      id: pendingInv.id,
      businessId: pendingInv.businessId,
      userId: userObj.id,
      role: "admin",
      status: "active",
      createdAt: "2026-12-16T00:00:00Z",
      updatedAt: "2026-12-16T00:05:00Z",
      user: {
        id: userObj.id,
        email: userObj.email,
        fullName: userObj.fullName,
        status: "active",
      },
    });
    vi.spyOn(apiClient.auth, "getMe").mockResolvedValueOnce({
      user: userObj,
      memberships: [
        {
          businessId: pendingInv.businessId,
          businessName: pendingInv.businessName,
          role: "admin",
          status: "active",
        },
      ],
    });

    const onAccepted = vi.fn();
    renderWithProviders(<PendingInvitationsPanel onAccepted={onAccepted} />);

    expect(await screen.findByText("Metro Electronics")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Accept invitation/i }));

    await waitFor(() => {
      expect(acceptSpy).toHaveBeenCalledWith(
        pendingInv.id,
        expect.objectContaining({ idempotencyKey: expect.any(String) })
      );
      expect(onAccepted).toHaveBeenCalledTimes(1);
    });

    expect(useAuthStore.getState().activeBusinessId).toBe("biz-999");
    expect(useAuthStore.getState().activeBusiness?.role).toBe("admin");
  });

  it("shows an error toast when accepting an invitation fails", async () => {
    vi.spyOn(apiClient.auth, "listInvitations").mockResolvedValue({
      invitations: [pendingInv],
    });
    vi.spyOn(apiClient.auth, "acceptInvitation").mockRejectedValueOnce(
      new ApiError(409, { code: "invitation_not_pending", message: "Invitation already used" })
    );

    renderWithProviders(<PendingInvitationsPanel />);

    expect(await screen.findByText("Metro Electronics")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Accept invitation/i }));

    expect(await screen.findByText("Could not accept invitation")).toBeTruthy();
    expect(screen.getByText("Invitation already used")).toBeTruthy();
  });

  it("keeps BusinessSettingsView read-only for non-owner roles", async () => {
    useAuthStore.setState({
      activeBusinessId: "biz-1",
      activeBusiness: {
        businessId: "biz-1",
        businessName: "Shop One",
        role: "admin",
        status: "active",
      },
    });
    vi.spyOn(apiClient.businesses, "get").mockResolvedValueOnce({
      id: "biz-1",
      name: "Shop One",
      legalName: null,
      phone: "+919876543210",
      address: "MG Road",
      timezone: "Asia/Kolkata",
      currency: "INR",
      invoicePrefix: "INV-",
      invoiceSequence: 1001,
      status: "active",
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:00:00Z",
    });

    renderWithProviders(<BusinessSettingsView />);

    expect(await screen.findByText("View-only access (admin)")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Save business/i })).toBeNull();
  });

  it("displays live SMS gateway status in IntegrationsGrid", async () => {
    useAuthStore.setState({
      activeBusinessId: "biz-1",
      activeBusiness: {
        businessId: "biz-1",
        businessName: "Shop One",
        role: "owner",
        status: "active",
      },
    });
    vi.spyOn(apiClient.subscriptions, "get").mockResolvedValue({
      effectivePlanKey: "free",
      subscription: null,
      pendingCheckout: null,
      plan: {
        id: "plan-free",
        planKey: "free",
        name: "Free",
        description: "Starter",
        billingInterval: "none",
        priceMinor: 0,
        currency: "INR",
        provider: "internal",
        providerPlanId: null,
        entitlements: {
          monthlyInvoicesLimit: 25,
          monthlyAiActionsLimit: 25,
          maxTeamMembers: 2,
          monthlyWhatsappLimit: 5,
          whatsappEnabled: true,
          aiReportsEnabled: false,
          advancedAnalyticsEnabled: false,
          teamManagementEnabled: true,
        },
        isActive: true,
      },
      entitlements: {
        monthlyInvoicesLimit: 25,
        monthlyAiActionsLimit: 25,
        maxTeamMembers: 2,
        monthlyWhatsappLimit: 5,
        whatsappEnabled: true,
        aiReportsEnabled: false,
        advancedAnalyticsEnabled: false,
        teamManagementEnabled: true,
      },
      usage: {
        periodKey: "2026-12",
        invoicesIssued: { metric: "invoices_issued", consumed: 1, limit: 25, unlimited: false },
        aiActions: { metric: "ai_actions", consumed: 0, limit: 25, unlimited: false },
        whatsappMessages: { metric: "whatsapp_messages", consumed: 0, limit: 5, unlimited: false },
        teamMembers: { metric: "team_members", consumed: 1, limit: 2, unlimited: false },
      },
      history: [],
    });
    vi.spyOn(apiClient.notificationPreferences, "get").mockResolvedValueOnce({
      businessId: "biz-1",
      emailEnabled: true,
      smsEnabled: true,
      whatsappEnabled: false,
      paymentRemindersEnabled: true,
      stockAlertsEnabled: true,
      orderUpdatesEnabled: true,
      weeklySummaryEnabled: false,
      notificationEmail: null,
      whatsappPhone: null,
      smsPhone: "+919876543210",
      whatsappOptedIn: false,
      whatsappOptedInAt: null,
      updatedAt: "2026-12-16T00:00:00Z",
    });

    renderWithProviders(<IntegrationsGrid />);

    expect(screen.getByText("SMS gateway")).toBeTruthy();
    expect(await screen.findByText("Enabled")).toBeTruthy();
  });
});
