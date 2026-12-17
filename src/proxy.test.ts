import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../next.config";
import { proxy } from "./proxy";

async function getConfigCspHeader(): Promise<string | undefined> {
  const rules = await nextConfig.headers?.();
  const rootRule = rules?.find((rule) => rule.source === "/:path*");
  return rootRule?.headers.find((header) => header.key === "Content-Security-Policy")?.value;
}

describe("Content-Security-Policy configuration", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("includes 'unsafe-eval' in next.config headers during development and omits it in production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const devCsp = await getConfigCspHeader();
    expect(devCsp).toContain("script-src 'self' 'unsafe-inline' https://checkout.razorpay.com 'unsafe-eval'");

    vi.stubEnv("NODE_ENV", "production");
    const prodCsp = await getConfigCspHeader();
    expect(prodCsp).toContain("script-src 'self' 'unsafe-inline' https://checkout.razorpay.com");
    expect(prodCsp).not.toContain("'unsafe-eval'");
  });

  it("includes 'unsafe-eval' in proxy nonce CSP during development and omits it in production", () => {
    vi.stubEnv("NODE_ENV", "development");
    const devReq = new NextRequest("http://localhost:3000/dashboard", {
      headers: { cookie: "aibos_access_token=token-123" },
    });
    const devCsp = proxy(devReq).headers.get("Content-Security-Policy");
    expect(devCsp).toContain("'unsafe-eval'");
    expect(devCsp).toContain("'strict-dynamic'");

    vi.stubEnv("NODE_ENV", "production");
    const prodReq = new NextRequest("http://localhost:3000/dashboard", {
      headers: { cookie: "aibos_access_token=token-123" },
    });
    const prodCsp = proxy(prodReq).headers.get("Content-Security-Policy");
    expect(prodCsp).not.toContain("'unsafe-eval'");
    expect(prodCsp).toContain("upgrade-insecure-requests;");
  });
});
