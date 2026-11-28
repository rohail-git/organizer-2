"use client";

import { HTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "elevated" | "outlined";
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant = "default", children, ...props }, ref) => {
    const variants = {
      default: "bg-slate-900/50 border border-slate-800",
      elevated: "bg-slate-900/70 border border-slate-700 shadow-xl shadow-black/30",
      outlined: "bg-transparent border border-slate-700",
    };

    return (
      <div
        ref={ref}
        className={cn("rounded-xl overflow-hidden", variants[variant], className)}
        {...props}
      >
        {children}
      </div>
    );
  }
);

Card.displayName = "Card";

export const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, children, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("px-4 py-3 border-b border-slate-800", className)}
      {...props}
    >
      {children}
    </div>
  )
);
CardHeader.displayName = "CardHeader";

export const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, children, ...props }, ref) => (
    <div ref={ref} className={cn("px-4 py-4", className)} {...props}>
      {children}
    </div>
  )
);
CardContent.displayName = "CardContent";

// CardFooter reserved for future use
// export const CardFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
//   ({ className, children, ...props }, ref) => (
//     <div
//       ref={ref}
//       className={cn("px-4 py-3 border-t border-slate-800 bg-slate-900/30", className)}
//       {...props}
//     >
//       {children}
//     </div>
//   )
// );
// CardFooter.displayName = "CardFooter";