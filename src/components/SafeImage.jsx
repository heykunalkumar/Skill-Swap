import { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';

export function SafeImage({ src, alt, className = '', fallbackLabel }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-blue-50 via-white to-slate-100 border border-slate-200 text-slate-600 p-6 ${className}`}
        role="img"
        aria-label={alt}
      >
        <ArrowLeftRight className="w-8 h-8 text-blue-700 mb-2" aria-hidden="true" />
        <span className="text-sm font-medium text-slate-700 text-center">{fallbackLabel}</span>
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
