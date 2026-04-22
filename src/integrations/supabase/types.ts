export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      daily_checkins: {
        Row: {
          created_at: string
          date: string
          id: string
          missed_criticals: string[]
          score: number
          secured: boolean
          user_id: string
        }
        Insert: {
          created_at?: string
          date: string
          id?: string
          missed_criticals?: string[]
          score?: number
          secured?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          missed_criticals?: string[]
          score?: number
          secured?: boolean
          user_id?: string
        }
        Relationships: []
      }
      exercise_weights: {
        Row: {
          created_at: string
          exercise: string
          id: string
          notes: string
          performed_on: string
          reps: number
          sets: number
          updated_at: string
          user_id: string
          weight_kg: number
        }
        Insert: {
          created_at?: string
          exercise: string
          id?: string
          notes?: string
          performed_on?: string
          reps?: number
          sets?: number
          updated_at?: string
          user_id: string
          weight_kg?: number
        }
        Update: {
          created_at?: string
          exercise?: string
          id?: string
          notes?: string
          performed_on?: string
          reps?: number
          sets?: number
          updated_at?: string
          user_id?: string
          weight_kg?: number
        }
        Relationships: []
      }
      food_entries: {
        Row: {
          calories: number | null
          created_at: string
          eaten_on: string
          id: string
          meal_time: string
          name: string
          notes: string
          updated_at: string
          user_id: string
        }
        Insert: {
          calories?: number | null
          created_at?: string
          eaten_on?: string
          id?: string
          meal_time?: string
          name?: string
          notes?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          calories?: number | null
          created_at?: string
          eaten_on?: string
          id?: string
          meal_time?: string
          name?: string
          notes?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      meals: {
        Row: {
          calories: number
          carbs_g: number
          created_at: string
          date: string
          fats_g: number
          id: string
          items: Json
          name: string
          notes: string
          protein_g: number
          updated_at: string
          user_id: string
        }
        Insert: {
          calories?: number
          carbs_g?: number
          created_at?: string
          date?: string
          fats_g?: number
          id?: string
          items?: Json
          name?: string
          notes?: string
          protein_g?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          calories?: number
          carbs_g?: number
          created_at?: string
          date?: string
          fats_g?: number
          id?: string
          items?: Json
          name?: string
          notes?: string
          protein_g?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      page_views: {
        Row: {
          created_at: string
          id: string
          path: string
          session_token: string
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          path: string
          session_token: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          path?: string
          session_token?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          best_streak: number
          created_at: string
          current_streak: number
          experience: string
          last_lockin_date: string | null
          mission: string
          name: string
          onboarded: boolean
          plan_status: string
          session_minutes: number
          start_date: string
          threshold: number
          tone: string
          training_goal: string
          training_location: string
          updated_at: string
          user_id: string
        }
        Insert: {
          best_streak?: number
          created_at?: string
          current_streak?: number
          experience?: string
          last_lockin_date?: string | null
          mission?: string
          name?: string
          onboarded?: boolean
          plan_status?: string
          session_minutes?: number
          start_date?: string
          threshold?: number
          tone?: string
          training_goal?: string
          training_location?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          best_streak?: number
          created_at?: string
          current_streak?: number
          experience?: string
          last_lockin_date?: string | null
          mission?: string
          name?: string
          onboarded?: boolean
          plan_status?: string
          session_minutes?: number
          start_date?: string
          threshold?: number
          tone?: string
          training_goal?: string
          training_location?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      schedule_days: {
        Row: {
          completed: boolean
          created_at: string
          id: string
          scheduled_date: string
          updated_at: string
          user_id: string
          workout_notes: string
          workout_title: string
        }
        Insert: {
          completed?: boolean
          created_at?: string
          id?: string
          scheduled_date: string
          updated_at?: string
          user_id: string
          workout_notes?: string
          workout_title?: string
        }
        Update: {
          completed?: boolean
          created_at?: string
          id?: string
          scheduled_date?: string
          updated_at?: string
          user_id?: string
          workout_notes?: string
          workout_title?: string
        }
        Relationships: []
      }
      synced_activities: {
        Row: {
          activity_type: string
          calories: number | null
          completed_at: string | null
          created_at: string
          distance_km: number | null
          duration_minutes: number
          external_activity_id: string
          id: string
          notes: string
          provider: string
          source: string
          started_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          activity_type?: string
          calories?: number | null
          completed_at?: string | null
          created_at?: string
          distance_km?: number | null
          duration_minutes?: number
          external_activity_id?: string
          id?: string
          notes?: string
          provider?: string
          source?: string
          started_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          activity_type?: string
          calories?: number | null
          completed_at?: string | null
          created_at?: string
          distance_km?: number | null
          duration_minutes?: number
          external_activity_id?: string
          id?: string
          notes?: string
          provider?: string
          source?: string
          started_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_goals: {
        Row: {
          completed_on: string | null
          created_at: string
          critical: boolean
          icon: string
          id: string
          position: number
          slug: string
          target: string
          title: string
          updated_at: string
          user_id: string
          weight: number
        }
        Insert: {
          completed_on?: string | null
          created_at?: string
          critical?: boolean
          icon?: string
          id?: string
          position?: number
          slug: string
          target?: string
          title: string
          updated_at?: string
          user_id: string
          weight?: number
        }
        Update: {
          completed_on?: string | null
          created_at?: string
          critical?: boolean
          icon?: string
          id?: string
          position?: number
          slug?: string
          target?: string
          title?: string
          updated_at?: string
          user_id?: string
          weight?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_first_admin: { Args: never; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
