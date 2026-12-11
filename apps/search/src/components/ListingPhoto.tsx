import Image from "next/image";
import { USER_LISTING_SOURCE_ID } from "@/lib/constants";

function isNextImageRemoteHost(src: string): boolean {
  try {
    const { hostname } = new URL(src);
    return (
      hostname === "28hse.com" ||
      hostname.endsWith(".28hse.com") ||
      hostname === "squarefoot.com.hk" ||
      hostname.endsWith(".squarefoot.com.hk")
    );
  } catch {
    return false;
  }
}

export function shouldUseNativeListingPhoto(
  src: string,
  sourceId?: string
): boolean {
  if (sourceId === USER_LISTING_SOURCE_ID) return true;
  return !isNextImageRemoteHost(src);
}

interface ListingPhotoProps {
  src: string;
  alt: string;
  sourceId?: string;
  className?: string;
  fill?: boolean;
  sizes?: string;
  priority?: boolean;
}

export function ListingPhoto({
  src,
  alt,
  sourceId,
  className = "",
  fill,
  sizes,
  priority,
}: ListingPhotoProps) {
  const native = shouldUseNativeListingPhoto(src, sourceId);

  if (native) {
    if (fill) {
      return (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary user photo hosts
        <img
          src={src}
          alt={alt}
          className={`absolute inset-0 h-full w-full object-cover ${className}`.trim()}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
        />
      );
    }
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        className={className}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        referrerPolicy="no-referrer"
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill={fill}
      sizes={sizes}
      priority={priority}
      className={className}
    />
  );
}