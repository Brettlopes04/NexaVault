'use client';

import React from 'react';
import { clsx } from 'clsx';

interface NexaVaultLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

export const NexaVaultLogo: React.FC<NexaVaultLogoProps> = ({
  size = 'md',
  showWordmark = true,
  subtitle,
  className,
}) => {
  const boxSize = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const titleSize = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-[15px]';

  return (
    <div className={clsx('inline-flex items-center gap-2.5 select-none', className)}>
      <div
        className={clsx(
          boxSize,
          'rounded-xl flex items-center justify-center shrink-0 shadow-sm relative overflow-hidden'
        )}
        style={{
          background: 'linear-gradient(135deg, #4338CA 0%, #635BFF 55%, #3B82F6 100%)',
        }}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="w-[58%] h-[58%] text-white"
          aria-hidden="true"
        >
          {/* Outer geometric vault shield */}
          <path
            d="M12 2.5L4.5 5.8V11.6C4.5 16.55 7.7 20.9 12 22C16.3 20.9 19.5 16.55 19.5 11.6V5.8L12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Inner vault core */}
          <rect
            x="9"
            y="8.75"
            width="6"
            height="6"
            rx="1.5"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <circle cx="12" cy="11.75" r="1.1" fill="currentColor" />
        </svg>
      </div>
      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span className={clsx(titleSize, 'font-semibold tracking-tight text-[var(--nv-text)]')}>
            Nexa<span className="text-[#635BFF]">Vault</span>
          </span>
          {subtitle && (
            <span className="text-[10px] font-medium text-[var(--nv-text-muted)] tracking-wide mt-0.5">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
