import { memo } from "react";
import { hexToRgb } from "@/contexts/MenuThemeContext";

interface Props {
  bannerUrl?: string | null;
  primaryColor: string;
  alt?: string;
}

/**
 * Banner component optimized for LCP:
 * - explicit aspect ratio (no CLS)
 * - eager + high fetch priority
 * - sizes attr so mobile picks the right resolution
 */
function RestaurantBannerImpl({ bannerUrl, primaryColor, alt = "" }: Props) {
  return (
    <div
      className="h-40 md:h-56 overflow-hidden"
      style={{
        background: `linear-gradient(to right, rgba(${hexToRgb(primaryColor)}, 0.15), rgba(${hexToRgb(primaryColor)}, 0.05))`,
      }}
    >
      {bannerUrl && (
        <img
          src={bannerUrl}
          alt={alt}
          width={1200}
          height={675}
          sizes="(max-width: 896px) 100vw, 896px"
          loading="eager"
          decoding="async"
          {...({ fetchpriority: "high" } as any)}
          className="w-full h-full object-cover"
        />
      )}
    </div>
  );
}

export const RestaurantBanner = memo(RestaurantBannerImpl);
