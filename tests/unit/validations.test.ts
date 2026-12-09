import { describe, expect, it } from "vitest";

import {
  approveProposalSchema,
  changeOrderDecisionSchema,
  changePasswordSchema,
  changeRequestSchema,
  contactMessageSchema,
  createChangeOrderSchema,
  currencySchema,
  fieldErrorsFrom,
  forgotPasswordSchema,
  indexedFieldErrorsFrom,
  milestoneInputSchema,
  profileSettingsSchema,
  proposalInputSchema,
  publicSlugSchema,
  quoteChangeOrderSchema,
  resetPasswordSchema,
  safeRedirectPath,
  scopeItemInputSchema,
  signInSchema,
  signUpSchema,
  toggleDemoPlanSchema,
  updateProjectStatusSchema,
  uuidSchema,
} from "@/lib/validations";

describe("validations", () => {
  it("validates signInSchema and normalizes email", () => {
    const parsed = signInSchema.parse({
      email: "  Alex@Agency.COM ",
      password: "secret",
    });
    expect(parsed.email).toBe("alex@agency.com");
    expect(signInSchema.safeParse({ email: "not-an-email", password: "" }).success).toBe(false);
  });

  it("enforces password complexity and terms acceptance on signUpSchema", () => {
    expect(
      signUpSchema.safeParse({
        fullName: "Alex Rivera",
        agencyName: "Northstar",
        email: "alex@northstar.example",
        password: "passwordonly",
        acceptTerms: true,
      }).success,
    ).toBe(false);

    expect(
      signUpSchema.safeParse({
        fullName: "Alex Rivera",
        agencyName: "",
        email: "alex@northstar.example",
        password: "Password1",
        acceptTerms: false,
      }).success,
    ).toBe(false);

    expect(
      signUpSchema.safeParse({
        fullName: "Alex Rivera",
        agencyName: "",
        email: "alex@northstar.example",
        password: "Password1",
        acceptTerms: true,
      }).success,
    ).toBe(true);
  });

  it("validates password recovery, password change, and contact form schemas", () => {
    expect(forgotPasswordSchema.parse({ email: "  USER@Example.COM " }).email).toBe(
      "user@example.com",
    );
    expect(forgotPasswordSchema.safeParse({ email: "invalid" }).success).toBe(false);

    expect(
      resetPasswordSchema.safeParse({
        password: "NewPassword1",
        confirmPassword: "DifferentPassword1",
      }).success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        password: "NewPassword1",
        confirmPassword: "NewPassword1",
      }).success,
    ).toBe(true);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: "SamePassword1",
        newPassword: "SamePassword1",
        confirmPassword: "SamePassword1",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword1",
        newPassword: "NewPassword2",
        confirmPassword: "NewPassword2",
      }).success,
    ).toBe(true);

    expect(
      contactMessageSchema.safeParse({
        name: "Alex Rivera",
        email: "alex@agency.com",
        subject: "Data export request",
        message: "Hi, please send an export of our workspace.",
      }).success,
    ).toBe(true);
    expect(
      contactMessageSchema.safeParse({
        name: "A",
        email: "bad-email",
        subject: "Hi",
        message: "short",
      }).success,
    ).toBe(false);
  });

  it("validates public slugs and UUIDs", () => {
    expect(publicSlugSchema.safeParse("brand-refresh-k3j9x2mq").success).toBe(true);
    expect(publicSlugSchema.safeParse("short").success).toBe(false);
    expect(publicSlugSchema.safeParse("UPPERCASE-SLUG-123").success).toBe(false);

    expect(uuidSchema.safeParse("550e8400-e29b-41d4-a716-446655440000").success).toBe(true);
    expect(uuidSchema.safeParse("not-a-uuid").success).toBe(false);
  });

  it("requires explicit agreement and valid signer name on proposal approval", () => {
    const ok = approveProposalSchema.parse({
      signerName: "  Maya   Chen ",
      agreed: true,
    });
    expect(ok.signerName).toBe("Maya Chen");

    expect(approveProposalSchema.safeParse({ signerName: "Maya Chen", agreed: false }).success).toBe(
      false,
    );
    expect(approveProposalSchema.safeParse({ signerName: "M", agreed: true }).success).toBe(false);
  });

  it("validates change order decisions and requests", () => {
    expect(
      changeOrderDecisionSchema.safeParse({
        decision: "approved",
        signerName: "Daniel Okafor",
      }).success,
    ).toBe(true);
    expect(
      changeOrderDecisionSchema.safeParse({
        decision: "pending",
        signerName: "Daniel Okafor",
      }).success,
    ).toBe(false);

    expect(
      changeRequestSchema.safeParse({
        requesterName: "Maya Chen",
        title: "Add 3 blog templates",
        description: "Need three additional editorial layouts for Q2.",
      }).success,
    ).toBe(true);
  });

  it("rejects control characters and validates full proposal payloads", () => {
    const validProposal = {
      title: "Website Redesign",
      clientName: "Lumen Health",
      clientEmail: "OPS@LUMEN.EXAMPLE",
      summary: "Full redesign.",
      currency: "USD",
      status: "sent",
      deliverables: [{ title: "UI Design", description: "" }],
      outOfScope: [{ title: "Copywriting", description: "Excluded" }],
      milestones: [{ title: "Deposit", amount: 2500, dueDate: "2027-01-15" }],
    };

    const parsed = proposalInputSchema.parse(validProposal);
    expect(parsed.clientEmail).toBe("ops@lumen.example");
    expect(parsed.deliverables[0]?.description).toBeNull();

    const controlChar = proposalInputSchema.safeParse({
      ...validProposal,
      title: "Bad\u0007Title",
    });
    expect(controlChar.success).toBe(false);
  });

  it("validates profile settings, currencies, item schemas, and demo plan toggle", () => {
    expect(currencySchema.safeParse("EUR").success).toBe(true);
    expect(currencySchema.safeParse("JPY").success).toBe(false);

    expect(
      profileSettingsSchema.safeParse({
        fullName: "Alex Rivera",
        agencyName: "",
        currency: "USD",
        brandColor: "#4f46e5",
      }).success,
    ).toBe(true);

    expect(
      profileSettingsSchema.safeParse({
        fullName: "Alex Rivera",
        agencyName: "Studio",
        currency: "USD",
        brandColor: "indigo",
      }).success,
    ).toBe(false);

    expect(scopeItemInputSchema.safeParse({ title: "Logo", description: "" }).success).toBe(true);
    expect(
      milestoneInputSchema.safeParse({ title: "Final", amount: 1000, dueDate: "bad-date" }).success,
    ).toBe(false);
    expect(toggleDemoPlanSchema.safeParse({ targetTier: "pro" }).success).toBe(true);
  });

  it("prevents open redirects in safeRedirectPath and flattens field errors", () => {
    expect(safeRedirectPath("/dashboard/billing")).toBe("/dashboard/billing");
    expect(safeRedirectPath("https://evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("//evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("/\\evil.example")).toBe("/dashboard");
    expect(safeRedirectPath(null)).toBe("/dashboard");

    const bad = signInSchema.safeParse({ email: "bad", password: "" });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      const errors = fieldErrorsFrom(bad.error);
      expect(errors.email?.length).toBeGreaterThan(0);
      expect(errors.password?.length).toBeGreaterThan(0);
    }
  });

  it("rejects empty money/days strings instead of coercing to zero and indexes nested proposal errors", () => {
    const projectId = "550e8400-e29b-41d4-a716-446655440000";
    const orderId = "550e8400-e29b-41d4-a716-446655440001";

    expect(
      createChangeOrderSchema.safeParse({
        projectId,
        title: "Add extra landing page",
        description: "",
        addedAmount: "",
        addedDays: "",
      }).success,
    ).toBe(false);

    expect(
      createChangeOrderSchema.safeParse({
        projectId,
        title: "Add extra landing page",
        description: "",
        addedAmount: "0",
        addedDays: "0",
      }).success,
    ).toBe(true);

    expect(
      quoteChangeOrderSchema.safeParse({
        changeOrderId: orderId,
        projectId,
        addedAmount: "",
        addedDays: "2",
      }).success,
    ).toBe(false);

    expect(
      milestoneInputSchema.safeParse({
        title: "Deposit",
        amount: "",
        dueDate: "",
      }).success,
    ).toBe(false);

    expect(
      updateProjectStatusSchema.safeParse({
        projectId,
        status: "completed",
        forceComplete: true,
      }).success,
    ).toBe(true);

    const invalidProposal = proposalInputSchema.safeParse({
      title: "Website Redesign",
      clientName: "Lumen Health",
      clientEmail: "",
      summary: "",
      currency: "USD",
      status: "draft",
      deliverables: [{ title: "", description: "" }],
      outOfScope: [],
      milestones: [{ title: "Deposit", amount: "", dueDate: "" }],
    });
    expect(invalidProposal.success).toBe(false);
    if (!invalidProposal.success) {
      const indexed = indexedFieldErrorsFrom(invalidProposal.error);
      expect(indexed["deliverables.0.title"]?.length).toBeGreaterThan(0);
      expect(indexed["milestones.0.amount"]?.length).toBeGreaterThan(0);
      expect(indexed.milestones?.length).toBeGreaterThan(0);
    }
  });
});
