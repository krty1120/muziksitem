import { useState } from "react";
import { Disc3 } from "lucide-react";

interface CoverArtProps {
  src?: string;
  title: string;
  accentTone?: string;
  sizeClass?: string;
  isPlaying?: boolean;
}

export function CoverArt({
  src,
  title,
  accentTone = "#5A3A28",
  sizeClass = "w-12 h-12",
  isPlaying = false,
}: CoverArtProps) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <div className={`${sizeClass} relative shrink-0 overflow-hidden rounded-lg bg-[#0D0C0C] border border-white/10`}>
        <img
          src={src}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
        {isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <div className="flex items-end gap-0.5 h-3.5">
              <span className="w-0.5 h-full bg-[#9E7358] rounded-full origin-bottom animate-eq-1" />
              <span className="w-0.5 h-full bg-[#9E7358] rounded-full origin-bottom animate-eq-2" />
              <span className="w-0.5 h-full bg-[#9E7358] rounded-full origin-bottom animate-eq-3" />
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} relative shrink-0 overflow-hidden rounded-lg border border-white/10 flex items-center justify-center`}
      style={{
        background: `radial-gradient(circle at 30% 25%, ${accentTone}55 0%, #121010 62%, #070606 100%)`,
      }}
      aria-label={title}
    >
      <svg
        viewBox="0 0 64 64"
        className="w-[74%] h-[74%] text-white/20"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="32" cy="32" r="26" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="32" cy="32" r="18" stroke="currentColor" strokeWidth="0.9" strokeDasharray="3 3" />
        <circle cx="32" cy="32" r="9" stroke="#8C5E44" strokeOpacity="0.75" strokeWidth="1.4" />
        <circle cx="32" cy="32" r="2.5" fill="#8C5E44" fillOpacity="0.9" />
      </svg>
      {isPlaying ? (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50">
          <div className="flex items-end gap-0.5 h-3.5">
            <span className="w-0.5 h-full bg-[#9E7358] rounded-full origin-bottom animate-eq-1" />
            <span className="w-0.5 h-full bg-[#9E7358] rounded-full origin-bottom animate-eq-2" />
            <span className="w-0.5 h-full bg-[#9E7358] rounded-full origin-bottom animate-eq-3" />
          </div>
        </div>
      ) : (
        <Disc3 className="sr-only" />
      )}
    </div>
  );
}
