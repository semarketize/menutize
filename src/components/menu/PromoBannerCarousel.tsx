import { useEffect, useRef, useState, useCallback } from "react";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import { useNavigate } from "react-router-dom";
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

  const autoplay = useRef(
    Autoplay({ delay: 5000, stopOnInteraction: false, stopOnMouseEnter: true }),
  );

  const [emblaRef, emblaApi] = useEmblaCarousel(
    { loop: true, align: "start", containScroll: "trimSnaps" },
    [autoplay.current],
  );

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [scrollSnaps, setScrollSnaps] = useState<number[]>([]);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setSelectedIndex(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    setScrollSnaps(emblaApi.scrollSnapList());
    onSelect();
    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi, onSelect]);

  const scrollTo = useCallback(
    (index: number) => emblaApi?.scrollTo(index),
    [emblaApi],
  );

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
      <div className="overflow-hidden rounded-xl" ref={emblaRef}>
        <div className="flex">
          {banners.map((banner, idx) => {
            const hasProduct = !!banner.product_id && !!onProductClick;
            const hasLink = !!banner.link_url && isSafeLink(banner.link_url);
            const clickable = hasProduct || hasLink;

            const onClick = () => {
              // Fire-and-forget tracking; never await so UX stays instant
              if (clickable) trackBannerClick(banner.id, banner.restaurant_id);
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
                  "relative shrink-0 grow-0 pr-2 last:pr-0",
                  // ~92% width to reveal next slide on the right
                  "basis-[92%] sm:basis-[94%]",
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
                    className="w-full h-full object-cover"
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dots */}
      {scrollSnaps.length > 1 && (
        <div className="flex justify-center gap-1.5 mt-2">
          {scrollSnaps.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => scrollTo(idx)}
              aria-label={`Ir para banner ${idx + 1}`}
              className={cn(
                "h-1.5 rounded-full transition-all",
                idx === selectedIndex ? "w-6 bg-gray-800" : "w-1.5 bg-gray-300",
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
