const P = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c.6-4.4 3.8-7 8-7s7.4 2.6 8 7" /></>,
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 6 6" /></>,
  close: <path d="m5 5 14 14M19 5 5 19" />,
  home: <path d="M3 11.5 12 4l9 7.5M5.5 10v10h13V10" />,
  school: <><path d="M12 9V2.5l5 2-5 2M3 21V12h4l5-4 5 4h4v9zM10 21v-5h4v5" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.5-4 3-6 6.500-6s6 2 6.500 6M15.500 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2 .8 3.200 2.700 3.500 5.500" /></>,
  award: <><path d="M2 9.500 12 5l10 4.500L12 14z" /><path d="M6 11.500V17c3.500 2.700 8.500 2.700 12 0v-5.500M22 9.500V15" /></>,
};
export type IconName = keyof typeof P;
export const Icon = ({ n, s = 24 }: { n: IconName; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>;
