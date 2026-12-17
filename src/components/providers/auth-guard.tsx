"use client";

import React, { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { isEmailUnverifiedUser } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { Loader2 } from "lucide-react";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);
  const router = useRouter();
  const pathname = usePathname();
  const unverified = isEmailUnverifiedUser(user);

  useEffect(() => {
    if (isLoading) return;
    if (unverified) {
      const target = user?.email
        ? `/verify-email?email=${encodeURIComponent(user.email)}`
        : "/verify-email";
      router.replace(target);
      return;
    }
    if (!isAuthenticated) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
    }
  }, [isLoading, isAuthenticated, unverified, user?.email, pathname, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-sm font-medium text-muted-foreground">Loading workspace…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || unverified) {
    return null;
  }

  return <>{children}</>;
}
