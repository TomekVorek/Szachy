import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface SafeAvatarProps {
  src: string;
  alt: string;
  fallbackLabel?: string;
  className?: string;
}

export const SafeAvatar: React.FC<SafeAvatarProps> = ({
  src,
  alt,
  fallbackLabel = '?',
  className = 'w-12 h-12 rounded-xl',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`${className} bg-gradient-to-br from-amber-100 to-sky-100 border border-slate-200 flex items-center justify-center text-slate-700 font-display font-bold shrink-0`}
        aria-label={alt}
      >
        {fallbackLabel ? (
          <span>{fallbackLabel.slice(0, 2).toUpperCase()}</span>
        ) : (
          <Sparkles className="w-5 h-5 text-amber-600" />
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
      className={`${className} object-cover shrink-0 bg-slate-100`}
    />
  );
};
