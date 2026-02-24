import { cn } from "@/lib/utils";
import React from "react";

export function FeaturesSectionWithHoverEffects({
  features,
}: {
  features: {
    title: string;
    description: string;
    icon: React.ReactNode;
  }[];
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 relative z-10 py-10 max-w-7xl mx-auto">
      {features.map((feature, index) => (
        <Feature key={feature.title} {...feature} index={index} />
      ))}
    </div>
  );
}

const Feature = ({
  title,
  description,
  icon,
  index,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  index: number;
}) => {
  return (
    <div
      className={cn(
        "flex flex-col lg:border-r py-10 relative group/feature cursor-pointer",
        "border-white/[0.08]",
        (index === 0 || index === 4) && "lg:border-l",
        index < 4 && "lg:border-b"
      )}
    >
      {/* Hover gradient overlay */}
      <div
        className={cn(
          "opacity-0 group-hover/feature:opacity-100 transition-opacity duration-300 absolute inset-0 h-full w-full pointer-events-none",
          index < 4
            ? "bg-gradient-to-t from-wine/[0.08] via-wine/[0.03] to-transparent"
            : "bg-gradient-to-b from-wine/[0.08] via-wine/[0.03] to-transparent"
        )}
      />

      {/* Icon */}
      <div className="mb-4 relative z-10 px-10 text-white/40 group-hover/feature:text-gold transition-colors duration-300">
        {icon}
      </div>

      {/* Title with animated left bar */}
      <div className="text-lg font-bold mb-2 relative z-10 px-10">
        <div className="absolute left-0 inset-y-0 h-6 group-hover/feature:h-8 w-1 rounded-tr-full rounded-br-full bg-white/[0.08] group-hover/feature:bg-gold transition-all duration-300 origin-center" />
        <span className="group-hover/feature:translate-x-2 transition-transform duration-300 inline-block text-white">
          {title}
        </span>
      </div>

      {/* Description */}
      <p className="text-sm text-white/40 group-hover/feature:text-white/60 max-w-xs relative z-10 px-10 transition-colors duration-300">
        {description}
      </p>
    </div>
  );
};
