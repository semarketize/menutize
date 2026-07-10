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
      abandoned_carts: {
        Row: {
          created_at: string
          customer_name: string | null
          customer_phone: string
          id: string
          items: Json
          order_type: string | null
          recovered: boolean
          restaurant_id: string
          subtotal: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_name?: string | null
          customer_phone: string
          id?: string
          items?: Json
          order_type?: string | null
          recovered?: boolean
          restaurant_id: string
          subtotal?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_name?: string | null
          customer_phone?: string
          id?: string
          items?: Json
          order_type?: string | null
          recovered?: boolean
          restaurant_id?: string
          subtotal?: number
          updated_at?: string
        }
        Relationships: []
      }
      admin_notifications: {
        Row: {
          created_at: string
          data: Json
          id: string
          message: string
          read: boolean
          read_at: string | null
          restaurant_id: string
          title: string
          type: string
        }
        Insert: {
          created_at?: string
          data?: Json
          id?: string
          message: string
          read?: boolean
          read_at?: string | null
          restaurant_id: string
          title: string
          type: string
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          message?: string
          read?: boolean
          read_at?: string | null
          restaurant_id?: string
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_notifications_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_notifications_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_role: string | null
          actor_user_id: string | null
          created_at: string
          id: string
          ip: string | null
          metadata: Json
          restaurant_id: string | null
          target_id: string | null
          target_type: string | null
          user_agent: string | null
        }
        Insert: {
          action: string
          actor_role?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json
          restaurant_id?: string | null
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_role?: string | null
          actor_user_id?: string | null
          created_at?: string
          id?: string
          ip?: string | null
          metadata?: Json
          restaurant_id?: string | null
          target_id?: string | null
          target_type?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      campaign_automations: {
        Row: {
          coupon_id: string | null
          created_at: string
          id: string
          image_caption: string | null
          image_url: string | null
          is_active: boolean
          last_run_at: string | null
          message_template: string | null
          name: string
          restaurant_id: string
          trigger_config: Json
          trigger_type: string
          updated_at: string
        }
        Insert: {
          coupon_id?: string | null
          created_at?: string
          id?: string
          image_caption?: string | null
          image_url?: string | null
          is_active?: boolean
          last_run_at?: string | null
          message_template?: string | null
          name: string
          restaurant_id: string
          trigger_config?: Json
          trigger_type?: string
          updated_at?: string
        }
        Update: {
          coupon_id?: string | null
          created_at?: string
          id?: string
          image_caption?: string | null
          image_url?: string | null
          is_active?: boolean
          last_run_at?: string | null
          message_template?: string | null
          name?: string
          restaurant_id?: string
          trigger_config?: Json
          trigger_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      card_payment_attempts: {
        Row: {
          amount: number
          created_at: string
          error_message: string | null
          id: string
          installments: number | null
          last_four: string | null
          mp_payment_id: string | null
          order_id: string
          payment_method_id: string | null
          restaurant_id: string
          status: string
          status_detail: string | null
          status_detail_pt: string | null
        }
        Insert: {
          amount?: number
          created_at?: string
          error_message?: string | null
          id?: string
          installments?: number | null
          last_four?: string | null
          mp_payment_id?: string | null
          order_id: string
          payment_method_id?: string | null
          restaurant_id: string
          status: string
          status_detail?: string | null
          status_detail_pt?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          error_message?: string | null
          id?: string
          installments?: number | null
          last_four?: string | null
          mp_payment_id?: string | null
          order_id?: string
          payment_method_id?: string | null
          restaurant_id?: string
          status?: string
          status_detail?: string | null
          status_detail_pt?: string | null
        }
        Relationships: []
      }
      cash_movements: {
        Row: {
          amount: number
          cash_register_id: string
          category: string | null
          created_at: string
          id: string
          operator_id: string | null
          order_id: string | null
          reason: string | null
          source: string
          type: Database["public"]["Enums"]["cash_movement_type"]
        }
        Insert: {
          amount: number
          cash_register_id: string
          category?: string | null
          created_at?: string
          id?: string
          operator_id?: string | null
          order_id?: string | null
          reason?: string | null
          source?: string
          type: Database["public"]["Enums"]["cash_movement_type"]
        }
        Update: {
          amount?: number
          cash_register_id?: string
          category?: string | null
          created_at?: string
          id?: string
          operator_id?: string | null
          order_id?: string | null
          reason?: string | null
          source?: string
          type?: Database["public"]["Enums"]["cash_movement_type"]
        }
        Relationships: [
          {
            foreignKeyName: "cash_movements_cash_register_id_fkey"
            columns: ["cash_register_id"]
            isOneToOne: false
            referencedRelation: "cash_registers"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_registers: {
        Row: {
          closed_at: string | null
          closing_amount: number | null
          created_at: string
          expected_closing_amount: number | null
          id: string
          notes: string | null
          opened_at: string
          opening_amount: number
          operator_id: string
          restaurant_id: string
          status: Database["public"]["Enums"]["cash_register_status"]
          updated_at: string
        }
        Insert: {
          closed_at?: string | null
          closing_amount?: number | null
          created_at?: string
          expected_closing_amount?: number | null
          id?: string
          notes?: string | null
          opened_at?: string
          opening_amount?: number
          operator_id: string
          restaurant_id: string
          status?: Database["public"]["Enums"]["cash_register_status"]
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closing_amount?: number | null
          created_at?: string
          expected_closing_amount?: number | null
          id?: string
          notes?: string | null
          opened_at?: string
          opening_amount?: number
          operator_id?: string
          restaurant_id?: string
          status?: Database["public"]["Enums"]["cash_register_status"]
          updated_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          name: string
          order_index: number | null
          restaurant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name: string
          order_index?: number | null
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name?: string
          order_index?: number | null
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      chargeback_evidences: {
        Row: {
          created_at: string
          description: string | null
          evidence_type: string
          file_name: string
          file_path: string
          file_size: number
          id: string
          mime_type: string
          order_id: string
          restaurant_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          evidence_type?: string
          file_name: string
          file_path: string
          file_size?: number
          id?: string
          mime_type?: string
          order_id: string
          restaurant_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          evidence_type?: string
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          mime_type?: string
          order_id?: string
          restaurant_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chargeback_evidences_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "order_tracking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chargeback_evidences_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chargeback_evidences_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chargeback_evidences_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          code: string
          created_at: string
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          is_active: boolean
          max_uses: number | null
          min_order_value: number | null
          restaurant_id: string
          updated_at: string
          used_count: number
        }
        Insert: {
          code: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_uses?: number | null
          min_order_value?: number | null
          restaurant_id: string
          updated_at?: string
          used_count?: number
        }
        Update: {
          code?: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_uses?: number | null
          min_order_value?: number | null
          restaurant_id?: string
          updated_at?: string
          used_count?: number
        }
        Relationships: []
      }
      customer_campaign_logs: {
        Row: {
          campaign_id: string
          coupon_code: string | null
          customer_name: string | null
          customer_phone: string
          id: string
          sent_at: string
        }
        Insert: {
          campaign_id: string
          coupon_code?: string | null
          customer_name?: string | null
          customer_phone: string
          id?: string
          sent_at?: string
        }
        Update: {
          campaign_id?: string
          coupon_code?: string | null
          customer_name?: string | null
          customer_phone?: string
          id?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_campaign_logs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "customer_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_campaigns: {
        Row: {
          coupon_id: string | null
          created_at: string
          id: string
          message_template: string | null
          name: string
          restaurant_id: string
          scheduled_for: string | null
          sent_count: number
          status: string
          target_segment: Json | null
          type: string
          updated_at: string
        }
        Insert: {
          coupon_id?: string | null
          created_at?: string
          id?: string
          message_template?: string | null
          name: string
          restaurant_id: string
          scheduled_for?: string | null
          sent_count?: number
          status?: string
          target_segment?: Json | null
          type?: string
          updated_at?: string
        }
        Update: {
          coupon_id?: string | null
          created_at?: string
          id?: string
          message_template?: string | null
          name?: string
          restaurant_id?: string
          scheduled_for?: string | null
          sent_count?: number
          status?: string
          target_segment?: Json | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      customer_messages: {
        Row: {
          created_at: string
          customer_name: string | null
          customer_phone: string
          direction: string
          id: string
          media_type: string | null
          media_url: string | null
          message_text: string
          message_type: string
          read_at: string | null
          restaurant_id: string
          source_id: string | null
          status: string
        }
        Insert: {
          created_at?: string
          customer_name?: string | null
          customer_phone: string
          direction?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          message_text: string
          message_type?: string
          read_at?: string | null
          restaurant_id: string
          source_id?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          customer_name?: string | null
          customer_phone?: string
          direction?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          message_text?: string
          message_type?: string
          read_at?: string | null
          restaurant_id?: string
          source_id?: string | null
          status?: string
        }
        Relationships: []
      }
      customer_notes: {
        Row: {
          created_at: string
          customer_phone: string
          id: string
          notes: string | null
          restaurant_id: string
          tags: string[]
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_phone: string
          id?: string
          notes?: string | null
          restaurant_id: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_phone?: string
          id?: string
          notes?: string | null
          restaurant_id?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      customer_tab_transactions: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          id: string
          order_id: string | null
          restaurant_id: string
          tab_id: string
          type: string
        }
        Insert: {
          amount: number
          created_at?: string
          description?: string | null
          id?: string
          order_id?: string | null
          restaurant_id: string
          tab_id: string
          type: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          order_id?: string | null
          restaurant_id?: string
          tab_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_tab_transactions_tab_id_fkey"
            columns: ["tab_id"]
            isOneToOne: false
            referencedRelation: "customer_tabs"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_tabs: {
        Row: {
          balance: number
          created_at: string
          customer_name: string | null
          customer_phone: string
          id: string
          restaurant_id: string
          updated_at: string
        }
        Insert: {
          balance?: number
          created_at?: string
          customer_name?: string | null
          customer_phone: string
          id?: string
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          balance?: number
          created_at?: string
          customer_name?: string | null
          customer_phone?: string
          id?: string
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      delivery_drivers: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          phone: string | null
          restaurant_id: string
          updated_at: string
          vehicle_type: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          restaurant_id: string
          updated_at?: string
          vehicle_type?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          restaurant_id?: string
          updated_at?: string
          vehicle_type?: string | null
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      external_api_keys: {
        Row: {
          created_at: string
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          owner_id: string
          restaurant_id: string
          revoked_at: string | null
          scopes: string[]
        }
        Insert: {
          created_at?: string
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name?: string
          owner_id: string
          restaurant_id: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Update: {
          created_at?: string
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          owner_id?: string
          restaurant_id?: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "external_api_keys_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "external_api_keys_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredients: {
        Row: {
          cost_per_unit: number
          created_at: string
          current_stock: number
          id: string
          is_active: boolean
          min_stock: number
          name: string
          restaurant_id: string
          supplier: string | null
          unit: string
          updated_at: string
        }
        Insert: {
          cost_per_unit?: number
          created_at?: string
          current_stock?: number
          id?: string
          is_active?: boolean
          min_stock?: number
          name: string
          restaurant_id: string
          supplier?: string | null
          unit?: string
          updated_at?: string
        }
        Update: {
          cost_per_unit?: number
          created_at?: string
          current_stock?: number
          id?: string
          is_active?: boolean
          min_stock?: number
          name?: string
          restaurant_id?: string
          supplier?: string | null
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      loyalty_progress: {
        Row: {
          created_at: string
          customer_phone: string
          id: string
          last_reward_at: string | null
          orders_count: number
          restaurant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_phone: string
          id?: string
          last_reward_at?: string | null
          orders_count?: number
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_phone?: string
          id?: string
          last_reward_at?: string | null
          orders_count?: number
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      menu_banner_clicks: {
        Row: {
          banner_id: string
          created_at: string
          id: string
          restaurant_id: string
        }
        Insert: {
          banner_id: string
          created_at?: string
          id?: string
          restaurant_id: string
        }
        Update: {
          banner_id?: string
          created_at?: string
          id?: string
          restaurant_id?: string
        }
        Relationships: []
      }
      menu_banners: {
        Row: {
          created_at: string
          ends_at: string | null
          id: string
          image_url: string
          is_active: boolean
          link_url: string | null
          order_index: number
          product_id: string | null
          restaurant_id: string
          starts_at: string | null
          title: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          ends_at?: string | null
          id?: string
          image_url: string
          is_active?: boolean
          link_url?: string | null
          order_index?: number
          product_id?: string | null
          restaurant_id: string
          starts_at?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          ends_at?: string | null
          id?: string
          image_url?: string
          is_active?: boolean
          link_url?: string | null
          order_index?: number
          product_id?: string | null
          restaurant_id?: string
          starts_at?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      mp_webhooks_log: {
        Row: {
          created_at: string
          error_message: string | null
          event: string
          id: string
          mp_payment_id: string | null
          order_id: string | null
          payload: Json
          processed: boolean
          restaurant_id: string | null
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          event: string
          id?: string
          mp_payment_id?: string | null
          order_id?: string | null
          payload: Json
          processed?: boolean
          restaurant_id?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event?: string
          id?: string
          mp_payment_id?: string | null
          order_id?: string | null
          payload?: Json
          processed?: boolean
          restaurant_id?: string | null
        }
        Relationships: []
      }
      operational_expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          description: string | null
          id: string
          is_recurring: boolean
          reference_month: string
          restaurant_id: string
          updated_at: string
        }
        Insert: {
          amount?: number
          category: string
          created_at?: string
          description?: string | null
          id?: string
          is_recurring?: boolean
          reference_month: string
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_recurring?: boolean
          reference_month?: string
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          asaas_customer_id: string | null
          asaas_payment_id: string | null
          created_at: string
          customer_birthdate: string | null
          customer_cpf: string | null
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          cutlery_quantity: number | null
          cutlery_requested: boolean | null
          delivery_address: string | null
          delivery_cep: string | null
          delivery_city: string | null
          delivery_complement: string | null
          delivery_fee: number | null
          delivery_neighborhood: string | null
          delivery_number: string | null
          delivery_state: string | null
          delivery_street: string | null
          display_number: number | null
          driver_id: string | null
          id: string
          items: Json
          mp_payment_id: string | null
          mp_preference_id: string | null
          notes: string | null
          order_number: number
          order_type: Database["public"]["Enums"]["order_type"]
          paid_at: string | null
          payment_authorized_at: string | null
          payment_cancelled_at: string | null
          payment_captured_at: string | null
          payment_chargeback_at: string | null
          payment_details: Json | null
          payment_expires_at: string | null
          payment_external_charge_id: string | null
          payment_external_checkout_id: string | null
          payment_external_pix_id: string | null
          payment_failed_at: string | null
          payment_gateway_provider:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          payment_qr_code: string | null
          payment_qr_code_image: string | null
          payment_refunded_at: string | null
          payment_split_snapshot: Json
          payment_status: Database["public"]["Enums"]["payment_status"] | null
          restaurant_id: string
          scheduled_date: string | null
          scheduled_time: string | null
          status: Database["public"]["Enums"]["order_status"]
          subtotal: number
          table_number: string | null
          total_amount: number
          updated_at: string
        }
        Insert: {
          asaas_customer_id?: string | null
          asaas_payment_id?: string | null
          created_at?: string
          customer_birthdate?: string | null
          customer_cpf?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          cutlery_quantity?: number | null
          cutlery_requested?: boolean | null
          delivery_address?: string | null
          delivery_cep?: string | null
          delivery_city?: string | null
          delivery_complement?: string | null
          delivery_fee?: number | null
          delivery_neighborhood?: string | null
          delivery_number?: string | null
          delivery_state?: string | null
          delivery_street?: string | null
          display_number?: number | null
          driver_id?: string | null
          id?: string
          items?: Json
          mp_payment_id?: string | null
          mp_preference_id?: string | null
          notes?: string | null
          order_number?: number
          order_type: Database["public"]["Enums"]["order_type"]
          paid_at?: string | null
          payment_authorized_at?: string | null
          payment_cancelled_at?: string | null
          payment_captured_at?: string | null
          payment_chargeback_at?: string | null
          payment_details?: Json | null
          payment_expires_at?: string | null
          payment_external_charge_id?: string | null
          payment_external_checkout_id?: string | null
          payment_external_pix_id?: string | null
          payment_failed_at?: string | null
          payment_gateway_provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_qr_code?: string | null
          payment_qr_code_image?: string | null
          payment_refunded_at?: string | null
          payment_split_snapshot?: Json
          payment_status?: Database["public"]["Enums"]["payment_status"] | null
          restaurant_id: string
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal?: number
          table_number?: string | null
          total_amount?: number
          updated_at?: string
        }
        Update: {
          asaas_customer_id?: string | null
          asaas_payment_id?: string | null
          created_at?: string
          customer_birthdate?: string | null
          customer_cpf?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          cutlery_quantity?: number | null
          cutlery_requested?: boolean | null
          delivery_address?: string | null
          delivery_cep?: string | null
          delivery_city?: string | null
          delivery_complement?: string | null
          delivery_fee?: number | null
          delivery_neighborhood?: string | null
          delivery_number?: string | null
          delivery_state?: string | null
          delivery_street?: string | null
          display_number?: number | null
          driver_id?: string | null
          id?: string
          items?: Json
          mp_payment_id?: string | null
          mp_preference_id?: string | null
          notes?: string | null
          order_number?: number
          order_type?: Database["public"]["Enums"]["order_type"]
          paid_at?: string | null
          payment_authorized_at?: string | null
          payment_cancelled_at?: string | null
          payment_captured_at?: string | null
          payment_chargeback_at?: string | null
          payment_details?: Json | null
          payment_expires_at?: string | null
          payment_external_charge_id?: string | null
          payment_external_checkout_id?: string | null
          payment_external_pix_id?: string | null
          payment_failed_at?: string | null
          payment_gateway_provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_qr_code?: string | null
          payment_qr_code_image?: string | null
          payment_refunded_at?: string | null
          payment_split_snapshot?: Json
          payment_status?: Database["public"]["Enums"]["payment_status"] | null
          restaurant_id?: string
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal?: number
          table_number?: string | null
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "delivery_drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      pagarme_auto_withdraw_runs: {
        Row: {
          amount_requested: number | null
          available_balance: number | null
          created_at: string
          error_message: string | null
          external_withdrawal_id: string | null
          id: string
          metadata: Json
          min_balance: number | null
          reason: string | null
          restaurant_id: string
          status: string
          trigger_source: string
          triggered_at: string
          withdrawal_id: string | null
        }
        Insert: {
          amount_requested?: number | null
          available_balance?: number | null
          created_at?: string
          error_message?: string | null
          external_withdrawal_id?: string | null
          id?: string
          metadata?: Json
          min_balance?: number | null
          reason?: string | null
          restaurant_id: string
          status: string
          trigger_source?: string
          triggered_at?: string
          withdrawal_id?: string | null
        }
        Update: {
          amount_requested?: number | null
          available_balance?: number | null
          created_at?: string
          error_message?: string | null
          external_withdrawal_id?: string | null
          id?: string
          metadata?: Json
          min_balance?: number | null
          reason?: string | null
          restaurant_id?: string
          status?: string
          trigger_source?: string
          triggered_at?: string
          withdrawal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagarme_auto_withdraw_runs_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagarme_auto_withdraw_runs_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagarme_auto_withdraw_runs_withdrawal_id_fkey"
            columns: ["withdrawal_id"]
            isOneToOne: false
            referencedRelation: "pagarme_withdrawals"
            referencedColumns: ["id"]
          },
        ]
      }
      pagarme_auto_withdraw_settings: {
        Row: {
          enabled: boolean
          frequency: string
          last_run_at: string | null
          last_run_reason: string | null
          last_run_status: string | null
          min_balance: number
          restaurant_id: string
          updated_at: string
          updated_by: string | null
          weekday: number
        }
        Insert: {
          enabled?: boolean
          frequency?: string
          last_run_at?: string | null
          last_run_reason?: string | null
          last_run_status?: string | null
          min_balance?: number
          restaurant_id: string
          updated_at?: string
          updated_by?: string | null
          weekday?: number
        }
        Update: {
          enabled?: boolean
          frequency?: string
          last_run_at?: string | null
          last_run_reason?: string | null
          last_run_status?: string | null
          min_balance?: number
          restaurant_id?: string
          updated_at?: string
          updated_by?: string | null
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "pagarme_auto_withdraw_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagarme_auto_withdraw_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      pagarme_reconciliation_runs: {
        Row: {
          cash_movements_created: number
          created_at: string
          divergences_found: number
          duration_ms: number | null
          error_message: string | null
          errors_count: number
          finished_at: string | null
          id: string
          orders_scanned: number
          orders_updated: number
          per_restaurant: Json
          restaurants_scanned: number
          status: string
          trigger_source: string
          triggered_at: string
        }
        Insert: {
          cash_movements_created?: number
          created_at?: string
          divergences_found?: number
          duration_ms?: number | null
          error_message?: string | null
          errors_count?: number
          finished_at?: string | null
          id?: string
          orders_scanned?: number
          orders_updated?: number
          per_restaurant?: Json
          restaurants_scanned?: number
          status?: string
          trigger_source?: string
          triggered_at?: string
        }
        Update: {
          cash_movements_created?: number
          created_at?: string
          divergences_found?: number
          duration_ms?: number | null
          error_message?: string | null
          errors_count?: number
          finished_at?: string | null
          id?: string
          orders_scanned?: number
          orders_updated?: number
          per_restaurant?: Json
          restaurants_scanned?: number
          status?: string
          trigger_source?: string
          triggered_at?: string
        }
        Relationships: []
      }
      pagarme_withdrawals: {
        Row: {
          amount: number
          bank_account_snapshot: Json | null
          created_at: string
          external_withdrawal_id: string | null
          failure_reason: string | null
          fee: number
          id: string
          metadata: Json
          processed_at: string | null
          requested_at: string
          requested_by: string | null
          restaurant_id: string
          status: string
          updated_at: string
        }
        Insert: {
          amount: number
          bank_account_snapshot?: Json | null
          created_at?: string
          external_withdrawal_id?: string | null
          failure_reason?: string | null
          fee?: number
          id?: string
          metadata?: Json
          processed_at?: string | null
          requested_at?: string
          requested_by?: string | null
          restaurant_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          bank_account_snapshot?: Json | null
          created_at?: string
          external_withdrawal_id?: string | null
          failure_reason?: string | null
          fee?: number
          id?: string
          metadata?: Json
          processed_at?: string | null
          requested_at?: string
          requested_by?: string | null
          restaurant_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pagarme_withdrawals_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagarme_withdrawals_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_activation_requests: {
        Row: {
          created_at: string
          documents: Json
          id: string
          linked_recipient_id: string | null
          notes_admin: string | null
          payload: Json
          rejection_reason: string | null
          requested_by: string
          restaurant_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["payment_activation_request_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          documents?: Json
          id?: string
          linked_recipient_id?: string | null
          notes_admin?: string | null
          payload?: Json
          rejection_reason?: string | null
          requested_by: string
          restaurant_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["payment_activation_request_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          documents?: Json
          id?: string
          linked_recipient_id?: string | null
          notes_admin?: string | null
          payload?: Json
          rejection_reason?: string | null
          requested_by?: string
          restaurant_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["payment_activation_request_status"]
          updated_at?: string
        }
        Relationships: []
      }
      payment_transactions: {
        Row: {
          amount_gross: number
          amount_net: number
          authorized_at: string | null
          cancelled_at: string | null
          captured_at: string | null
          chargeback_at: string | null
          created_at: string
          external_charge_id: string | null
          external_checkout_id: string | null
          external_customer_id: string | null
          external_payment_id: string | null
          external_pix_id: string | null
          failed_at: string | null
          gateway_fee_amount: number
          id: string
          order_id: string
          paid_at: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          platform_fee_amount: number
          provider: Database["public"]["Enums"]["payment_gateway_provider"]
          provider_fee_breakdown: Json
          refunded_at: string | null
          restaurant_id: string
          split_snapshot: Json
          transaction_metadata: Json
          transaction_status: Database["public"]["Enums"]["payment_transaction_status"]
          updated_at: string
        }
        Insert: {
          amount_gross?: number
          amount_net?: number
          authorized_at?: string | null
          cancelled_at?: string | null
          captured_at?: string | null
          chargeback_at?: string | null
          created_at?: string
          external_charge_id?: string | null
          external_checkout_id?: string | null
          external_customer_id?: string | null
          external_payment_id?: string | null
          external_pix_id?: string | null
          failed_at?: string | null
          gateway_fee_amount?: number
          id?: string
          order_id: string
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          platform_fee_amount?: number
          provider: Database["public"]["Enums"]["payment_gateway_provider"]
          provider_fee_breakdown?: Json
          refunded_at?: string | null
          restaurant_id: string
          split_snapshot?: Json
          transaction_metadata?: Json
          transaction_status?: Database["public"]["Enums"]["payment_transaction_status"]
          updated_at?: string
        }
        Update: {
          amount_gross?: number
          amount_net?: number
          authorized_at?: string | null
          cancelled_at?: string | null
          captured_at?: string | null
          chargeback_at?: string | null
          created_at?: string
          external_charge_id?: string | null
          external_checkout_id?: string | null
          external_customer_id?: string | null
          external_payment_id?: string | null
          external_pix_id?: string | null
          failed_at?: string | null
          gateway_fee_amount?: number
          id?: string
          order_id?: string
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          platform_fee_amount?: number
          provider?: Database["public"]["Enums"]["payment_gateway_provider"]
          provider_fee_breakdown?: Json
          refunded_at?: string | null
          restaurant_id?: string
          split_snapshot?: Json
          transaction_metadata?: Json
          transaction_status?: Database["public"]["Enums"]["payment_transaction_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "order_tracking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_webhooks_log: {
        Row: {
          asaas_payment_id: string | null
          created_at: string
          delivery_attempts: number
          error_message: string | null
          event: string
          event_metadata: Json
          external_event_id: string | null
          external_payment_id: string | null
          id: string
          order_id: string | null
          payload: Json
          processed: boolean
          processed_at: string | null
          provider:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          restaurant_id: string | null
          signature_valid: boolean | null
        }
        Insert: {
          asaas_payment_id?: string | null
          created_at?: string
          delivery_attempts?: number
          error_message?: string | null
          event: string
          event_metadata?: Json
          external_event_id?: string | null
          external_payment_id?: string | null
          id?: string
          order_id?: string | null
          payload: Json
          processed?: boolean
          processed_at?: string | null
          provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          restaurant_id?: string | null
          signature_valid?: boolean | null
        }
        Update: {
          asaas_payment_id?: string | null
          created_at?: string
          delivery_attempts?: number
          error_message?: string | null
          event?: string
          event_metadata?: Json
          external_event_id?: string | null
          external_payment_id?: string | null
          id?: string
          order_id?: string | null
          payload?: Json
          processed?: boolean
          processed_at?: string | null
          provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          restaurant_id?: string | null
          signature_valid?: boolean | null
        }
        Relationships: []
      }
      platform_feedback: {
        Row: {
          created_at: string
          created_by: string
          id: string
          message: string | null
          nps_category: string | null
          nps_score: number | null
          restaurant_id: string
          status: string
          super_admin_notes: string | null
          type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          message?: string | null
          nps_category?: string | null
          nps_score?: number | null
          restaurant_id: string
          status?: string
          super_admin_notes?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          message?: string | null
          nps_category?: string | null
          nps_score?: number | null
          restaurant_id?: string
          status?: string
          super_admin_notes?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      product_recipes: {
        Row: {
          created_at: string
          id: string
          ingredient_id: string
          product_id: string
          quantity: number
          unit: string
        }
        Insert: {
          created_at?: string
          id?: string
          ingredient_id: string
          product_id: string
          quantity?: number
          unit?: string
        }
        Update: {
          created_at?: string
          id?: string
          ingredient_id?: string
          product_id?: string
          quantity?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_recipes_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category_id: string | null
          combo_groups: Json | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          is_combo: boolean | null
          is_featured: boolean | null
          is_on_sale: boolean | null
          is_paused: boolean | null
          name: string
          option_groups: Json | null
          price: number
          restaurant_id: string
          sale_always_active: boolean | null
          sale_days_of_week: number[] | null
          sale_price: number | null
          stock_enabled: boolean | null
          stock_quantity: number | null
          updated_at: string
        }
        Insert: {
          category_id?: string | null
          combo_groups?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_combo?: boolean | null
          is_featured?: boolean | null
          is_on_sale?: boolean | null
          is_paused?: boolean | null
          name: string
          option_groups?: Json | null
          price?: number
          restaurant_id: string
          sale_always_active?: boolean | null
          sale_days_of_week?: number[] | null
          sale_price?: number | null
          stock_enabled?: boolean | null
          stock_quantity?: number | null
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          combo_groups?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_combo?: boolean | null
          is_featured?: boolean | null
          is_on_sale?: boolean | null
          is_paused?: boolean | null
          name?: string
          option_groups?: Json | null
          price?: number
          restaurant_id?: string
          sale_always_active?: boolean | null
          sale_days_of_week?: number[] | null
          sale_price?: number | null
          stock_enabled?: boolean | null
          stock_quantity?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      restaurant_domains: {
        Row: {
          cloudflare_hostname_id: string | null
          created_at: string
          created_by: string | null
          hostname: string
          id: string
          is_primary: boolean
          last_error: string | null
          last_verified_at: string | null
          restaurant_id: string
          ssl_issued_at: string | null
          ssl_status: string | null
          status: Database["public"]["Enums"]["custom_domain_status"]
          updated_at: string
          verification_record_name: string | null
          verification_token: string | null
        }
        Insert: {
          cloudflare_hostname_id?: string | null
          created_at?: string
          created_by?: string | null
          hostname: string
          id?: string
          is_primary?: boolean
          last_error?: string | null
          last_verified_at?: string | null
          restaurant_id: string
          ssl_issued_at?: string | null
          ssl_status?: string | null
          status?: Database["public"]["Enums"]["custom_domain_status"]
          updated_at?: string
          verification_record_name?: string | null
          verification_token?: string | null
        }
        Update: {
          cloudflare_hostname_id?: string | null
          created_at?: string
          created_by?: string | null
          hostname?: string
          id?: string
          is_primary?: boolean
          last_error?: string | null
          last_verified_at?: string | null
          restaurant_id?: string
          ssl_issued_at?: string | null
          ssl_status?: string | null
          status?: Database["public"]["Enums"]["custom_domain_status"]
          updated_at?: string
          verification_record_name?: string | null
          verification_token?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_domains_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_domains_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_operators: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          pin_hash: string
          restaurant_id: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          pin_hash: string
          restaurant_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          pin_hash?: string
          restaurant_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      restaurant_payment_documents: {
        Row: {
          created_at: string
          document_type: string
          file_path: string
          id: string
          metadata: Json
          provider:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          provider_document_id: string | null
          rejection_reason: string | null
          restaurant_id: string
          reviewed_at: string | null
          status: Database["public"]["Enums"]["payment_document_status"]
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          document_type: string
          file_path: string
          id?: string
          metadata?: Json
          provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          provider_document_id?: string | null
          rejection_reason?: string | null
          restaurant_id: string
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["payment_document_status"]
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          document_type?: string
          file_path?: string
          id?: string
          metadata?: Json
          provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          provider_document_id?: string | null
          rejection_reason?: string | null
          restaurant_id?: string
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["payment_document_status"]
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_payment_documents_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_payment_documents_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_payment_recipients: {
        Row: {
          account_holder_name: string | null
          anticipation_enabled: boolean
          bank_account_masked: string | null
          bank_name: string | null
          created_at: string
          document_number_masked: string | null
          external_account_id: string | null
          external_recipient_id: string | null
          external_split_rule_id: string | null
          id: string
          last_synced_at: string | null
          legal_name: string | null
          provider: Database["public"]["Enums"]["payment_gateway_provider"]
          recipient_metadata: Json
          recipient_status: Database["public"]["Enums"]["payment_recipient_status"]
          restaurant_id: string
          transfer_schedule: string | null
          updated_at: string
        }
        Insert: {
          account_holder_name?: string | null
          anticipation_enabled?: boolean
          bank_account_masked?: string | null
          bank_name?: string | null
          created_at?: string
          document_number_masked?: string | null
          external_account_id?: string | null
          external_recipient_id?: string | null
          external_split_rule_id?: string | null
          id?: string
          last_synced_at?: string | null
          legal_name?: string | null
          provider: Database["public"]["Enums"]["payment_gateway_provider"]
          recipient_metadata?: Json
          recipient_status?: Database["public"]["Enums"]["payment_recipient_status"]
          restaurant_id: string
          transfer_schedule?: string | null
          updated_at?: string
        }
        Update: {
          account_holder_name?: string | null
          anticipation_enabled?: boolean
          bank_account_masked?: string | null
          bank_name?: string | null
          created_at?: string
          document_number_masked?: string | null
          external_account_id?: string | null
          external_recipient_id?: string | null
          external_split_rule_id?: string | null
          id?: string
          last_synced_at?: string | null
          legal_name?: string | null
          provider?: Database["public"]["Enums"]["payment_gateway_provider"]
          recipient_metadata?: Json
          recipient_status?: Database["public"]["Enums"]["payment_recipient_status"]
          restaurant_id?: string
          transfer_schedule?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_payment_recipients_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_payment_recipients_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_payment_settings: {
        Row: {
          approved_at: string | null
          card_enabled: boolean
          card_installments_enabled: boolean
          card_installments_max: number
          created_at: string
          fallback_to_offline: boolean
          id: string
          last_submitted_at: string | null
          last_synced_at: string | null
          onboarding_payload: Json
          onboarding_status: Database["public"]["Enums"]["payment_onboarding_status"]
          onboarding_step: number
          payment_online_enabled: boolean
          pix_enabled: boolean
          platform_fee_fixed_amount: number
          platform_fee_mode: Database["public"]["Enums"]["payment_fee_mode"]
          platform_fee_percentage: number
          provider:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          rejected_at: string | null
          restaurant_id: string
          settings_metadata: Json
          status_reason: string | null
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          card_enabled?: boolean
          card_installments_enabled?: boolean
          card_installments_max?: number
          created_at?: string
          fallback_to_offline?: boolean
          id?: string
          last_submitted_at?: string | null
          last_synced_at?: string | null
          onboarding_payload?: Json
          onboarding_status?: Database["public"]["Enums"]["payment_onboarding_status"]
          onboarding_step?: number
          payment_online_enabled?: boolean
          pix_enabled?: boolean
          platform_fee_fixed_amount?: number
          platform_fee_mode?: Database["public"]["Enums"]["payment_fee_mode"]
          platform_fee_percentage?: number
          provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          rejected_at?: string | null
          restaurant_id: string
          settings_metadata?: Json
          status_reason?: string | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          card_enabled?: boolean
          card_installments_enabled?: boolean
          card_installments_max?: number
          created_at?: string
          fallback_to_offline?: boolean
          id?: string
          last_submitted_at?: string | null
          last_synced_at?: string | null
          onboarding_payload?: Json
          onboarding_status?: Database["public"]["Enums"]["payment_onboarding_status"]
          onboarding_step?: number
          payment_online_enabled?: boolean
          pix_enabled?: boolean
          platform_fee_fixed_amount?: number
          platform_fee_mode?: Database["public"]["Enums"]["payment_fee_mode"]
          platform_fee_percentage?: number
          provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          rejected_at?: string | null
          restaurant_id?: string
          settings_metadata?: Json
          status_reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_payment_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_payment_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants: {
        Row: {
          address: string | null
          banner_url: string | null
          cnpj: string | null
          created_at: string
          custom_payment_method: string | null
          cutlery_ask_quantity: boolean
          cutlery_enabled: boolean
          delivery_mode: Database["public"]["Enums"]["delivery_mode"] | null
          delivery_time_max: number | null
          delivery_time_min: number | null
          delivery_zones: Json | null
          description: string | null
          facebook_pixel_id: string | null
          gtm_id: string | null
          id: string
          is_active: boolean | null
          kitchen_access_code: string | null
          kitchen_access_enabled: boolean
          logo_url: string | null
          loyalty_discount_type: string | null
          loyalty_discount_value: number | null
          loyalty_enabled: boolean | null
          loyalty_orders_required: number | null
          manually_closed: boolean | null
          manually_opened: boolean | null
          minimum_order_value: number | null
          name: string
          owner_id: string
          payment_methods:
            | Database["public"]["Enums"]["payment_method"][]
            | null
          phone: string
          pickup_time_max: number | null
          pickup_time_min: number | null
          public_base_url: string | null
          sale_badge_use_secondary_color: boolean
          scheduling_config: Json | null
          slug: string
          theme_bg_color: string | null
          theme_primary_color: string | null
          theme_secondary_color: string | null
          total_tables: number | null
          updated_at: string
          waiter_access_code: string | null
          waiter_access_enabled: boolean | null
          whatsapp_daily_limit: number
          whatsapp_daily_limit_max: number
          whatsapp_min_interval_seconds: number
          whatsapp_queue_paused: boolean
          whatsapp_send_window_end: number
          whatsapp_send_window_start: number
          working_hours: Json | null
        }
        Insert: {
          address?: string | null
          banner_url?: string | null
          cnpj?: string | null
          created_at?: string
          custom_payment_method?: string | null
          cutlery_ask_quantity?: boolean
          cutlery_enabled?: boolean
          delivery_mode?: Database["public"]["Enums"]["delivery_mode"] | null
          delivery_time_max?: number | null
          delivery_time_min?: number | null
          delivery_zones?: Json | null
          description?: string | null
          facebook_pixel_id?: string | null
          gtm_id?: string | null
          id?: string
          is_active?: boolean | null
          kitchen_access_code?: string | null
          kitchen_access_enabled?: boolean
          logo_url?: string | null
          loyalty_discount_type?: string | null
          loyalty_discount_value?: number | null
          loyalty_enabled?: boolean | null
          loyalty_orders_required?: number | null
          manually_closed?: boolean | null
          manually_opened?: boolean | null
          minimum_order_value?: number | null
          name: string
          owner_id: string
          payment_methods?:
            | Database["public"]["Enums"]["payment_method"][]
            | null
          phone: string
          pickup_time_max?: number | null
          pickup_time_min?: number | null
          public_base_url?: string | null
          sale_badge_use_secondary_color?: boolean
          scheduling_config?: Json | null
          slug: string
          theme_bg_color?: string | null
          theme_primary_color?: string | null
          theme_secondary_color?: string | null
          total_tables?: number | null
          updated_at?: string
          waiter_access_code?: string | null
          waiter_access_enabled?: boolean | null
          whatsapp_daily_limit?: number
          whatsapp_daily_limit_max?: number
          whatsapp_min_interval_seconds?: number
          whatsapp_queue_paused?: boolean
          whatsapp_send_window_end?: number
          whatsapp_send_window_start?: number
          working_hours?: Json | null
        }
        Update: {
          address?: string | null
          banner_url?: string | null
          cnpj?: string | null
          created_at?: string
          custom_payment_method?: string | null
          cutlery_ask_quantity?: boolean
          cutlery_enabled?: boolean
          delivery_mode?: Database["public"]["Enums"]["delivery_mode"] | null
          delivery_time_max?: number | null
          delivery_time_min?: number | null
          delivery_zones?: Json | null
          description?: string | null
          facebook_pixel_id?: string | null
          gtm_id?: string | null
          id?: string
          is_active?: boolean | null
          kitchen_access_code?: string | null
          kitchen_access_enabled?: boolean
          logo_url?: string | null
          loyalty_discount_type?: string | null
          loyalty_discount_value?: number | null
          loyalty_enabled?: boolean | null
          loyalty_orders_required?: number | null
          manually_closed?: boolean | null
          manually_opened?: boolean | null
          minimum_order_value?: number | null
          name?: string
          owner_id?: string
          payment_methods?:
            | Database["public"]["Enums"]["payment_method"][]
            | null
          phone?: string
          pickup_time_max?: number | null
          pickup_time_min?: number | null
          public_base_url?: string | null
          sale_badge_use_secondary_color?: boolean
          scheduling_config?: Json | null
          slug?: string
          theme_bg_color?: string | null
          theme_primary_color?: string | null
          theme_secondary_color?: string | null
          total_tables?: number | null
          updated_at?: string
          waiter_access_code?: string | null
          waiter_access_enabled?: boolean | null
          whatsapp_daily_limit?: number
          whatsapp_daily_limit_max?: number
          whatsapp_min_interval_seconds?: number
          whatsapp_queue_paused?: boolean
          whatsapp_send_window_end?: number
          whatsapp_send_window_start?: number
          working_hours?: Json | null
        }
        Relationships: []
      }
      reviews: {
        Row: {
          comment: string | null
          created_at: string
          customer_name: string | null
          customer_phone: string | null
          id: string
          order_id: string
          rating: number
          restaurant_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          order_id: string
          rating: number
          restaurant_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          order_id?: string
          rating?: number
          restaurant_id?: string
        }
        Relationships: []
      }
      stock_purchases: {
        Row: {
          created_at: string
          id: string
          ingredient_id: string
          invoice_number: string | null
          purchase_date: string
          quantity: number
          restaurant_id: string
          supplier: string | null
          total_cost: number
          unit_cost: number
        }
        Insert: {
          created_at?: string
          id?: string
          ingredient_id: string
          invoice_number?: string | null
          purchase_date?: string
          quantity?: number
          restaurant_id: string
          supplier?: string | null
          total_cost?: number
          unit_cost?: number
        }
        Update: {
          created_at?: string
          id?: string
          ingredient_id?: string
          invoice_number?: string | null
          purchase_date?: string
          quantity?: number
          restaurant_id?: string
          supplier?: string | null
          total_cost?: number
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_purchases_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
        ]
      }
      support_agent_presence: {
        Row: {
          active_chats_count: number
          agent_id: string
          avatar_url: string | null
          display_name: string | null
          last_heartbeat_at: string
          max_concurrent_chats: number
          status: string
          updated_at: string
        }
        Insert: {
          active_chats_count?: number
          agent_id: string
          avatar_url?: string | null
          display_name?: string | null
          last_heartbeat_at?: string
          max_concurrent_chats?: number
          status?: string
          updated_at?: string
        }
        Update: {
          active_chats_count?: number
          agent_id?: string
          avatar_url?: string | null
          display_name?: string | null
          last_heartbeat_at?: string
          max_concurrent_chats?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      support_chat_messages: {
        Row: {
          attachment_name: string | null
          attachment_size: number | null
          attachment_type: string | null
          attachment_url: string | null
          author_id: string | null
          author_role: string
          created_at: string
          id: string
          message: string
          read_at: string | null
          session_id: string
        }
        Insert: {
          attachment_name?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          attachment_url?: string | null
          author_id?: string | null
          author_role: string
          created_at?: string
          id?: string
          message: string
          read_at?: string | null
          session_id: string
        }
        Update: {
          attachment_name?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          attachment_url?: string | null
          author_id?: string | null
          author_role?: string
          created_at?: string
          id?: string
          message?: string
          read_at?: string | null
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "support_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      support_chat_sessions: {
        Row: {
          assigned_agent_id: string | null
          assigned_at: string | null
          created_at: string
          created_by: string
          ended_at: string | null
          id: string
          last_message_at: string
          rating: number | null
          rating_comment: string | null
          restaurant_id: string
          started_at: string
          status: string
          subject: string | null
          ticket_id: string | null
          updated_at: string
          wait_seconds: number | null
        }
        Insert: {
          assigned_agent_id?: string | null
          assigned_at?: string | null
          created_at?: string
          created_by: string
          ended_at?: string | null
          id?: string
          last_message_at?: string
          rating?: number | null
          rating_comment?: string | null
          restaurant_id: string
          started_at?: string
          status?: string
          subject?: string | null
          ticket_id?: string | null
          updated_at?: string
          wait_seconds?: number | null
        }
        Update: {
          assigned_agent_id?: string | null
          assigned_at?: string | null
          created_at?: string
          created_by?: string
          ended_at?: string | null
          id?: string
          last_message_at?: string
          rating?: number | null
          rating_comment?: string | null
          restaurant_id?: string
          started_at?: string
          status?: string
          subject?: string | null
          ticket_id?: string | null
          updated_at?: string
          wait_seconds?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "support_chat_sessions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_chat_sessions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_chat_sessions_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_chat_typing: {
        Row: {
          session_id: string
          updated_at: string
          user_id: string
          user_role: string
        }
        Insert: {
          session_id: string
          updated_at?: string
          user_id: string
          user_role: string
        }
        Update: {
          session_id?: string
          updated_at?: string
          user_id?: string
          user_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_chat_typing_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "support_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      support_ticket_messages: {
        Row: {
          author_id: string
          author_role: string
          created_at: string
          id: string
          message: string
          ticket_id: string
        }
        Insert: {
          author_id: string
          author_role: string
          created_at?: string
          id?: string
          message: string
          ticket_id: string
        }
        Update: {
          author_id?: string
          author_role?: string
          created_at?: string
          id?: string
          message?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          category: string
          created_at: string
          created_by: string
          id: string
          message: string
          priority: string
          restaurant_id: string
          status: string
          subject: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          category?: string
          created_at?: string
          created_by: string
          id?: string
          message: string
          priority?: string
          restaurant_id: string
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          category?: string
          created_at?: string
          created_by?: string
          id?: string
          message?: string
          priority?: string
          restaurant_id?: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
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
      whatsapp_integrations: {
        Row: {
          access_token: string
          area_code: string | null
          business_name: string | null
          connected_at: string
          connected_phone: string | null
          connection_status: string
          country_code: string | null
          created_at: string
          display_phone_number: string | null
          id: string
          last_error: string | null
          last_status_at: string | null
          last_synced_at: string | null
          local_number: string | null
          metadata: Json
          phone_number_id: string
          provider: string
          provider_client_token: string | null
          provider_instance_id: string | null
          provider_token: string | null
          qr_code_base64: string | null
          qr_code_url: string | null
          qr_expires_at: string | null
          restaurant_id: string
          status: string
          updated_at: string
          waba_id: string
          webhook_url: string | null
        }
        Insert: {
          access_token: string
          area_code?: string | null
          business_name?: string | null
          connected_at?: string
          connected_phone?: string | null
          connection_status?: string
          country_code?: string | null
          created_at?: string
          display_phone_number?: string | null
          id?: string
          last_error?: string | null
          last_status_at?: string | null
          last_synced_at?: string | null
          local_number?: string | null
          metadata?: Json
          phone_number_id: string
          provider?: string
          provider_client_token?: string | null
          provider_instance_id?: string | null
          provider_token?: string | null
          qr_code_base64?: string | null
          qr_code_url?: string | null
          qr_expires_at?: string | null
          restaurant_id: string
          status?: string
          updated_at?: string
          waba_id: string
          webhook_url?: string | null
        }
        Update: {
          access_token?: string
          area_code?: string | null
          business_name?: string | null
          connected_at?: string
          connected_phone?: string | null
          connection_status?: string
          country_code?: string | null
          created_at?: string
          display_phone_number?: string | null
          id?: string
          last_error?: string | null
          last_status_at?: string | null
          last_synced_at?: string | null
          local_number?: string | null
          metadata?: Json
          phone_number_id?: string
          provider?: string
          provider_client_token?: string | null
          provider_instance_id?: string | null
          provider_token?: string | null
          qr_code_base64?: string | null
          qr_code_url?: string | null
          qr_expires_at?: string | null
          restaurant_id?: string
          status?: string
          updated_at?: string
          waba_id?: string
          webhook_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_integrations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_integrations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_message_templates: {
        Row: {
          body: string
          category: string
          created_at: string
          description: string | null
          icon: string
          id: string
          is_active: boolean
          is_favorite: boolean
          restaurant_id: string | null
          subcategory: string | null
          suggested_variables: string[]
          title: string
          updated_at: string
        }
        Insert: {
          body: string
          category: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          is_active?: boolean
          is_favorite?: boolean
          restaurant_id?: string | null
          subcategory?: string | null
          suggested_variables?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          category?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          is_active?: boolean
          is_favorite?: boolean
          restaurant_id?: string | null
          subcategory?: string | null
          suggested_variables?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_messages_log: {
        Row: {
          caption: string | null
          created_at: string
          delivered_at: string | null
          direction: string
          error_code: string | null
          error_message: string | null
          failed_at: string | null
          id: string
          media_url: string | null
          message_type: string
          meta_message_id: string | null
          order_id: string | null
          payload: Json | null
          provider_message_id: string | null
          provider_status: string | null
          raw_response: Json | null
          read_at: string | null
          restaurant_id: string
          sent_at: string | null
          status: string
          template_name: string | null
          to_phone: string
        }
        Insert: {
          caption?: string | null
          created_at?: string
          delivered_at?: string | null
          direction?: string
          error_code?: string | null
          error_message?: string | null
          failed_at?: string | null
          id?: string
          media_url?: string | null
          message_type?: string
          meta_message_id?: string | null
          order_id?: string | null
          payload?: Json | null
          provider_message_id?: string | null
          provider_status?: string | null
          raw_response?: Json | null
          read_at?: string | null
          restaurant_id: string
          sent_at?: string | null
          status?: string
          template_name?: string | null
          to_phone: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          delivered_at?: string | null
          direction?: string
          error_code?: string | null
          error_message?: string | null
          failed_at?: string | null
          id?: string
          media_url?: string | null
          message_type?: string
          meta_message_id?: string | null
          order_id?: string | null
          payload?: Json | null
          provider_message_id?: string | null
          provider_status?: string | null
          raw_response?: Json | null
          read_at?: string | null
          restaurant_id?: string
          sent_at?: string | null
          status?: string
          template_name?: string | null
          to_phone?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_log_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "order_tracking"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_log_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_opt_outs: {
        Row: {
          created_at: string
          customer_phone: string
          id: string
          notes: string | null
          reason: string | null
          restaurant_id: string
        }
        Insert: {
          created_at?: string
          customer_phone: string
          id?: string
          notes?: string | null
          reason?: string | null
          restaurant_id: string
        }
        Update: {
          created_at?: string
          customer_phone?: string
          id?: string
          notes?: string | null
          reason?: string | null
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_opt_outs_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_opt_outs_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_send_queue: {
        Row: {
          attempts: number
          caption: string | null
          created_at: string
          customer_name: string | null
          id: string
          image_url: string | null
          last_error: string | null
          message: string | null
          message_type: string
          restaurant_id: string
          scheduled_for: string
          sent_at: string | null
          source_id: string | null
          status: string
          to_phone: string
          updated_at: string
        }
        Insert: {
          attempts?: number
          caption?: string | null
          created_at?: string
          customer_name?: string | null
          id?: string
          image_url?: string | null
          last_error?: string | null
          message?: string | null
          message_type: string
          restaurant_id: string
          scheduled_for?: string
          sent_at?: string | null
          source_id?: string | null
          status?: string
          to_phone: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          caption?: string | null
          created_at?: string
          customer_name?: string | null
          id?: string
          image_url?: string | null
          last_error?: string | null
          message?: string | null
          message_type?: string
          restaurant_id?: string
          scheduled_for?: string
          sent_at?: string | null
          source_id?: string | null
          status?: string
          to_phone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_send_queue_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_send_queue_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_status_config: {
        Row: {
          created_at: string
          id: string
          is_enabled: boolean
          media_caption: string | null
          media_url: string | null
          message_template_text: string | null
          order_status: Database["public"]["Enums"]["order_status"]
          restaurant_id: string
          send_media: boolean
          template_id: string | null
          updated_at: string
          variable_mapping: Json | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_enabled?: boolean
          media_caption?: string | null
          media_url?: string | null
          message_template_text?: string | null
          order_status: Database["public"]["Enums"]["order_status"]
          restaurant_id: string
          send_media?: boolean
          template_id?: string | null
          updated_at?: string
          variable_mapping?: Json | null
        }
        Update: {
          created_at?: string
          id?: string
          is_enabled?: boolean
          media_caption?: string | null
          media_url?: string | null
          message_template_text?: string | null
          order_status?: Database["public"]["Enums"]["order_status"]
          restaurant_id?: string
          send_media?: boolean
          template_id?: string | null
          updated_at?: string
          variable_mapping?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_status_config_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_status_config_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_status_config_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_template_library: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          order_index: number
          status: string | null
          template: string
          title: string
          tone: string
          trigger_type: string
          updated_at: string
          variables_used: string[]
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          order_index?: number
          status?: string | null
          template: string
          title: string
          tone?: string
          trigger_type: string
          updated_at?: string
          variables_used?: string[]
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          order_index?: number
          status?: string | null
          template?: string
          title?: string
          tone?: string
          trigger_type?: string
          updated_at?: string
          variables_used?: string[]
        }
        Relationships: []
      }
      whatsapp_templates: {
        Row: {
          body_text: string
          buttons: Json | null
          category: string
          created_at: string
          footer_text: string | null
          header_text: string | null
          id: string
          language: string
          meta_template_id: string | null
          name: string
          rejection_reason: string | null
          restaurant_id: string
          status: string
          synced_at: string | null
          updated_at: string
          variables: Json | null
        }
        Insert: {
          body_text: string
          buttons?: Json | null
          category: string
          created_at?: string
          footer_text?: string | null
          header_text?: string | null
          id?: string
          language?: string
          meta_template_id?: string | null
          name: string
          rejection_reason?: string | null
          restaurant_id: string
          status?: string
          synced_at?: string | null
          updated_at?: string
          variables?: Json | null
        }
        Update: {
          body_text?: string
          buttons?: Json | null
          category?: string
          created_at?: string
          footer_text?: string | null
          header_text?: string | null
          id?: string
          language?: string
          meta_template_id?: string | null
          name?: string
          rejection_reason?: string | null
          restaurant_id?: string
          status?: string
          synced_at?: string | null
          updated_at?: string
          variables?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_templates_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_templates_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_webhook_events: {
        Row: {
          created_at: string
          customer_phone: string | null
          direction: string | null
          event_status: string | null
          event_type: string
          id: string
          payload: Json
          payload_summary: string | null
          provider: string
          restaurant_id: string
          source_instance_id: string | null
        }
        Insert: {
          created_at?: string
          customer_phone?: string | null
          direction?: string | null
          event_status?: string | null
          event_type: string
          id?: string
          payload?: Json
          payload_summary?: string | null
          provider?: string
          restaurant_id: string
          source_instance_id?: string | null
        }
        Update: {
          created_at?: string
          customer_phone?: string | null
          direction?: string | null
          event_status?: string | null
          event_type?: string
          id?: string
          payload?: Json
          payload_summary?: string | null
          provider?: string
          restaurant_id?: string
          source_instance_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      order_tracking: {
        Row: {
          created_at: string | null
          customer_cpf: string | null
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          cutlery_quantity: number | null
          cutlery_requested: boolean | null
          delivery_address: string | null
          delivery_cep: string | null
          delivery_city: string | null
          delivery_complement: string | null
          delivery_fee: number | null
          delivery_neighborhood: string | null
          delivery_number: string | null
          delivery_state: string | null
          delivery_street: string | null
          display_number: number | null
          driver_id: string | null
          id: string | null
          items: Json | null
          notes: string | null
          order_number: number | null
          order_type: Database["public"]["Enums"]["order_type"] | null
          paid_at: string | null
          payment_details: Json | null
          payment_expires_at: string | null
          payment_gateway_provider:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          payment_qr_code: string | null
          payment_qr_code_image: string | null
          payment_status: Database["public"]["Enums"]["payment_status"] | null
          restaurant_id: string | null
          scheduled_date: string | null
          scheduled_time: string | null
          status: Database["public"]["Enums"]["order_status"] | null
          subtotal: number | null
          table_number: string | null
          total_amount: number | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          customer_cpf?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          cutlery_quantity?: number | null
          cutlery_requested?: boolean | null
          delivery_address?: string | null
          delivery_cep?: string | null
          delivery_city?: string | null
          delivery_complement?: string | null
          delivery_fee?: number | null
          delivery_neighborhood?: string | null
          delivery_number?: string | null
          delivery_state?: string | null
          delivery_street?: string | null
          display_number?: number | null
          driver_id?: string | null
          id?: string | null
          items?: Json | null
          notes?: string | null
          order_number?: number | null
          order_type?: Database["public"]["Enums"]["order_type"] | null
          paid_at?: string | null
          payment_details?: Json | null
          payment_expires_at?: string | null
          payment_gateway_provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_qr_code?: string | null
          payment_qr_code_image?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"] | null
          restaurant_id?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: Database["public"]["Enums"]["order_status"] | null
          subtotal?: number | null
          table_number?: string | null
          total_amount?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          customer_cpf?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          cutlery_quantity?: number | null
          cutlery_requested?: boolean | null
          delivery_address?: string | null
          delivery_cep?: string | null
          delivery_city?: string | null
          delivery_complement?: string | null
          delivery_fee?: number | null
          delivery_neighborhood?: string | null
          delivery_number?: string | null
          delivery_state?: string | null
          delivery_street?: string | null
          display_number?: number | null
          driver_id?: string | null
          id?: string | null
          items?: Json | null
          notes?: string | null
          order_number?: number | null
          order_type?: Database["public"]["Enums"]["order_type"] | null
          paid_at?: string | null
          payment_details?: Json | null
          payment_expires_at?: string | null
          payment_gateway_provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          payment_qr_code?: string | null
          payment_qr_code_image?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"] | null
          restaurant_id?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: Database["public"]["Enums"]["order_status"] | null
          subtotal?: number | null
          table_number?: string | null
          total_amount?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "delivery_drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_domains_public: {
        Row: {
          hostname: string | null
          is_primary: boolean | null
          restaurant_id: string | null
          restaurant_slug: string | null
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_domains_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_domains_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_payment_public: {
        Row: {
          approved_at: string | null
          card_enabled: boolean | null
          card_installments_enabled: boolean | null
          card_installments_max: number | null
          fallback_to_offline: boolean | null
          onboarding_status:
            | Database["public"]["Enums"]["payment_onboarding_status"]
            | null
          payment_online_enabled: boolean | null
          pix_enabled: boolean | null
          provider:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          restaurant_id: string | null
          updated_at: string | null
        }
        Insert: {
          approved_at?: string | null
          card_enabled?: boolean | null
          card_installments_enabled?: boolean | null
          card_installments_max?: number | null
          fallback_to_offline?: boolean | null
          onboarding_status?:
            | Database["public"]["Enums"]["payment_onboarding_status"]
            | null
          payment_online_enabled?: boolean | null
          pix_enabled?: boolean | null
          provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          restaurant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          approved_at?: string | null
          card_enabled?: boolean | null
          card_installments_enabled?: boolean | null
          card_installments_max?: number | null
          fallback_to_offline?: boolean | null
          onboarding_status?:
            | Database["public"]["Enums"]["payment_onboarding_status"]
            | null
          payment_online_enabled?: boolean | null
          pix_enabled?: boolean | null
          provider?:
            | Database["public"]["Enums"]["payment_gateway_provider"]
            | null
          restaurant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_payment_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_payment_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants_public: {
        Row: {
          address: string | null
          banner_url: string | null
          created_at: string | null
          custom_payment_method: string | null
          cutlery_ask_quantity: boolean | null
          cutlery_enabled: boolean | null
          delivery_mode: Database["public"]["Enums"]["delivery_mode"] | null
          delivery_time_max: number | null
          delivery_time_min: number | null
          delivery_zones: Json | null
          description: string | null
          facebook_pixel_id: string | null
          gtm_id: string | null
          id: string | null
          is_active: boolean | null
          kitchen_access_enabled: boolean | null
          logo_url: string | null
          loyalty_discount_type: string | null
          loyalty_discount_value: number | null
          loyalty_enabled: boolean | null
          loyalty_orders_required: number | null
          manually_closed: boolean | null
          manually_opened: boolean | null
          minimum_order_value: number | null
          name: string | null
          payment_methods:
            | Database["public"]["Enums"]["payment_method"][]
            | null
          phone: string | null
          pickup_time_max: number | null
          pickup_time_min: number | null
          sale_badge_use_secondary_color: boolean | null
          scheduling_config: Json | null
          slug: string | null
          theme_bg_color: string | null
          theme_primary_color: string | null
          theme_secondary_color: string | null
          total_tables: number | null
          updated_at: string | null
          waiter_access_enabled: boolean | null
          working_hours: Json | null
        }
        Insert: {
          address?: string | null
          banner_url?: string | null
          created_at?: string | null
          custom_payment_method?: string | null
          cutlery_ask_quantity?: boolean | null
          cutlery_enabled?: boolean | null
          delivery_mode?: Database["public"]["Enums"]["delivery_mode"] | null
          delivery_time_max?: number | null
          delivery_time_min?: number | null
          delivery_zones?: Json | null
          description?: string | null
          facebook_pixel_id?: string | null
          gtm_id?: string | null
          id?: string | null
          is_active?: boolean | null
          kitchen_access_enabled?: boolean | null
          logo_url?: string | null
          loyalty_discount_type?: string | null
          loyalty_discount_value?: number | null
          loyalty_enabled?: boolean | null
          loyalty_orders_required?: number | null
          manually_closed?: boolean | null
          manually_opened?: boolean | null
          minimum_order_value?: number | null
          name?: string | null
          payment_methods?:
            | Database["public"]["Enums"]["payment_method"][]
            | null
          phone?: string | null
          pickup_time_max?: number | null
          pickup_time_min?: number | null
          sale_badge_use_secondary_color?: boolean | null
          scheduling_config?: Json | null
          slug?: string | null
          theme_bg_color?: string | null
          theme_primary_color?: string | null
          theme_secondary_color?: string | null
          total_tables?: number | null
          updated_at?: string | null
          waiter_access_enabled?: boolean | null
          working_hours?: Json | null
        }
        Update: {
          address?: string | null
          banner_url?: string | null
          created_at?: string | null
          custom_payment_method?: string | null
          cutlery_ask_quantity?: boolean | null
          cutlery_enabled?: boolean | null
          delivery_mode?: Database["public"]["Enums"]["delivery_mode"] | null
          delivery_time_max?: number | null
          delivery_time_min?: number | null
          delivery_zones?: Json | null
          description?: string | null
          facebook_pixel_id?: string | null
          gtm_id?: string | null
          id?: string | null
          is_active?: boolean | null
          kitchen_access_enabled?: boolean | null
          logo_url?: string | null
          loyalty_discount_type?: string | null
          loyalty_discount_value?: number | null
          loyalty_enabled?: boolean | null
          loyalty_orders_required?: number | null
          manually_closed?: boolean | null
          manually_opened?: boolean | null
          minimum_order_value?: number | null
          name?: string | null
          payment_methods?:
            | Database["public"]["Enums"]["payment_method"][]
            | null
          phone?: string | null
          pickup_time_max?: number | null
          pickup_time_min?: number | null
          sale_badge_use_secondary_color?: boolean | null
          scheduling_config?: Json | null
          slug?: string | null
          theme_bg_color?: string | null
          theme_primary_color?: string | null
          theme_secondary_color?: string | null
          total_tables?: number | null
          updated_at?: string | null
          waiter_access_enabled?: boolean | null
          working_hours?: Json | null
        }
        Relationships: []
      }
    }
    Functions: {
      add_items_to_table_order: {
        Args: {
          _customer_name?: string
          _new_items: Json
          _new_subtotal: number
          _new_total: number
          _order_id: string
        }
        Returns: undefined
      }
      app_context_product_stats: {
        Args: { p_restaurant_id: string; p_since: string; p_top_n: number }
        Returns: {
          external_id: string
          is_other: boolean
          last_order_at: string
          name: string
          orders_count: number
          other_products_count: number
          revenue: number
          unique_buyers: number
        }[]
      }
      can_access_support_chat_session: {
        Args: { _session_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_restaurant_asset: { Args: { _path: string }; Returns: boolean }
      can_manage_restaurant_asset_for_user: {
        Args: { _path: string; _user_id: string }
        Returns: boolean
      }
      check_loyalty: {
        Args: { _customer_phone: string; _restaurant_id: string }
        Returns: Json
      }
      claim_next_support_chat: {
        Args: never
        Returns: {
          assigned_agent_id: string | null
          assigned_at: string | null
          created_at: string
          created_by: string
          ended_at: string | null
          id: string
          last_message_at: string
          rating: number | null
          rating_comment: string | null
          restaurant_id: string
          started_at: string
          status: string
          subject: string | null
          ticket_id: string | null
          updated_at: string
          wait_seconds: number | null
        }
        SetofOptions: {
          from: "*"
          to: "support_chat_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_support_chat: {
        Args: { _session_id: string }
        Returns: {
          assigned_agent_id: string | null
          assigned_at: string | null
          created_at: string
          created_by: string
          ended_at: string | null
          id: string
          last_message_at: string
          rating: number | null
          rating_comment: string | null
          restaurant_id: string
          started_at: string
          status: string
          subject: string | null
          ticket_id: string | null
          updated_at: string
          wait_seconds: number | null
        }
        SetofOptions: {
          from: "*"
          to: "support_chat_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_public_order: {
        Args: {
          p_client_total?: number
          p_coupon_code?: string
          p_customer?: Json
          p_cutlery?: Json
          p_delivery?: Json
          p_items: Json
          p_notes?: string
          p_order_type: Database["public"]["Enums"]["order_type"]
          p_payment_details?: Json
          p_payment_method?: Database["public"]["Enums"]["payment_method"]
          p_restaurant_id: string
          p_scheduled_date?: string
          p_scheduled_time?: string
          p_table_number?: string
          p_wants_online?: boolean
        }
        Returns: Json
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: { Args: never; Returns: undefined }
      end_support_chat: {
        Args: { _comment?: string; _rating?: number; _session_id: string }
        Returns: {
          assigned_agent_id: string | null
          assigned_at: string | null
          created_at: string
          created_by: string
          ended_at: string | null
          id: string
          last_message_at: string
          rating: number | null
          rating_comment: string | null
          restaurant_id: string
          started_at: string
          status: string
          subject: string | null
          ticket_id: string | null
          updated_at: string
          wait_seconds: number | null
        }
        SetofOptions: {
          from: "*"
          to: "support_chat_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      expire_pending_payments: { Args: never; Returns: number }
      get_order_tracking: { Args: { _order_id: string }; Returns: Json }
      get_support_agents_online: { Args: never; Returns: Json }
      get_support_queue_status: {
        Args: { _session_id?: string }
        Returns: Json
      }
      get_user_restaurant_ids: { Args: { _user_id: string }; Returns: string[] }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_loyalty: {
        Args: { _customer_phone: string; _restaurant_id: string }
        Returns: Json
      }
      mark_conversation_read: {
        Args: { _phone: string; _restaurant_id: string }
        Returns: number
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      realtime_user_can_subscribe: {
        Args: { _topic: string }
        Returns: boolean
      }
      search_orders_by_phone_digits: {
        Args: { _digits: string; _restaurant_id: string }
        Returns: {
          created_at: string
          id: string
          order_number: number
          order_type: Database["public"]["Enums"]["order_type"]
          status: Database["public"]["Enums"]["order_status"]
          total_amount: number
        }[]
      }
      start_support_chat: {
        Args: { _restaurant_id: string; _subject?: string }
        Returns: {
          assigned_agent_id: string | null
          assigned_at: string | null
          created_at: string
          created_by: string
          ended_at: string | null
          id: string
          last_message_at: string
          rating: number | null
          rating_comment: string | null
          restaurant_id: string
          started_at: string
          status: string
          subject: string | null
          ticket_id: string | null
          updated_at: string
          wait_seconds: number | null
        }
        SetofOptions: {
          from: "*"
          to: "support_chat_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_public_review: {
        Args: {
          _comment?: string
          _customer_name?: string
          _order_id: string
          _rating: number
        }
        Returns: Json
      }
      support_agent_heartbeat: {
        Args: { _display_name?: string; _status?: string }
        Returns: {
          active_chats_count: number
          agent_id: string
          avatar_url: string | null
          display_name: string | null
          last_heartbeat_at: string
          max_concurrent_chats: number
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "support_agent_presence"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      use_coupon: { Args: { _coupon_id: string }; Returns: undefined }
      validate_coupon: {
        Args: { _code: string; _order_subtotal: number; _restaurant_id: string }
        Returns: Json
      }
      verify_operator_pin: {
        Args: { _operator_id: string; _pin_hash: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user" | "super_admin"
      cash_movement_type: "withdrawal" | "deposit"
      cash_register_status: "open" | "closed"
      custom_domain_status:
        | "pending"
        | "verifying"
        | "active"
        | "failed"
        | "offline"
      delivery_mode:
        | "delivery"
        | "pickup"
        | "dine_in"
        | "both"
        | "delivery_pickup"
        | "pickup_dine_in"
        | "all"
      order_status:
        | "pending"
        | "confirmed"
        | "preparing"
        | "ready"
        | "out_for_delivery"
        | "delivered"
        | "cancelled"
      order_type: "delivery" | "pickup" | "dine_in" | "counter"
      payment_activation_request_status:
        | "pending"
        | "in_creation"
        | "linked"
        | "rejected"
      payment_document_status: "pending" | "submitted" | "approved" | "rejected"
      payment_fee_mode: "percentage" | "fixed" | "hybrid"
      payment_gateway_provider: "pagarme" | "asaas"
      payment_method: "pix" | "credit_card" | "debit_card" | "cash" | "other"
      payment_onboarding_status:
        | "not_started"
        | "draft"
        | "pending_submission"
        | "in_review"
        | "pending_documents"
        | "approved"
        | "rejected"
        | "suspended"
        | "awaiting_manual_review"
      payment_recipient_status:
        | "pending"
        | "under_review"
        | "active"
        | "rejected"
        | "disabled"
        | "registration"
        | "affiliation"
        | "refused"
        | "suspended"
        | "blocked"
        | "inactive"
      payment_status:
        | "awaiting_payment"
        | "paid"
        | "expired"
        | "failed"
        | "refunded"
      payment_transaction_status:
        | "pending"
        | "processing"
        | "authorized"
        | "awaiting_payment"
        | "paid"
        | "failed"
        | "cancelled"
        | "refunded"
        | "partially_refunded"
        | "chargeback"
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
      app_role: ["admin", "user", "super_admin"],
      cash_movement_type: ["withdrawal", "deposit"],
      cash_register_status: ["open", "closed"],
      custom_domain_status: [
        "pending",
        "verifying",
        "active",
        "failed",
        "offline",
      ],
      delivery_mode: [
        "delivery",
        "pickup",
        "dine_in",
        "both",
        "delivery_pickup",
        "pickup_dine_in",
        "all",
      ],
      order_status: [
        "pending",
        "confirmed",
        "preparing",
        "ready",
        "out_for_delivery",
        "delivered",
        "cancelled",
      ],
      order_type: ["delivery", "pickup", "dine_in", "counter"],
      payment_activation_request_status: [
        "pending",
        "in_creation",
        "linked",
        "rejected",
      ],
      payment_document_status: ["pending", "submitted", "approved", "rejected"],
      payment_fee_mode: ["percentage", "fixed", "hybrid"],
      payment_gateway_provider: ["pagarme", "asaas"],
      payment_method: ["pix", "credit_card", "debit_card", "cash", "other"],
      payment_onboarding_status: [
        "not_started",
        "draft",
        "pending_submission",
        "in_review",
        "pending_documents",
        "approved",
        "rejected",
        "suspended",
        "awaiting_manual_review",
      ],
      payment_recipient_status: [
        "pending",
        "under_review",
        "active",
        "rejected",
        "disabled",
        "registration",
        "affiliation",
        "refused",
        "suspended",
        "blocked",
        "inactive",
      ],
      payment_status: [
        "awaiting_payment",
        "paid",
        "expired",
        "failed",
        "refunded",
      ],
      payment_transaction_status: [
        "pending",
        "processing",
        "authorized",
        "awaiting_payment",
        "paid",
        "failed",
        "cancelled",
        "refunded",
        "partially_refunded",
        "chargeback",
      ],
    },
  },
} as const
