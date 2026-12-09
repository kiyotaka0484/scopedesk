"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  SUPPORTED_CURRENCIES,
  type FieldErrors,
  type SupportedCurrency,
} from "@/lib/validations";

export function ProposalDetailsCard({
  title,
  currency,
  clientName,
  clientEmail,
  summary,
  fieldErrors,
  onTitleChange,
  onCurrencyChange,
  onClientNameChange,
  onClientEmailChange,
  onSummaryChange,
  clearFieldError,
}: {
  title: string;
  currency: SupportedCurrency;
  clientName: string;
  clientEmail: string;
  summary: string;
  fieldErrors: FieldErrors;
  onTitleChange: (value: string) => void;
  onCurrencyChange: (value: SupportedCurrency) => void;
  onClientNameChange: (value: string) => void;
  onClientEmailChange: (value: string) => void;
  onSummaryChange: (value: string) => void;
  clearFieldError: (...keys: string[]) => void;
}) {
  return (
    <Card className="border-zinc-200/90 bg-white shadow-2xs">
      <CardHeader className="border-b border-zinc-100 pb-4">
        <CardTitle className="text-base font-semibold text-zinc-950">Proposal Details</CardTitle>
        <CardDescription>
          Core information shown at the top of the client approval portal.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <div className="space-y-1.5">
            <Label htmlFor="prop-title">Project title</Label>
            <Input
              id="prop-title"
              data-field="title"
              value={title}
              onChange={(e) => {
                onTitleChange(e.target.value);
                clearFieldError("title");
              }}
              placeholder="e.g. Marketing Website Redesign"
              required
              aria-invalid={Boolean(fieldErrors.title)}
            />
            {fieldErrors.title?.[0] && (
              <p className="text-xs text-destructive">{fieldErrors.title[0]}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prop-currency">Currency</Label>
            <select
              id="prop-currency"
              data-field="currency"
              value={currency}
              onChange={(e) => {
                onCurrencyChange(e.target.value as SupportedCurrency);
                clearFieldError("currency");
              }}
              className="flex h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {SUPPORTED_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="prop-client-name">Client / company name</Label>
            <Input
              id="prop-client-name"
              data-field="clientName"
              value={clientName}
              onChange={(e) => {
                onClientNameChange(e.target.value);
                clearFieldError("clientName");
              }}
              placeholder="e.g. Lumen Health Clinic"
              required
              aria-invalid={Boolean(fieldErrors.clientName)}
            />
            {fieldErrors.clientName?.[0] && (
              <p className="text-xs text-destructive">{fieldErrors.clientName[0]}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prop-client-email">
              Client email <span className="font-normal text-zinc-400">(optional)</span>
            </Label>
            <Input
              id="prop-client-email"
              data-field="clientEmail"
              type="email"
              value={clientEmail}
              onChange={(e) => {
                onClientEmailChange(e.target.value);
                clearFieldError("clientEmail");
              }}
              placeholder="ops@clientcompany.com"
              aria-invalid={Boolean(fieldErrors.clientEmail)}
            />
            {fieldErrors.clientEmail?.[0] && (
              <p className="text-xs text-destructive">{fieldErrors.clientEmail[0]}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prop-summary">Executive summary</Label>
          <Textarea
            id="prop-summary"
            data-field="summary"
            value={summary}
            onChange={(e) => {
              onSummaryChange(e.target.value);
              clearFieldError("summary");
            }}
            rows={3}
            placeholder="Summarize the project goal, timeline, and key outcomes..."
            aria-invalid={Boolean(fieldErrors.summary)}
          />
          {fieldErrors.summary?.[0] && (
            <p className="text-xs text-destructive">{fieldErrors.summary[0]}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
