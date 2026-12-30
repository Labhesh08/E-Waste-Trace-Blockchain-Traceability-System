import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  "inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#087F8C] focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-[#CBD5E1] bg-[#F1F0EB] text-[#334155]",
        emerald:
          "border-[#9ED0D5] bg-[#E4F1F2] text-[#164E57]",
        teal:
          "border-[#087F8C]/30 bg-[#E4F1F2] text-[#087F8C]",
        cyan:
          "border-[#9ED0D5] bg-[#E4F1F2] text-[#164E57]",
        amber:
          "border-[#D99A25]/40 bg-[#FDF6E7] text-[#8F6412]",
        purple:
          "border-[#CBD5E1] bg-slate-100 text-[#334155]",
        rose:
          "border-[#B94C45]/40 bg-[#FBECEB] text-[#B94C45]",
        outline:
          "border-[#CBD5E1] text-[#334155] bg-transparent",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function Badge({ className, variant, ...props }) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
