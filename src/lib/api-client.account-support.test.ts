import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "./api-client";

function okJson(data: unknown, status = 200) {
  return new Response(JSON.stringify({ data, meta: { requestId: "req-test" } }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("apiClient profile, security, supportTickets, and contact", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("updates user profile via PATCH /api/v1/me", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      okJson({
        id: "usr-1",
        email: "asha@example.com",
        fullName: "Asha Patel",
        mobile: "+91 9876543210",
        status: "active",
        verifiedAt: null,
        createdAt: "2026-12-15T00:00:00Z",
        updatedAt: "2026-12-15T00:01:00Z",
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const updated = await apiClient.auth.updateProfile({
      fullName: "Asha Patel",
      mobile: "+91 9876543210",
    });

    expect(updated.fullName).toBe("Asha Patel");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/backend/api/v1/me");
    expect(fetchMock.mock.calls[0][1]?.method).toBe("PATCH");
  });

  it("manages sessions and password changes", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        okJson({
          sessions: [
            {
              id: "sess-1",
              deviceInfo: "Chrome / Linux",
              ipAddress: "127.0.0.1",
              isCurrent: true,
              lastSeenAt: "2026-12-15T10:00:00Z",
              expiresAt: "2026-12-22T10:00:00Z",
              createdAt: "2026-12-15T10:00:00Z",
            },
          ],
        })
      )
      .mockResolvedValueOnce(okJson({ message: "Session revoked" }))
      .mockResolvedValueOnce(okJson({ revokedCount: 2 }))
      .mockResolvedValueOnce(okJson({ message: "Password updated" }));
    vi.stubGlobal("fetch", fetchMock);

    const list = await apiClient.auth.listSessions();
    expect(list.sessions).toHaveLength(1);
    expect(list.sessions[0].isCurrent).toBe(true);

    await apiClient.auth.revokeSession("sess-2");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/backend/api/v1/me/sessions/sess-2");
    expect(fetchMock.mock.calls[1][1]?.method).toBe("DELETE");

    const others = await apiClient.auth.revokeOtherSessions();
    expect(others.revokedCount).toBe(2);

    await apiClient.auth.changePassword({
      currentPassword: "OldPassword!1",
      newPassword: "NewPassword!2",
    });
    expect(fetchMock.mock.calls[3][0]).toBe("/api/backend/api/v1/auth/change-password");
  });

  it("resends verification email via POST /api/v1/auth/resend-verification", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        okJson({ message: "If your email is not yet verified, a verification link has been sent" })
      )
      .mockResolvedValueOnce(
        okJson({ message: "If your email is not yet verified, a verification link has been sent" })
      );
    vi.stubGlobal("fetch", fetchMock);

    const res = await apiClient.auth.resendVerification();
    expect(res.message).toContain("verification link");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/backend/api/v1/auth/resend-verification");
    expect(fetchMock.mock.calls[0][1]?.method).toBe("POST");
    expect(fetchMock.mock.calls[0][1]?.body).toBeUndefined();

    await apiClient.auth.resendVerification("  owner@example.com ");
    expect(fetchMock.mock.calls[1][1]?.method).toBe("POST");
    expect(fetchMock.mock.calls[1][1]?.body).toBe(JSON.stringify({ email: "owner@example.com" }));
  });

  it("parses verificationRequired on unverified auth.register responses", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      okJson({
        verificationRequired: true,
        message: "Registration successful. Please check your email.",
        user: {
          id: "usr-1",
          email: "owner@example.com",
          fullName: "Owner",
          status: "unverified",
          verifiedAt: null,
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await apiClient.auth.register({
      email: "owner@example.com",
      password: "Password123!",
      fullName: "Owner",
    });
    expect(res.verificationRequired).toBe(true);
    expect(res.user?.status).toBe("unverified");
  });

  it("creates and lists workspace support tickets and submits contact inquiries", async () => {
    const sampleTicket = {
      id: "tik-1",
      businessId: "biz-1",
      ticketNumber: "SUP-ABCD1234",
      subject: "GST export rounding check",
      category: "invoices",
      priority: "normal",
      replyEmail: "ops@example.com",
      reference: "INV-1001",
      description: "Need details on line item tax rounding on interstate PDF export.",
      attachmentName: null,
      status: "open",
      latestResponse: null,
      createdAt: "2026-12-15T10:00:00Z",
      updatedAt: "2026-12-15T10:00:00Z",
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJson(sampleTicket, 201))
      .mockResolvedValueOnce(okJson({ tickets: [sampleTicket] }))
      .mockResolvedValueOnce(
        okJson(
          {
            id: "inq-1",
            referenceCode: "AIB-12345678",
            createdAt: "2026-12-15T10:01:00Z",
          },
          201
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const created = await apiClient.supportTickets.create("biz-1", {
      subject: "GST export rounding check",
      category: "invoices",
      priority: "normal",
      email: "ops@example.com",
      reference: "INV-1001",
      description: "Need details on line item tax rounding on interstate PDF export.",
    });
    expect(created.ticketNumber).toBe("SUP-ABCD1234");
    const sentHeaders = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(sentHeaders.get("X-Business-ID")).toBe("biz-1");

    const list = await apiClient.supportTickets.list("biz-1");
    expect(list.tickets).toHaveLength(1);

    const inquiry = await apiClient.contact.submit({
      name: "Asha Patel",
      email: "asha@patel.in",
      businessName: "Patel Distributors",
      subject: "setup-help",
      message: "Looking for setup assistance for our 3 distribution branches.",
    });
    expect(inquiry.referenceCode).toBe("AIB-12345678");
  });

  it("lists and accepts pending workspace invitations via /api/v1/me/invitations", async () => {
    const sampleInv = {
      id: "inv-1",
      businessId: "biz-9",
      businessName: "Metro Electronics",
      role: "admin",
      status: "invited",
      invitedAt: "2026-12-16T00:00:00Z",
      createdAt: "2026-12-16T00:00:00Z",
    };
    const activatedMember = {
      id: "inv-1",
      businessId: "biz-9",
      userId: "usr-1",
      role: "admin",
      status: "active",
      createdAt: "2026-12-16T00:00:00Z",
      updatedAt: "2026-12-16T00:05:00Z",
      user: {
        id: "usr-1",
        email: "asha@example.com",
        fullName: "Asha Patel",
        status: "active",
      },
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJson({ invitations: [sampleInv] }))
      .mockResolvedValueOnce(okJson(activatedMember));
    vi.stubGlobal("fetch", fetchMock);

    const listed = await apiClient.auth.listInvitations();
    expect(listed.invitations).toHaveLength(1);
    expect(listed.invitations[0]?.businessName).toBe("Metro Electronics");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/backend/api/v1/me/invitations");

    const accepted = await apiClient.auth.acceptInvitation("inv-1", {
      idempotencyKey: "idem-inv-1",
    });
    expect(accepted.status).toBe("active");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/backend/api/v1/me/invitations/inv-1/accept");
    expect(fetchMock.mock.calls[1][1]?.method).toBe("POST");
    const acceptHeaders = new Headers(fetchMock.mock.calls[1][1]?.headers);
    expect(acceptHeaders.get("Idempotency-Key")).toBe("idem-inv-1");
  });
});
