"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { contactMessageSchema, fieldErrorsFrom, type FieldErrors } from "@/lib/validations";

type ContactApiResponse =
  | { ok: true; id: string; message: string }
  | { ok: false; error: string; fieldErrors?: FieldErrors };

export function ContactForm({ operatorName = "ScopeDesk" }: { operatorName?: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  function clearError(field: string) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (formError) setFormError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsed = contactMessageSchema.safeParse({ name, email, subject, message });
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFrom(parsed.error));
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = (await res.json()) as ContactApiResponse;
      if (!res.ok || !json.ok) {
        if (!json.ok && json.fieldErrors) setFieldErrors(json.fieldErrors);
        const errMsg = !json.ok ? json.error : "Could not send your message.";
        setFormError(errMsg);
        toast.error(errMsg);
        return;
      }

      setSubmitted(true);
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
      toast.success("Message received. We will reply shortly.");
    } catch {
      const msg = "Network error while sending your message. Please try again.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-6 text-sm text-emerald-950">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
          <div className="space-y-2">
            <p className="font-semibold">Message sent</p>
            <p className="text-xs leading-relaxed text-emerald-900">
              Thanks for contacting {operatorName}. Your inquiry has been logged and our team will
              get back to you as soon as possible.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSubmitted(false)}
              className="mt-2 bg-white"
            >
              Send another message
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
          <span>{formError}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="contact-name">Your name</Label>
          <Input
            id="contact-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearError("name");
            }}
            placeholder="Alex Rivera"
            required
            aria-invalid={Boolean(fieldErrors.name)}
          />
          {fieldErrors.name?.[0] && (
            <p className="text-xs font-medium text-destructive">{fieldErrors.name[0]}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="contact-email">Email address</Label>
          <Input
            id="contact-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearError("email");
            }}
            placeholder="you@agency.com"
            required
            aria-invalid={Boolean(fieldErrors.email)}
          />
          {fieldErrors.email?.[0] && (
            <p className="text-xs font-medium text-destructive">{fieldErrors.email[0]}</p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="contact-subject">Subject</Label>
        <Input
          id="contact-subject"
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            clearError("subject");
          }}
          placeholder="e.g. Question about ScopeDesk Pro or data export"
          required
          aria-invalid={Boolean(fieldErrors.subject)}
        />
        {fieldErrors.subject?.[0] && (
          <p className="text-xs font-medium text-destructive">{fieldErrors.subject[0]}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="contact-message">Message</Label>
        <Textarea
          id="contact-message"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            clearError("message");
          }}
          rows={5}
          placeholder="Tell us how we can help..."
          required
          aria-invalid={Boolean(fieldErrors.message)}
        />
        {fieldErrors.message?.[0] && (
          <p className="text-xs font-medium text-destructive">{fieldErrors.message[0]}</p>
        )}
      </div>

      <Button type="submit" disabled={submitting} className="h-9 px-5">
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Sending…
          </>
        ) : (
          <>
            <Send className="size-4" />
            Send message
          </>
        )}
      </Button>
    </form>
  );
}
