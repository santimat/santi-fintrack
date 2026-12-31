import {
  BookOpen,
  Briefcase,
  Camera,
  Car,
  Cloud,
  Code2,
  Dumbbell,
  Film,
  Gamepad2,
  GraduationCap,
  Headphones,
  HeartPulse,
  Home,
  Mail,
  Music,
  Newspaper,
  Repeat,
  Server,
  Shield,
  Smartphone,
  Sparkles,
  Tv,
  Wifi,
  Zap,
} from "lucide-react";
import { resolveSubscriptionVisual, type Subscription } from "@/lib/subscriptions";

export function SubscriptionLucideIcon({
  iconKey,
  className = "h-4 w-4",
  strokeWidth = 2,
}: {
  iconKey: string;
  className?: string;
  strokeWidth?: number;
}) {
  switch (iconKey) {
    case "dumbbell":
      return <Dumbbell className={className} strokeWidth={strokeWidth} />;
    case "tv":
      return <Tv className={className} strokeWidth={strokeWidth} />;
    case "music":
      return <Music className={className} strokeWidth={strokeWidth} />;
    case "cloud":
      return <Cloud className={className} strokeWidth={strokeWidth} />;
    case "sparkles":
      return <Sparkles className={className} strokeWidth={strokeWidth} />;
    case "gamepad-2":
      return <Gamepad2 className={className} strokeWidth={strokeWidth} />;
    case "wifi":
      return <Wifi className={className} strokeWidth={strokeWidth} />;
    case "newspaper":
      return <Newspaper className={className} strokeWidth={strokeWidth} />;
    case "shield":
      return <Shield className={className} strokeWidth={strokeWidth} />;
    case "graduation-cap":
      return <GraduationCap className={className} strokeWidth={strokeWidth} />;
    case "heart-pulse":
      return <HeartPulse className={className} strokeWidth={strokeWidth} />;
    case "server":
      return <Server className={className} strokeWidth={strokeWidth} />;
    case "smartphone":
      return <Smartphone className={className} strokeWidth={strokeWidth} />;
    case "film":
      return <Film className={className} strokeWidth={strokeWidth} />;
    case "book-open":
      return <BookOpen className={className} strokeWidth={strokeWidth} />;
    case "headphones":
      return <Headphones className={className} strokeWidth={strokeWidth} />;
    case "car":
      return <Car className={className} strokeWidth={strokeWidth} />;
    case "home":
      return <Home className={className} strokeWidth={strokeWidth} />;
    case "zap":
      return <Zap className={className} strokeWidth={strokeWidth} />;
    case "briefcase":
      return <Briefcase className={className} strokeWidth={strokeWidth} />;
    case "camera":
      return <Camera className={className} strokeWidth={strokeWidth} />;
    case "code-2":
      return <Code2 className={className} strokeWidth={strokeWidth} />;
    case "mail":
      return <Mail className={className} strokeWidth={strokeWidth} />;
    default:
      return <Repeat className={className} strokeWidth={strokeWidth} />;
  }
}

export function ServiceBrandLogo({
  serviceKey,
  className = "h-5 w-5",
}: {
  serviceKey: string;
  className?: string;
}) {
  switch (serviceKey) {
    case "chatgpt":
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-foreground`} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a4.5 4.5 0 0 0-3.9 2.25l-.4.7A4.5 4.5 0 0 0 5 11.4l.15.65A4.5 4.5 0 0 0 6.8 18.6l.65.4A4.5 4.5 0 0 0 13.7 20l.5-.45a4.5 4.5 0 0 0 4.6-4.75l-.1-.7a4.5 4.5 0 0 0-1.6-6.2l-.6-.35A4.5 4.5 0 0 0 12 3Z" />
          <path d="m12 7.5 3.9 2.25v4.5L12 16.5l-3.9-2.25v-4.5Z" />
        </svg>
      );
    case "netflix":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M6.5 3h3.2v18H6.5V3Z" fill="#B20710" />
          <path d="M14.3 3h3.2v18h-3.2V3Z" fill="#B20710" />
          <path d="M6.5 3h3.3l7.7 18h-3.3L6.5 3Z" fill="#E50914" />
        </svg>
      );
    case "spotify":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10.5" fill="#1DB954" />
          <path d="M7.2 9.4c3.4-.95 7.25-.62 10.1 1.05M7.9 12.6c2.75-.78 5.95-.52 8.25.88M8.6 15.6c2.15-.55 4.6-.35 6.45.72" fill="none" stroke="#FFFFFF" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="2" y="5" width="20" height="14" rx="4.2" fill="#FF0000" />
          <path d="M10 9.1 15.4 12 10 14.9V9.1Z" fill="#FFFFFF" />
        </svg>
      );
    case "icloud":
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-foreground`} fill="currentColor" aria-hidden="true">
          <path d="M16.36 12.6c-.02-2.1 1.72-3.12 1.8-3.17-.98-1.44-2.51-1.63-3.05-1.66-1.29-.13-2.53.77-3.19.77-.66 0-1.67-.75-2.76-.73-1.41.02-2.72.83-3.44 2.1-1.48 2.57-.38 6.37 1.05 8.45.71 1.02 1.54 2.16 2.64 2.12 1.06-.04 1.46-.68 2.75-.68 1.28 0 1.65.68 2.76.66 1.14-.02 1.87-1.03 2.56-2.06.82-1.18 1.15-2.34 1.16-2.4-.03-.01-2.26-.87-2.28-3.4ZM14.3 6.35c.59-.72.99-1.7.88-2.7-.85.04-1.9.57-2.51 1.28-.54.62-1.03 1.63-.9 2.59.95.07 1.93-.48 2.53-1.17Z" />
        </svg>
      );
    case "claude":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4M8.5 3.8l7 16.4M15.5 3.8l-7 16.4" stroke="#D97757" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case "figma":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M8.5 3H12v6H8.5a3 3 0 1 1 0-6Z" fill="#F24E1E" />
          <path d="M12 3h3.5a3 3 0 1 1 0 6H12V3Z" fill="#FF7262" />
          <path d="M15.5 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z" fill="#1ABCFE" />
          <path d="M8.5 9H12v6H8.5a3 3 0 1 1 0-6Z" fill="#A259FF" />
          <path d="M8.5 15H12v3a3 3 0 1 1-3.5-3Z" fill="#0ACF83" />
        </svg>
      );
    case "disney":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#113CCF" />
          <path d="M8.5 15.5c1.8-5.5 4.2-7.5 6.8-6.4 1.6.7 1.8 2.8.5 4.1-1.3 1.2-3.4 1.2-4.6.4" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M16.8 6.5v3M15.3 8h3" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "prime-video":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="4" fill="#00A8E1" />
          <path d="M6.5 14.5c3 2.1 7.9 2.1 11 0" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
          <path d="m16.2 13.4 1.8 1-1.1 1.7" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "max":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="4" fill="#002BE7" />
          <text x="12" y="15.2" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="800" fontFamily="system-ui, sans-serif">
            max
          </text>
        </svg>
      );
    case "google-one":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M13 5v14" stroke="#4285F4" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M8.5 9.2 13 5" stroke="#EA4335" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M13 19h2" stroke="#34A853" strokeWidth="3.2" strokeLinecap="round" opacity="0.9" />
          <circle cx="8.5" cy="9.2" r="2.1" fill="#FBBC05" />
        </svg>
      );
    case "github":
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-foreground`} fill="currentColor" aria-hidden="true">
          <path d="M12 2.2a9.8 9.8 0 0 0-3.1 19.1c.49.09.67-.21.67-.47v-1.66c-2.73.59-3.3-1.16-3.3-1.16-.45-1.14-1.09-1.44-1.09-1.44-.89-.61.07-.6.07-.6.98.07 1.5 1.01 1.5 1.01.87 1.5 2.29 1.07 2.85.82.09-.63.34-1.07.62-1.31-2.18-.25-4.47-1.09-4.47-4.85 0-1.07.38-1.95 1.01-2.64-.1-.25-.44-1.25.1-2.6 0 0 .82-.26 2.69 1.01a9.35 9.35 0 0 1 4.9 0c1.87-1.27 2.69-1.01 2.69-1.01.54 1.35.2 2.35.1 2.6.63.69 1.01 1.57 1.01 2.64 0 3.77-2.29 4.6-4.48 4.84.35.31.67.91.67 1.83v2.72c0 .26.18.57.68.47A9.8 9.8 0 0 0 12 2.2Z" />
        </svg>
      );
    case "notion":
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-foreground`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
          <path d="M8.5 16V8l7 8V8" strokeLinecap="round" />
        </svg>
      );
    case "microsoft":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="3" y="3" width="8.3" height="8.3" rx="1" fill="#F25022" />
          <rect x="12.7" y="3" width="8.3" height="8.3" rx="1" fill="#7FBA00" />
          <rect x="3" y="12.7" width="8.3" height="8.3" rx="1" fill="#00A4EF" />
          <rect x="12.7" y="12.7" width="8.3" height="8.3" rx="1" fill="#FFB900" />
        </svg>
      );
    case "adobe":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="2" y="3" width="20" height="18" rx="3.5" fill="#FA0F00" />
          <path d="M13.7 6.8h4.1v10.4l-4.1-10.4ZM10.3 6.8H6.2v10.4l4.1-10.4ZM12 10.6l2.6 6.6h-1.8l-.8-2.1h-1.7L12 10.6Z" fill="#FFFFFF" />
        </svg>
      );
    case "canva":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#00C4CC" />
          <path d="M15.4 9.5a4 4 0 1 0 .2 5.4" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case "dropbox":
      return (
        <svg viewBox="0 0 24 24" className={className} fill="#0061FF" aria-hidden="true">
          <path d="M7.5 4 2.5 7.2 7.5 10.5 12 7.2 7.5 4ZM16.5 4 12 7.2 16.5 10.5 21.5 7.2 16.5 4ZM2.5 13.7 7.5 17 12 13.7 7.5 10.5 2.5 13.7ZM16.5 10.5 12 13.7 16.5 17 21.5 13.7 16.5 10.5ZM7.5 18.2 12 21.2 16.5 18.2 12 15 7.5 18.2Z" />
        </svg>
      );
    case "crunchyroll":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#F47521" />
          <circle cx="13.2" cy="12.8" r="6.2" fill="#FFFFFF" />
          <circle cx="14.5" cy="12.5" r="3.6" fill="#F47521" />
          <circle cx="15.8" cy="11.2" r="1.4" fill="#FFFFFF" />
        </svg>
      );
    case "playstation":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="4" fill="#003791" />
          <path d="M10.2 17V7.4l4.1 1.3c1.6.5 2.3 1.5 2.3 3 0 1.4-.9 2.3-2.5 2.3h-1.8" fill="none" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M6.8 15.6c2.5.9 5.9 1.2 10.4-.2" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "xbox":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#107C10" />
          <path d="M6.6 6.8c2.1 1.5 4.1 3.7 5.4 5.9 1.3-2.2 3.3-4.4 5.4-5.9M7.2 17.5c1.3-2.5 3-4.7 4.8-6.3 1.8 1.6 3.5 3.8 4.8 6.3" fill="none" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    default:
      return <Repeat className={`${className} text-foreground`} strokeWidth={2} />;
  }
}

const AVATAR_SIZE_CLASSES = {
  xs: {
    box: "h-[26px] w-[26px] rounded-[8px]",
    logo: "h-[15px] w-[15px]",
    lucide: "h-[13px] w-[13px]",
  },
  sm: {
    box: "h-[30px] w-[30px] rounded-[9px]",
    logo: "h-[17px] w-[17px]",
    lucide: "h-[15px] w-[15px]",
  },
  md: {
    box: "h-[38px] w-[38px] sm:h-[42px] sm:w-[42px] rounded-[12px] sm:rounded-[13px]",
    logo: "h-[22px] w-[22px] sm:h-[24px] sm:w-[24px]",
    lucide: "h-[18px] w-[18px] sm:h-[20px] sm:w-[20px]",
  },
  lg: {
    box: "h-11 w-11 sm:h-12 sm:w-12 rounded-[14px] sm:rounded-[15px]",
    logo: "h-6 w-6 sm:h-7 sm:w-7",
    lucide: "h-5 w-5 sm:h-6 sm:w-6",
  },
} as const;

export function SubscriptionAvatar({
  subscription,
  size = "md",
  className = "",
}: {
  subscription: Pick<Subscription, "name" | "service_key" | "icon">;
  size?: keyof typeof AVATAR_SIZE_CLASSES;
  className?: string;
}) {
  const visual = resolveSubscriptionVisual(subscription);
  const sz = AVATAR_SIZE_CLASSES[size];

  if (visual.kind === "brand") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center bg-surface border border-border shadow-[0_2px_6px_rgba(74,62,54,0.05)] dark:shadow-[0_2px_6px_rgba(12,10,9,0.22)] ${sz.box} ${className}`}
      >
        <ServiceBrandLogo serviceKey={visual.serviceKey} className={sz.logo} />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-foreground text-background shadow-[0_2px_6px_rgba(74,62,54,0.10)] ${sz.box} ${className}`}
    >
      <SubscriptionLucideIcon iconKey={visual.iconKey} className={sz.lucide} />
    </span>
  );
}
