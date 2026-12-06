'use client';

import React from 'react';
import { clsx } from 'clsx';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'circular' | 'rectangular' | 'card';
}

export const Skeleton: React.FC<SkeletonProps> = ({
  className,
  variant = 'rectangular',
  ...props
}) => {
  const baseStyles = 'animate-pulse bg-slate-800/80 rounded-xl';

  const variants = {
    text: 'h-4 w-full rounded-md',
    circular: 'rounded-full',
    rectangular: 'h-24 w-full',
    card: 'h-36 w-full rounded-2xl border border-slate-800/80',
  };

  return (
    <div
      aria-hidden="true"
      className={clsx(baseStyles, variants[variant], className)}
      {...props}
    />
  );
};
