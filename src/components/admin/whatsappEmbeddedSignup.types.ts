export type WhatsAppConnectionStep = "prepare" | "login" | "number" | "connect" | "sync";

export type WhatsAppFlowStatus =
  | "idle"
  | "loading_config"
  | "ready"
  | "opening"
  | "login_authorized"
  | "awaiting_number"
  | "number_selected"
  | "connecting"
  | "connected"
  | "cancelled"
  | "error";

export interface WhatsAppEmbeddedSignupState {
  status: WhatsAppFlowStatus;
  currentStep: WhatsAppConnectionStep;
  completedSteps: WhatsAppConnectionStep[];
  helperMessage: string | null;
  diagnosticMessage: string | null;
  lastMetaEvent: string | null;
  metaWindowMode: "popup" | "new_tab" | "unknown";
  hasCode: boolean;
  hasWabaId: boolean;
  hasPhoneNumberId: boolean;
  updatedAt: number;
}

export const createInitialWhatsAppSignupState = (): WhatsAppEmbeddedSignupState => ({
  status: "idle",
  currentStep: "prepare",
  completedSteps: [],
  helperMessage: "Confira se o dono do restaurante tem acesso ao WhatsApp Business da empresa antes de começar.",
  diagnosticMessage: null,
  lastMetaEvent: null,
  metaWindowMode: "unknown",
  hasCode: false,
  hasWabaId: false,
  hasPhoneNumberId: false,
  updatedAt: Date.now(),
});
