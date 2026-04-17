import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { CheckCircle, XCircle, MapPin, Clock, CreditCard, Truck, Store } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";
import { isRestaurantOpen, getDayName, type WorkingHourSlot } from "@/lib/restaurant-hours";

type Restaurant = Tables<"restaurants">;

const paymentLabels: Record<string, string> = {
  pix: "Pix",
  credit_card: "Cartão de Crédito",
  debit_card: "Cartão de Débito",
  cash: "Dinheiro",
  other: "Outro",
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurant: Restaurant;
}

export function RestaurantInfoSheet({ open, onOpenChange, restaurant }: Props) {
  // Manual override (fechado/aberto) tem prioridade sobre working_hours.
  const openStatus = isRestaurantOpen(
    restaurant.working_hours as any,
    restaurant.manually_closed,
    restaurant.manually_opened,
  );

  const slots = (restaurant.working_hours as unknown as WorkingHourSlot[]) || [];
  const payments = (restaurant.payment_methods as string[]) || [];
  const whatsappNumber = restaurant.phone?.replace(/\D/g, "");
  const dayOrder = [1, 2, 3, 4, 5, 6, 0]; // Seg-Dom

  const hasDelivery = restaurant.delivery_mode && ["delivery", "both", "delivery_pickup", "all"].includes(restaurant.delivery_mode);
  const hasPickup = restaurant.delivery_mode && ["pickup", "both", "delivery_pickup", "pickup_dine_in", "all"].includes(restaurant.delivery_mode);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-2xl max-h-[90vh] flex flex-col p-0">
        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">
          {/* Header */}
          <SheetHeader className="text-left">
            <SheetTitle className="text-2xl font-bold text-gray-800">{restaurant.name}</SheetTitle>
            {restaurant.description && (
              <p className="text-gray-600 text-sm mt-1">{restaurant.description}</p>
            )}
          </SheetHeader>

          {/* Status */}
          <div className={`flex items-center gap-2 px-4 py-3 rounded-lg ${openStatus.open ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
            {openStatus.open ? (
              <CheckCircle className="h-5 w-5 text-green-600 shrink-0" />
            ) : (
              <XCircle className="h-5 w-5 text-red-600 shrink-0" />
            )}
            <span className="font-medium text-sm">
              {openStatus.open ? "Aberto agora" : "Fechado no momento"}
              {!openStatus.open && openStatus.nextOpen && ` — ${openStatus.nextOpen}`}
            </span>
          </div>

          {/* Estimated times */}
          {(hasDelivery || hasPickup) && (
            <div className="flex flex-wrap gap-3">
              {hasDelivery && restaurant.delivery_time_min && restaurant.delivery_time_max && (
                <div className="flex items-center gap-2 bg-gray-50 px-4 py-2.5 rounded-lg">
                  <Truck className="h-4 w-4 text-gray-500" />
                  <span className="text-sm text-gray-700">
                    Entrega: {restaurant.delivery_time_min}-{restaurant.delivery_time_max} min
                  </span>
                </div>
              )}
              {hasPickup && restaurant.pickup_time_min && restaurant.pickup_time_max && (
                <div className="flex items-center gap-2 bg-gray-50 px-4 py-2.5 rounded-lg">
                  <Store className="h-4 w-4 text-gray-500" />
                  <span className="text-sm text-gray-700">
                    Retirada: {restaurant.pickup_time_min}-{restaurant.pickup_time_max} min
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Working hours */}
          {slots.length > 0 && (
            <div>
              <h3 className="font-semibold text-gray-800 flex items-center gap-2 mb-3">
                <Clock className="h-4 w-4" /> Horário de Funcionamento
              </h3>
              <div className="space-y-1.5">
                {dayOrder.map((day) => {
                  const daySlots = slots.filter((s) => s.day === day);
                  return (
                    <div key={day} className="flex justify-between text-sm py-1">
                      <span className="text-gray-600">{getDayName(day)}</span>
                      <span className={daySlots.length > 0 ? "text-gray-900 font-medium" : "text-gray-400"}>
                        {daySlots.length > 0
                          ? daySlots.map((s) => `${s.open} - ${s.close}`).join(", ")
                          : "Fechado"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <Separator />

          {/* Address */}
          {restaurant.address && (
            <div>
              <h3 className="font-semibold text-gray-800 flex items-center gap-2 mb-2">
                <MapPin className="h-4 w-4" /> Endereço
              </h3>
              <p className="text-sm text-gray-600">{restaurant.address}</p>
            </div>
          )}

          {/* Payment methods */}
          {payments.length > 0 && (
            <div>
              <h3 className="font-semibold text-gray-800 flex items-center gap-2 mb-3">
                <CreditCard className="h-4 w-4" /> Formas de Pagamento
              </h3>
              <div className="flex flex-wrap gap-2">
                {payments.map((method) => (
                  <Badge key={method} variant="outline" className="text-sm py-1 px-3">
                    {paymentLabels[method] || restaurant.custom_payment_method || method}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer - WhatsApp */}
        {whatsappNumber && (
          <div className="px-6 py-4 border-t">
            <a
              href={`https://wa.me/55${whatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full bg-green-600 hover:bg-green-700 text-white h-12 rounded-lg text-lg font-semibold transition-colors"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
              </svg>
              Entrar em contato
            </a>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
