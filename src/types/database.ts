
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "application_settings": {
                  Row: {
                    "setting_key": string,"setting_value": NonNullable<Json>,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "setting_key": string,"setting_value": NonNullable<Json>,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "setting_key"?: string,"setting_value"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"clothing_categories": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"parent_id": string | null,"slug": string,"sort_order": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"parent_id"?: string | null,"slug": string,"sort_order"?: number,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"parent_id"?: string | null,"slug"?: string,"sort_order"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clothing_categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "clothing_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"clothing_items": {
                  Row: {
                    "back_image_path": string | null,"back_original_image_path": string | null,"back_thumbnail_path": string | null,"brand": string | null,"category_id": string,"created_at": string,"description": string | null,"id": string,"image_path": string | null,"is_favourite": boolean,"last_worn_on": string | null,"laundry_status": Database["public"]['Enums']["laundry_status"],"material": string | null,"name": string,"notes": string | null,"occasions": (string)[],"original_image_path": string | null,"pattern": string | null,"primary_colour": string | null,"purchase_date": string | null,"purchase_price": number | null,"seasons": (string)[],"secondary_colour": string | null,"size": string | null,"style_tags": (string)[],"subcategory_id": string | null,"thumbnail_path": string | null,"updated_at": string,"user_id": string,"wear_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "back_image_path"?: string | null,"back_original_image_path"?: string | null,"back_thumbnail_path"?: string | null,"brand"?: string | null,"category_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"image_path"?: string | null,"is_favourite"?: boolean,"last_worn_on"?: string | null,"laundry_status"?: Database["public"]['Enums']["laundry_status"],"material"?: string | null,"name": string,"notes"?: string | null,"occasions"?: (string)[],"original_image_path"?: string | null,"pattern"?: string | null,"primary_colour"?: string | null,"purchase_date"?: string | null,"purchase_price"?: number | null,"seasons"?: (string)[],"secondary_colour"?: string | null,"size"?: string | null,"style_tags"?: (string)[],"subcategory_id"?: string | null,"thumbnail_path"?: string | null,"updated_at"?: string,"user_id"?: string,"wear_count"?: number
                  }
                  Update: {
                    "back_image_path"?: string | null,"back_original_image_path"?: string | null,"back_thumbnail_path"?: string | null,"brand"?: string | null,"category_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"image_path"?: string | null,"is_favourite"?: boolean,"last_worn_on"?: string | null,"laundry_status"?: Database["public"]['Enums']["laundry_status"],"material"?: string | null,"name"?: string,"notes"?: string | null,"occasions"?: (string)[],"original_image_path"?: string | null,"pattern"?: string | null,"primary_colour"?: string | null,"purchase_date"?: string | null,"purchase_price"?: number | null,"seasons"?: (string)[],"secondary_colour"?: string | null,"size"?: string | null,"style_tags"?: (string)[],"subcategory_id"?: string | null,"thumbnail_path"?: string | null,"updated_at"?: string,"user_id"?: string,"wear_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "clothing_items_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "clothing_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clothing_items_subcategory_id_fkey"
      columns: ["subcategory_id"]
isOneToOne: false
      referencedRelation: "clothing_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"outfit_calendar": {
                  Row: {
                    "created_at": string,"event_name": string | null,"id": string,"notes": string | null,"occasion": string | null,"outfit_id": string | null,"scheduled_date": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_name"?: string | null,"id"?: string,"notes"?: string | null,"occasion"?: string | null,"outfit_id"?: string | null,"scheduled_date": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"event_name"?: string | null,"id"?: string,"notes"?: string | null,"occasion"?: string | null,"outfit_id"?: string | null,"scheduled_date"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "outfit_calendar_outfit_id_fkey"
      columns: ["outfit_id"]
isOneToOne: false
      referencedRelation: "outfits"
      referencedColumns: ["id"]
    }
                  ]
                },"outfit_items": {
                  Row: {
                    "clothing_item_id": string,"created_at": string,"id": string,"item_role": Database["public"]['Enums']["outfit_item_role"],"outfit_id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "clothing_item_id": string,"created_at"?: string,"id"?: string,"item_role": Database["public"]['Enums']["outfit_item_role"],"outfit_id": string,"position"?: number
                  }
                  Update: {
                    "clothing_item_id"?: string,"created_at"?: string,"id"?: string,"item_role"?: Database["public"]['Enums']["outfit_item_role"],"outfit_id"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "outfit_items_clothing_item_id_fkey"
      columns: ["clothing_item_id"]
isOneToOne: false
      referencedRelation: "clothing_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "outfit_items_outfit_id_fkey"
      columns: ["outfit_id"]
isOneToOne: false
      referencedRelation: "outfits"
      referencedColumns: ["id"]
    }
                  ]
                },"outfits": {
                  Row: {
                    "colour_palette": (string)[],"created_at": string,"description": string | null,"id": string,"is_favourite": boolean,"name": string,"occasion": string | null,"rating": number | null,"source": string,"style": string | null,"tags": (string)[],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "colour_palette"?: (string)[],"created_at"?: string,"description"?: string | null,"id"?: string,"is_favourite"?: boolean,"name": string,"occasion"?: string | null,"rating"?: number | null,"source"?: string,"style"?: string | null,"tags"?: (string)[],"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "colour_palette"?: (string)[],"created_at"?: string,"description"?: string | null,"id"?: string,"is_favourite"?: boolean,"name"?: string,"occasion"?: string | null,"rating"?: number | null,"source"?: string,"style"?: string | null,"tags"?: (string)[],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"problem_reports": {
                  Row: {
                    "app_version": string | null,"area": string,"created_at": string,"detail": string | null,"device": string | null,"id": string,"message": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "app_version"?: string | null,"area": string,"created_at"?: string,"detail"?: string | null,"device"?: string | null,"id"?: string,"message": string,"user_id"?: string
                  }
                  Update: {
                    "app_version"?: string | null,"area"?: string,"created_at"?: string,"detail"?: string | null,"device"?: string | null,"id"?: string,"message"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string | null,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recommendation_history": {
                  Row: {
                    "combination_key": string,"generated_at": string,"id": string,"item_ids": (string)[],"recommendation_mode": string,"saved_outfit_id": string | null,"score": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "combination_key": string,"generated_at"?: string,"id"?: string,"item_ids": (string)[],"recommendation_mode": string,"saved_outfit_id"?: string | null,"score"?: number | null,"user_id"?: string
                  }
                  Update: {
                    "combination_key"?: string,"generated_at"?: string,"id"?: string,"item_ids"?: (string)[],"recommendation_mode"?: string,"saved_outfit_id"?: string | null,"score"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recommendation_history_saved_outfit_id_fkey"
      columns: ["saved_outfit_id"]
isOneToOne: false
      referencedRelation: "outfits"
      referencedColumns: ["id"]
    }
                  ]
                },"wear_history": {
                  Row: {
                    "clothing_item_id": string,"created_at": string,"id": string,"outfit_id": string | null,"user_id": string,"worn_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clothing_item_id": string,"created_at"?: string,"id"?: string,"outfit_id"?: string | null,"user_id"?: string,"worn_on": string
                  }
                  Update: {
                    "clothing_item_id"?: string,"created_at"?: string,"id"?: string,"outfit_id"?: string | null,"user_id"?: string,"worn_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wear_history_clothing_item_id_fkey"
      columns: ["clothing_item_id"]
isOneToOne: false
      referencedRelation: "clothing_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wear_history_outfit_id_fkey"
      columns: ["outfit_id"]
isOneToOne: false
      referencedRelation: "outfits"
      referencedColumns: ["id"]
    }
                  ]
                },"wishlist_items": {
                  Row: {
                    "brand": string | null,"category_id": string | null,"colour": string | null,"converted_item_id": string | null,"created_at": string,"estimated_price": number | null,"id": string,"image_path": string | null,"name": string,"notes": string | null,"priority": Database["public"]['Enums']["wishlist_priority"],"product_url": string | null,"purchase_status": Database["public"]['Enums']["wishlist_status"],"purchased_at": string | null,"thumbnail_path": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: string | null,"category_id"?: string | null,"colour"?: string | null,"converted_item_id"?: string | null,"created_at"?: string,"estimated_price"?: number | null,"id"?: string,"image_path"?: string | null,"name": string,"notes"?: string | null,"priority"?: Database["public"]['Enums']["wishlist_priority"],"product_url"?: string | null,"purchase_status"?: Database["public"]['Enums']["wishlist_status"],"purchased_at"?: string | null,"thumbnail_path"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "brand"?: string | null,"category_id"?: string | null,"colour"?: string | null,"converted_item_id"?: string | null,"created_at"?: string,"estimated_price"?: number | null,"id"?: string,"image_path"?: string | null,"name"?: string,"notes"?: string | null,"priority"?: Database["public"]['Enums']["wishlist_priority"],"product_url"?: string | null,"purchase_status"?: Database["public"]['Enums']["wishlist_status"],"purchased_at"?: string | null,"thumbnail_path"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wishlist_items_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "clothing_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wishlist_items_converted_item_id_fkey"
      columns: ["converted_item_id"]
isOneToOne: false
      referencedRelation: "clothing_items"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "mark_items_worn":
{ Args: { "p_item_ids": (string)[],"p_outfit_id"?: string,"p_set_status"?: Database["public"]['Enums']["laundry_status"],"p_worn_on": string }; Returns: number
                           },
"mark_outfit_worn":
{ Args: { "p_outfit_id": string,"p_set_status"?: Database["public"]['Enums']["laundry_status"],"p_worn_on": string }; Returns: number
                           },
"save_outfit":
{ Args: { "p_description"?: string,"p_is_favourite"?: boolean,"p_items": Json,"p_name": string,"p_occasion"?: string,"p_outfit_id": string,"p_rating"?: number,"p_style"?: string,"p_tags"?: (string)[] }; Returns: string
                           }
          }
          Enums: {
            "laundry_status": "clean"|"worn"|"in_laundry","outfit_item_role": "top"|"bottom"|"footwear"|"outerwear"|"accessory"|"full_body"|"other","wishlist_priority": "low"|"medium"|"high","wishlist_status": "wanted"|"purchased"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "laundry_status": ["clean", "worn", "in_laundry"],"outfit_item_role": ["top", "bottom", "footwear", "outerwear", "accessory", "full_body", "other"],"wishlist_priority": ["low", "medium", "high"],"wishlist_status": ["wanted", "purchased"]
          }
        }
} as const
