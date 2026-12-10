import "server-only";

import type { User } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validations";
import type { ProjectStatus } from "@/types/database";

export type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type OwnedProjectBase = {
  id: string;
  user_id?: string;
  status: ProjectStatus;
  public_slug: string;
};

export type RequireOwnedProjectFailure = {
  ok: false;
  status: 400 | 401 | 404;
  error: string;
};

export type RequireOwnedProjectSuccess<TProject> = {
  ok: true;
  supabase: ServerSupabaseClient;
  user: User;
  project: TProject;
};

/**
 * Shared authorization + ownership guard for any server action or route that
 * accepts a `projectId` (or project-scoped child ID) from the client.
 *
 * Enforces the explicit sequence:
 *   (a) validate UUID format
 *   (b) authenticate caller via `supabase.auth.getUser()`
 *   (c) verify ownership via a user-scoped query (`id = projectId AND user_id = user.id`)
 *
 * Only after this guard succeeds may the caller mutate child records or invoke
 * any service-role audit write.
 */
export async function requireOwnedProject<TProject = OwnedProjectBase>(
  projectId: string,
  options?: {
    select?: string;
    notFoundMessage?: string;
  },
): Promise<RequireOwnedProjectSuccess<TProject> | RequireOwnedProjectFailure> {
  const parsedId = uuidSchema.safeParse(projectId);
  if (!parsedId.success) {
    return { ok: false, status: 400, error: "Invalid project identifier." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, status: 401, error: "You must be signed in." };
  }

  const { data: project, error } = await supabase
    .from("projects")
    .select(options?.select ?? "id, status, public_slug")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !project) {
    return {
      ok: false,
      status: 404,
      error: options?.notFoundMessage ?? "Project not found.",
    };
  }

  return {
    ok: true,
    supabase,
    user,
    project: project as unknown as TProject,
  };
}
