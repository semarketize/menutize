import { useQuery } from "@tanstack/react-query";
import { startOfDay, subDays } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

export type AdoptionPeriod = "7d" | "30d" | "90d";
export type AdoptionModuleKey = "crm" | "cmv" | "pos" | "kds" | "whatsapp" | "coupons";

type RestaurantRecord = {
  id: string;
  name: string;
  slug: string | null;
  is_active: boolean | null;
};

type AdoptionRecord = {
  restaurant_id: string;
  timestamp: string | null;
};

const PERIOD_DAYS: Record<AdoptionPeriod, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

const MODULE_LABELS: Record<AdoptionModuleKey, string> = {
  crm: "CRM",
  cmv: "CMV",
  pos: "PDV",
  kds: "KDS",
  whatsapp: "WhatsApp",
  coupons: "Cupons",
};

export function useSuperFeatureAdoption(period: AdoptionPeriod) {
  return useQuery({
    queryKey: ["super-feature-adoption", period],
    queryFn: async () => {
      const now = new Date();
      const days = PERIOD_DAYS[period];
      const currentStart = startOfDay(subDays(now, days - 1));
      const previousStart = startOfDay(subDays(currentStart, days));

      const [
        restaurantsRes,
        customerNotesRes,
        customerCampaignsRes,
        customerMessagesRes,
        ingredientsRes,
        stockPurchasesRes,
        cashRegistersRes,
        ordersRes,
        whatsappMessagesRes,
        whatsappIntegrationsRes,
        couponsRes,
      ] = await Promise.all([
        supabase.from("restaurants").select("id, name, slug, is_active").order("name", { ascending: true }),
        supabase.from("customer_notes").select("restaurant_id, updated_at").gte("updated_at", previousStart.toISOString()).limit(5000),
        supabase.from("customer_campaigns").select("restaurant_id, updated_at").gte("updated_at", previousStart.toISOString()).limit(5000),
        supabase.from("customer_messages").select("restaurant_id, created_at").gte("created_at", previousStart.toISOString()).limit(5000),
        supabase.from("ingredients").select("restaurant_id, updated_at").gte("updated_at", previousStart.toISOString()).limit(5000),
        supabase.from("stock_purchases").select("restaurant_id, created_at").gte("created_at", previousStart.toISOString()).limit(5000),
        supabase.from("cash_registers").select("restaurant_id, opened_at").gte("opened_at", previousStart.toISOString()).limit(5000),
        supabase.from("orders").select("restaurant_id, created_at, status").gte("created_at", previousStart.toISOString()).neq("status", "cancelled").limit(5000),
        supabase.from("whatsapp_messages_log").select("restaurant_id, created_at").gte("created_at", previousStart.toISOString()).limit(5000),
        supabase.from("whatsapp_integrations").select("restaurant_id, updated_at, connected_at, connection_status, provider_client_token, provider_instance_id, provider_token").limit(5000),
        supabase.from("coupons").select("restaurant_id, updated_at").gte("updated_at", previousStart.toISOString()).limit(5000),
      ]);

      if (restaurantsRes.error) throw restaurantsRes.error;
      if (customerNotesRes.error) throw customerNotesRes.error;
      if (customerCampaignsRes.error) throw customerCampaignsRes.error;
      if (customerMessagesRes.error) throw customerMessagesRes.error;
      if (ingredientsRes.error) throw ingredientsRes.error;
      if (stockPurchasesRes.error) throw stockPurchasesRes.error;
      if (cashRegistersRes.error) throw cashRegistersRes.error;
      if (ordersRes.error) throw ordersRes.error;
      if (whatsappMessagesRes.error) throw whatsappMessagesRes.error;
      if (whatsappIntegrationsRes.error) throw whatsappIntegrationsRes.error;
      if (couponsRes.error) throw couponsRes.error;

      const restaurants = (restaurantsRes.data || []) as RestaurantRecord[];

      const crmRecords = [
        ...normalizeRecords(customerNotesRes.data || [], "updated_at"),
        ...normalizeRecords(customerCampaignsRes.data || [], "updated_at"),
        ...normalizeRecords(customerMessagesRes.data || [], "created_at"),
      ];

      const cmvRecords = [
        ...normalizeRecords(ingredientsRes.data || [], "updated_at"),
        ...normalizeRecords(stockPurchasesRes.data || [], "created_at"),
      ];

      const posRecords = normalizeRecords(cashRegistersRes.data || [], "opened_at");

      const kdsRecords = normalizeRecords(
        (ordersRes.data || []).filter((order) => order.status !== "pending"),
        "created_at",
      );

      const whatsappRecords = [
        ...normalizeRecords(whatsappMessagesRes.data || [], "created_at"),
        ...normalizeRecords(
          (whatsappIntegrationsRes.data || []).filter((integration) =>
            !!integration.provider_instance_id &&
            !!integration.provider_client_token &&
            !!integration.provider_token &&
            integration.connection_status !== "not_configured",
          ).map((integration) => ({
            restaurant_id: integration.restaurant_id,
            status_timestamp: integration.updated_at || integration.connected_at,
          })),
          "status_timestamp",
        ),
      ];

      const couponRecords = normalizeRecords(couponsRes.data || [], "updated_at");

      const moduleSets = {
        crm: buildPeriodSets(crmRecords, currentStart, previousStart),
        cmv: buildPeriodSets(cmvRecords, currentStart, previousStart),
        pos: buildPeriodSets(posRecords, currentStart, previousStart),
        kds: buildPeriodSets(kdsRecords, currentStart, previousStart),
        whatsapp: buildPeriodSets(whatsappRecords, currentStart, previousStart),
        coupons: buildPeriodSets(couponRecords, currentStart, previousStart),
      } satisfies Record<AdoptionModuleKey, { current: Set<string>; previous: Set<string> }>;

      const modules = (Object.keys(MODULE_LABELS) as AdoptionModuleKey[]).map((key) => {
        const currentCount = moduleSets[key].current.size;
        const previousCount = moduleSets[key].previous.size;
        const change = currentCount - previousCount;
        const changeRate = previousCount > 0 ? (change / previousCount) * 100 : currentCount > 0 ? 100 : 0;

        return {
          key,
          label: MODULE_LABELS[key],
          currentCount,
          previousCount,
          change,
          changeRate,
        };
      });

      const restaurantRows = restaurants.map((restaurant) => {
        const currentModules = {
          crm: moduleSets.crm.current.has(restaurant.id),
          cmv: moduleSets.cmv.current.has(restaurant.id),
          pos: moduleSets.pos.current.has(restaurant.id),
          kds: moduleSets.kds.current.has(restaurant.id),
          whatsapp: moduleSets.whatsapp.current.has(restaurant.id),
          coupons: moduleSets.coupons.current.has(restaurant.id),
        } satisfies Record<AdoptionModuleKey, boolean>;

        return {
          ...restaurant,
          modules: currentModules,
          activeModules: Object.values(currentModules).filter(Boolean).length,
        };
      });

      return {
        totalRestaurants: restaurants.length,
        currentLabel: `Últimos ${days} dias`,
        previousLabel: `${days} dias anteriores`,
        modules,
        chartData: modules.map((module) => ({
          module: module.label,
          current: module.currentCount,
          previous: module.previousCount,
        })),
        restaurants: restaurantRows,
      };
    },
  });
}

function normalizeRecords<T extends { restaurant_id: string }>(
  records: T[],
  timestampKey: keyof T,
): AdoptionRecord[] {
  return records.map((record) => ({
    restaurant_id: record.restaurant_id,
    timestamp: String(record[timestampKey] || ""),
  }));
}

function buildPeriodSets(records: AdoptionRecord[], currentStart: Date, previousStart: Date) {
  const current = new Set<string>();
  const previous = new Set<string>();

  records.forEach((record) => {
    if (!record.timestamp) return;

    const eventDate = new Date(record.timestamp);
    if (Number.isNaN(eventDate.getTime())) return;

    if (eventDate >= currentStart) {
      current.add(record.restaurant_id);
      return;
    }

    if (eventDate >= previousStart && eventDate < currentStart) {
      previous.add(record.restaurant_id);
    }
  });

  return { current, previous };
}