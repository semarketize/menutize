import { useNavigate } from "react-router-dom";
import useEmblaCarousel from "embla-carousel-react";
import { useActiveMenuBanners, trackBannerClick } from "@/hooks/useMenuBanners";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface PromoBannerCarouselProps {
  restaurantId: string | undefined;
  onProductClick?: (productId: string) => void;
}

function isInternalLink(href: string): boolean {
  return href.startsWith("/");
}

function isSafeLink(href: string): boolean {
  if (!href) return false;
  const trimmed = href.trim().toLowerCase();
  if (trimmed.startsWith("javascript:")) return false;
  return trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/");
}

export function PromoBannerCarousel({ restaurantId, onProductClick }: PromoBannerCarouselProps) {
  const { data: banners, isLoading } = useActiveMenuBanners(restaurantId);
  const navigate = useNavigate();

  const hasMultiple = (banners?.length ?? 0) > 1;

  const [emblaRef] = useEmblaCarousel({
    loop: hasMultiple,
    align: "start",
    containScroll: hasMultiple ? false : "trimSnaps",
    dragFree: false,
  });

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 mt-3">
        <Skeleton className="w-full rounded-xl" style={{ aspectRatio: "16/6" }} />
      </div>
    );
  }

  if (!banners || banners.length === 0) return null;

  const handleLinkClick = (link: string) => {
    if (!isSafeLink(link)) return;
    if (isInternalLink(link)) {
      navigate(link);
    } else {
      window.location.href = link;
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 mt-3">
      <div className="relative">
        <div className="overflow-hidden rounded-xl cursor-grab active:cursor-grabbing" ref={emblaRef}>
          {/* Track: negative margin compensates for slide left padding, creating consistent gap */}
          <div className="flex -ml-3">
            {banners.map((banner, idx) => {
              const hasProduct = !!banner.product_id && !!onProductClick;
              const hasLink = !!banner.link_url && isSafeLink(banner.link_url);
              const clickable = hasProduct || hasLink;

              const onClick = () => {
                if (restaurantId) {
                  trackBannerClick(banner.id, restaurantId);
                }
                if (hasProduct && onProductClick && banner.product_id) {
                  onProductClick(banner.product_id);
                } else if (hasLink && banner.link_url) {
                  handleLinkClick(banner.link_url);
                }
              };

              return (
                <div
                  key={banner.id}
                  className={cn(
                    "relative shrink-0 grow-0 pl-3",
                    hasMultiple
                      ? "basis-[88%] sm:basis-[90%] md:basis-[75%]"
                      : "basis-full",
                  )}
                >
                  <button
                    type="button"
                    onClick={onClick}
                    disabled={!clickable}
                    aria-label={banner.title || `Banner promocional ${idx + 1}`}
                    className={cn(
                      "block w-full overflow-hidden rounded-xl bg-gray-100 focus:outline-none",
                      clickable
                        ? "cursor-pointer transition-transform active:scale-[0.99]"
                        : "cursor-default",
                    )}
                    style={{ aspectRatio: "16/6" }}
                  >
                    <img
                      src={banner.image_url}
                      alt={banner.title || `Promoção ${idx + 1}`}
                      loading={idx === 0 ? "eager" : "lazy"}
                      decoding="async"
                      draggable={false}
                      className="w-full h-full object-cover pointer-events-none select-none"
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Subtle right-edge fade hinting at more content (only when multiple) */}
        {hasMultiple && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 h-full w-6 rounded-r-xl bg-gradient-to-l from-black/5 to-transparent"
          />
        )}
      </div>
    </div>
  );
}
