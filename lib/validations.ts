import { z } from "zod";

/** Collapses whitespace and trims; rejects control characters. */
const cleanText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .refine((v) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v), {
      message: "Contains invalid characters",
    });

const personName = cleanText(160)
  .pipe(z.string().min(2, "Please enter your full name"))
  .transform((v) => v.replace(/\s+/g, " "));

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

const normalizedEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address"));

export const PASSWORD_MAX_LENGTH = 128;

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(PASSWORD_MAX_LENGTH, `Use ${PASSWORD_MAX_LENGTH} characters or fewer`)
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

const confirmPasswordField = z
  .string()
  .min(1, "Please confirm your new password")
  .max(PASSWORD_MAX_LENGTH);

export const signInSchema = z.object({
  email: normalizedEmail,
  password: z.string().min(1, "Password is required").max(PASSWORD_MAX_LENGTH),
});

export const signUpSchema = z.object({
  fullName: cleanText(120).pipe(z.string().min(2, "Please enter your name")),
  agencyName: cleanText(120).optional().or(z.literal("")),
  email: normalizedEmail,
  password: passwordSchema,
  acceptTerms: z.literal(true, {
    error: "You must agree to the Terms of Service and Privacy Policy",
  }),
});

export const forgotPasswordSchema = z.object({
  email: normalizedEmail,
});

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: confirmPasswordField,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(PASSWORD_MAX_LENGTH),
    newPassword: passwordSchema,
    confirmPassword: confirmPasswordField,
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from your current password",
    path: ["newPassword"],
  });

export const contactMessageSchema = z.object({
  name: cleanText(120).pipe(z.string().min(2, "Please enter your name")),
  email: normalizedEmail,
  subject: cleanText(200).pipe(z.string().min(3, "Please enter a short subject")),
  message: cleanText(5000).pipe(
    z.string().min(10, "Please share a bit more detail (at least 10 characters)"),
  ),
});

// ---------------------------------------------------------------------------
// Public client portal
// ---------------------------------------------------------------------------

export const publicSlugSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{7,119}$/, "Invalid proposal link");

export const uuidSchema = z.uuid("Invalid identifier");

export const approveProposalSchema = z.object({
  signerName: personName,
  agreed: z.literal(true, { error: "You must accept the scope to sign" }),
});

export const changeOrderDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  signerName: personName,
});

export const changeRequestSchema = z.object({
  requesterName: personName,
  title: cleanText(200).pipe(z.string().min(3, "Give the request a short title")),
  description: cleanText(2000).pipe(z.string().min(10, "Describe the change in a sentence or two")),
});

// ---------------------------------------------------------------------------
// Dashboard & Agency Settings
// ---------------------------------------------------------------------------

export const SUPPORTED_CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "NZD", "CHF"] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const currencySchema = z.enum(SUPPORTED_CURRENCIES, {
  error: "Select a supported currency",
});

export const profileSettingsSchema = z.object({
  fullName: cleanText(120).pipe(z.string().min(2, "Enter your full name")),
  agencyName: cleanText(120)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : null)),
  currency: currencySchema,
  brandColor: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Use a 6-digit hex color such as #4f46e5"),
});

export const scopeItemInputSchema = z.object({
  id: uuidSchema.optional(),
  title: cleanText(200).pipe(z.string().min(1, "Item title is required")),
  description: cleanText(2000)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : null)),
});

/**
 * Strict finite numeric parser that rejects empty/whitespace strings instead of
 * letting `z.coerce.number()` silently turn `""` into `0`.
 */
const requiredNumber = (requiredMsg: string, invalidMsg: string) =>
  z
    .union([z.number(), z.string()], { error: requiredMsg })
    .transform((v) => (typeof v === "string" ? v.trim() : v))
    .refine((v) => v !== "", { message: requiredMsg })
    .transform((v) => (typeof v === "number" ? v : Number(v)))
    .pipe(z.number({ error: invalidMsg }).finite(invalidMsg));

export const milestoneInputSchema = z.object({
  id: uuidSchema.optional(),
  title: cleanText(200).pipe(z.string().min(1, "Milestone title is required")),
  amount: requiredNumber("Enter a milestone amount", "Enter a valid amount")
    .pipe(z.number().min(0, "Amount cannot be negative").max(99_999_999, "Amount is too large")),
  dueDate: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), {
      message: "Use YYYY-MM-DD date format",
    })
    .transform((v) => (v === "" ? null : v)),
});

export const proposalInputSchema = z.object({
  title: cleanText(200).pipe(z.string().min(2, "Project title is required")),
  clientName: cleanText(160).pipe(z.string().min(1, "Client name is required")),
  clientEmail: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => v === "" || z.email().safeParse(v).success, {
      message: "Enter a valid client email",
    })
    .transform((v) => (v === "" ? null : v)),
  summary: cleanText(5000)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : null)),
  currency: currencySchema,
  status: z.enum(["draft", "sent"]),
  deliverables: z
    .array(scopeItemInputSchema)
    .min(1, "Add at least one included deliverable")
    .max(50, "Maximum 50 deliverables per proposal"),
  outOfScope: z
    .array(scopeItemInputSchema)
    .max(50, "Maximum 50 exclusions per proposal"),
  milestones: z
    .array(milestoneInputSchema)
    .min(1, "Add at least one payment milestone")
    .max(25, "Maximum 25 milestones per proposal"),
});

export const toggleScopeItemSchema = z.object({
  itemId: uuidSchema,
  projectId: uuidSchema,
  completed: z.enum(["true", "false"]).transform((v) => v === "true"),
});

export const updateMilestoneStatusSchema = z.object({
  milestoneId: uuidSchema,
  projectId: uuidSchema,
  status: z.enum(["pending", "in_progress", "paid"]),
});

export const updateProjectStatusSchema = z.object({
  projectId: uuidSchema,
  status: z.enum(["draft", "sent", "approved", "completed"]),
  forceComplete: z.boolean().optional(),
});

export const createChangeOrderSchema = z.object({
  projectId: uuidSchema,
  title: cleanText(200).pipe(z.string().min(3, "Enter a short change order title")),
  description: cleanText(4000)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : null)),
  addedAmount: requiredNumber("Enter the added fee", "Enter a valid amount").pipe(
    z.number().min(0, "Added amount cannot be negative").max(99_999_999, "Amount is too large"),
  ),
  addedDays: requiredNumber("Enter added days (use 0 for no delay)", "Enter a whole number of days").pipe(
    z
      .number()
      .int("Added days must be a whole number")
      .min(0, "Added days cannot be negative")
      .max(3650, "Added days cannot exceed 3650"),
  ),
});

export const quoteChangeOrderSchema = z.object({
  changeOrderId: uuidSchema,
  projectId: uuidSchema,
  addedAmount: requiredNumber("Enter the quoted fee", "Enter a valid amount").pipe(
    z.number().min(0, "Quoted amount cannot be negative").max(99_999_999, "Amount is too large"),
  ),
  addedDays: requiredNumber("Enter added days (use 0 for no delay)", "Enter a whole number of days").pipe(
    z
      .number()
      .int("Added days must be a whole number")
      .min(0, "Added days cannot be negative")
      .max(3650, "Added days cannot exceed 3650"),
  ),
});

export const reviseChangeOrderSchema = createChangeOrderSchema.extend({
  supersedesId: uuidSchema,
});

// ---------------------------------------------------------------------------
// AI Scope Drafter
// ---------------------------------------------------------------------------

export const aiDraftRequestSchema = z.object({
  brief: cleanText(8000).pipe(
    z.string().min(15, "Paste at least a sentence or two from the client brief"),
  ),
  currency: currencySchema.optional(),
});

export const aiDraftOutputSchema = z.object({
  title: cleanText(200).pipe(z.string().min(2)),
  clientName: cleanText(160).pipe(z.string().min(1)),
  summary: cleanText(5000).pipe(z.string().min(5)),
  deliverables: z
    .array(
      z.object({
        title: cleanText(200).pipe(z.string().min(1)),
        description: cleanText(2000).optional().nullable().transform((v) => v ?? ""),
      }),
    )
    .min(1)
    .max(12),
  outOfScope: z
    .array(
      z.object({
        title: cleanText(200).pipe(z.string().min(1)),
        description: cleanText(2000).optional().nullable().transform((v) => v ?? ""),
      }),
    )
    .min(1)
    .max(12),
  milestones: z
    .array(
      z.object({
        title: cleanText(200).pipe(z.string().min(1)),
        amount: z.coerce.number().finite().min(0).max(99_999_999),
        dueDate: z
          .string()
          .optional()
          .nullable()
          .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : "")),
      }),
    )
    .min(1)
    .max(8),
});

// ---------------------------------------------------------------------------
// Billing & Plan Management
// ---------------------------------------------------------------------------

export const stripeCheckoutSchema = z.object({
  billingCycle: z.enum(["monthly", "annual"]).default("monthly"),
});

export const toggleDemoPlanSchema = z.object({
  targetTier: z.enum(["free", "pro"]),
});

export type ProposalInput = z.input<typeof proposalInputSchema>;
export type ProfileSettingsInput = z.input<typeof profileSettingsSchema>;
export type CreateChangeOrderInput = z.input<typeof createChangeOrderSchema>;
export type QuoteChangeOrderInput = z.input<typeof quoteChangeOrderSchema>;
export type ReviseChangeOrderInput = z.input<typeof reviseChangeOrderSchema>;
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
export type ContactMessageInput = z.input<typeof contactMessageSchema>;
export type DraftedScope = z.output<typeof aiDraftOutputSchema>;

export type FieldErrors = Record<string, string[]>;

/** Flattens a ZodError into `{ field: [messages] }`. */
export function fieldErrorsFrom(error: z.ZodError): FieldErrors {
  return z.flattenError(error).fieldErrors as FieldErrors;
}

/**
 * Extracts both top-level (`milestones`) and nested dot-path
 * (`milestones.0.amount`) error keys from a ZodError so multi-row forms can
 * highlight, clear, and focus the exact invalid field.
 */
export function indexedFieldErrorsFrom(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    if (issue.path.length === 0) continue;
    const fullKey = issue.path.map(String).join(".");
    out[fullKey] = [...(out[fullKey] ?? []), issue.message];

    const rootKey = String(issue.path[0]);
    if (rootKey !== fullKey) {
      out[rootKey] = [...(out[rootKey] ?? []), issue.message];
    }
  }
  return out;
}

/** Only allow same-origin relative redirects (prevents open redirects). */
export function safeRedirectPath(value: unknown, fallback = "/dashboard") {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
