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

export async function signOutAction() {
  return signOutImpl();
}

export async function leaveDemoToSignupAction() {
  return leaveDemoToSignupImpl();
}

export async function resetDemoWorkspaceAction(): Promise<ActionResult> {
  return resetDemoWorkspaceImpl();
}

export async function toggleScopeItemAction(formData: FormData): Promise<ActionResult> {
  return toggleScopeItemImpl(formData);
}

export async function createProjectAction(
  input: ProposalInput,
): Promise<ActionResult<SentDispatchInfo>> {
  return createProjectImpl(input);
}

export async function updateProjectAction(
  projectId: string,
  input: ProposalInput,
): Promise<ActionResult<SentDispatchInfo>> {
  return updateProjectImpl(projectId, input);
}

export async function deleteProjectAction(
  projectId: string,
  options?: { redirectToDashboard?: boolean },
): Promise<ActionResult> {
  return deleteProjectImpl(projectId, options);
}

export async function updateProjectStatusAction(input: {
  projectId: string;
  status: ProjectStatus;
  forceComplete?: boolean;
}): Promise<ActionResult<SentDispatchInfo>> {
  return updateProjectStatusImpl(input);
}

export async function duplicateProjectAction(projectId: string): Promise<ActionResult> {
  return duplicateProjectImpl(projectId);
}

export async function updateMilestoneStatusAction(input: {
  milestoneId: string;
  projectId: string;
  status: MilestoneStatus;
}): Promise<ActionResult> {
  return updateMilestoneStatusImpl(input);
}

export async function createChangeOrderAction(
  input: CreateChangeOrderInput,
): Promise<ActionResult> {
  return createChangeOrderImpl(input);
}

export async function quoteChangeOrderAction(
  input: QuoteChangeOrderInput,
): Promise<ActionResult> {
  return quoteChangeOrderImpl(input);
}

export async function reviseChangeOrderAction(
  input: ReviseChangeOrderInput,
): Promise<ActionResult> {
  return reviseChangeOrderImpl(input);
}

export async function deleteChangeOrderAction(
  changeOrderId: string,
  projectId: string,
): Promise<ActionResult> {
  return deleteChangeOrderImpl(changeOrderId, projectId);
}

export async function updateProfileSettingsAction(
  input: ProfileSettingsInput,
): Promise<ActionResult> {
  return updateProfileSettingsImpl(input);
}

export async function toggleDemoPlanAction(input: {
  targetTier: PlanTier;
}): Promise<ActionResult> {
  return toggleDemoPlanImpl(input);
}

export async function changePasswordAction(
  input: ChangePasswordInput,
): Promise<ActionResult> {
  return changePasswordImpl(input);
}
