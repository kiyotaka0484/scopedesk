import type {
  ChangeOrder,
  Milestone,
  Profile,
  Project,
  ScopeItem,
} from "./database";

/**
 * Client-safe payload returned by the `get_public_project` RPC.
 * Intentionally excludes internal fields (user_id, client_email, billing ids).
 */
export type PublicProject = {
  project: Pick<
    Project,
    | "id"
    | "public_slug"
    | "client_name"
    | "title"
    | "summary"
    | "status"
    | "total_amount"
    | "currency"
    | "locked_at"
    | "approved_by_name"
    | "approved_at"
    | "created_at"
  >;
  agency: Pick<Profile, "agency_name" | "full_name" | "brand_color">;
  scope_items: Pick<
    ScopeItem,
    "id" | "title" | "description" | "type" | "is_completed" | "sort_order"
  >[];
  milestones: Pick<
    Milestone,
    "id" | "title" | "amount" | "due_date" | "status" | "sort_order"
  >[];
  change_orders: Pick<
    ChangeOrder,
    | "id"
    | "title"
    | "description"
    | "added_amount"
    | "added_days"
    | "status"
    | "requested_by"
    | "requester_name"
    | "approved_by_name"
    | "approved_at"
    | "created_at"
  >[];
};

/** Standard JSON envelope returned by the public API route handlers. */
export type ApiResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };
