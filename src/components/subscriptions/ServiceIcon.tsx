"use client";

import { useState } from "react";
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
import {
  POPULAR_SERVICE_BY_KEY,
  resolveSubscriptionVisual,
  SUBSCRIPTION_LOGO_KEYS,
  type Subscription,
} from "@/lib/subscriptions";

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
  const [failedKey, setFailedKey] = useState<string | null>(null);

  if (SUBSCRIPTION_LOGO_KEYS.has(serviceKey) && failedKey !== serviceKey) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={`/icons/subscriptions/${serviceKey}.webp`}
        alt=""
        width={96}
        height={96}
        loading="lazy"
        decoding="async"
        onError={() => setFailedKey(serviceKey)}
        className="h-full w-full object-cover rounded-[inherit]"
      />
    );
  }

  const svc = POPULAR_SERVICE_BY_KEY.get(serviceKey);
  if (svc) {
    const initial = svc.name.trim().charAt(0).toUpperCase() || "?";
    return (
      <span
        className="inline-flex h-full w-full items-center justify-center rounded-[inherit] text-[12px] font-bold text-white"
        style={{ backgroundColor: svc.color }}
        aria-hidden="true"
      >
        {initial}
      </span>
    );
  }

  return <Repeat className={`${className} text-foreground`} strokeWidth={2} />;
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
    const hasLogo = SUBSCRIPTION_LOGO_KEYS.has(visual.serviceKey);
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-surface border border-border shadow-[0_2px_6px_rgba(74,62,54,0.05)] dark:shadow-[0_2px_6px_rgba(12,10,9,0.22)] ${hasLogo ? "p-0" : ""} ${sz.box} ${className}`}
      >
        <ServiceBrandLogo
          serviceKey={visual.serviceKey}
          className={hasLogo ? "h-full w-full" : sz.logo}
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-foreground text-background shadow-[0_2px_6px_rgba(74,62,54,0.10)] ${sz.box} ${className}`}
    >
      <SubscriptionLucideIcon iconKey={visual.iconKey} className={sz.lucide} />
    </span>
  );
}
