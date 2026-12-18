type IconName =
  | 'leaf'
  | 'search'
  | 'pin'
  | 'clock'
  | 'heart'
  | 'arrow'
  | 'close'
  | 'eye'
  | 'eye-off'
  | 'user'
  | 'bag'
  | 'refresh'
  | 'check'
  | 'logout'
  | 'grid'
  | 'info';
const paths: Record<IconName, string[]> = {
  leaf: [
    'M20 4c-9-2-16 1-16 8a7 7 0 0 0 7 7c7 0 10-7 9-15Z',
    'M4 21 15 10',
    'M9 16v-5',
    'M9 16h5',
  ],
  search: ['M21 21l-5-5', 'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z'],
  pin: [
    'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z',
    'M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  ],
  clock: ['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z', 'M12 6v6l4 2'],
  heart: [
    'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
  ],
  arrow: ['M5 12h14', 'm13 6 6 6-6 6'],
  close: ['m6 6 12 12', 'M6 18 18 6'],
  eye: ['M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z', 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'],
  'eye-off': ['m3 3 18 18', 'M10 6c.7-.1 1.3 0 2 0 6.5 0 10 6 10 6a17 17 0 0 1-3 3.5M6.4 6.4C3.5 8.2 2 12 2 12s3.5 6 10 6c1.5 0 3-.3 4.3-1'],
  user: ['M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z', 'M4 21v-2a8 8 0 0 1 16 0v2'],
  bag: ['M5 7h14l2 14H3L5 7Z', 'M8 7V5a4 4 0 0 1 8 0v2'],
  refresh: ['M20 7a9 9 0 1 0 1 9', 'M20 2v6h-6'],
  check: ['m5 12 4 4L19 6'],
  logout: ['M9 21H4V3h5', 'M9 12h12', 'm17 8 4 4-4 4'],
  grid: ['M3 3h7v7H3Z', 'M14 3h7v7h-7Z', 'M3 14h7v7H3Z', 'M14 14h7v7h-7Z'],
  info: ['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z', 'M12 11v6', 'M12 7h.01'],
};
export function Icon({
  name,
  className = '',
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      className={`icon ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name].map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
