"use client";

import { useState } from "react";
import { Eye, Pencil } from "lucide-react";

import { ProposalForm, type ProposalInitialValues } from "@/components/projects/proposal-form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function UnlockedProjectTabs({
  initial,
  overview,
}: {
  initial: ProposalInitialValues;
  overview: React.ReactNode;
}) {
  const [tab, setTab] = useState<"overview" | "edit">("overview");

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as "overview" | "edit")} className="space-y-5">
      <TabsList>
        <TabsTrigger value="overview">
          <Eye className="size-3.5" />
          Overview &amp; Tracking
        </TabsTrigger>
        <TabsTrigger value="edit">
          <Pencil className="size-3.5" />
          Edit Proposal
        </TabsTrigger>
      </TabsList>

      <TabsContent value="overview" className="space-y-6">
        {overview}
      </TabsContent>

      <TabsContent value="edit">
        <ProposalForm mode="edit" initial={initial} onUpdated={() => setTab("overview")} />
      </TabsContent>
    </Tabs>
  );
}
