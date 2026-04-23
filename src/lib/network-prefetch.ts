type EffectiveConnectionType = "slow-2g" | "2g" | "3g" | "4g";
type ConnectionType = "bluetooth" | "cellular" | "ethernet" | "none" | "wifi" | "wimax" | "other" | "unknown";

type NetworkInformationLike = {
  effectiveType?: EffectiveConnectionType;
  saveData?: boolean;
  type?: ConnectionType;
};

function getConnection(): NetworkInformationLike | null {
  if (typeof navigator === "undefined") return null;

  const nav = navigator as Navigator & {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };

  return nav.connection ?? nav.mozConnection ?? nav.webkitConnection ?? null;
}

export function canPrefetchOnCurrentConnection(): boolean {
  const connection = getConnection();

  if (!connection) return false;
  if (connection.saveData) return false;
  if (connection.type === "cellular") return false;
  if (connection.type === "wifi" || connection.type === "ethernet") return true;
  if (connection.effectiveType) return connection.effectiveType === "4g";

  return false;
}