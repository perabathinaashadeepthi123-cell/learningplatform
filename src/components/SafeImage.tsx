import { useState } from "react";
import { BookOpen } from "lucide-react";

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function SafeImage({ src, alt, className = "", fallbackLabel }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EFF6FF] via-[#F1F5F9] to-[#E2E8F0] text-[#475569] p-6 text-center ${className}`}
      >
        <BookOpen className="w-7 h-7 mb-2 text-[#1D4ED8]" strokeWidth={1.6} />
        {fallbackLabel && (
          <span className="text-sm font-medium text-[#1E293B]">{fallbackLabel}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
