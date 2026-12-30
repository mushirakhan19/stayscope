import { useState } from 'react';
import { Building2 } from 'lucide-react';

interface PropertyImageProps {
  src?: string;
  alt: string;
  className?: string;
  cityLabel?: string;
}

export function PropertyImage({ src, alt, className = 'w-full h-full object-cover', cityLabel }: PropertyImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-200/70 to-[#F8FAFC] text-[#64748B] p-6 ${className}`}>
        <Building2 className="w-7 h-7 mb-2 text-[#2563EB]/70" strokeWidth={1.5} />
        <span className="text-xs font-medium text-slate-600 text-center max-w-[180px]">
          {cityLabel || alt}
        </span>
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
