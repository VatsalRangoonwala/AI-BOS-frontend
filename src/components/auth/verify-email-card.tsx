"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, KeyRound, Mail, RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AuthStatusAlert } from "@/components/auth/auth-status-alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ApiError, apiClient } from "@/lib/api-client";

const tokenSchema = z.object({
  token: z.string().trim().min(6, "Paste the verification token from your email."),
});

type TokenValues = z.infer<typeof tokenSchema>;
type VerificationState = "pending" | "verifying" | "error" | "success";

export function VerifyEmailCard() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const emailParam = searchParams.get("email") || "";

  const [state, setState] = useState<VerificationState>(token ? "verifying" : "pending");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [resendBusy, setResendBusy] = useState(false);
  const [resendStatus, setResendStatus] = useState<{
    variant: "success" | "warning" | "error";
    title: string;
    message: string;
    needsLogin?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    let mounted = true;
    apiClient.auth
      .verifyEmail(token)
      .then(() => {
        if (mounted) setState("success");
      })
      .catch((error) => {
        if (!mounted) return;
        setState("error");
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "This verification link is invalid or has expired."
        );
      });
    return () => {
      mounted = false;
    };
  }, [token]);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TokenValues>({
    resolver: zodResolver(tokenSchema),
    defaultValues: { token: token ?? "" },
  });

  async function onSubmit(values: TokenValues) {
    setErrorMessage("");
    try {
      await apiClient.auth.verifyEmail(values.token.trim());
      setState("success");
    } catch (error) {
      const msg =
        error instanceof ApiError || error instanceof Error
          ? error.message
          : "Verification token could not be validated.";
      setError("token", { message: msg });
      setState("error");
      setErrorMessage(msg);
    }
  }

  async function onResend() {
    if (resendBusy) return;
    setResendBusy(true);
    setResendStatus(null);
    try {
      const response = await apiClient.auth.resendVerification();
      setResendStatus({
        variant: "success",
        title: "Verification email requested",
        message: response.message || "If your email is not yet verified, a verification link has been sent.",
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setResendStatus({
          variant: "warning",
          title: "Sign in to resend link",
          message: "Your session is not active. Please sign in and try resending again.",
          needsLogin: true,
        });
      } else {
        const msg =
          error instanceof ApiError || error instanceof Error
            ? error.message
            : "Failed to resend verification email.";
        setResendStatus({
          variant: "error",
          title: "Could not resend email",
          message: msg,
        });
      }
    } finally {
      setResendBusy(false);
    }
  }

  if (state === "verifying") {
    return (
      <div className="space-y-4 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
          <Mail className="size-6" aria-hidden="true" />
        </span>
        <p className="text-sm font-semibold">Verifying your email link…</p>
        <p className="text-xs text-muted-foreground">Please wait while we confirm your token.</p>
      </div>
    );
  }

  if (state === "success") {
    return (
      <div className="space-y-5">
        <AuthStatusAlert variant="success" title="Email verified successfully">
          {emailParam ? (
            <>
              <strong>{emailParam}</strong> is now confirmed for your AI-BOS account.
            </>
          ) : (
            "Your email address is now confirmed for your AI-BOS account."
          )}
        </AuthStatusAlert>
        <Button asChild block size="lg" className="rounded-xl">
          <Link href="/onboarding">
            Set up your business
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {state === "error" ? (
        <AuthStatusAlert variant="warning" title="Verification failed">
          {errorMessage || "This verification link or token is invalid or has expired."}
        </AuthStatusAlert>
      ) : null}

      <div className="rounded-2xl border border-border bg-muted/40 p-5 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary">
          <Mail className="size-6" aria-hidden="true" />
        </span>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.15em] text-warning">
          Check your inbox
        </p>
        {emailParam ? <p className="mt-2 break-all text-sm font-semibold">{emailParam}</p> : null}
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          Open the verification link we sent to your email, or paste the verification token below.
        </p>
      </div>

      <form className="space-y-4" noValidate onSubmit={handleSubmit(onSubmit)}>
        <Field>
          <FieldLabel htmlFor="verification-token" required>
            Verification token
          </FieldLabel>
          <Input
            id="verification-token"
            placeholder="Paste token from email"
            invalid={Boolean(errors.token)}
            aria-describedby={errors.token ? "verification-token-error" : undefined}
            {...register("token")}
          />
          {errors.token ? <FieldError id="verification-token-error">{errors.token.message}</FieldError> : null}
        </Field>
        <Button
          block
          size="lg"
          type="submit"
          className="rounded-xl"
          isLoading={isSubmitting}
          loadingText="Verifying…"
          leadingIcon={KeyRound}
        >
          Verify email token
        </Button>
      </form>

      {resendStatus ? (
        <AuthStatusAlert variant={resendStatus.variant} title={resendStatus.title}>
          {resendStatus.message}{" "}
          {resendStatus.needsLogin ? (
            <Link className="font-semibold text-primary hover:underline" href="/login">
              Go to sign in
            </Link>
          ) : null}
        </AuthStatusAlert>
      ) : null}

      <div className="border-t border-border pt-4 text-center">
        <p className="mb-3 text-xs text-muted-foreground">Did not receive the verification link?</p>
        <Button
          block
          variant="outline"
          size="md"
          type="button"
          className="rounded-xl"
          isLoading={resendBusy}
          loadingText="Sending verification link…"
          leadingIcon={RotateCw}
          onClick={onResend}
        >
          Resend verification email
        </Button>
      </div>
    </div>
  );
}
