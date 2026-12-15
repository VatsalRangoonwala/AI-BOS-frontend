"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, KeyRound, Mail } from "lucide-react";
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
    </div>
  );
}
