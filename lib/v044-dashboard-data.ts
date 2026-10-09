/** Pure presentation helpers for the AutoCars admin dashboard. */
export type GroupCount = { status?: string; stage?: string; payment_status?: string; count: number | string; amount?: number | string };
export type MonthRevenue = { month: string; count: number | string; revenue: number | string };
export type AnalyticsData = {
  cars: GroupCount[];
  leads: GroupCount[];
  transactions: GroupCount[];
  monthly: MonthRevenue[];
};

export const EMPTY_ANALYTICS: AnalyticsData = { cars: [], leads: [], transactions: [], monthly: [] };
export function countOf(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}
export function moneyIDR(value: unknown): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(countOf(value));
}
export function compactIDR(value: unknown): string {
  const n = countOf(value);
  if (n >= 1e9) return `Rp ${(n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`;
  if (n >= 1e6) return `Rp ${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  return moneyIDR(n);
}
export function summary(data: AnalyticsData) {
  const groupTotal = (groups: GroupCount[]) => groups.reduce((total, g) => total + countOf(g.count), 0);
  const statusCount = (groups: GroupCount[], key: keyof GroupCount, status: string) =>
    groups.filter(g => g[key] === status).reduce((total, g) => total + countOf(g.count), 0);
  const verified = data.transactions.filter(t => t.payment_status === 'verified');
  return {
    totalCars: groupTotal(data.cars),
    publishedCars: statusCount(data.cars, 'status', 'published'),
    soldCars: statusCount(data.cars, 'status', 'sold'),
    totalLeads: groupTotal(data.leads),
    newLeads: statusCount(data.leads, 'stage', 'new'),
    totalTransactions: groupTotal(data.transactions),
    verifiedTransactions: groupTotal(verified),
    pendingTransactions: statusCount(data.transactions, 'payment_status', 'pending'),
    verifiedRevenue: verified.reduce((total, t) => total + countOf(t.amount), 0),
    wonLeads: statusCount(data.leads, 'stage', 'won'),
  };
}
export function monthSeries(data: AnalyticsData): {month:string;label:string;revenue:number;count:number}[] {
  return (data.monthly || [])
    .filter(r => /^\d{4}-(0[1-9]|1[0-2])$/.test(r.month))
    .slice()
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-12)
    .map(r => {
      const [year, month] = r.month.split('-').map(Number);
      const label = new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 1)));
      return { month: r.month, label, revenue: countOf(r.revenue), count: countOf(r.count) };
    });
}
export function normalizeAnalytics(value: unknown): AnalyticsData {
  if (!value || typeof value !== 'object') return EMPTY_ANALYTICS;
  const v = value as Partial<AnalyticsData>;
  return {
    cars: Array.isArray(v.cars) ? v.cars : [],
    leads: Array.isArray(v.leads) ? v.leads : [],
    transactions: Array.isArray(v.transactions) ? v.transactions : [],
    monthly: Array.isArray(v.monthly) ? v.monthly : [],
  };
}
