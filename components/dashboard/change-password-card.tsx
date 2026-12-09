"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { changePasswordAction } from "@/app/dashboard/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePasswordSchema, fieldErrorsFrom, type FieldErrors } from "@/lib/validations";

export function ChangePasswordCard({ isDemo = false }: { isDemo?: boolean }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isPending, startTransition] = useTransition();

  function clearError(field: string) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFrom(parsed.error));
      return;
    }

    setFieldErrors({});
    startTransition(async () => {
      const res = await changePasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      if (!res.ok) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        toast.error(res.error ?? "Could not change password.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated successfully.");
    });
  }

  return (
    <Card className="border-zinc-200/90 bg-white shadow-2xs">
      <CardHeader className="border-b border-zinc-100 pb-4">
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
          <KeyRound className="size-4 text-zinc-500" />
          Password &amp; Security
        </CardTitle>
        <CardDescription>
          Update the password used to sign in to your agency workspace.
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-5">
        {isDemo ? (
          <div className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-zinc-600">
              Password changes are disabled in temporary demo sandboxes because demo sessions are
              passwordless and reset automatically.
            </p>
            <Link
              href="/signup"
              className={buttonVariants({ variant: "outline", size: "sm", className: "shrink-0" })}
            >
              Create my own account
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="max-w-xl space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="settings-current-password">Current password</Label>
              <Input
                id="settings-current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  clearError("currentPassword");
                }}
                placeholder="Enter your current password"
                aria-invalid={Boolean(fieldErrors.currentPassword)}
              />
              {fieldErrors.currentPassword?.[0] && (
                <p className="text-xs text-destructive">{fieldErrors.currentPassword[0]}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="settings-new-password">New password</Label>
                <Input
                  id="settings-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    clearError("newPassword");
                  }}
                  placeholder="At least 8 characters"
                  aria-invalid={Boolean(fieldErrors.newPassword)}
                />
                {fieldErrors.newPassword?.[0] && (
                  <p className="text-xs text-destructive">{fieldErrors.newPassword[0]}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-confirm-password">Confirm new password</Label>
                <Input
                  id="settings-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    clearError("confirmPassword");
                  }}
                  placeholder="Re-enter new password"
                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                />
                {fieldErrors.confirmPassword?.[0] && (
                  <p className="text-xs text-destructive">{fieldErrors.confirmPassword[0]}</p>
                )}
              </div>
            </div>

            <p className="text-[11px] text-zinc-500">
              Use at least 8 characters with at least one letter and one number.
            </p>

            <div className="flex items-center justify-end border-t border-zinc-100 pt-4">
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Updating password…
                  </>
                ) : (
                  "Update password"
                )}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
