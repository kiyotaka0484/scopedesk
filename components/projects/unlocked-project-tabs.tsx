"use client";

import { useState } from "react";
import { AlertTriangle, Eye, Pencil } from "lucide-react";

import { ProposalForm, type ProposalInitialValues } from "@/components/projects/proposal-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function UnlockedProjectTabs({
  initial,
  overview,
  isDemo = false,
}: {
  initial: ProposalInitialValues;
  overview: React.ReactNode;
  isDemo?: boolean;
}) {
  const [tab, setTab] = useState<"overview" | "edit">("overview");
  const [editDirty, setEditDirty] = useState(false);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);

  function handleTabChange(next: string) {
    const nextTab = next as "overview" | "edit";
    if (tab === "edit" && nextTab === "overview" && editDirty) {
      setDiscardDialogOpen(true);
      return;
    }
    setTab(nextTab);
  }

  return (
    <>
      <Dialog open={discardDialogOpen} onOpenChange={setDiscardDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" />
              Discard unsaved changes?
            </DialogTitle>
            <DialogDescription>
              You have unsaved edits in the proposal form. Switching tabs will discard them.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDiscardDialogOpen(false)}
            >
              Stay in editor
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setDiscardDialogOpen(false);
                setEditDirty(false);
                setTab("overview");
              }}
            >
              Discard changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Tabs value={tab} onValueChange={handleTabChange} className="space-y-5">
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
          <ProposalForm
            mode="edit"
            initial={initial}
            isDemo={isDemo}
            onDirtyChange={setEditDirty}
            onUpdated={() => {
              setEditDirty(false);
              setTab("overview");
            }}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
