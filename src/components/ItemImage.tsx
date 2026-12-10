import { useState } from 'react';
import { PackageSearch } from 'lucide-react';

interface ItemImageProps {
  src?: string;
  alt: string;
  title?: string;
  className?: string;
  aspectClass?: string;
}

export function ItemImage({
  src,
  alt,
  title,
  className = '',
  aspectClass = 'aspect-[4/3]',
}: ItemImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${aspectClass} w-full bg-gradient-to-br from-blue-50 via-slate-50 to-slate-100 border-b border-slate-200 flex flex-col items-center justify-center p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-blue-700 mb-2">
          <PackageSearch className="w-5 h-5" aria-hidden="true" />
        </div>
        <span className="text-xs font-medium text-slate-600 line-clamp-1 max-w-[200px]">
          {title || 'No photograph attached'}
        </span>
      </div>
    );
  }

  return (
    <div className={`${aspectClass} w-full overflow-hidden bg-slate-100 ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
      />
    </div>
  );
}
