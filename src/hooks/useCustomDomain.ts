import { useEffect, useState } from "react";
import { resolveCustomDomain, type CustomDomainResolution } from "@/lib/custom-domain-resolver";

let cache: { value: CustomDomainResolution | null; loaded: boolean } = { value: null, loaded: false };
let inflight: Promise<CustomDomainResolution | null> | null = null;

export function useCustomDomain() {
  const [state, setState] = useState<{ loading: boolean; resolution: CustomDomainResolution | null }>(
    () => ({ loading: !cache.loaded, resolution: cache.value }),
  );

  useEffect(() => {
    if (cache.loaded) return;
    if (!inflight) {
      inflight = resolveCustomDomain()
        .then((r) => { cache = { value: r, loaded: true }; return r; })
        .catch(() => { cache = { value: null, loaded: true }; return null; });
    }
    inflight.then((r) => setState({ loading: false, resolution: r }));
  }, []);

  return state;
}