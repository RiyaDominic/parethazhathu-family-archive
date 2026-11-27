export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          after_data: Json | null;
          before_data: Json | null;
          created_at: string;
          id: string;
          ip: unknown;
          record_id: string | null;
          table_name: string;
          user_agent: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          after_data?: Json | null;
          before_data?: Json | null;
          created_at?: string;
          id?: string;
          ip?: unknown;
          record_id?: string | null;
          table_name: string;
          user_agent?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          after_data?: Json | null;
          before_data?: Json | null;
          created_at?: string;
          id?: string;
          ip?: unknown;
          record_id?: string | null;
          table_name?: string;
          user_agent?: string | null;
        };
        Relationships: [];
      };
      branch_members: {
        Row: {
          branch_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          member_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          member_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          branch_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          member_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "branch_members_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "family_branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "branch_members_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "branch_members_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
        ];
      };
      family_addresses: {
        Row: {
          address_line: string | null;
          country: string | null;
          created_at: string;
          created_by: string | null;
          description_en: string | null;
          description_ml: string | null;
          district: string | null;
          house_name: string | null;
          id: string;
          latitude: number | null;
          longitude: number | null;
          photo_id: string | null;
          postal_code: string | null;
          state: string | null;
          title_en: string | null;
          title_ml: string | null;
          updated_at: string;
          updated_by: string | null;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          address_line?: string | null;
          country?: string | null;
          created_at?: string;
          created_by?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          district?: string | null;
          house_name?: string | null;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          photo_id?: string | null;
          postal_code?: string | null;
          state?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          visibility?: string;
        };
        Update: {
          address_line?: string | null;
          country?: string | null;
          created_at?: string;
          created_by?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          district?: string | null;
          house_name?: string | null;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          photo_id?: string | null;
          postal_code?: string | null;
          state?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "family_addresses_photo_id_fkey";
            columns: ["photo_id"];
            isOneToOne: false;
            referencedRelation: "family_gallery";
            referencedColumns: ["id"];
          },
        ];
      };
      family_branches: {
        Row: {
          color: string | null;
          created_at: string;
          created_by: string | null;
          description_en: string | null;
          description_ml: string | null;
          id: string;
          root_member_id: string | null;
          title_en: string | null;
          title_ml: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          color?: string | null;
          created_at?: string;
          created_by?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          id?: string;
          root_member_id?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          color?: string | null;
          created_at?: string;
          created_by?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          id?: string;
          root_member_id?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "family_branches_root_member_id_fkey";
            columns: ["root_member_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_branches_root_member_id_fkey";
            columns: ["root_member_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
        ];
      };
      family_documents: {
        Row: {
          bucket: string;
          caption_en: string | null;
          caption_ml: string | null;
          category: string | null;
          checksum: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          description_en: string | null;
          description_ml: string | null;
          display_order: number;
          id: string;
          member_id: string | null;
          mime_type: string;
          object_path: string;
          size_bytes: number;
          tagged_member_ids: string[];
          taken_date: string | null;
          taken_date_precision: string;
          thumbnail_path: string | null;
          title_en: string | null;
          title_ml: string | null;
          updated_at: string;
          updated_by: string | null;
          uploaded_by: string | null;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          caption_en?: string | null;
          caption_ml?: string | null;
          category?: string | null;
          checksum?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          display_order?: number;
          id?: string;
          member_id?: string | null;
          mime_type: string;
          object_path: string;
          size_bytes: number;
          tagged_member_ids?: string[];
          taken_date?: string | null;
          taken_date_precision?: string;
          thumbnail_path?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          uploaded_by?: string | null;
          visibility?: string;
        };
        Update: {
          bucket?: string;
          caption_en?: string | null;
          caption_ml?: string | null;
          category?: string | null;
          checksum?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          display_order?: number;
          id?: string;
          member_id?: string | null;
          mime_type?: string;
          object_path?: string;
          size_bytes?: number;
          tagged_member_ids?: string[];
          taken_date?: string | null;
          taken_date_precision?: string;
          thumbnail_path?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          uploaded_by?: string | null;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "family_documents_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_documents_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_documents_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "admin_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_documents_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      family_events: {
        Row: {
          created_at: string;
          created_by: string | null;
          description_en: string | null;
          description_ml: string | null;
          event_date: string | null;
          event_date_precision: string;
          history_id: string | null;
          id: string;
          member_id: string | null;
          photo_id: string | null;
          title_en: string | null;
          title_ml: string | null;
          updated_at: string;
          updated_by: string | null;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          event_date?: string | null;
          event_date_precision?: string;
          history_id?: string | null;
          id?: string;
          member_id?: string | null;
          photo_id?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          visibility?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          event_date?: string | null;
          event_date_precision?: string;
          history_id?: string | null;
          id?: string;
          member_id?: string | null;
          photo_id?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "family_events_history_id_fkey";
            columns: ["history_id"];
            isOneToOne: false;
            referencedRelation: "family_history";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_events_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_events_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_events_photo_id_fkey";
            columns: ["photo_id"];
            isOneToOne: false;
            referencedRelation: "family_gallery";
            referencedColumns: ["id"];
          },
        ];
      };
      family_gallery: {
        Row: {
          bucket: string;
          caption_en: string | null;
          caption_ml: string | null;
          category: string | null;
          checksum: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          description_en: string | null;
          description_ml: string | null;
          display_order: number;
          id: string;
          member_id: string | null;
          mime_type: string;
          object_path: string;
          size_bytes: number;
          tagged_member_ids: string[];
          taken_date: string | null;
          taken_date_precision: string;
          thumbnail_path: string | null;
          title_en: string | null;
          title_ml: string | null;
          updated_at: string;
          updated_by: string | null;
          uploaded_by: string | null;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          caption_en?: string | null;
          caption_ml?: string | null;
          category?: string | null;
          checksum?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          display_order?: number;
          id?: string;
          member_id?: string | null;
          mime_type: string;
          object_path: string;
          size_bytes: number;
          tagged_member_ids?: string[];
          taken_date?: string | null;
          taken_date_precision?: string;
          thumbnail_path?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          uploaded_by?: string | null;
          visibility?: string;
        };
        Update: {
          bucket?: string;
          caption_en?: string | null;
          caption_ml?: string | null;
          category?: string | null;
          checksum?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          display_order?: number;
          id?: string;
          member_id?: string | null;
          mime_type?: string;
          object_path?: string;
          size_bytes?: number;
          tagged_member_ids?: string[];
          taken_date?: string | null;
          taken_date_precision?: string;
          thumbnail_path?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          uploaded_by?: string | null;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "family_gallery_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_gallery_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_gallery_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "admin_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_gallery_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      family_history: {
        Row: {
          content_en: string | null;
          content_ml: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          description_en: string | null;
          description_ml: string | null;
          display_order: number;
          id: string;
          section: string;
          title_en: string | null;
          title_ml: string | null;
          updated_at: string;
          updated_by: string | null;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          content_en?: string | null;
          content_ml?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          display_order?: number;
          id?: string;
          section: string;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          visibility?: string;
        };
        Update: {
          content_en?: string | null;
          content_ml?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          display_order?: number;
          id?: string;
          section?: string;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          visibility?: string;
        };
        Relationships: [];
      };
      family_invitations: {
        Row: {
          created_at: string;
          created_by: string | null;
          email: string;
          expires_at: string;
          id: string;
          member_id: string;
          role: string;
          status: string;
          token_hash: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          email: string;
          expires_at: string;
          id?: string;
          member_id: string;
          role: string;
          status?: string;
          token_hash: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          email?: string;
          expires_at?: string;
          id?: string;
          member_id?: string;
          role?: string;
          status?: string;
          token_hash?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "family_invitations_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_invitations_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
        ];
      };
      family_members: {
        Row: {
          baptismal_name: string | null;
          biography_en: string | null;
          biography_ml: string | null;
          birth_date: string | null;
          birth_date_precision: string;
          birth_year_max: number | null;
          birth_year_min: number | null;
          created_at: string;
          created_by: string | null;
          death_date: string | null;
          death_date_precision: string;
          death_year_max: number | null;
          death_year_min: number | null;
          deleted_at: string | null;
          first_name: string | null;
          gender: string;
          hide_birth_date: boolean;
          house_name: string | null;
          id: string;
          is_root_ancestor: boolean;
          last_name: string | null;
          middle_name: string | null;
          name_ml: string | null;
          nickname: string | null;
          notes_en: string | null;
          notes_ml: string | null;
          occupation_en: string | null;
          occupation_ml: string | null;
          parish: string | null;
          privacy_reviewed: boolean;
          profile_photo_id: string | null;
          status: string;
          updated_at: string;
          updated_by: string | null;
          visibility: string;
          member_birth_hidden: boolean | null;
          member_restricted: boolean | null;
        };
        ComputedFields: "member_birth_hidden" | "member_restricted";
        Insert: {
          baptismal_name?: string | null;
          biography_en?: string | null;
          biography_ml?: string | null;
          birth_date?: string | null;
          birth_date_precision?: string;
          birth_year_max?: number | null;
          birth_year_min?: number | null;
          created_at?: string;
          created_by?: string | null;
          death_date?: string | null;
          death_date_precision?: string;
          death_year_max?: number | null;
          death_year_min?: number | null;
          deleted_at?: string | null;
          first_name?: string | null;
          gender?: string;
          hide_birth_date?: boolean;
          house_name?: string | null;
          id?: string;
          is_root_ancestor?: boolean;
          last_name?: string | null;
          middle_name?: string | null;
          name_ml?: string | null;
          nickname?: string | null;
          notes_en?: string | null;
          notes_ml?: string | null;
          occupation_en?: string | null;
          occupation_ml?: string | null;
          parish?: string | null;
          privacy_reviewed?: boolean;
          profile_photo_id?: string | null;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
          visibility?: string;
        };
        Update: {
          baptismal_name?: string | null;
          biography_en?: string | null;
          biography_ml?: string | null;
          birth_date?: string | null;
          birth_date_precision?: string;
          birth_year_max?: number | null;
          birth_year_min?: number | null;
          created_at?: string;
          created_by?: string | null;
          death_date?: string | null;
          death_date_precision?: string;
          death_year_max?: number | null;
          death_year_min?: number | null;
          deleted_at?: string | null;
          first_name?: string | null;
          gender?: string;
          hide_birth_date?: boolean;
          house_name?: string | null;
          id?: string;
          is_root_ancestor?: boolean;
          last_name?: string | null;
          middle_name?: string | null;
          name_ml?: string | null;
          nickname?: string | null;
          notes_en?: string | null;
          notes_ml?: string | null;
          occupation_en?: string | null;
          occupation_ml?: string | null;
          parish?: string | null;
          privacy_reviewed?: boolean;
          profile_photo_id?: string | null;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "members_primary_photo";
            columns: ["profile_photo_id"];
            isOneToOne: false;
            referencedRelation: "member_photos";
            referencedColumns: ["id"];
          },
        ];
      };
      family_settings: {
        Row: {
          contact_email: string | null;
          created_at: string;
          created_by: string | null;
          default_language: string;
          feb29_rule: string;
          hero_photo_id: string | null;
          hide_living_birth_dates: boolean;
          id: string;
          motto_en: string | null;
          motto_ml: string | null;
          name_en: string;
          name_ml: string;
          sender_email: string | null;
          singleton: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          contact_email?: string | null;
          created_at?: string;
          created_by?: string | null;
          default_language?: string;
          feb29_rule?: string;
          hero_photo_id?: string | null;
          hide_living_birth_dates?: boolean;
          id?: string;
          motto_en?: string | null;
          motto_ml?: string | null;
          name_en?: string;
          name_ml?: string;
          sender_email?: string | null;
          singleton?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          contact_email?: string | null;
          created_at?: string;
          created_by?: string | null;
          default_language?: string;
          feb29_rule?: string;
          hero_photo_id?: string | null;
          hide_living_birth_dates?: boolean;
          id?: string;
          motto_en?: string | null;
          motto_ml?: string | null;
          name_en?: string;
          name_ml?: string;
          sender_email?: string | null;
          singleton?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "family_settings_hero_photo_id_fkey";
            columns: ["hero_photo_id"];
            isOneToOne: false;
            referencedRelation: "family_gallery";
            referencedColumns: ["id"];
          },
        ];
      };
      member_addresses: {
        Row: {
          address_id: string;
          created_at: string;
          created_by: string | null;
          end_date: string | null;
          id: string;
          member_id: string;
          start_date: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          address_id: string;
          created_at?: string;
          created_by?: string | null;
          end_date?: string | null;
          id?: string;
          member_id: string;
          start_date?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          address_id?: string;
          created_at?: string;
          created_by?: string | null;
          end_date?: string | null;
          id?: string;
          member_id?: string;
          start_date?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "member_addresses_address_id_fkey";
            columns: ["address_id"];
            isOneToOne: false;
            referencedRelation: "family_addresses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "member_addresses_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "member_addresses_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
        ];
      };
      member_photos: {
        Row: {
          bucket: string;
          caption_en: string | null;
          caption_ml: string | null;
          category: string | null;
          checksum: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          description_en: string | null;
          description_ml: string | null;
          display_order: number;
          id: string;
          member_id: string;
          mime_type: string;
          object_path: string;
          size_bytes: number;
          tagged_member_ids: string[];
          taken_date: string | null;
          taken_date_precision: string;
          thumbnail_path: string | null;
          title_en: string | null;
          title_ml: string | null;
          updated_at: string;
          updated_by: string | null;
          uploaded_by: string | null;
          visibility: string;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          caption_en?: string | null;
          caption_ml?: string | null;
          category?: string | null;
          checksum?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          display_order?: number;
          id?: string;
          member_id: string;
          mime_type: string;
          object_path: string;
          size_bytes: number;
          tagged_member_ids?: string[];
          taken_date?: string | null;
          taken_date_precision?: string;
          thumbnail_path?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          uploaded_by?: string | null;
          visibility?: string;
        };
        Update: {
          bucket?: string;
          caption_en?: string | null;
          caption_ml?: string | null;
          category?: string | null;
          checksum?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description_en?: string | null;
          description_ml?: string | null;
          display_order?: number;
          id?: string;
          member_id?: string;
          mime_type?: string;
          object_path?: string;
          size_bytes?: number;
          tagged_member_ids?: string[];
          taken_date?: string | null;
          taken_date_precision?: string;
          thumbnail_path?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          uploaded_by?: string | null;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: "member_photos_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "member_photos_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "member_photos_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "admin_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "member_photos_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_deliveries: {
        Row: {
          attempts: number;
          channel: string;
          created_at: string;
          created_by: string | null;
          first_attempt_at: string | null;
          id: string;
          last_error: string | null;
          lease_token: string | null;
          lease_until: string | null;
          next_retry_at: string | null;
          notification_id: string;
          provider_message_id: string | null;
          status: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          channel?: string;
          created_at?: string;
          created_by?: string | null;
          first_attempt_at?: string | null;
          id?: string;
          last_error?: string | null;
          lease_token?: string | null;
          lease_until?: string | null;
          next_retry_at?: string | null;
          notification_id: string;
          provider_message_id?: string | null;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          attempts?: number;
          channel?: string;
          created_at?: string;
          created_by?: string | null;
          first_attempt_at?: string | null;
          id?: string;
          last_error?: string | null;
          lease_token?: string | null;
          lease_until?: string | null;
          next_retry_at?: string | null;
          notification_id?: string;
          provider_message_id?: string | null;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_notification_id_fkey";
            columns: ["notification_id"];
            isOneToOne: false;
            referencedRelation: "notifications";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_preferences: {
        Row: {
          birthday_email: boolean;
          birthday_web: boolean;
          created_at: string;
          created_by: string | null;
          memorial_email: boolean;
          memorial_web: boolean;
          preferred_language: string;
          updated_at: string;
          updated_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          birthday_email?: boolean;
          birthday_web?: boolean;
          created_at?: string;
          created_by?: string | null;
          memorial_email?: boolean;
          memorial_web?: boolean;
          preferred_language?: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
        };
        Update: {
          birthday_email?: boolean;
          birthday_web?: boolean;
          created_at?: string;
          created_by?: string | null;
          memorial_email?: boolean;
          memorial_web?: boolean;
          preferred_language?: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "admin_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body_en: string | null;
          body_ml: string | null;
          created_at: string;
          created_by: string | null;
          event_type: string;
          event_year: number | null;
          id: string;
          read_at: string | null;
          subject_member_id: string | null;
          title_en: string | null;
          title_ml: string | null;
          updated_at: string;
          updated_by: string | null;
          user_id: string;
          web_enabled: boolean;
        };
        ComputedFields: never;
        Insert: {
          body_en?: string | null;
          body_ml?: string | null;
          created_at?: string;
          created_by?: string | null;
          event_type: string;
          event_year?: number | null;
          id?: string;
          read_at?: string | null;
          subject_member_id?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          user_id: string;
          web_enabled?: boolean;
        };
        Update: {
          body_en?: string | null;
          body_ml?: string | null;
          created_at?: string;
          created_by?: string | null;
          event_type?: string;
          event_year?: number | null;
          id?: string;
          read_at?: string | null;
          subject_member_id?: string | null;
          title_en?: string | null;
          title_ml?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
          web_enabled?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_subject_member_id_fkey";
            columns: ["subject_member_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_subject_member_id_fkey";
            columns: ["subject_member_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "admin_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          member_id: string;
          preferred_language: string;
          status: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id: string;
          member_id: string;
          preferred_language?: string;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          member_id?: string;
          preferred_language?: string;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: true;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: true;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
        ];
      };
      relationships: {
        Row: {
          age_override: boolean;
          child_id: string | null;
          created_at: string;
          created_by: string | null;
          end_date: string | null;
          end_reason: string | null;
          id: string;
          marriage_date: string | null;
          marriage_date_precision: string;
          marriage_place: string | null;
          parent_id: string | null;
          parent_kind: string | null;
          relationship_type: string;
          spouse_a_id: string | null;
          spouse_b_id: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          age_override?: boolean;
          child_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          end_date?: string | null;
          end_reason?: string | null;
          id?: string;
          marriage_date?: string | null;
          marriage_date_precision?: string;
          marriage_place?: string | null;
          parent_id?: string | null;
          parent_kind?: string | null;
          relationship_type: string;
          spouse_a_id?: string | null;
          spouse_b_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          age_override?: boolean;
          child_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          end_date?: string | null;
          end_reason?: string | null;
          id?: string;
          marriage_date?: string | null;
          marriage_date_precision?: string;
          marriage_place?: string | null;
          parent_id?: string | null;
          parent_kind?: string | null;
          relationship_type?: string;
          spouse_a_id?: string | null;
          spouse_b_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "relationships_child_id_fkey";
            columns: ["child_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "relationships_child_id_fkey";
            columns: ["child_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "relationships_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "relationships_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "relationships_spouse_a_id_fkey";
            columns: ["spouse_a_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "relationships_spouse_a_id_fkey";
            columns: ["spouse_a_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "relationships_spouse_b_id_fkey";
            columns: ["spouse_b_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "relationships_spouse_b_id_fkey";
            columns: ["spouse_b_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
        ];
      };
      update_requests: {
        Row: {
          created_at: string;
          created_by: string | null;
          field: string;
          id: string;
          member_id: string;
          note: string | null;
          proposed_value: Json | null;
          review_note: string | null;
          status: string;
          updated_at: string;
          updated_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          field: string;
          id?: string;
          member_id: string;
          note?: string | null;
          proposed_value?: Json | null;
          review_note?: string | null;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          field?: string;
          id?: string;
          member_id?: string;
          note?: string | null;
          proposed_value?: Json | null;
          review_note?: string | null;
          status?: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "update_requests_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "update_requests_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "update_requests_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "admin_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "update_requests_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          created_by: string | null;
          role: string;
          updated_at: string;
          updated_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          role: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          role?: string;
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "admin_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      admin_accounts: {
        Row: {
          created_at: string;
          email: string | null;
          id: string;
          member_id: string;
          preferred_language: string;
          role: string;
          status: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "profiles_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: true;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: true;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_invitations: {
        Row: {
          created_at: string;
          created_by: string | null;
          email: string;
          expires_at: string;
          id: string;
          member_id: string;
          role: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          created_by?: string | null;
          email?: string | null;
          expires_at?: string | null;
          id?: string | null;
          member_id?: string | null;
          role?: string | null;
          status?: string | null;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          created_by?: string | null;
          email?: string | null;
          expires_at?: string | null;
          id?: string | null;
          member_id?: string | null;
          role?: string | null;
          status?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "family_invitations_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "family_members";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "family_invitations_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "member_directory";
            referencedColumns: ["id"];
          },
        ];
      };
      member_directory: {
        Row: {
          baptismal_name: string | null;
          biography_en: string | null;
          biography_ml: string | null;
          birth_date: string | null;
          birth_date_precision: string | null;
          birth_year_max: number | null;
          birth_year_min: number | null;
          death_date: string | null;
          death_date_precision: string | null;
          death_year_max: number | null;
          death_year_min: number | null;
          first_name: string | null;
          gender: string | null;
          house_name: string | null;
          id: string;
          is_root_ancestor: boolean;
          last_name: string | null;
          middle_name: string | null;
          name_ml: string | null;
          nickname: string | null;
          notes_en: string | null;
          notes_ml: string | null;
          occupation_en: string | null;
          occupation_ml: string | null;
          parish: string | null;
          profile_photo_id: string | null;
          status: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      add_family_connection: {
        Args: {
          connection_kind?: string;
          new_first_name?: string;
          other_id?: string;
          parent_kind_value?: string;
          person_id: string;
        };
        Returns: string;
      };
      address_visible: { Args: { target: string }; Returns: boolean };
      audit_entry_visible: { Args: { entry: string }; Returns: boolean };
      authorized_primary_photo: {
        Args: { photo_id: string };
        Returns: {
          bucket: string;
          object_path: string;
          thumbnail_path: string;
        }[];
      };
      claim_delivery: { Args: Record<PropertyKey, never>; Returns: Json };
      consume_invitation: {
        Args: { signup_user: string; token_digest: string };
        Returns: undefined;
      };
      dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json };
      export_family_archive: { Args: Record<PropertyKey, never>; Returns: Json };
      finish_delivery: {
        Args: { delivery_id: string; lease: string; provider_id: string };
        Returns: undefined;
      };
      finish_privacy_removal: { Args: { target: string }; Returns: undefined };
      get_ancestors: {
        Args: { member_id: string };
        Returns: {
          baptismal_name: string | null;
          biography_en: string | null;
          biography_ml: string | null;
          birth_date: string | null;
          birth_date_precision: string | null;
          birth_year_max: number | null;
          birth_year_min: number | null;
          death_date: string | null;
          death_date_precision: string | null;
          death_year_max: number | null;
          death_year_min: number | null;
          first_name: string | null;
          gender: string | null;
          house_name: string | null;
          id: string;
          is_root_ancestor: boolean;
          last_name: string | null;
          middle_name: string | null;
          name_ml: string | null;
          nickname: string | null;
          notes_en: string | null;
          notes_ml: string | null;
          occupation_en: string | null;
          occupation_ml: string | null;
          parish: string | null;
          profile_photo_id: string | null;
          status: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "member_directory";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      get_branch_tree: {
        Args: { branch_id: string };
        Returns: {
          baptismal_name: string | null;
          biography_en: string | null;
          biography_ml: string | null;
          birth_date: string | null;
          birth_date_precision: string | null;
          birth_year_max: number | null;
          birth_year_min: number | null;
          death_date: string | null;
          death_date_precision: string | null;
          death_year_max: number | null;
          death_year_min: number | null;
          first_name: string | null;
          gender: string | null;
          house_name: string | null;
          id: string;
          is_root_ancestor: boolean;
          last_name: string | null;
          middle_name: string | null;
          name_ml: string | null;
          nickname: string | null;
          notes_en: string | null;
          notes_ml: string | null;
          occupation_en: string | null;
          occupation_ml: string | null;
          parish: string | null;
          profile_photo_id: string | null;
          status: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "member_directory";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      get_descendants: {
        Args: { depth?: number; member_id: string };
        Returns: {
          baptismal_name: string | null;
          biography_en: string | null;
          biography_ml: string | null;
          birth_date: string | null;
          birth_date_precision: string | null;
          birth_year_max: number | null;
          birth_year_min: number | null;
          death_date: string | null;
          death_date_precision: string | null;
          death_year_max: number | null;
          death_year_min: number | null;
          first_name: string | null;
          gender: string | null;
          house_name: string | null;
          id: string;
          is_root_ancestor: boolean;
          last_name: string | null;
          middle_name: string | null;
          name_ml: string | null;
          nickname: string | null;
          notes_en: string | null;
          notes_ml: string | null;
          occupation_en: string | null;
          occupation_ml: string | null;
          parish: string | null;
          profile_photo_id: string | null;
          status: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "member_directory";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      get_member_generation_map: {
        Args: Record<PropertyKey, never>;
        Returns: {
          generation: number;
          member_id: string;
        }[];
      };
      get_person_branches: {
        Args: { person_id: string };
        Returns: {
          color: string | null;
          created_at: string;
          created_by: string | null;
          description_en: string | null;
          description_ml: string | null;
          id: string;
          root_member_id: string | null;
          title_en: string | null;
          title_ml: string | null;
          updated_at: string;
          updated_by: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "family_branches";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      get_tree_branch_labels: {
        Args: { visible_ids: string[] };
        Returns: {
          color: string;
          id: string;
          member_id: string;
          title_en: string;
          title_ml: string;
        }[];
      };
      get_tree_roots: {
        Args: Record<PropertyKey, never>;
        Returns: {
          baptismal_name: string | null;
          biography_en: string | null;
          biography_ml: string | null;
          birth_date: string | null;
          birth_date_precision: string | null;
          birth_year_max: number | null;
          birth_year_min: number | null;
          death_date: string | null;
          death_date_precision: string | null;
          death_year_max: number | null;
          death_year_min: number | null;
          first_name: string | null;
          gender: string | null;
          house_name: string | null;
          id: string;
          is_root_ancestor: boolean;
          last_name: string | null;
          middle_name: string | null;
          name_ml: string | null;
          nickname: string | null;
          notes_en: string | null;
          notes_ml: string | null;
          occupation_en: string | null;
          occupation_ml: string | null;
          parish: string | null;
          profile_photo_id: string | null;
          status: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "member_directory";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      has_role: { Args: { target_role: string }; Returns: boolean };
      import_genealogy: { Args: { batch: Json }; Returns: Json };
      is_active_user: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      lock_mail_payload: {
        Args: { lease: string; proposed: Json; target_delivery: string };
        Returns: Json;
      };
      manage_account: {
        Args: { new_role: string; new_status: string; target_user: string };
        Returns: undefined;
      };
      manage_invitation: {
        Args: {
          actor_id: string;
          new_hash: string;
          operation: string;
          target_email: string;
          target_id: string;
          target_member: string;
          target_role: string;
        };
        Returns: Json;
      };
      mark_notification_read: { Args: { notification_id: string }; Returns: undefined };
      member_birth_hidden: {
        Args: {
          m: Omit<
            Database["public"]["Tables"]["family_members"]["Row"],
            Database["public"]["Tables"]["family_members"]["ComputedFields"]
          >;
        };
        Returns: boolean;
      };
      member_details_visible: { Args: { target: string }; Returns: boolean };
      member_restricted: {
        Args: {
          m: Omit<
            Database["public"]["Tables"]["family_members"]["Row"],
            Database["public"]["Tables"]["family_members"]["ComputedFields"]
          >;
        };
        Returns: boolean;
      };
      member_visible: { Args: { target: string }; Returns: boolean };
      merge_genealogy: { Args: { archive_id: string; retain_id: string }; Returns: undefined };
      move_member_photo_earlier: {
        Args: { person_id: string; photo_id: string };
        Returns: undefined;
      };
      my_account_status: { Args: Record<PropertyKey, never>; Returns: string };
      normalize_name: { Args: { value: string }; Returns: string };
      notification_visible: { Args: { kind: string; target: string }; Returns: boolean };
      pending_privacy_removals: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          member_id: string;
        }[];
      };
      prepare_privacy_removal: {
        Args: { confirmation: string; expected: Json; target: string };
        Returns: undefined;
      };
      privacy_cleanup_job: { Args: { target: string }; Returns: Json };
      privacy_removal_preview: { Args: { target: string }; Returns: Json };
      queue_daily_reminders: { Args: Record<PropertyKey, never>; Returns: number };
      record_delivery_feedback: {
        Args: { feedback: string; message_id: string };
        Returns: undefined;
      };
      register_verified_media: {
        Args: { actor: string; collection: string; metadata: Json };
        Returns: undefined;
      };
      review_correction: {
        Args: { result: string; reviewer_note: string; revised_value: string; target_id: string };
        Returns: undefined;
      };
      search_family_directory: {
        Args: {
          branch_filter?: string;
          generation_filter?: number;
          page_offset?: number;
          page_size?: number;
          query_text?: string;
          sort_desc?: boolean;
          status_filter?: string;
        };
        Returns: {
          baptismal_name: string | null;
          biography_en: string | null;
          biography_ml: string | null;
          birth_date: string | null;
          birth_date_precision: string | null;
          birth_year_max: number | null;
          birth_year_min: number | null;
          death_date: string | null;
          death_date_precision: string | null;
          death_year_max: number | null;
          death_year_min: number | null;
          first_name: string | null;
          gender: string | null;
          house_name: string | null;
          id: string;
          is_root_ancestor: boolean;
          last_name: string | null;
          middle_name: string | null;
          name_ml: string | null;
          nickname: string | null;
          notes_en: string | null;
          notes_ml: string | null;
          occupation_en: string | null;
          occupation_ml: string | null;
          parish: string | null;
          profile_photo_id: string | null;
          status: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "member_directory";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      set_preferred_language: { Args: { language_code: string }; Returns: undefined };
      take_invitation_attempt: { Args: { caller_id: string }; Returns: boolean };
      upcoming_events: {
        Args: { days?: number; start_date?: string };
        Returns: {
          display_name: string;
          event_date: string;
          event_type: string;
          member_id: string;
          name_ml: string;
        }[];
      };
      visible_tags: { Args: { targets: string[] }; Returns: boolean };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
