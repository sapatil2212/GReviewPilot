/**
 * Canonical dashboard navigation.
 *
 * Every route under /dashboard is registered here. The sidebar reads
 * this list; pages import specific items when they need to check the
 * active section for breadcrumbs, etc.
 */

import {
  Building2,
  CreditCard,
  Globe,
  LifeBuoy,
  LayoutDashboard,
  QrCode,
  ScanQrCode,
  Settings,
  Share2,
  Sparkles,
  Store,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
  /** Additional path prefixes that should mark this item active. */
  match?: string[];
}

export interface NavSection {
  /** Heading shown above the group. Omit for an unlabelled group. */
  label?: string;
  items: NavItem[];
}

/*
 * Pages removed from the sidebar (reviews, private feedback, analytics,
 * reports, leads, AI growth/competitors/funnel/insights/content, campaigns,
 * Google posts, team, media, Google Business, backup, the old Business
 * Profile page) still exist and are reachable by URL. Only their menu entries
 * were taken out.
 */
export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }],
  },
  {
    label: "Review",
    items: [
      { href: "/dashboard/review/businesses", label: "Businesses", icon: Store },
      { href: "/dashboard/review/all-in-one", label: "All-in-One QR", icon: Share2 },
      { href: "/dashboard/review/qr-codes", label: "Review QR Codes", icon: ScanQrCode },
    ],
  },
  {
    items: [
      {
        href: "/dashboard/website",
        label: "AI Website Builder",
        icon: Globe,
        badge: "New",
        // The editor itself lives at /builder, outside /dashboard, so it is
        // registered here to keep this item highlighted while editing.
        match: ["/dashboard/website", "/builder"],
      },
      {
        href: "/dashboard/locations",
        label: "Business Profile",
        icon: Building2,
        match: ["/dashboard/locations"],
      },
      { href: "/dashboard/qr", label: "QR Codes", icon: QrCode },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/dashboard/subscription", label: "Subscription", icon: CreditCard },
      { href: "/dashboard/support", label: "Support", icon: LifeBuoy },
      { href: "/dashboard/ai-assistant", label: "AI Reply Assistant", icon: Sparkles },
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
    ],
  },
];
/** Flat list of every registered nav item, used to resolve the most
 * specific match when routes are nested (e.g. "/dashboard/reviews" vs
 * "/dashboard/reviews/funnel" are separate sidebar entries — only the
 * longer, more specific one should light up). */
const ALL_NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (pathname === item.href) return true;

  const prefixesToCheck = [item.href, ...(item.match ?? [])];
  const matchesAnyPrefix = prefixesToCheck.some(
    (p) => p !== "/dashboard" && pathname.startsWith(p + "/"),
  );
  if (!matchesAnyPrefix) return false;

  // Another registered item may be a more specific (longer) prefix match
  // for this pathname — e.g. "/dashboard/reviews/funnel" is its own item,
  // so "/dashboard/reviews" must not also claim active state.
  const moreSpecificItemExists = ALL_NAV_ITEMS.some((other) => {
    if (other === item) return false;
    const otherPrefixes = [other.href, ...(other.match ?? [])];
    return otherPrefixes.some(
      (p) =>
        p.length > item.href.length &&
        p !== "/dashboard" &&
        (pathname === p || pathname.startsWith(p + "/")),
    );
  });

  return !moreSpecificItemExists;
}
