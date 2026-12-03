import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-xs font-medium w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive transition-[color,box-shadow] overflow-hidden",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-ink text-paper-hi [a&]:hover:bg-wine",
        secondary:
          "border-transparent bg-paper-deep text-ink [a&]:hover:bg-line",
        destructive:
          "border-transparent bg-status-sell/10 text-status-sell [a&]:hover:bg-status-sell/15 focus-visible:ring-destructive/20",
        outline:
          "border-line text-foreground [a&]:hover:bg-paper-deep",
        wine: "border-transparent bg-wine/10 text-wine",
        sell: "border-transparent bg-status-sell/10 text-status-sell",
        stable: "border-transparent bg-status-stable/10 text-status-stable",
        amber: "border-transparent bg-status-amber/10 text-status-amber",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span"

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
