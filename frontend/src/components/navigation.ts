import { Activity, Clapperboard, Crosshair, Download, House, Sparkles, Stethoscope, type LucideIcon } from 'lucide-react';

export interface NavItem {
  value: string;
  labelKey: string;
  icon: LucideIcon;
  // Errors is reachable on desktop only; the mobile bottom bar omits it.
  desktopOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { value: 'home', labelKey: 'tabs.home', icon: House },
  { value: 'playlist', labelKey: 'tabs.playlist', icon: Clapperboard },
  { value: 'suggestions', labelKey: 'tabs.suggestions', icon: Sparkles },
  { value: 'logs', labelKey: 'tabs.logs', icon: Activity },
  { value: 'downloads', labelKey: 'tabs.downloads', icon: Download },
  { value: 'radarr-sonarr', labelKey: 'tabs.radarrSonarr', icon: Crosshair },
  { value: 'errors', labelKey: 'tabs.errors', icon: Stethoscope, desktopOnly: true },
];

export const MOBILE_NAV_ITEMS = NAV_ITEMS.filter(item => !item.desktopOnly);
