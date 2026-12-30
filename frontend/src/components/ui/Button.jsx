import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F8C] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[#087F8C] text-white hover:bg-[#164E57]",
        destructive:
          "bg-[#B94C45] text-white hover:bg-[#9E3E38]",
        outline:
          "border border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#E4F1F2] hover:border-[#087F8C] hover:text-[#164E57]",
        secondary:
          "bg-[#E4F1F2] text-[#164E57] hover:bg-[#D1E7E9]",
        ghost:
          "text-[#334155] hover:bg-[#E4F1F2] hover:text-[#164E57]",
        link:
          "text-[#087F8C] underline-offset-4 hover:underline",
        gradient:
          "bg-[#164E57] text-white font-semibold hover:bg-[#087F8C]",
        cyber:
          "bg-[#164E57] text-white font-semibold hover:bg-[#087F8C]"
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-11 rounded-md px-6 text-sm",
        icon: "h-9 w-9 min-h-[36px] min-w-[36px] p-2",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const Button = React.forwardRef(({ className, variant, size, asChild = false, ...props }, ref) => {
  return (
    <button
      className={cn(buttonVariants({ variant, size, className }))}
      ref={ref}
      {...props}
    />
  );
});

Button.displayName = "Button";

export { Button, buttonVariants };
