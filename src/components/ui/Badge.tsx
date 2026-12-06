'use client';

import React from 'react';
import { clsx } from 'clsx';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
  size?: 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = 'primary',
  size = 'sm',
  children,
  ...props
}) => {
  const baseStyles = 'inline-flex items-center font-medium rounded-full border';

  const variants = {
    primary: 'bg-[var(--nv-accent-soft)] border-[#635BFF]/25 text-[var(--nv-accent-text)]',
    success: 'bg-[#12B76A]/10 border-[#12B76A]/25 text-[#12B76A]',
    warning: 'bg-[#F79009]/10 border-[#F79009]/25 text-[#F79009]',
    danger: 'bg-[#F04438]/10 border-[#F04438]/25 text-[#F04438]',
    neutral: 'bg-[var(--nv-surface-2)] border-[var(--nv-border)] text-[var(--nv-text-muted)]',
  };

  const sizes = {
    sm: 'text-[11px] px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5',
  };

  return (
    <span className={clsx(baseStyles, variants[variant], sizes[size], className)} {...props}>
      {children}
    </span>
  );
};
