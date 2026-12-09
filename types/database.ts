/**
 * Database types for ScopeDesk.
 *
 * Mirrors `supabase/schema.sql` in the same shape produced by
 * `supabase gen types typescript`, so the Supabase clients are fully typed.
 * Regenerate with:
 *   npx supabase gen types typescript --project-id <id> > types/database.ts
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ProjectStatus = "draft" | "sent" | "approved" | "completed";
export type ScopeItemType = "deliverable" | "out_of_scope";
export type MilestoneStatus = "pending" | "in_progress" | "paid";
export type ChangeOrderStatus = "pending" | "approved" | "rejected";
export type ChangeOrderSource = "agency" | "client";
export type PlanTier = "free" | "pro";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          agency_name: string | null;
          brand_color: string;
          currency: string;
          plan_tier: PlanTier;
          stripe_customer_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          agency_name?: string | null;
          brand_color?: string;
          currency?: string;
          plan_tier?: PlanTier;
          stripe_customer_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          agency_name?: string | null;
          brand_color?: string;
          currency?: string;
          plan_tier?: PlanTier;
          stripe_customer_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      projects: {
        Row: {
          id: string;
          user_id: string;
          public_slug: string;
          client_name: string;
          client_email: string | null;
          title: string;
          summary: string | null;
          status: ProjectStatus;
          total_amount: number;
          currency: string;
          locked_at: string | null;
          approved_by_name: string | null;
          approved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          public_slug?: string;
          client_name: string;
          client_email?: string | null;
          title: string;
          summary?: string | null;
          status?: ProjectStatus;
          total_amount?: number;
          currency?: string;
          locked_at?: string | null;
          approved_by_name?: string | null;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          public_slug?: string;
          client_name?: string;
          client_email?: string | null;
          title?: string;
          summary?: string | null;
          status?: ProjectStatus;
          total_amount?: number;
          currency?: string;
          locked_at?: string | null;
          approved_by_name?: string | null;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "projects_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      scope_items: {
        Row: {
          id: string;
          project_id: string;
          title: string;
          description: string | null;
          type: ScopeItemType;
          is_completed: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          title: string;
          description?: string | null;
          type?: ScopeItemType;
          is_completed?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          title?: string;
          description?: string | null;
          type?: ScopeItemType;
          is_completed?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scope_items_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      milestones: {
        Row: {
          id: string;
          project_id: string;
          title: string;
          amount: number;
          due_date: string | null;
          status: MilestoneStatus;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          title: string;
          amount?: number;
          due_date?: string | null;
          status?: MilestoneStatus;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          title?: string;
          amount?: number;
          due_date?: string | null;
          status?: MilestoneStatus;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "milestones_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      change_orders: {
        Row: {
          id: string;
          project_id: string;
          title: string;
          description: string | null;
          added_amount: number;
          added_days: number;
          status: ChangeOrderStatus;
          requested_by: ChangeOrderSource;
          requester_name: string | null;
          approved_by_name: string | null;
          approved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          title: string;
          description?: string | null;
          added_amount?: number;
          added_days?: number;
          status?: ChangeOrderStatus;
          requested_by?: ChangeOrderSource;
          requester_name?: string | null;
          approved_by_name?: string | null;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          title?: string;
          description?: string | null;
          added_amount?: number;
          added_days?: number;
          status?: ChangeOrderStatus;
          requested_by?: ChangeOrderSource;
          requester_name?: string | null;
          approved_by_name?: string | null;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "change_orders_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_public_project: {
        Args: { p_slug: string };
        Returns: Json;
      };
      owns_project: {
        Args: { p_project_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      project_status: ProjectStatus;
      scope_item_type: ScopeItemType;
      milestone_status: MilestoneStatus;
      change_order_status: ChangeOrderStatus;
      change_order_source: ChangeOrderSource;
      plan_tier: PlanTier;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Update"];

export type Profile = Tables<"profiles">;
export type Project = Tables<"projects">;
export type ScopeItem = Tables<"scope_items">;
export type Milestone = Tables<"milestones">;
export type ChangeOrder = Tables<"change_orders">;
