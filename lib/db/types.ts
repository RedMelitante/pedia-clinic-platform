export type Json =
  string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      appointments: {
        Row: {
          booking_group_id: string | null;
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          doctor_id: string;
          ends_at: string;
          id: string;
          notes: string | null;
          patient_id: string;
          starts_at: string;
          status: Database["public"]["Enums"]["appointment_status"];
          updated_at: string;
          visit_type: Database["public"]["Enums"]["visit_type"];
        };
        ComputedFields: never;
        Insert: {
          booking_group_id?: string | null;
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          doctor_id: string;
          ends_at: string;
          id?: string;
          notes?: string | null;
          patient_id: string;
          starts_at: string;
          status?: Database["public"]["Enums"]["appointment_status"];
          updated_at?: string;
          visit_type: Database["public"]["Enums"]["visit_type"];
        };
        Update: {
          booking_group_id?: string | null;
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          doctor_id?: string;
          ends_at?: string;
          id?: string;
          notes?: string | null;
          patient_id?: string;
          starts_at?: string;
          status?: Database["public"]["Enums"]["appointment_status"];
          updated_at?: string;
          visit_type?: Database["public"]["Enums"]["visit_type"];
        };
        Relationships: [
          {
            foreignKeyName: "appointments_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_patient_id_clinic_id_fkey";
            columns: ["patient_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          actor_id: string;
          at: string;
          clinic_id: string;
          entity: string;
          entity_id: string | null;
          id: string;
          metadata: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string;
          at?: string;
          clinic_id: string;
          entity: string;
          entity_id?: string | null;
          id?: string;
          metadata?: NonNullable<Json>;
        };
        Update: {
          action?: string;
          actor_id?: string;
          at?: string;
          clinic_id?: string;
          entity?: string;
          entity_id?: string | null;
          id?: string;
          metadata?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      charges: {
        Row: {
          amount_centavos: number | null;
          billed_on: string;
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          description: string;
          id: string;
          patient_id: string;
          price_item_id: string | null;
          quantity: number;
          unit_centavos: number;
          updated_at: string;
          visit_id: string | null;
          void_reason: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_centavos?: never;
          billed_on: string;
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description: string;
          id?: string;
          patient_id: string;
          price_item_id?: string | null;
          quantity?: number;
          unit_centavos: number;
          updated_at?: string;
          visit_id?: string | null;
          void_reason?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount_centavos?: never;
          billed_on?: string;
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description?: string;
          id?: string;
          patient_id?: string;
          price_item_id?: string | null;
          quantity?: number;
          unit_centavos?: number;
          updated_at?: string;
          visit_id?: string | null;
          void_reason?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "charges_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "charges_patient_id_clinic_id_fkey";
            columns: ["patient_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "charges_price_item_id_clinic_id_fkey";
            columns: ["price_item_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "price_items";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "charges_visit_id_clinic_id_fkey";
            columns: ["visit_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      clinic_invites: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          email: string;
          expires_at: string;
          id: string;
          revoked_at: string | null;
          roles: Database["public"]["Enums"]["clinic_role"][];
          token_hash: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          email: string;
          expires_at: string;
          id?: string;
          revoked_at?: string | null;
          roles: Database["public"]["Enums"]["clinic_role"][];
          token_hash: string;
          updated_at?: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          email?: string;
          expires_at?: string;
          id?: string;
          revoked_at?: string | null;
          roles?: Database["public"]["Enums"]["clinic_role"][];
          token_hash?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clinic_invites_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      clinic_members: {
        Row: {
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          display_name: string;
          id: string;
          roles: Database["public"]["Enums"]["clinic_role"][];
          status: Database["public"]["Enums"]["member_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          display_name: string;
          id?: string;
          roles: Database["public"]["Enums"]["clinic_role"][];
          status?: Database["public"]["Enums"]["member_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          display_name?: string;
          id?: string;
          roles?: Database["public"]["Enums"]["clinic_role"][];
          status?: Database["public"]["Enums"]["member_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clinic_members_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      clinics: {
        Row: {
          address: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          id: string;
          logo_path: string | null;
          name: string;
          phone: string | null;
          settings: NonNullable<Json>;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          logo_path?: string | null;
          name: string;
          phone?: string | null;
          settings?: NonNullable<Json>;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          logo_path?: string | null;
          name?: string;
          phone?: string | null;
          settings?: NonNullable<Json>;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      diagnoses: {
        Row: {
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          description: string;
          icd10_code: string | null;
          id: string;
          is_primary: boolean;
          updated_at: string;
          visit_id: string;
        };
        ComputedFields: never;
        Insert: {
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description: string;
          icd10_code?: string | null;
          id?: string;
          is_primary?: boolean;
          updated_at?: string;
          visit_id: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          description?: string;
          icd10_code?: string | null;
          id?: string;
          is_primary?: boolean;
          updated_at?: string;
          visit_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "diagnoses_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "diagnoses_visit_id_clinic_id_fkey";
            columns: ["visit_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      doctor_profiles: {
        Row: {
          created_at: string;
          created_by: string | null;
          full_name: string;
          id: string;
          prc_no: string | null;
          ptr_no: string | null;
          s2_no: string | null;
          signature_path: string | null;
          specialty: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          full_name: string;
          id?: string;
          prc_no?: string | null;
          ptr_no?: string | null;
          s2_no?: string | null;
          signature_path?: string | null;
          specialty?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          full_name?: string;
          id?: string;
          prc_no?: string | null;
          ptr_no?: string | null;
          s2_no?: string | null;
          signature_path?: string | null;
          specialty?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      document_templates: {
        Row: {
          body: string;
          clinic_id: string;
          created_at: string;
          id: string;
          type: Database["public"]["Enums"]["document_type"];
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          clinic_id: string;
          created_at?: string;
          id?: string;
          type: Database["public"]["Enums"]["document_type"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          body?: string;
          clinic_id?: string;
          created_at?: string;
          id?: string;
          type?: Database["public"]["Enums"]["document_type"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "document_templates_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      documents: {
        Row: {
          body: string | null;
          clinic_id: string;
          created_at: string;
          deleted_at: string | null;
          file_mime: string | null;
          file_path: string | null;
          file_size: number | null;
          id: string;
          issued_at: string;
          issued_by: string;
          patient_id: string;
          printed_at: string | null;
          title: string;
          type: Database["public"]["Enums"]["document_type"];
          updated_at: string;
          visit_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          clinic_id: string;
          created_at?: string;
          deleted_at?: string | null;
          file_mime?: string | null;
          file_path?: string | null;
          file_size?: number | null;
          id?: string;
          issued_at?: string;
          issued_by?: string;
          patient_id: string;
          printed_at?: string | null;
          title: string;
          type: Database["public"]["Enums"]["document_type"];
          updated_at?: string;
          visit_id?: string | null;
        };
        Update: {
          body?: string | null;
          clinic_id?: string;
          created_at?: string;
          deleted_at?: string | null;
          file_mime?: string | null;
          file_path?: string | null;
          file_size?: number | null;
          id?: string;
          issued_at?: string;
          issued_by?: string;
          patient_id?: string;
          printed_at?: string | null;
          title?: string;
          type?: Database["public"]["Enums"]["document_type"];
          updated_at?: string;
          visit_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "documents_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "documents_patient_id_clinic_id_fkey";
            columns: ["patient_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "documents_visit_id_clinic_id_fkey";
            columns: ["visit_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      guardians: {
        Row: {
          clinic_id: string;
          consent_recorded_at: string | null;
          consent_recorded_by: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          email: string | null;
          full_name: string;
          id: string;
          mobile: string | null;
          relationship_default: string | null;
          reminder_consent: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          clinic_id: string;
          consent_recorded_at?: string | null;
          consent_recorded_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          email?: string | null;
          full_name: string;
          id?: string;
          mobile?: string | null;
          relationship_default?: string | null;
          reminder_consent?: boolean;
          updated_at?: string;
        };
        Update: {
          clinic_id?: string;
          consent_recorded_at?: string | null;
          consent_recorded_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          email?: string | null;
          full_name?: string;
          id?: string;
          mobile?: string | null;
          relationship_default?: string | null;
          reminder_consent?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "guardians_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      hmos: {
        Row: {
          active: boolean;
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          id: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hmos_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      immunizations: {
        Row: {
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          dose_label: string | null;
          expiry_date: string | null;
          given_by: string | null;
          given_on: string;
          id: string;
          is_historical: boolean;
          lot_no: string | null;
          notes: string | null;
          patient_id: string;
          product_name: string | null;
          route: string | null;
          site: string | null;
          source: Database["public"]["Enums"]["dose_source"];
          updated_at: string;
          vaccine_code: string | null;
          vaccine_name: string;
          verified_at: string | null;
          verified_by: string | null;
          visit_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          dose_label?: string | null;
          expiry_date?: string | null;
          given_by?: string | null;
          given_on: string;
          id?: string;
          is_historical?: boolean;
          lot_no?: string | null;
          notes?: string | null;
          patient_id: string;
          product_name?: string | null;
          route?: string | null;
          site?: string | null;
          source: Database["public"]["Enums"]["dose_source"];
          updated_at?: string;
          vaccine_code?: string | null;
          vaccine_name: string;
          verified_at?: string | null;
          verified_by?: string | null;
          visit_id?: string | null;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          dose_label?: string | null;
          expiry_date?: string | null;
          given_by?: string | null;
          given_on?: string;
          id?: string;
          is_historical?: boolean;
          lot_no?: string | null;
          notes?: string | null;
          patient_id?: string;
          product_name?: string | null;
          route?: string | null;
          site?: string | null;
          source?: Database["public"]["Enums"]["dose_source"];
          updated_at?: string;
          vaccine_code?: string | null;
          vaccine_name?: string;
          verified_at?: string | null;
          verified_by?: string | null;
          visit_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "immunizations_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "immunizations_patient_id_clinic_id_fkey";
            columns: ["patient_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "immunizations_visit_id_clinic_id_fkey";
            columns: ["visit_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      message_log: {
        Row: {
          body: string;
          channel: string;
          clinic_id: string;
          created_at: string;
          dedupe_key: string;
          error_code: string | null;
          guardian_id: string;
          id: string;
          kind: Database["public"]["Enums"]["reminder_kind"];
          patient_id: string;
          provider: string;
          provider_message_id: string | null;
          sent_at: string | null;
          status: Database["public"]["Enums"]["message_status"];
          to_number: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          channel?: string;
          clinic_id: string;
          created_at?: string;
          dedupe_key: string;
          error_code?: string | null;
          guardian_id: string;
          id?: string;
          kind: Database["public"]["Enums"]["reminder_kind"];
          patient_id: string;
          provider: string;
          provider_message_id?: string | null;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["message_status"];
          to_number: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          channel?: string;
          clinic_id?: string;
          created_at?: string;
          dedupe_key?: string;
          error_code?: string | null;
          guardian_id?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["reminder_kind"];
          patient_id?: string;
          provider?: string;
          provider_message_id?: string | null;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["message_status"];
          to_number?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_log_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_log_guardian_id_clinic_id_fkey";
            columns: ["guardian_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "guardians";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "message_log_patient_id_clinic_id_fkey";
            columns: ["patient_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      patient_guardians: {
        Row: {
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          guardian_id: string;
          id: string;
          is_primary: boolean;
          patient_id: string;
          relationship: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          guardian_id: string;
          id?: string;
          is_primary?: boolean;
          patient_id: string;
          relationship: string;
          updated_at?: string;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          guardian_id?: string;
          id?: string;
          is_primary?: boolean;
          patient_id?: string;
          relationship?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "patient_guardians_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "patient_guardians_guardian_id_clinic_id_fkey";
            columns: ["guardian_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "guardians";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "patient_guardians_patient_id_clinic_id_fkey";
            columns: ["patient_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      patients: {
        Row: {
          allergies: NonNullable<Json>;
          birth_length_cm: number | null;
          birth_weight_g: number | null;
          blood_type: string | null;
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          dob: string;
          first_name: string;
          gestational_age_days: number | null;
          gestational_age_weeks: number | null;
          id: string;
          last_name: string;
          middle_name: string | null;
          notes: string | null;
          sex: Database["public"]["Enums"]["sex"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allergies?: NonNullable<Json>;
          birth_length_cm?: number | null;
          birth_weight_g?: number | null;
          blood_type?: string | null;
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          dob: string;
          first_name: string;
          gestational_age_days?: number | null;
          gestational_age_weeks?: number | null;
          id?: string;
          last_name: string;
          middle_name?: string | null;
          notes?: string | null;
          sex: Database["public"]["Enums"]["sex"];
          updated_at?: string;
        };
        Update: {
          allergies?: NonNullable<Json>;
          birth_length_cm?: number | null;
          birth_weight_g?: number | null;
          blood_type?: string | null;
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          dob?: string;
          first_name?: string;
          gestational_age_days?: number | null;
          gestational_age_weeks?: number | null;
          id?: string;
          last_name?: string;
          middle_name?: string | null;
          notes?: string | null;
          sex?: Database["public"]["Enums"]["sex"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "patients_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount_centavos: number;
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          hmo_card_no: string | null;
          hmo_id: string | null;
          hmo_loa_no: string | null;
          hmo_name: string | null;
          id: string;
          method: Database["public"]["Enums"]["payment_method"];
          paid_on: string;
          patient_id: string;
          received_by: string | null;
          reference: string | null;
          updated_at: string;
          visit_id: string | null;
          void_reason: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_centavos: number;
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          hmo_card_no?: string | null;
          hmo_id?: string | null;
          hmo_loa_no?: string | null;
          hmo_name?: string | null;
          id?: string;
          method: Database["public"]["Enums"]["payment_method"];
          paid_on: string;
          patient_id: string;
          received_by?: string | null;
          reference?: string | null;
          updated_at?: string;
          visit_id?: string | null;
          void_reason?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount_centavos?: number;
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          hmo_card_no?: string | null;
          hmo_id?: string | null;
          hmo_loa_no?: string | null;
          hmo_name?: string | null;
          id?: string;
          method?: Database["public"]["Enums"]["payment_method"];
          paid_on?: string;
          patient_id?: string;
          received_by?: string | null;
          reference?: string | null;
          updated_at?: string;
          visit_id?: string | null;
          void_reason?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payments_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_hmo_id_clinic_id_fkey";
            columns: ["hmo_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "hmos";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "payments_patient_id_clinic_id_fkey";
            columns: ["patient_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "payments_visit_id_clinic_id_fkey";
            columns: ["visit_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      prescription_favourites: {
        Row: {
          brand_name: string | null;
          clinic_id: string;
          created_at: string;
          deleted_at: string | null;
          doctor_id: string;
          dose: string | null;
          duration: string | null;
          form: string | null;
          frequency: string | null;
          generic_name: string;
          id: string;
          instructions: string | null;
          is_dangerous_drug: boolean;
          quantity: string | null;
          strength: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          brand_name?: string | null;
          clinic_id: string;
          created_at?: string;
          deleted_at?: string | null;
          doctor_id?: string;
          dose?: string | null;
          duration?: string | null;
          form?: string | null;
          frequency?: string | null;
          generic_name: string;
          id?: string;
          instructions?: string | null;
          is_dangerous_drug?: boolean;
          quantity?: string | null;
          strength?: string | null;
          updated_at?: string;
        };
        Update: {
          brand_name?: string | null;
          clinic_id?: string;
          created_at?: string;
          deleted_at?: string | null;
          doctor_id?: string;
          dose?: string | null;
          duration?: string | null;
          form?: string | null;
          frequency?: string | null;
          generic_name?: string;
          id?: string;
          instructions?: string | null;
          is_dangerous_drug?: boolean;
          quantity?: string | null;
          strength?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prescription_favourites_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      prescription_items: {
        Row: {
          brand_name: string | null;
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          dose: string | null;
          dose_calc: Json | null;
          duration: string | null;
          form: string | null;
          frequency: string | null;
          generic_name: string;
          id: string;
          instructions: string | null;
          is_dangerous_drug: boolean;
          position: number;
          prescription_id: string;
          quantity: string | null;
          strength: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          brand_name?: string | null;
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          dose?: string | null;
          dose_calc?: Json | null;
          duration?: string | null;
          form?: string | null;
          frequency?: string | null;
          generic_name: string;
          id?: string;
          instructions?: string | null;
          is_dangerous_drug?: boolean;
          position?: number;
          prescription_id: string;
          quantity?: string | null;
          strength?: string | null;
          updated_at?: string;
        };
        Update: {
          brand_name?: string | null;
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          dose?: string | null;
          dose_calc?: Json | null;
          duration?: string | null;
          form?: string | null;
          frequency?: string | null;
          generic_name?: string;
          id?: string;
          instructions?: string | null;
          is_dangerous_drug?: boolean;
          position?: number;
          prescription_id?: string;
          quantity?: string | null;
          strength?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prescription_items_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prescription_items_prescription_id_clinic_id_fkey";
            columns: ["prescription_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "prescriptions";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      prescriptions: {
        Row: {
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          doctor_id: string;
          finalized_at: string | null;
          id: string;
          patient_id: string;
          printed_at: string | null;
          status: Database["public"]["Enums"]["prescription_status"];
          updated_at: string;
          visit_id: string | null;
          weight_used_g: number | null;
        };
        ComputedFields: never;
        Insert: {
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          doctor_id?: string;
          finalized_at?: string | null;
          id?: string;
          patient_id: string;
          printed_at?: string | null;
          status?: Database["public"]["Enums"]["prescription_status"];
          updated_at?: string;
          visit_id?: string | null;
          weight_used_g?: number | null;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          doctor_id?: string;
          finalized_at?: string | null;
          id?: string;
          patient_id?: string;
          printed_at?: string | null;
          status?: Database["public"]["Enums"]["prescription_status"];
          updated_at?: string;
          visit_id?: string | null;
          weight_used_g?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "prescriptions_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prescriptions_patient_id_clinic_id_fkey";
            columns: ["patient_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "prescriptions_visit_id_clinic_id_fkey";
            columns: ["visit_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      price_items: {
        Row: {
          active: boolean;
          category: Database["public"]["Enums"]["price_category"];
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          id: string;
          name: string;
          price_centavos: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          category?: Database["public"]["Enums"]["price_category"];
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          name: string;
          price_centavos: number;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          category?: Database["public"]["Enums"]["price_category"];
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          name?: string;
          price_centavos?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "price_items_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      queue_entries: {
        Row: {
          appointment_id: string | null;
          arrived_at: string;
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          doctor_id: string | null;
          finished_at: string | null;
          id: string;
          patient_id: string;
          position: number;
          queue_date: string;
          started_at: string | null;
          status: Database["public"]["Enums"]["queue_status"];
          updated_at: string;
          visit_type: Database["public"]["Enums"]["visit_type"];
        };
        ComputedFields: never;
        Insert: {
          appointment_id?: string | null;
          arrived_at?: string;
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          doctor_id?: string | null;
          finished_at?: string | null;
          id?: string;
          patient_id: string;
          position: number;
          queue_date: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["queue_status"];
          updated_at?: string;
          visit_type: Database["public"]["Enums"]["visit_type"];
        };
        Update: {
          appointment_id?: string | null;
          arrived_at?: string;
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          doctor_id?: string | null;
          finished_at?: string | null;
          id?: string;
          patient_id?: string;
          position?: number;
          queue_date?: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["queue_status"];
          updated_at?: string;
          visit_type?: Database["public"]["Enums"]["visit_type"];
        };
        Relationships: [
          {
            foreignKeyName: "queue_entries_appointment_id_clinic_id_fkey";
            columns: ["appointment_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "queue_entries_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "queue_entries_patient_id_clinic_id_fkey";
            columns: ["patient_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      reminder_rules: {
        Row: {
          clinic_id: string;
          created_at: string;
          days_offset: number;
          enabled: boolean;
          id: string;
          kind: Database["public"]["Enums"]["reminder_kind"];
          template_text: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          clinic_id: string;
          created_at?: string;
          days_offset?: number;
          enabled?: boolean;
          id?: string;
          kind: Database["public"]["Enums"]["reminder_kind"];
          template_text: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          days_offset?: number;
          enabled?: boolean;
          id?: string;
          kind?: Database["public"]["Enums"]["reminder_kind"];
          template_text?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reminder_rules_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      visit_addenda: {
        Row: {
          author_id: string;
          body: string;
          clinic_id: string;
          created_at: string;
          id: string;
          visit_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string;
          body: string;
          clinic_id: string;
          created_at?: string;
          id?: string;
          visit_id: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          clinic_id?: string;
          created_at?: string;
          id?: string;
          visit_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visit_addenda_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visit_addenda_visit_id_clinic_id_fkey";
            columns: ["visit_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      visit_templates: {
        Row: {
          clinic_id: string;
          created_at: string;
          id: string;
          sections: NonNullable<Json>;
          updated_at: string;
          updated_by: string | null;
          visit_type: Database["public"]["Enums"]["visit_type"];
        };
        ComputedFields: never;
        Insert: {
          clinic_id: string;
          created_at?: string;
          id?: string;
          sections: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
          visit_type: Database["public"]["Enums"]["visit_type"];
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          id?: string;
          sections?: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
          visit_type?: Database["public"]["Enums"]["visit_type"];
        };
        Relationships: [
          {
            foreignKeyName: "visit_templates_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
        ];
      };
      visits: {
        Row: {
          appointment_id: string | null;
          clinic_id: string;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          doctor_id: string;
          id: string;
          locked_at: string | null;
          locked_by: string | null;
          note: NonNullable<Json>;
          patient_id: string;
          queue_entry_id: string | null;
          started_at: string;
          status: Database["public"]["Enums"]["visit_status"];
          updated_at: string;
          visit_type: Database["public"]["Enums"]["visit_type"];
        };
        ComputedFields: never;
        Insert: {
          appointment_id?: string | null;
          clinic_id: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          doctor_id: string;
          id?: string;
          locked_at?: string | null;
          locked_by?: string | null;
          note?: NonNullable<Json>;
          patient_id: string;
          queue_entry_id?: string | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["visit_status"];
          updated_at?: string;
          visit_type: Database["public"]["Enums"]["visit_type"];
        };
        Update: {
          appointment_id?: string | null;
          clinic_id?: string;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          doctor_id?: string;
          id?: string;
          locked_at?: string | null;
          locked_by?: string | null;
          note?: NonNullable<Json>;
          patient_id?: string;
          queue_entry_id?: string | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["visit_status"];
          updated_at?: string;
          visit_type?: Database["public"]["Enums"]["visit_type"];
        };
        Relationships: [
          {
            foreignKeyName: "visits_appointment_id_clinic_id_fkey";
            columns: ["appointment_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "visits_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_patient_id_clinic_id_fkey";
            columns: ["patient_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "visits_queue_entry_id_clinic_id_fkey";
            columns: ["queue_entry_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "queue_entries";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
      vitals: {
        Row: {
          clinic_id: string;
          created_at: string;
          deleted_at: string | null;
          head_circ_cm: number | null;
          heart_rate: number | null;
          height_cm: number | null;
          id: string;
          length_cm: number | null;
          measured_at: string;
          o2_sat: number | null;
          patient_id: string;
          recorded_by: string | null;
          resp_rate: number | null;
          temp_c: number | null;
          updated_at: string;
          visit_id: string | null;
          weight_g: number | null;
        };
        ComputedFields: never;
        Insert: {
          clinic_id: string;
          created_at?: string;
          deleted_at?: string | null;
          head_circ_cm?: number | null;
          heart_rate?: number | null;
          height_cm?: number | null;
          id?: string;
          length_cm?: number | null;
          measured_at?: string;
          o2_sat?: number | null;
          patient_id: string;
          recorded_by?: string | null;
          resp_rate?: number | null;
          temp_c?: number | null;
          updated_at?: string;
          visit_id?: string | null;
          weight_g?: number | null;
        };
        Update: {
          clinic_id?: string;
          created_at?: string;
          deleted_at?: string | null;
          head_circ_cm?: number | null;
          heart_rate?: number | null;
          height_cm?: number | null;
          id?: string;
          length_cm?: number | null;
          measured_at?: string;
          o2_sat?: number | null;
          patient_id?: string;
          recorded_by?: string | null;
          resp_rate?: number | null;
          temp_c?: number | null;
          updated_at?: string;
          visit_id?: string | null;
          weight_g?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "vitals_clinic_id_fkey";
            columns: ["clinic_id"];
            isOneToOne: false;
            referencedRelation: "clinics";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vitals_patient_id_clinic_id_fkey";
            columns: ["patient_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id", "clinic_id"];
          },
          {
            foreignKeyName: "vitals_visit_id_clinic_id_fkey";
            columns: ["visit_id", "clinic_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id", "clinic_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_invite: {
        Args: { p_display_name: string; p_token: string };
        Returns: string;
      };
      add_to_queue: {
        Args: {
          p_appointment_id?: string;
          p_clinic_id: string;
          p_doctor_id?: string;
          p_patient_id: string;
          p_visit_type: Database["public"]["Enums"]["visit_type"];
        };
        Returns: string;
      };
      attachment_clinic: { Args: { p_name: string }; Returns: string };
      book_appointments: {
        Args: {
          p_clinic_id: string;
          p_doctor_id: string;
          p_duration_minutes: number;
          p_notes?: string;
          p_patient_ids: string[];
          p_starts_at: string;
          p_visit_type: Database["public"]["Enums"]["visit_type"];
        };
        Returns: string;
      };
      create_clinic: {
        Args: {
          p_address?: string;
          p_display_name: string;
          p_is_doctor?: boolean;
          p_name: string;
          p_phone?: string;
        };
        Returns: string;
      };
      create_invite: {
        Args: {
          p_clinic_id: string;
          p_email: string;
          p_roles: Database["public"]["Enums"]["clinic_role"][];
        };
        Returns: string;
      };
      get_invite: {
        Args: { p_token: string };
        Returns: {
          clinic_name: string;
          email_matches: boolean;
          roles: Database["public"]["Enums"]["clinic_role"][];
        }[];
      };
      has_clinic_role: {
        Args: {
          p_clinic_id: string;
          p_roles: Database["public"]["Enums"]["clinic_role"][];
        };
        Returns: boolean;
      };
      import_patients: { Args: { p_clinic_id: string; p_rows: Json }; Returns: Json };
      is_clinic_member: { Args: { p_clinic_id: string }; Returns: boolean };
      is_listed_member: { Args: { p_clinic_id: string }; Returns: boolean };
      link_guardian: {
        Args: {
          p_clinic_id: string;
          p_email?: string;
          p_full_name: string;
          p_is_primary?: boolean;
          p_mobile?: string;
          p_patient_id: string;
          p_relationship: string;
          p_reminder_consent?: boolean;
        };
        Returns: string;
      };
      register_patient: {
        Args: {
          p_allergies?: Json;
          p_birth_length_cm?: number;
          p_birth_weight_g?: number;
          p_blood_type?: string;
          p_clinic_id: string;
          p_dob: string;
          p_first_name: string;
          p_gestational_age_days?: number;
          p_gestational_age_weeks?: number;
          p_guardian_email?: string;
          p_guardian_mobile?: string;
          p_guardian_name: string;
          p_guardian_relationship: string;
          p_last_name: string;
          p_middle_name?: string;
          p_notes?: string;
          p_reminder_consent?: boolean;
          p_sex: Database["public"]["Enums"]["sex"];
        };
        Returns: string;
      };
      reminder_appointment_candidates: {
        Args: { p_today: string };
        Returns: {
          appointment_id: string;
          clinic_id: string;
          clinic_name: string;
          clinic_phone: string;
          guardian_id: string;
          guardian_mobile: string;
          patient_first_name: string;
          patient_id: string;
          starts_at: string;
          template_text: string;
        }[];
      };
      reminder_vaccine_candidates: {
        Args: Record<PropertyKey, never>;
        Returns: {
          clinic_id: string;
          clinic_name: string;
          clinic_phone: string;
          days_offset: number;
          doses: Json;
          guardian_id: string;
          guardian_mobile: string;
          kind: Database["public"]["Enums"]["reminder_kind"];
          patient_dob: string;
          patient_first_name: string;
          patient_id: string;
          template_text: string;
        }[];
      };
      search_patients: {
        Args: { p_clinic_id: string; p_limit?: number; p_query: string };
        Returns: {
          dob: string;
          first_name: string;
          guardian_mobile: string;
          guardian_name: string;
          id: string;
          last_name: string;
          middle_name: string;
          sex: Database["public"]["Enums"]["sex"];
        }[];
      };
      shares_clinic_with: { Args: { p_user_id: string }; Returns: boolean };
      start_visit: {
        Args: {
          p_clinic_id: string;
          p_note: Json;
          p_patient_id: string;
          p_queue_entry_id?: string;
          p_visit_type: Database["public"]["Enums"]["visit_type"];
        };
        Returns: string;
      };
    };
    Enums: {
      appointment_status: "booked" | "arrived" | "completed" | "cancelled" | "no_show";
      clinic_role: "owner" | "doctor" | "secretary";
      document_type: "med_cert" | "fit_to_school" | "clearance" | "attachment";
      dose_source: "clinic_stock" | "brought_by_parent" | "given_elsewhere";
      member_status: "invited" | "active" | "removed";
      message_status: "queued" | "sent" | "failed";
      payment_method: "cash" | "gcash" | "maya" | "card" | "hmo";
      prescription_status: "draft" | "final" | "void";
      price_category: "consult" | "vaccine" | "procedure" | "other";
      queue_status: "waiting" | "with_doctor" | "billing" | "finished" | "cancelled";
      reminder_kind: "appointment" | "vaccine_due" | "vaccine_overdue";
      sex: "male" | "female";
      visit_status: "open" | "locked";
      visit_type: "well_child" | "sick" | "vaccine_only" | "follow_up";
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
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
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
    Enums: {
      appointment_status: ["booked", "arrived", "completed", "cancelled", "no_show"],
      clinic_role: ["owner", "doctor", "secretary"],
      document_type: ["med_cert", "fit_to_school", "clearance", "attachment"],
      dose_source: ["clinic_stock", "brought_by_parent", "given_elsewhere"],
      member_status: ["invited", "active", "removed"],
      message_status: ["queued", "sent", "failed"],
      payment_method: ["cash", "gcash", "maya", "card", "hmo"],
      prescription_status: ["draft", "final", "void"],
      price_category: ["consult", "vaccine", "procedure", "other"],
      queue_status: ["waiting", "with_doctor", "billing", "finished", "cancelled"],
      reminder_kind: ["appointment", "vaccine_due", "vaccine_overdue"],
      sex: ["male", "female"],
      visit_status: ["open", "locked"],
      visit_type: ["well_child", "sick", "vaccine_only", "follow_up"],
    },
  },
} as const;
