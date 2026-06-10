// Tipos del schema de Supabase para skab360/Esfera360.
// Para regenerar automáticamente: npx supabase gen types typescript --project-id xfctnnepbqomsawnbvfi

export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

export type LotStatusEnum = "disponible" | "separado" | "vendido" | "bloqueado" | "promocion";
export type PlanSlugEnum = "basic" | "pro" | "agency" | "enterprise";
export type MemberRoleEnum = "owner" | "editor" | "viewer";

export type Database = {
  public: {
    Tables: {
      plans: {
        Row: {
          id: string;
          slug: PlanSlugEnum;
          name: string;
          max_projects: number;
          max_published_tours: number;
          max_scenes_per_tour: number;
          max_storage_gb: number;
          max_team_members: number;
          max_lots_per_tour: number;
          price_cents_monthly: number;
          currency: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          slug: PlanSlugEnum;
          name: string;
          max_projects?: number;
          max_published_tours?: number;
          max_scenes_per_tour?: number;
          max_storage_gb?: number;
          max_team_members?: number;
          max_lots_per_tour?: number;
          price_cents_monthly?: number;
          currency?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["plans"]["Insert"]>;
        Relationships: [];
      };

      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          avatar_url: string | null;
          plan_id: string;
          storage_used_bytes: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          plan_id: string;
          full_name?: string | null;
          avatar_url?: string | null;
          storage_used_bytes?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<Database["public"]["Tables"]["profiles"]["Insert"], "id">>;
        Relationships: [];
      };

      folders: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<Database["public"]["Tables"]["folders"]["Insert"], "id" | "owner_id">>;
        Relationships: [];
      };

      projects: {
        Row: {
          id: string;
          owner_id: string;
          folder_id: string | null;
          name: string;
          description: string | null;
          blob_url: string | null;
          published_url: string | null;
          published_at: string | null;
          cover_url: string | null;
          is_published: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          folder_id?: string | null;
          description?: string | null;
          blob_url?: string | null;
          published_url?: string | null;
          published_at?: string | null;
          cover_url?: string | null;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<Database["public"]["Tables"]["projects"]["Insert"], "id" | "owner_id">>;
        Relationships: [];
      };

      project_members: {
        Row: {
          id: string;
          project_id: string;
          user_id: string;
          role: MemberRoleEnum;
          invited_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          user_id: string;
          role?: MemberRoleEnum;
          invited_at?: string;
        };
        Update: { role?: MemberRoleEnum };
        Relationships: [];
      };

      lots: {
        Row: {
          id: string;
          project_id: string;
          lot_code: string;
          area_m2: number | null;
          price: number | null;
          currency: string;
          status: LotStatusEnum;
          description: string | null;
          extra: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          lot_code: string;
          area_m2?: number | null;
          price?: number | null;
          currency?: string;
          status?: LotStatusEnum;
          description?: string | null;
          extra?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<Database["public"]["Tables"]["lots"]["Insert"], "id" | "project_id">>;
        Relationships: [];
      };

      storage_files: {
        Row: {
          id: string;
          owner_id: string;
          project_id: string | null;
          blob_url: string;
          filename: string;
          mime_type: string | null;
          size_bytes: number;
          uploaded_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          blob_url: string;
          filename: string;
          size_bytes: number;
          project_id?: string | null;
          mime_type?: string | null;
          uploaded_at?: string;
        };
        Update: Partial<Omit<Database["public"]["Tables"]["storage_files"]["Insert"], "id" | "owner_id">>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: {
      lot_status: LotStatusEnum;
      plan_slug: PlanSlugEnum;
      member_role: MemberRoleEnum;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

// Helpers de conveniencia
export type Plan          = Database["public"]["Tables"]["plans"]["Row"];
export type Profile       = Database["public"]["Tables"]["profiles"]["Row"];
export type Folder        = Database["public"]["Tables"]["folders"]["Row"];
export type Project       = Database["public"]["Tables"]["projects"]["Row"];
export type ProjectMember = Database["public"]["Tables"]["project_members"]["Row"];
export type Lot           = Database["public"]["Tables"]["lots"]["Row"];
export type StorageFile   = Database["public"]["Tables"]["storage_files"]["Row"];

export type LotInsert     = Database["public"]["Tables"]["lots"]["Insert"];
export type LotUpdate     = Database["public"]["Tables"]["lots"]["Update"];
export type ProjectInsert = Database["public"]["Tables"]["projects"]["Insert"];
export type ProjectUpdate = Database["public"]["Tables"]["projects"]["Update"];
