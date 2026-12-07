/* eslint-disable @next/next/no-img-element -- static export serves images unoptimized */
import { imageSrcSet, imageUrl, siteImages, type SiteImageKey } from "@/config/images";
import { cn } from "@/lib/utils";

interface PhotoProps {
  image: SiteImageKey;
  /** Width / height ratio used to crop the image on the CDN. */
  aspect?: number;
  /** `sizes` attribute describing the rendered width. */
  sizes?: string;
  /** Load immediately (above the fold). */
  priority?: boolean;
  /**
   * For an above-the-fold photo that is only shown at some screen sizes: a media query for
   * the sizes where it is visible. The photo is then preloaded at high priority on those
   * screens only, and the <img> itself stays lazy so screens where it is hidden by CSS
   * never download it.
   */
  preloadMedia?: string;
  /** Empty alt for decorative use. */
  decorative?: boolean;
  className?: string;
  imgClassName?: string;
}

const WIDTHS = [480, 768, 1080, 1440, 1920] as const;

/** A responsive, CDN-cropped photo from `src/config/images.ts`. */
export function Photo({
  image,
  aspect,
  sizes = "100vw",
  priority = false,
  preloadMedia,
  decorative = false,
  className,
  imgClassName,
}: PhotoProps) {
  const { alt } = siteImages[image];
  // Intrinsic size hints; the rendered size comes from CSS (object-fit: cover).
  const width = 1200;
  const height = Math.round(width / (aspect ?? 16 / 9));
  const src = imageUrl(image, width, aspect ? height : undefined);
  const srcSet = imageSrcSet(image, WIDTHS, aspect);
  const eager = priority && !preloadMedia;
  return (
    <div className={cn("photo", className)}>
      {preloadMedia && (
        <link
          rel="preload"
          as="image"
          href={src}
          imageSrcSet={srcSet}
          imageSizes={sizes}
          media={preloadMedia}
          fetchPriority="high"
        />
      )}
      <img
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        width={width}
        height={height}
        alt={decorative ? "" : alt}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={priority || preloadMedia ? "high" : undefined}
        decoding="async"
        className={imgClassName}
      />
    </div>
  );
}

export default Photo;
