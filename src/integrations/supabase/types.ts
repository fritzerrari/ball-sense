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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      ai_reports: {
        Row: {
          content: string
          created_at: string
          depth: string
          id: string
          match_id: string | null
          player_id: string | null
          report_type: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          depth?: string
          id?: string
          match_id?: string | null
          player_id?: string | null
          report_type?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          depth?: string
          id?: string
          match_id?: string | null
          player_id?: string | null
          report_type?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_reports_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_reports_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_log: {
        Row: {
          club_id: string | null
          completion_tokens: number | null
          created_at: string
          duration_ms: number | null
          error_message: string | null
          function_name: string
          id: string
          match_id: string | null
          metadata: Json | null
          model: string
          prompt_tokens: number | null
          status: string
          total_tokens: number | null
        }
        ComputedFields: never
        Insert: {
          club_id?: string | null
          completion_tokens?: number | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          function_name: string
          id?: string
          match_id?: string | null
          metadata?: Json | null
          model: string
          prompt_tokens?: number | null
          status?: string
          total_tokens?: number | null
        }
        Update: {
          club_id?: string | null
          completion_tokens?: number | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          function_name?: string
          id?: string
          match_id?: string | null
          metadata?: Json | null
          model?: string
          prompt_tokens?: number | null
          status?: string
          total_tokens?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_log_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      analysis_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          error_message: string | null
          id: string
          job_kind: string
          match_id: string
          progress: number | null
          started_at: string | null
          status: string
          video_id: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          job_kind?: string
          match_id: string
          progress?: number | null
          started_at?: string | null
          status?: string
          video_id?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          job_kind?: string
          match_id?: string
          progress?: number | null
          started_at?: string | null
          status?: string
          video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analysis_jobs_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analysis_jobs_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "match_videos"
            referencedColumns: ["id"]
          },
        ]
      }
      analysis_results: {
        Row: {
          confidence: number | null
          created_at: string
          data: NonNullable<Json>
          id: string
          job_id: string
          match_id: string
          result_type: string
        }
        ComputedFields: never
        Insert: {
          confidence?: number | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          job_id: string
          match_id: string
          result_type: string
        }
        Update: {
          confidence?: number | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          job_id?: string
          match_id?: string
          result_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "analysis_results_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "analysis_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analysis_results_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      api_football_config: {
        Row: {
          api_league_id: number | null
          api_season: number | null
          api_team_id: number | null
          club_id: string
          club_website_url: string | null
          created_at: string
          fussball_de_staffel_id: string | null
          fussball_de_url: string | null
          id: string
          last_sync_at: string | null
          scrape_enabled: boolean
          sync_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          api_league_id?: number | null
          api_season?: number | null
          api_team_id?: number | null
          club_id: string
          club_website_url?: string | null
          created_at?: string
          fussball_de_staffel_id?: string | null
          fussball_de_url?: string | null
          id?: string
          last_sync_at?: string | null
          scrape_enabled?: boolean
          sync_enabled?: boolean
        }
        Update: {
          api_league_id?: number | null
          api_season?: number | null
          api_team_id?: number | null
          club_id?: string
          club_website_url?: string | null
          created_at?: string
          fussball_de_staffel_id?: string | null
          fussball_de_url?: string | null
          id?: string
          last_sync_at?: string | null
          scrape_enabled?: boolean
          sync_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "api_football_config_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: true
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      api_football_match_stats: {
        Row: {
          api_fixture_id: number | null
          away_goals: number | null
          club_id: string
          corners_away: number | null
          corners_home: number | null
          data_source: string
          fetched_at: string
          fouls_away: number | null
          fouls_home: number | null
          home_goals: number | null
          id: string
          match_id: string | null
          offsides_away: number | null
          offsides_home: number | null
          pass_accuracy_away: number | null
          pass_accuracy_home: number | null
          passes_away: number | null
          passes_home: number | null
          possession_away: number | null
          possession_home: number | null
          raw_data: Json | null
          red_cards_away: number | null
          red_cards_home: number | null
          shots_away: number | null
          shots_home: number | null
          shots_on_target_away: number | null
          shots_on_target_home: number | null
          yellow_cards_away: number | null
          yellow_cards_home: number | null
        }
        ComputedFields: never
        Insert: {
          api_fixture_id?: number | null
          away_goals?: number | null
          club_id: string
          corners_away?: number | null
          corners_home?: number | null
          data_source?: string
          fetched_at?: string
          fouls_away?: number | null
          fouls_home?: number | null
          home_goals?: number | null
          id?: string
          match_id?: string | null
          offsides_away?: number | null
          offsides_home?: number | null
          pass_accuracy_away?: number | null
          pass_accuracy_home?: number | null
          passes_away?: number | null
          passes_home?: number | null
          possession_away?: number | null
          possession_home?: number | null
          raw_data?: Json | null
          red_cards_away?: number | null
          red_cards_home?: number | null
          shots_away?: number | null
          shots_home?: number | null
          shots_on_target_away?: number | null
          shots_on_target_home?: number | null
          yellow_cards_away?: number | null
          yellow_cards_home?: number | null
        }
        Update: {
          api_fixture_id?: number | null
          away_goals?: number | null
          club_id?: string
          corners_away?: number | null
          corners_home?: number | null
          data_source?: string
          fetched_at?: string
          fouls_away?: number | null
          fouls_home?: number | null
          home_goals?: number | null
          id?: string
          match_id?: string | null
          offsides_away?: number | null
          offsides_home?: number | null
          pass_accuracy_away?: number | null
          pass_accuracy_home?: number | null
          passes_away?: number | null
          passes_home?: number | null
          possession_away?: number | null
          possession_home?: number | null
          raw_data?: Json | null
          red_cards_away?: number | null
          red_cards_home?: number | null
          shots_away?: number | null
          shots_home?: number | null
          shots_on_target_away?: number | null
          shots_on_target_home?: number | null
          yellow_cards_away?: number | null
          yellow_cards_home?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "api_football_match_stats_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_football_match_stats_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      api_football_player_stats: {
        Row: {
          api_fixture_id: number | null
          api_player_id: number | null
          assists: number | null
          club_id: string
          data_source: string
          dribbles_success: number | null
          duels_total: number | null
          duels_won: number | null
          fetched_at: string
          fouls_committed: number | null
          fouls_drawn: number | null
          goals: number | null
          id: string
          minutes_played: number | null
          passes_accuracy: number | null
          passes_total: number | null
          penalty_missed: number | null
          penalty_scored: number | null
          player_id: string | null
          player_name: string | null
          rating: number | null
          raw_data: Json | null
          red_cards: number | null
          shots_on_goal: number | null
          shots_total: number | null
          tackles: number | null
          yellow_cards: number | null
        }
        ComputedFields: never
        Insert: {
          api_fixture_id?: number | null
          api_player_id?: number | null
          assists?: number | null
          club_id: string
          data_source?: string
          dribbles_success?: number | null
          duels_total?: number | null
          duels_won?: number | null
          fetched_at?: string
          fouls_committed?: number | null
          fouls_drawn?: number | null
          goals?: number | null
          id?: string
          minutes_played?: number | null
          passes_accuracy?: number | null
          passes_total?: number | null
          penalty_missed?: number | null
          penalty_scored?: number | null
          player_id?: string | null
          player_name?: string | null
          rating?: number | null
          raw_data?: Json | null
          red_cards?: number | null
          shots_on_goal?: number | null
          shots_total?: number | null
          tackles?: number | null
          yellow_cards?: number | null
        }
        Update: {
          api_fixture_id?: number | null
          api_player_id?: number | null
          assists?: number | null
          club_id?: string
          data_source?: string
          dribbles_success?: number | null
          duels_total?: number | null
          duels_won?: number | null
          fetched_at?: string
          fouls_committed?: number | null
          fouls_drawn?: number | null
          goals?: number | null
          id?: string
          minutes_played?: number | null
          passes_accuracy?: number | null
          passes_total?: number | null
          penalty_missed?: number | null
          penalty_scored?: number | null
          player_id?: string | null
          player_name?: string | null
          rating?: number | null
          raw_data?: Json | null
          red_cards?: number | null
          shots_on_goal?: number | null
          shots_total?: number | null
          tackles?: number | null
          yellow_cards?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "api_football_player_stats_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_football_player_stats_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      app_modules: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          id: string
          key: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          key: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string | null
          id: string
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      benchmark_opt_ins: {
        Row: {
          club_id: string
          created_at: string
          id: string
          league: string | null
          opted_in: boolean
          opted_in_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          league?: string | null
          opted_in?: boolean
          opted_in_at?: string | null
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          league?: string | null
          opted_in?: boolean
          opted_in_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "benchmark_opt_ins_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: true
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      camera_access_codes: {
        Row: {
          active: boolean
          club_id: string
          code_hash: string
          created_at: string
          created_by_user_id: string
          id: string
          label: string
          last_used_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          club_id: string
          code_hash: string
          created_at?: string
          created_by_user_id: string
          id?: string
          label: string
          last_used_at?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          club_id?: string
          code_hash?: string
          created_at?: string
          created_by_user_id?: string
          id?: string
          label?: string
          last_used_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "camera_access_codes_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      camera_access_sessions: {
        Row: {
          camera_index: number | null
          club_id: string
          code_id: string
          command: string | null
          created_at: string
          expires_at: string
          id: string
          last_used_at: string | null
          match_id: string | null
          session_token_hash: string
          status_data: Json | null
          transfer_authorized: boolean
          transfer_authorized_at: string | null
        }
        ComputedFields: never
        Insert: {
          camera_index?: number | null
          club_id: string
          code_id: string
          command?: string | null
          created_at?: string
          expires_at: string
          id?: string
          last_used_at?: string | null
          match_id?: string | null
          session_token_hash: string
          status_data?: Json | null
          transfer_authorized?: boolean
          transfer_authorized_at?: string | null
        }
        Update: {
          camera_index?: number | null
          club_id?: string
          code_id?: string
          command?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          last_used_at?: string | null
          match_id?: string | null
          session_token_hash?: string
          status_data?: Json | null
          transfer_authorized?: boolean
          transfer_authorized_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "camera_access_sessions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "camera_access_sessions_code_id_fkey"
            columns: ["code_id"]
            isOneToOne: false
            referencedRelation: "camera_access_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "camera_access_sessions_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      camera_code_attempts: {
        Row: {
          created_at: string
          id: string
          ip_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip_hash: string
        }
        Update: {
          created_at?: string
          id?: string
          ip_hash?: string
        }
        Relationships: []
      }
      changelog: {
        Row: {
          change_type: string
          created_at: string
          description: string
          documentation_id: string | null
          id: string
          release_date: string
          title: string
          version: string
        }
        ComputedFields: never
        Insert: {
          change_type?: string
          created_at?: string
          description?: string
          documentation_id?: string | null
          id?: string
          release_date?: string
          title: string
          version: string
        }
        Update: {
          change_type?: string
          created_at?: string
          description?: string
          documentation_id?: string | null
          id?: string
          release_date?: string
          title?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "changelog_documentation_id_fkey"
            columns: ["documentation_id"]
            isOneToOne: false
            referencedRelation: "documentation"
            referencedColumns: ["id"]
          },
        ]
      }
      club_module_assignments: {
        Row: {
          assigned_by: string | null
          club_id: string
          created_at: string
          enabled: boolean
          id: string
          module_id: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          club_id: string
          created_at?: string
          enabled?: boolean
          id?: string
          module_id: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          assigned_by?: string | null
          club_id?: string
          created_at?: string
          enabled?: boolean
          id?: string
          module_id?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_module_assignments_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_module_assignments_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "app_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      club_teams: {
        Row: {
          active: boolean
          age_group: string | null
          club_id: string
          created_at: string
          external_source: string | null
          external_team_id: string | null
          external_url: string | null
          goal_difference: string | null
          id: string
          is_default: boolean
          last_synced_at: string | null
          league: string | null
          logo_url: string | null
          metadata: NonNullable<Json>
          name: string
          points: number | null
          spielklasse: string | null
          table_position: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          age_group?: string | null
          club_id: string
          created_at?: string
          external_source?: string | null
          external_team_id?: string | null
          external_url?: string | null
          goal_difference?: string | null
          id?: string
          is_default?: boolean
          last_synced_at?: string | null
          league?: string | null
          logo_url?: string | null
          metadata?: NonNullable<Json>
          name: string
          points?: number | null
          spielklasse?: string | null
          table_position?: number | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          age_group?: string | null
          club_id?: string
          created_at?: string
          external_source?: string | null
          external_team_id?: string | null
          external_url?: string | null
          goal_difference?: string | null
          id?: string
          is_default?: boolean
          last_synced_at?: string | null
          league?: string | null
          logo_url?: string | null
          metadata?: NonNullable<Json>
          name?: string
          points?: number | null
          spielklasse?: string | null
          table_position?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      clubs: {
        Row: {
          city: string | null
          created_at: string
          id: string
          league: string | null
          logo_url: string | null
          name: string
          plan: string
          primary_color: string | null
          secondary_color: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          id?: string
          league?: string | null
          logo_url?: string | null
          name: string
          plan?: string
          primary_color?: string | null
          secondary_color?: string | null
        }
        Update: {
          city?: string | null
          created_at?: string
          id?: string
          league?: string | null
          logo_url?: string | null
          name?: string
          plan?: string
          primary_color?: string | null
          secondary_color?: string | null
        }
        Relationships: []
      }
      coach_inbox_items: {
        Row: {
          action_url: string | null
          body: string
          category: string
          club_id: string
          created_at: string
          id: string
          match_id: string | null
          metadata: NonNullable<Json>
          player_id: string | null
          priority: number
          source: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_url?: string | null
          body: string
          category: string
          club_id: string
          created_at?: string
          id?: string
          match_id?: string | null
          metadata?: NonNullable<Json>
          player_id?: string | null
          priority?: number
          source?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          action_url?: string | null
          body?: string
          category?: string
          club_id?: string
          created_at?: string
          id?: string
          match_id?: string | null
          metadata?: NonNullable<Json>
          player_id?: string | null
          priority?: number
          source?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      device_guides: {
        Row: {
          active: boolean
          brand: string
          created_at: string
          guide_chapters: NonNullable<Json>
          id: string
          model: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          brand: string
          created_at?: string
          guide_chapters?: NonNullable<Json>
          id?: string
          model: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          brand?: string
          created_at?: string
          guide_chapters?: NonNullable<Json>
          id?: string
          model?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      documentation: {
        Row: {
          active: boolean
          audience: string
          category: string
          content: string
          created_at: string
          id: string
          slug: string
          sort_order: number
          title: string
          updated_at: string
          updated_by: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          audience?: string
          category?: string
          content?: string
          created_at?: string
          id?: string
          slug: string
          sort_order?: number
          title: string
          updated_at?: string
          updated_by?: string | null
          version?: string | null
        }
        Update: {
          active?: boolean
          audience?: string
          category?: string
          content?: string
          created_at?: string
          id?: string
          slug?: string
          sort_order?: number
          title?: string
          updated_at?: string
          updated_by?: string | null
          version?: string | null
        }
        Relationships: []
      }
      fields: {
        Row: {
          calibration: Json | null
          club_id: string
          created_at: string
          height_m: number
          id: string
          name: string
          width_m: number
        }
        ComputedFields: never
        Insert: {
          calibration?: Json | null
          club_id: string
          created_at?: string
          height_m?: number
          id?: string
          name: string
          width_m?: number
        }
        Update: {
          calibration?: Json | null
          club_id?: string
          created_at?: string
          height_m?: number
          id?: string
          name?: string
          width_m?: number
        }
        Relationships: [
          {
            foreignKeyName: "fields_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      foul_probability_events: {
        Row: {
          created_at: string
          description: string | null
          frame_ts: number | null
          id: string
          match_id: string
          minute: number
          probability: number
          severity: string | null
          team: string | null
          zone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          frame_ts?: number | null
          id?: string
          match_id: string
          minute: number
          probability: number
          severity?: string | null
          team?: string | null
          zone?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          frame_ts?: number | null
          id?: string
          match_id?: string
          minute?: number
          probability?: number
          severity?: string | null
          team?: string | null
          zone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "foul_probability_events_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      highlight_reels: {
        Row: {
          created_at: string
          duration_sec: number
          format: string
          id: string
          match_id: string
          share_url: string | null
          status: string
          storyboard: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_sec?: number
          format?: string
          id?: string
          match_id: string
          share_url?: string | null
          status?: string
          storyboard: NonNullable<Json>
        }
        Update: {
          created_at?: string
          duration_sec?: number
          format?: string
          id?: string
          match_id?: string
          share_url?: string | null
          status?: string
          storyboard?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "highlight_reels_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_secrets: {
        Row: {
          created_at: string
          name: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          name: string
          value: string
        }
        Update: {
          created_at?: string
          name?: string
          value?: string
        }
        Relationships: []
      }
      legal_documents: {
        Row: {
          active: boolean
          created_at: string
          document_type: string | null
          html_content: string
          id: string
          slug: string
          sort_order: number
          summary: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          document_type?: string | null
          html_content?: string
          id?: string
          slug: string
          sort_order?: number
          summary?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          document_type?: string | null
          html_content?: string
          id?: string
          slug?: string
          sort_order?: number
          summary?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      live_coaching_advice: {
        Row: {
          created_at: string
          half: number
          headline: string
          id: string
          match_id: string
          minute: number
          reasoning: string | null
          recommendations: NonNullable<Json>
          urgency: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          half?: number
          headline: string
          id?: string
          match_id: string
          minute: number
          reasoning?: string | null
          recommendations?: NonNullable<Json>
          urgency?: string
        }
        Update: {
          created_at?: string
          half?: number
          headline?: string
          id?: string
          match_id?: string
          minute?: number
          reasoning?: string | null
          recommendations?: NonNullable<Json>
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_coaching_advice_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_events: {
        Row: {
          affected_line: string | null
          auto_detected: boolean
          confidence: number | null
          created_at: string
          event_cause: string | null
          event_pattern: string | null
          event_type: Database["public"]["Enums"]["match_event_type"]
          event_zone: string | null
          id: string
          match_id: string
          minute: number
          notes: string | null
          player_id: string | null
          player_name: string | null
          possession_phase: string | null
          related_player_id: string | null
          related_player_name: string | null
          severity: number | null
          team: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          affected_line?: string | null
          auto_detected?: boolean
          confidence?: number | null
          created_at?: string
          event_cause?: string | null
          event_pattern?: string | null
          event_type: Database["public"]["Enums"]["match_event_type"]
          event_zone?: string | null
          id?: string
          match_id: string
          minute: number
          notes?: string | null
          player_id?: string | null
          player_name?: string | null
          possession_phase?: string | null
          related_player_id?: string | null
          related_player_name?: string | null
          severity?: number | null
          team: string
          verified?: boolean
        }
        Update: {
          affected_line?: string | null
          auto_detected?: boolean
          confidence?: number | null
          created_at?: string
          event_cause?: string | null
          event_pattern?: string | null
          event_type?: Database["public"]["Enums"]["match_event_type"]
          event_zone?: string | null
          id?: string
          match_id?: string
          minute?: number
          notes?: string | null
          player_id?: string | null
          player_name?: string | null
          possession_phase?: string | null
          related_player_id?: string | null
          related_player_name?: string | null
          severity?: number | null
          team?: string
          verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "match_events_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_related_player_id_fkey"
            columns: ["related_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      match_lineups: {
        Row: {
          excluded_from_tracking: boolean
          id: string
          match_id: string
          player_id: string | null
          player_name: string | null
          shirt_number: number | null
          starting: boolean
          subbed_in_min: number | null
          subbed_out_min: number | null
          team: string
        }
        ComputedFields: never
        Insert: {
          excluded_from_tracking?: boolean
          id?: string
          match_id: string
          player_id?: string | null
          player_name?: string | null
          shirt_number?: number | null
          starting?: boolean
          subbed_in_min?: number | null
          subbed_out_min?: number | null
          team: string
        }
        Update: {
          excluded_from_tracking?: boolean
          id?: string
          match_id?: string
          player_id?: string | null
          player_name?: string | null
          shirt_number?: number | null
          starting?: boolean
          subbed_in_min?: number | null
          subbed_out_min?: number | null
          team?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_lineups_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_lineups_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      match_preparations: {
        Row: {
          club_id: string
          created_at: string
          id: string
          match_id: string | null
          opponent_name: string
          preparation_data: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          match_id?: string | null
          opponent_name: string
          preparation_data?: NonNullable<Json>
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          match_id?: string | null
          opponent_name?: string
          preparation_data?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "match_preparations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_preparations_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_videos: {
        Row: {
          club_id: string
          created_at: string
          duration_sec: number | null
          event_minute: number | null
          event_type: string | null
          file_path: string
          file_size_bytes: number | null
          id: string
          match_id: string
          status: string
          video_type: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          duration_sec?: number | null
          event_minute?: number | null
          event_type?: string | null
          file_path: string
          file_size_bytes?: number | null
          id?: string
          match_id: string
          status?: string
          video_type?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          duration_sec?: number | null
          event_minute?: number | null
          event_type?: string | null
          file_path?: string
          file_size_bytes?: number | null
          id?: string
          match_id?: string
          status?: string
          video_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_videos_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_videos_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          away_club_id: string | null
          away_club_name: string | null
          away_formation: string | null
          away_jersey_color: string | null
          away_jersey_secondary: string | null
          away_score: number | null
          cockpit_cache: Json | null
          consent_minors_confirmed: boolean
          consent_players_confirmed: boolean
          context_cache: Json | null
          created_at: string
          date: string
          field_id: string
          h1_ended_at: string | null
          h1_started_at: string | null
          h2_ended_at: string | null
          h2_sides_swapped: boolean
          h2_started_at: string | null
          home_club_id: string
          home_formation: string | null
          home_jersey_color: string | null
          home_jersey_secondary: string | null
          home_score: number | null
          id: string
          kickoff: string | null
          match_type: string
          opponent_api_team_id: number | null
          opponent_consent_confirmed: boolean
          opponent_logo_url: string | null
          opponent_recent_form: Json | null
          processing_progress: Json | null
          recording_ended_at: string | null
          recording_started_at: string | null
          status: string
          team_identity: string | null
          track_opponent: boolean
          tracking_telemetry: Json | null
        }
        ComputedFields: never
        Insert: {
          away_club_id?: string | null
          away_club_name?: string | null
          away_formation?: string | null
          away_jersey_color?: string | null
          away_jersey_secondary?: string | null
          away_score?: number | null
          cockpit_cache?: Json | null
          consent_minors_confirmed?: boolean
          consent_players_confirmed?: boolean
          context_cache?: Json | null
          created_at?: string
          date: string
          field_id: string
          h1_ended_at?: string | null
          h1_started_at?: string | null
          h2_ended_at?: string | null
          h2_sides_swapped?: boolean
          h2_started_at?: string | null
          home_club_id: string
          home_formation?: string | null
          home_jersey_color?: string | null
          home_jersey_secondary?: string | null
          home_score?: number | null
          id?: string
          kickoff?: string | null
          match_type?: string
          opponent_api_team_id?: number | null
          opponent_consent_confirmed?: boolean
          opponent_logo_url?: string | null
          opponent_recent_form?: Json | null
          processing_progress?: Json | null
          recording_ended_at?: string | null
          recording_started_at?: string | null
          status?: string
          team_identity?: string | null
          track_opponent?: boolean
          tracking_telemetry?: Json | null
        }
        Update: {
          away_club_id?: string | null
          away_club_name?: string | null
          away_formation?: string | null
          away_jersey_color?: string | null
          away_jersey_secondary?: string | null
          away_score?: number | null
          cockpit_cache?: Json | null
          consent_minors_confirmed?: boolean
          consent_players_confirmed?: boolean
          context_cache?: Json | null
          created_at?: string
          date?: string
          field_id?: string
          h1_ended_at?: string | null
          h1_started_at?: string | null
          h2_ended_at?: string | null
          h2_sides_swapped?: boolean
          h2_started_at?: string | null
          home_club_id?: string
          home_formation?: string | null
          home_jersey_color?: string | null
          home_jersey_secondary?: string | null
          home_score?: number | null
          id?: string
          kickoff?: string | null
          match_type?: string
          opponent_api_team_id?: number | null
          opponent_consent_confirmed?: boolean
          opponent_logo_url?: string | null
          opponent_recent_form?: Json | null
          processing_progress?: Json | null
          recording_ended_at?: string | null
          recording_started_at?: string | null
          status?: string
          team_identity?: string | null
          track_opponent?: boolean
          tracking_telemetry?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_away_club_id_fkey"
            columns: ["away_club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_home_club_id_fkey"
            columns: ["home_club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      module_permissions: {
        Row: {
          action_key: string | null
          allowed: boolean
          created_at: string
          id: string
          module_id: string
          plan: string | null
          role: Database["public"]["Enums"]["app_role"] | null
          scope_id: string | null
          scope_type: string
          tab_key: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_key?: string | null
          allowed?: boolean
          created_at?: string
          id?: string
          module_id: string
          plan?: string | null
          role?: Database["public"]["Enums"]["app_role"] | null
          scope_id?: string | null
          scope_type: string
          tab_key?: string | null
          updated_at?: string
        }
        Update: {
          action_key?: string | null
          allowed?: boolean
          created_at?: string
          id?: string
          module_id?: string
          plan?: string | null
          role?: Database["public"]["Enums"]["app_role"] | null
          scope_id?: string | null
          scope_type?: string
          tab_key?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "module_permissions_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "app_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          match_id: string | null
          read: boolean
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          match_id?: string | null
          read?: boolean
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          match_id?: string | null
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_notifications: {
        Row: {
          body: string
          delivery_status: string
          error: string | null
          id: string
          match_id: string | null
          player_id: string
          sent_at: string
          subscription_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          delivery_status?: string
          error?: string | null
          id?: string
          match_id?: string | null
          player_id: string
          sent_at?: string
          subscription_id: string
          title: string
        }
        Update: {
          body?: string
          delivery_status?: string
          error?: string | null
          id?: string
          match_id?: string | null
          player_id?: string
          sent_at?: string
          subscription_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_notifications_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "parent_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_subscriptions: {
        Row: {
          active: boolean
          club_id: string
          confirmed_at: string | null
          created_at: string
          id: string
          manage_token: string
          notify_on: NonNullable<Json>
          parent_email: string
          parent_name: string | null
          player_id: string
          push_auth: string | null
          push_endpoint: string | null
          push_p256dh: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          club_id: string
          confirmed_at?: string | null
          created_at?: string
          id?: string
          manage_token?: string
          notify_on?: NonNullable<Json>
          parent_email: string
          parent_name?: string | null
          player_id: string
          push_auth?: string | null
          push_endpoint?: string | null
          push_p256dh?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          club_id?: string
          confirmed_at?: string | null
          created_at?: string
          id?: string
          manage_token?: string
          notify_on?: NonNullable<Json>
          parent_email?: string
          parent_name?: string | null
          player_id?: string
          push_auth?: string | null
          push_endpoint?: string | null
          push_p256dh?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      player_match_stats: {
        Row: {
          aerial_won: number | null
          anomaly_flags: NonNullable<Json>
          assists: number | null
          avg_speed_kmh: number | null
          ball_contacts: number | null
          ball_recoveries: number | null
          corrected_avg_speed_kmh: number | null
          corrected_distance_km: number | null
          corrected_top_speed_kmh: number | null
          crosses: number | null
          data_source: string
          distance_km: number | null
          dribbles_success: number | null
          duels_total: number | null
          duels_won: number | null
          fouls_committed: number | null
          fouls_drawn: number | null
          goals: number | null
          heatmap_grid: Json | null
          id: string
          interceptions: number | null
          match_id: string
          minutes_played: number | null
          pass_accuracy: number | null
          passes_completed: number | null
          passes_total: number | null
          period: string
          player_id: string | null
          positions_raw: Json | null
          quality_score: number | null
          rating: number | null
          raw_metrics: NonNullable<Json>
          red_cards: number | null
          shots_on_target: number | null
          shots_total: number | null
          sprint_count: number | null
          sprint_distance_m: number | null
          suspected_cause: string | null
          tackles: number | null
          team: string
          top_speed_kmh: number | null
          yellow_cards: number | null
        }
        ComputedFields: never
        Insert: {
          aerial_won?: number | null
          anomaly_flags?: NonNullable<Json>
          assists?: number | null
          avg_speed_kmh?: number | null
          ball_contacts?: number | null
          ball_recoveries?: number | null
          corrected_avg_speed_kmh?: number | null
          corrected_distance_km?: number | null
          corrected_top_speed_kmh?: number | null
          crosses?: number | null
          data_source?: string
          distance_km?: number | null
          dribbles_success?: number | null
          duels_total?: number | null
          duels_won?: number | null
          fouls_committed?: number | null
          fouls_drawn?: number | null
          goals?: number | null
          heatmap_grid?: Json | null
          id?: string
          interceptions?: number | null
          match_id: string
          minutes_played?: number | null
          pass_accuracy?: number | null
          passes_completed?: number | null
          passes_total?: number | null
          period?: string
          player_id?: string | null
          positions_raw?: Json | null
          quality_score?: number | null
          rating?: number | null
          raw_metrics?: NonNullable<Json>
          red_cards?: number | null
          shots_on_target?: number | null
          shots_total?: number | null
          sprint_count?: number | null
          sprint_distance_m?: number | null
          suspected_cause?: string | null
          tackles?: number | null
          team: string
          top_speed_kmh?: number | null
          yellow_cards?: number | null
        }
        Update: {
          aerial_won?: number | null
          anomaly_flags?: NonNullable<Json>
          assists?: number | null
          avg_speed_kmh?: number | null
          ball_contacts?: number | null
          ball_recoveries?: number | null
          corrected_avg_speed_kmh?: number | null
          corrected_distance_km?: number | null
          corrected_top_speed_kmh?: number | null
          crosses?: number | null
          data_source?: string
          distance_km?: number | null
          dribbles_success?: number | null
          duels_total?: number | null
          duels_won?: number | null
          fouls_committed?: number | null
          fouls_drawn?: number | null
          goals?: number | null
          heatmap_grid?: Json | null
          id?: string
          interceptions?: number | null
          match_id?: string
          minutes_played?: number | null
          pass_accuracy?: number | null
          passes_completed?: number | null
          passes_total?: number | null
          period?: string
          player_id?: string | null
          positions_raw?: Json | null
          quality_score?: number | null
          rating?: number | null
          raw_metrics?: NonNullable<Json>
          red_cards?: number | null
          shots_on_target?: number | null
          shots_total?: number | null
          sprint_count?: number | null
          sprint_distance_m?: number | null
          suspected_cause?: string | null
          tackles?: number | null
          team?: string
          top_speed_kmh?: number | null
          yellow_cards?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_match_stats_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_match_stats_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_portal_invites: {
        Row: {
          accepted_at: string | null
          club_id: string
          email: string
          id: string
          invited_at: string
          invited_by: string
          notes: string | null
          player_id: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          club_id: string
          email: string
          id?: string
          invited_at?: string
          invited_by: string
          notes?: string | null
          player_id: string
          status?: string
          user_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          club_id?: string
          email?: string
          id?: string
          invited_at?: string
          invited_by?: string
          notes?: string | null
          player_id?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_portal_invites_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_portal_invites_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          active: boolean
          club_id: string
          created_at: string
          id: string
          name: string
          number: number | null
          position: string | null
          tracking_consent_notes: string | null
          tracking_consent_status: Database["public"]["Enums"]["tracking_consent_status"]
          tracking_consent_updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          club_id: string
          created_at?: string
          id?: string
          name: string
          number?: number | null
          position?: string | null
          tracking_consent_notes?: string | null
          tracking_consent_status?: Database["public"]["Enums"]["tracking_consent_status"]
          tracking_consent_updated_at?: string | null
        }
        Update: {
          active?: boolean
          club_id?: string
          created_at?: string
          id?: string
          name?: string
          number?: number | null
          position?: string | null
          tracking_consent_notes?: string | null
          tracking_consent_status?: Database["public"]["Enums"]["tracking_consent_status"]
          tracking_consent_updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "players_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      prematch_briefings: {
        Row: {
          briefing: NonNullable<Json>
          generated_at: string
          id: string
          match_id: string
          pdf_url: string | null
        }
        ComputedFields: never
        Insert: {
          briefing: NonNullable<Json>
          generated_at?: string
          id?: string
          match_id: string
          pdf_url?: string | null
        }
        Update: {
          briefing?: NonNullable<Json>
          generated_at?: string
          id?: string
          match_id?: string
          pdf_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prematch_briefings_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      press_releases: {
        Row: {
          body_html: string
          club_id: string
          created_by: string | null
          generated_at: string
          generated_by_ai: boolean
          headline: string
          id: string
          kind: string
          language: string
          lead: string
          length: string
          manually_edited: boolean
          match_id: string
          quotes: NonNullable<Json>
          status: string
          tone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_html?: string
          club_id: string
          created_by?: string | null
          generated_at?: string
          generated_by_ai?: boolean
          headline?: string
          id?: string
          kind: string
          language?: string
          lead?: string
          length?: string
          manually_edited?: boolean
          match_id: string
          quotes?: NonNullable<Json>
          status?: string
          tone?: string
          updated_at?: string
        }
        Update: {
          body_html?: string
          club_id?: string
          created_by?: string | null
          generated_at?: string
          generated_by_ai?: boolean
          headline?: string
          id?: string
          kind?: string
          language?: string
          lead?: string
          length?: string
          manually_edited?: boolean
          match_id?: string
          quotes?: NonNullable<Json>
          status?: string
          tone?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          club_id: string | null
          created_at: string
          id: string
          onboarding_completed_at: string | null
          player_portal_player_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string | null
          created_at?: string
          id?: string
          onboarding_completed_at?: string | null
          player_portal_player_id?: string | null
          user_id: string
        }
        Update: {
          club_id?: string | null
          created_at?: string
          id?: string
          onboarding_completed_at?: string | null
          player_portal_player_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_player_portal_player_id_fkey"
            columns: ["player_portal_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      report_generations: {
        Row: {
          club_id: string | null
          created_at: string
          id: string
          match_id: string
          report_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id?: string | null
          created_at?: string
          id?: string
          match_id: string
          report_type?: string
          user_id: string
        }
        Update: {
          club_id?: string | null
          created_at?: string
          id?: string
          match_id?: string
          report_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_generations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_generations_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      report_sections: {
        Row: {
          confidence: string | null
          content: string
          created_at: string
          id: string
          match_id: string
          section_type: string
          sort_order: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          confidence?: string | null
          content: string
          created_at?: string
          id?: string
          match_id: string
          section_type: string
          sort_order?: number | null
          title: string
        }
        Update: {
          confidence?: string | null
          content?: string
          created_at?: string
          id?: string
          match_id?: string
          section_type?: string
          sort_order?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_sections_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      season_hub_cache: {
        Row: {
          club_id: string
          created_at: string
          data: NonNullable<Json>
          expires_at: string
          fetched_at: string
          id: string
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          data?: NonNullable<Json>
          expires_at?: string
          fetched_at?: string
          id?: string
          source?: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          data?: NonNullable<Json>
          expires_at?: string
          fetched_at?: string
          id?: string
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      super_admins: {
        Row: {
          active: boolean
          created_at: string
          email: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      team_fixtures: {
        Row: {
          away_score: number | null
          away_team_name: string
          club_id: string
          competition: string | null
          created_at: string
          external_match_id: string | null
          home_score: number | null
          home_team_name: string
          id: string
          is_home: boolean
          kickoff_time: string | null
          match_date: string
          status: string
          team_id: string
          updated_at: string
          used_for_match_id: string | null
        }
        ComputedFields: never
        Insert: {
          away_score?: number | null
          away_team_name: string
          club_id: string
          competition?: string | null
          created_at?: string
          external_match_id?: string | null
          home_score?: number | null
          home_team_name: string
          id?: string
          is_home?: boolean
          kickoff_time?: string | null
          match_date: string
          status?: string
          team_id: string
          updated_at?: string
          used_for_match_id?: string | null
        }
        Update: {
          away_score?: number | null
          away_team_name?: string
          club_id?: string
          competition?: string | null
          created_at?: string
          external_match_id?: string | null
          home_score?: number | null
          home_team_name?: string
          id?: string
          is_home?: boolean
          kickoff_time?: string | null
          match_date?: string
          status?: string
          team_id?: string
          updated_at?: string
          used_for_match_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_fixtures_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "club_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_match_stats: {
        Row: {
          anomaly_flags: NonNullable<Json>
          avg_distance_km: number | null
          data_source: string
          formation_heatmap: Json | null
          id: string
          match_id: string
          possession_pct: number | null
          quality_score: number | null
          raw_metrics: NonNullable<Json>
          suspected_cause: string | null
          team: string
          top_speed_kmh: number | null
          total_distance_km: number | null
        }
        ComputedFields: never
        Insert: {
          anomaly_flags?: NonNullable<Json>
          avg_distance_km?: number | null
          data_source?: string
          formation_heatmap?: Json | null
          id?: string
          match_id: string
          possession_pct?: number | null
          quality_score?: number | null
          raw_metrics?: NonNullable<Json>
          suspected_cause?: string | null
          team: string
          top_speed_kmh?: number | null
          total_distance_km?: number | null
        }
        Update: {
          anomaly_flags?: NonNullable<Json>
          avg_distance_km?: number | null
          data_source?: string
          formation_heatmap?: Json | null
          id?: string
          match_id?: string
          possession_pct?: number | null
          quality_score?: number | null
          raw_metrics?: NonNullable<Json>
          suspected_cause?: string | null
          team?: string
          top_speed_kmh?: number | null
          total_distance_km?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "team_match_stats_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      team_players: {
        Row: {
          age: number | null
          assists: number | null
          club_id: string
          created_at: string
          external_player_id: string | null
          goals: number | null
          id: string
          matches_played: number | null
          metadata: NonNullable<Json>
          minutes_played: number | null
          player_name: string
          position: string | null
          red_cards: number | null
          shirt_number: number | null
          team_id: string
          updated_at: string
          yellow_cards: number | null
        }
        ComputedFields: never
        Insert: {
          age?: number | null
          assists?: number | null
          club_id: string
          created_at?: string
          external_player_id?: string | null
          goals?: number | null
          id?: string
          matches_played?: number | null
          metadata?: NonNullable<Json>
          minutes_played?: number | null
          player_name: string
          position?: string | null
          red_cards?: number | null
          shirt_number?: number | null
          team_id: string
          updated_at?: string
          yellow_cards?: number | null
        }
        Update: {
          age?: number | null
          assists?: number | null
          club_id?: string
          created_at?: string
          external_player_id?: string | null
          goals?: number | null
          id?: string
          matches_played?: number | null
          metadata?: NonNullable<Json>
          minutes_played?: number | null
          player_name?: string
          position?: string | null
          red_cards?: number | null
          shirt_number?: number | null
          team_id?: string
          updated_at?: string
          yellow_cards?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "team_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "club_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_standings: {
        Row: {
          club_id: string
          draws: number | null
          fetched_at: string
          goals_against: number | null
          goals_for: number | null
          id: string
          is_own: boolean
          losses: number | null
          played: number | null
          points: number | null
          position: number | null
          team_id: string
          team_name: string
          wins: number | null
        }
        ComputedFields: never
        Insert: {
          club_id: string
          draws?: number | null
          fetched_at?: string
          goals_against?: number | null
          goals_for?: number | null
          id?: string
          is_own?: boolean
          losses?: number | null
          played?: number | null
          points?: number | null
          position?: number | null
          team_id: string
          team_name: string
          wins?: number | null
        }
        Update: {
          club_id?: string
          draws?: number | null
          fetched_at?: string
          goals_against?: number | null
          goals_for?: number | null
          id?: string
          is_own?: boolean
          losses?: number | null
          played?: number | null
          points?: number | null
          position?: number | null
          team_id?: string
          team_name?: string
          wins?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "team_standings_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "club_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tracking_uploads: {
        Row: {
          calibration: Json | null
          camera_index: number
          chunks_received: number | null
          duration_sec: number | null
          file_path: string | null
          frames_count: number | null
          id: string
          last_chunk_at: string | null
          match_id: string
          status: string
          upload_mode: string
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          calibration?: Json | null
          camera_index?: number
          chunks_received?: number | null
          duration_sec?: number | null
          file_path?: string | null
          frames_count?: number | null
          id?: string
          last_chunk_at?: string | null
          match_id: string
          status?: string
          upload_mode?: string
          uploaded_at?: string
        }
        Update: {
          calibration?: Json | null
          camera_index?: number
          chunks_received?: number | null
          duration_sec?: number | null
          file_path?: string | null
          frames_count?: number | null
          id?: string
          last_chunk_at?: string | null
          match_id?: string
          status?: string
          upload_mode?: string
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tracking_uploads_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      training_recommendations: {
        Row: {
          category: string | null
          club_id: string
          created_at: string
          description: string
          id: string
          linked_pattern: string | null
          match_id: string
          priority: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          club_id: string
          created_at?: string
          description: string
          id?: string
          linked_pattern?: string | null
          match_id: string
          priority?: number | null
          title: string
        }
        Update: {
          category?: string | null
          club_id?: string
          created_at?: string
          description?: string
          id?: string
          linked_pattern?: string | null
          match_id?: string
          priority?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_recommendations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_recommendations_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      user_module_overrides: {
        Row: {
          action_key: string | null
          allowed: boolean
          assigned_by: string | null
          created_at: string
          id: string
          module_id: string
          notes: string | null
          tab_key: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_key?: string | null
          allowed?: boolean
          assigned_by?: string | null
          created_at?: string
          id?: string
          module_id: string
          notes?: string | null
          tab_key?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          action_key?: string | null
          allowed?: boolean
          assigned_by?: string | null
          created_at?: string
          id?: string
          module_id?: string
          notes?: string | null
          tab_key?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_module_overrides_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "app_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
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
      can_access_module: {
        Args: {
          _action_key?: string
          _club_id: string
          _module_key: string
          _plan: string
          _tab_key?: string
          _user_id: string
        }
        Returns: boolean
      }
      create_parent_subscription: {
        Args: { _email: string; _name?: string; _player_id: string }
        Returns: Json
      }
      create_user_club: { Args: { _name: string }; Returns: string }
      current_portal_player_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_league_benchmarks: {
        Args: { _club_id: string; _league: string }
        Returns: Json
      }
      get_parent_subscription_by_token: {
        Args: { _token: string }
        Returns: {
          active: boolean
          club_name: string
          has_push: boolean
          id: string
          notify_on: Json
          parent_email: string
          parent_name: string
          player_id: string
          player_name: string
        }[]
      }
      get_system_health: { Args: Record<PropertyKey, never>; Returns: Json }
      get_user_club_id: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      player_has_match_lineup: {
        Args: { _match_id: string; _player_id: string }
        Returns: boolean
      }
      recompute_match_scores: {
        Args: { _match_id: string }
        Returns: undefined
      }
      update_parent_subscription_by_token: {
        Args: {
          _active?: boolean
          _notify_on?: Json
          _parent_name?: string
          _push_auth?: string
          _push_endpoint?: string
          _push_p256dh?: string
          _token: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      match_event_type:
        | "substitution"
        | "red_card"
        | "yellow_red_card"
        | "player_deactivated"
        | "goal"
        | "conceded_goal"
        | "yellow_card"
        | "foul"
        | "assist"
        | "shot"
        | "shot_on_target"
        | "corner"
        | "penalty"
        | "counter_attack"
        | "set_piece"
        | "free_kick"
        | "throw_in"
        | "offside"
        | "save"
        | "blocked_shot"
        | "own_goal"
        | "handball"
        | "injury"
        | "drink_break"
        | "clearance"
        | "bad_pass"
        | "lost_duel"
        | "won_duel"
        | "dribble"
        | "cross"
        | "header"
        | "tackle"
        | "interception"
        | "ball_recovery"
        | "kickoff"
      tracking_consent_status: "unknown" | "granted" | "denied"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: ["admin", "moderator", "user"],
      match_event_type: [
        "substitution",
        "red_card",
        "yellow_red_card",
        "player_deactivated",
        "goal",
        "conceded_goal",
        "yellow_card",
        "foul",
        "assist",
        "shot",
        "shot_on_target",
        "corner",
        "penalty",
        "counter_attack",
        "set_piece",
        "free_kick",
        "throw_in",
        "offside",
        "save",
        "blocked_shot",
        "own_goal",
        "handball",
        "injury",
        "drink_break",
        "clearance",
        "bad_pass",
        "lost_duel",
        "won_duel",
        "dribble",
        "cross",
        "header",
        "tackle",
        "interception",
        "ball_recovery",
        "kickoff",
      ],
      tracking_consent_status: ["unknown", "granted", "denied"],
    },
  },
} as const
