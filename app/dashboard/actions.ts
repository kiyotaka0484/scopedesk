"use server";

import type {
  ChangePasswordInput,
  CreateChangeOrderInput,
  ProfileSettingsInput,
  ProposalInput,
  QuoteChangeOrderInput,
  ReviseChangeOrderInput,
} from "@/lib/validations";
import type { MilestoneStatus, PlanTier, ProjectStatus } from "@/types/database";

import {
  changePasswordImpl,
  leaveDemoToSignupImpl,
  resetDemoWorkspaceImpl,
  signOutImpl,
  toggleDemoPlanImpl,
  updateProfileSettingsImpl,
} from "./_actions/account";
import {
  createChangeOrderImpl,
  deleteChangeOrderImpl,
  quoteChangeOrderImpl,
  reviseChangeOrderImpl,
} from "./_actions/change-orders";
import { toggleScopeItemImpl, updateMilestoneStatusImpl } from "./_actions/execution";
import {
  createProjectImpl,
  deleteProjectImpl,
  duplicateProjectImpl,
  updateProjectImpl,
  updateProjectStatusImpl,
} from "./_actions/projects";
import type { ActionResult, PlanLimitCode, SentDispatchInfo } from "./_actions/shared";

export type { ActionResult, PlanLimitCode, SentDispatchInfo };

// AUTH: signed-in user session via supabase.auth.signOut(); clears caller's own session cookie
export async function signOutAction() {
  return signOutImpl();
}

// AUTH: signed-in demo session via supabase.auth.signOut(); clears caller's own session cookie and redirects to /signup
export async function leaveDemoToSignupAction() {
  return leaveDemoToSignupImpl();
}

// AUTH: signed-in demo owner via supabase.auth.getUser() + profiles.is_demo = true check + rate limit (10/10m)
export async function resetDemoWorkspaceAction(): Promise<ActionResult> {
  return resetDemoWorkspaceImpl();
}

// AUTH: signed-in project owner via requireOwnedProject(projectId); RLS-scoped + approved state guard
export async function toggleScopeItemAction(formData: FormData): Promise<ActionResult> {
  return toggleScopeItemImpl(formData);
}

// AUTH: signed-in owner via supabase.auth.getUser(); RLS-scoped insert + Free/Pro active project limit
export async function createProjectAction(
  input: ProposalInput,
): Promise<ActionResult<SentDispatchInfo>> {
  return createProjectImpl(input);
}

// AUTH: signed-in project owner via requireOwnedProject(projectId); RLS-scoped + unlocked state guard
export async function updateProjectAction(
  projectId: string,
  input: ProposalInput,
): Promise<ActionResult<SentDispatchInfo>> {
  return updateProjectImpl(projectId, input);
}

// AUTH: signed-in project owner via requireOwnedProject(projectId); RLS-scoped delete (id + user_id)
export async function deleteProjectAction(
  projectId: string,
  options?: { redirectToDashboard?: boolean },
): Promise<ActionResult> {
  return deleteProjectImpl(projectId, options);
}

// AUTH: signed-in project owner via requireOwnedProject(projectId); RLS-scoped + completion/plan-limit guards
export async function updateProjectStatusAction(input: {
  projectId: string;
  status: ProjectStatus;
  forceComplete?: boolean;
}): Promise<ActionResult<SentDispatchInfo>> {
  return updateProjectStatusImpl(input);
}

// AUTH: signed-in project owner via requireOwnedProject(projectId); RLS-scoped clone + Free/Pro active project limit
export async function duplicateProjectAction(projectId: string): Promise<ActionResult> {
  return duplicateProjectImpl(projectId);
}

// AUTH: signed-in project owner via requireOwnedProject(projectId); RLS-scoped + approved/read-only state guard
export async function updateMilestoneStatusAction(input: {
  milestoneId: string;
  projectId: string;
  status: MilestoneStatus;
}): Promise<ActionResult> {
  return updateMilestoneStatusImpl(input);
}

// AUTH: signed-in project owner via requireOwnedProject(projectId); RLS-scoped + approved guard + Free/Pro CO limit
export async function createChangeOrderAction(
  input: CreateChangeOrderInput,
): Promise<ActionResult> {
  return createChangeOrderImpl(input);
}

// AUTH: signed-in project owner via requireOwnedProject(projectId); RLS-scoped + pending guard + Free/Pro CO limit
export async function quoteChangeOrderAction(
  input: QuoteChangeOrderInput,
): Promise<ActionResult> {
  return quoteChangeOrderImpl(input);
}

// AUTH: signed-in project owner via requireOwnedProject(projectId); RLS-scoped + declined revision guard + Free/Pro CO limit
export async function reviseChangeOrderAction(
  input: ReviseChangeOrderInput,
): Promise<ActionResult> {
  return reviseChangeOrderImpl(input);
}

// AUTH: signed-in project owner via requireOwnedProject(projectId); RLS-scoped delete restricted to pending COs
export async function deleteChangeOrderAction(
  changeOrderId: string,
  projectId: string,
): Promise<ActionResult> {
  return deleteChangeOrderImpl(changeOrderId, projectId);
}

// AUTH: signed-in user via supabase.auth.getUser(); RLS + column-level UPDATE grant + Pro branding guard
export async function updateProfileSettingsAction(
  input: ProfileSettingsInput,
): Promise<ActionResult> {
  return updateProfileSettingsImpl(input);
}

// AUTH: signed-in demo owner via supabase.auth.getUser() + profiles.is_demo = true + Stripe-unconfigured check (403 otherwise)
export async function toggleDemoPlanAction(input: {
  targetTier: PlanTier;
}): Promise<ActionResult> {
  return toggleDemoPlanImpl(input);
}

// AUTH: signed-in non-demo user via supabase.auth.getUser() + current password verification
export async function changePasswordAction(
  input: ChangePasswordInput,
): Promise<ActionResult> {
  return changePasswordImpl(input);
}
