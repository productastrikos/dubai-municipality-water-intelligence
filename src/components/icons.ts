import {
  Droplets, Waves, Gauge, Activity, Zap, Recycle, Sprout, Radio, TrendingDown, AlertTriangle, Timer, CalendarCheck, CloudRain, ShieldAlert,
  Clock, CheckCircle2, Target, Percent, ArrowDown, Coins, HeartPulse, FlaskConical, Flame, Wind, Compass, Wrench, Cpu, Leaf, Scale, BarChart3, type LucideIcon,
} from 'lucide-react';

export const ICONS: Record<string, LucideIcon> = {
  droplets: Droplets, waves: Waves, gauge: Gauge, activity: Activity, zap: Zap, recycle: Recycle, sprout: Sprout, radio: Radio, trendingDown: TrendingDown,
  alertTriangle: AlertTriangle, timer: Timer, calendarCheck: CalendarCheck, cloudRain: CloudRain, shield: ShieldAlert, clock: Clock, checkCircle: CheckCircle2,
  target: Target, percent: Percent, arrowDown: ArrowDown, coins: Coins, heartPulse: HeartPulse, flask: FlaskConical, flame: Flame, wind: Wind,
  compass: Compass, wrench: Wrench, cpu: Cpu, leaf: Leaf, scale: Scale, chart: BarChart3,
};
export const icon = (k: string): LucideIcon => ICONS[k] ?? Gauge;
