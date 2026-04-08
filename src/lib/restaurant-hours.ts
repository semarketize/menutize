export interface WorkingHourSlot {
  day: number; // 0=Sunday, 6=Saturday
  open: string; // "HH:mm"
  close: string; // "HH:mm"
}

const DAY_NAMES = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function getDayName(day: number) {
  return DAY_NAMES[day] || "";
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function isRestaurantOpen(
  workingHours: WorkingHourSlot[] | null | undefined,
  manuallyClosed: boolean | null | undefined,
  manuallyOpened?: boolean | null | undefined
): { open: boolean; nextOpen?: string; manualOverride: boolean } {
  // Manual close takes priority
  if (manuallyClosed) {
    return { open: false, nextOpen: undefined, manualOverride: true };
  }

  // Manual open override
  if (manuallyOpened) {
    return { open: true, manualOverride: true };
  }

  // If no working hours configured, assume always open
  if (!workingHours || workingHours.length === 0) {
    return { open: true, manualOverride: false };
  }

  const now = new Date();
  const currentDay = now.getDay();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  // Check if any slot for today covers current time
  const todaySlots = workingHours.filter((s) => s.day === currentDay);
  for (const slot of todaySlots) {
    const openMin = timeToMinutes(slot.open);
    const closeMin = timeToMinutes(slot.close);
    if (currentMinutes >= openMin && currentMinutes < closeMin) {
      return { open: true, manualOverride: false };
    }
  }

  // Find next opening time
  const laterToday = todaySlots
    .filter((s) => timeToMinutes(s.open) > currentMinutes)
    .sort((a, b) => timeToMinutes(a.open) - timeToMinutes(b.open));

  if (laterToday.length > 0) {
    return { open: false, nextOpen: `Abre hoje às ${laterToday[0].open}`, manualOverride: false };
  }

  // Check next 7 days
  for (let i = 1; i <= 7; i++) {
    const nextDay = (currentDay + i) % 7;
    const nextSlots = workingHours
      .filter((s) => s.day === nextDay)
      .sort((a, b) => timeToMinutes(a.open) - timeToMinutes(b.open));
    if (nextSlots.length > 0) {
      const dayLabel = i === 1 ? "amanhã" : getDayName(nextDay);
      return { open: false, nextOpen: `Abre ${dayLabel} às ${nextSlots[0].open}`, manualOverride: false };
    }
  }

  return { open: false, manualOverride: false };
}
