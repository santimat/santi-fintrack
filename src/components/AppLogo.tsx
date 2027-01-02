import { APP_NAME } from "@/lib/constants";

interface AppLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  className?: string;
}

const SIZES = {
  sm: { icon: 22, text: "text-[17px]" },
  md: { icon: 28, text: "text-[20px]" },
  lg: { icon: 38, text: "text-[24px]" },
} as const;

export function AppLogo({
  size = "md",
  showText = true,
  className = "",
}: AppLogoProps) {
  const { icon, text } = SIZES[size];

  return (
    <div
      className={`inline-flex items-center gap-2.5 select-none text-foreground ${className}`}
    >
      <svg
        width={icon}
        height={icon}
        viewBox="0 0 44 44"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="3" y="24" width="7" height="9" rx="1.6" fill="currentColor" />
        <rect x="13" y="16" width="7" height="17" rx="1.6" fill="currentColor" />
        <rect x="23" y="9" width="7" height="24" rx="1.6" fill="currentColor" />
        <rect
          x="33"
          y="3"
          width="7"
          height="30"
          rx="1.6"
          style={{ fill: "var(--brand-red)" }}
        />
        <rect
          x="3"
          y="36.5"
          width="37"
          height="3.5"
          rx="1.6"
          style={{ fill: "var(--muted)", opacity: 0.55 }}
        />
      </svg>

      {showText && (
        <span
          className={`${text} font-extrabold tracking-[-0.03em] leading-none text-current`}
        >
          {APP_NAME}
          <span className="text-brand-red">.</span>
        </span>
      )}
    </div>
  );
}
