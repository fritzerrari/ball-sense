import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-[15px] font-semibold tracking-wide ring-offset-background transition-all active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 font-display",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-[0_8px_20px_-10px_hsl(var(--primary)/0.8)] hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-muted hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        hero: "bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_0_20px_hsl(160_84%_32%/0.2)] hover:shadow-[0_0_30px_hsl(160_84%_32%/0.3)]",
        heroOutline: "border border-primary/40 text-primary hover:bg-primary/10 hover:border-primary/60",
        tracking: "bg-primary text-primary-foreground text-lg py-6 px-8 rounded-xl font-bold hover:bg-primary/90 shadow-[0_0_20px_hsl(160_84%_32%/0.2)]",
        trackingDanger: "bg-destructive text-destructive-foreground text-lg py-6 px-8 rounded-xl font-bold hover:bg-destructive/90",
      },
      size: {
        default: "h-11 px-4 py-2 md:h-10",
        sm: "h-11 rounded-lg px-3 md:h-9",
        lg: "h-12 rounded-lg px-8 md:h-11",
        xl: "h-14 rounded-xl px-10 text-base",
        icon: "h-11 w-11 md:h-10 md:w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
