'use client';

import React from 'react';
import { clsx } from 'clsx';
import { Button } from './Button';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionIcon?: React.ReactNode;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  actionIcon,
  secondaryActionLabel,
  onSecondaryAction,
  className,
}) => {
  return (
    <div
      role="status"
      className={clsx(
        'bg-[var(--nv-surface)] border border-[var(--nv-border)] rounded-2xl p-8 sm:p-12 text-center flex flex-col items-center justify-center space-y-3 shadow-[var(--nv-shadow-sm)]',
        className
      )}
    >
      {icon && (
        <div
          className="w-12 h-12 rounded-2xl bg-[var(--nv-accent-soft)] border border-[#635BFF]/15 flex items-center justify-center text-[#635BFF] mb-1"
          aria-hidden="true"
        >
          {icon}
        </div>
      )}

      <h3 className="text-base font-semibold text-[var(--nv-text)] tracking-tight">{title}</h3>

      {description && (
        <p className="text-sm text-[var(--nv-text-muted)] max-w-md leading-relaxed">{description}</p>
      )}

      {(actionLabel || secondaryActionLabel) && (
        <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
          {actionLabel && onAction && (
            <Button onClick={onAction} leftIcon={actionIcon} size="md">
              {actionLabel}
            </Button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <Button onClick={onSecondaryAction} variant="secondary" size="md">
              {secondaryActionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
