import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// shadcn-shaped button on Jollimo's palette. Rounded, a touch of weight, calm.
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:pointer-events-none disabled:opacity-40 active:scale-[0.98] no-underline cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-ink text-paper shadow-sm hover:bg-ink-soft",
        accent: "bg-accent text-white shadow-sm hover:bg-accent-deep",
        outline: "border border-rule bg-paper text-ink hover:bg-shade hover:border-ink/30",
        ghost: "text-ink hover:bg-shade",
        late: "border border-late text-late bg-paper hover:bg-late-soft",
      },
      size: {
        default: "min-h-12 px-5 text-[0.95rem]",
        sm: "min-h-9 px-3.5 text-sm rounded-lg",
        lg: "min-h-14 px-8 text-lg",
        icon: "h-10 w-10 rounded-lg",
      },
    },
    defaultVariants: { variant: "outline", size: "default" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
});
Button.displayName = "Button";

export { Button, buttonVariants };
