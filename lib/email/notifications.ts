import "server-only";

import { sendEmail, type SendEmailResult } from "@/lib/email/send";
import { renderScopeDeskEmail } from "@/lib/email/template";
import { getAppUrl } from "@/lib/env";
import { formatCurrency } from "@/lib/format";
import { getSiteConfig } from "@/lib/site-config";
import type { AdminClient } from "@/lib/supabase/admin";

export async function sendProposalToClientEmail(params: {
  to: string;
  clientName: string;
  agencyName: string;
  brandColor?: string | null;
  projectTitle: string;
  totalAmount: number;
  currency: string;
  publicSlug: string;
}): Promise<SendEmailResult> {
  const portalUrl = `${getAppUrl()}/p/${params.publicSlug}`;
  const formattedTotal = formatCurrency(params.totalAmount, params.currency);

  const site = getSiteConfig();
  const { html, text } = renderScopeDeskEmail({
    preheader: `${params.agencyName} shared a proposal (${formattedTotal}) for your review and approval.`,
    agencyName: params.agencyName,
    brandColor: params.brandColor,
    badge: "Proposal Ready",
    heading: params.projectTitle,
    intro: `Hi ${params.clientName}, ${params.agencyName} prepared this proposal for your review. You can inspect deliverables, explicit out-of-scope boundaries, and payment milestones, then approve and lock the scope online—no account required.`,
    summaryRows: [
      { label: "Prepared for", value: params.clientName },
      { label: "Proposal total", value: formattedTotal },
    ],
    ctaLabel: "Review & Approve Proposal",
    ctaUrl: portalUrl,
    footerNote: `Prepared by ${params.agencyName} via ${site.productName}${site.supportEmail ? ` · Support: ${site.supportEmail}` : ""}.`,
  });

  return sendEmail({
    to: params.to,
    subject: `${params.agencyName}: Proposal ready for review — ${params.projectTitle}`,
    html,
    text,
  });
}

export type OwnerNotificationEvent =
  | {
      type: "approved";
      actorName: string;
      documentHash: string;
    }
  | {
      type: "change_requested";
      actorName: string;
      changeOrderTitle: string;
    }
  | {
      type: "change_approved" | "change_rejected";
      actorName: string;
      changeOrderTitle: string;
      addedAmount: number;
      addedDays: number;
    };

/**
 * Best-effort notification to the agency owner when a client takes action in the portal.
 * Never throws so client portal responses stay fast and reliable.
 */
export async function notifyAgencyOwner(
  admin: AdminClient,
  projectId: string,
  event: OwnerNotificationEvent,
) {
  try {
    const { data: project, error: projectError } = await admin
      .from("projects")
      .select("id, user_id, title, client_name, total_amount, currency")
      .eq("id", projectId)
      .maybeSingle();

    if (projectError || !project) return;

    const [{ data: profile }, { data: authData, error: userError }] = await Promise.all([
      admin
        .from("profiles")
        .select("agency_name, full_name, brand_color, is_demo")
        .eq("id", project.user_id)
        .maybeSingle(),
      admin.auth.admin.getUserById(project.user_id),
    ]);

    if (profile?.is_demo || userError || !authData.user?.email) return;

    const agencyName = profile?.agency_name || profile?.full_name || "ScopeDesk Workspace";
    const dashboardUrl = `${getAppUrl()}/dashboard/projects/${project.id}`;

    let badge = "Client Activity";
    let subject = `${project.title}: Client update`;
    let heading = project.title;
    let intro = "";
    const summaryRows: { label: string; value: string }[] = [
      { label: "Client", value: project.client_name },
    ];

    if (event.type === "approved") {
      badge = "Scope Signed & Locked";
      subject = `Signed & locked: ${project.title} (${event.actorName})`;
      heading = `${event.actorName} approved & locked ${project.title}`;
      intro =
        "Your client signed the proposal in the ScopeDesk portal. Deliverables, exclusions, and payment milestones are now locked with an audit-grade SHA-256 record.";
      summaryRows.push(
        { label: "Contract total", value: formatCurrency(project.total_amount, project.currency) },
        { label: "Document hash", value: `${event.documentHash.slice(0, 16)}…` },
      );
    } else if (event.type === "change_requested") {
      badge = "New Change Request";
      subject = `Change request on ${project.title}: ${event.changeOrderTitle}`;
      heading = `${event.actorName} requested additional work`;
      intro = `Your client submitted a new out-of-scope change request ("${event.changeOrderTitle}"). Review it in ScopeDesk to attach a price and timeline.`;
      summaryRows.push({ label: "Requested item", value: event.changeOrderTitle });
    } else if (event.type === "change_approved") {
      badge = "Change Order Approved";
      subject = `Approved (+${formatCurrency(event.addedAmount, project.currency)}): ${event.changeOrderTitle}`;
      heading = `${event.actorName} approved a change order`;
      intro = `The change order "${event.changeOrderTitle}" has been approved by your client and added to the contract total.`;
      summaryRows.push(
        { label: "Change order", value: event.changeOrderTitle },
        { label: "Added fee", value: `+${formatCurrency(event.addedAmount, project.currency)}` },
        { label: "Added days", value: `+${event.addedDays}d` },
      );
    } else {
      badge = "Change Order Declined";
      subject = `Declined: ${event.changeOrderTitle} (${project.title})`;
      heading = `${event.actorName} declined a change order`;
      intro = `The proposed change order "${event.changeOrderTitle}" was declined in the client portal. The locked base scope remains unchanged.`;
      summaryRows.push({ label: "Change order", value: event.changeOrderTitle });
    }

    const { html, text } = renderScopeDeskEmail({
      preheader: subject,
      agencyName,
      brandColor: profile?.brand_color,
      badge,
      heading,
      intro,
      summaryRows,
      ctaLabel: "Open Project in ScopeDesk",
      ctaUrl: dashboardUrl,
    });

    await sendEmail({
      to: authData.user.email,
      subject,
      html,
      text,
    });
  } catch (err) {
    console.error("[email:notify-owner]", err);
  }
}
