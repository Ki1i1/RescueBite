type IconName =
  | "leaf"
  | "search"
  | "pin"
  | "clock"
  | "heart"
  | "arrow"
  | "close"
  | "user"
  | "bag"
  | "refresh"
  | "check"
  | "logout"
  | "grid"
  | "info"
  | "eye"
  | "eye-off";
const paths: Record<IconName, string[]> = {
  leaf: [
    "M20 4c-9-2-16 1-16 8a7 7 0 0 0 7 7c7 0 10-7 9-15Z",
    "M4 21 15 10",
    "M9 16v-5",
    "M9 16h5",
  ],
  search: ["M21 21l-5-5", "M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z"],
  pin: [
    "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z",
    "M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  ],
  clock: ["M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z", "M12 6v6l4 2"],
  heart: [
    "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z",
  ],
  arrow: ["M5 12h14", "m13 6 6 6-6 6"],
  close: ["m6 6 12 12", "M6 18 18 6"],
  user: ["M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z", "M4 21v-2a8 8 0 0 1 16 0v2"],
  bag: ["M5 7h14l2 14H3L5 7Z", "M8 7V5a4 4 0 0 1 8 0v2"],
  refresh: ["M20 7a9 9 0 1 0 1 9", "M20 2v6h-6"],
  check: ["m5 12 4 4L19 6"],
  logout: ["M9 21H4V3h5", "M9 12h12", "m17 8 4 4-4 4"],
  grid: ["M3 3h7v7H3Z", "M14 3h7v7h-7Z", "M3 14h7v7H3Z", "M14 14h7v7h-7Z"],
  info: ["M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z", "M12 11v6", "M12 7h.01"],
  eye: ["M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z", "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"],
  "eye-off": ["m3 3 18 18", "M10.6 6.1A11.4 11.4 0 0 1 12 6c6.4 0 10 6 10 6a15 15 0 0 1-3.3 3.7", "M6.5 7.8A16.4 16.4 0 0 0 2 12s3.6 6 10 6a11 11 0 0 0 4.3-.9"],
};
export function Icon({
  name,
  className = "",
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
export function PlateIllustration() {
  return (
    <svg
      className="plate-illustration"
      viewBox="0 0 400 350"
      fill="none"
      aria-hidden="true"
    >
      <ellipse
        cx="203"
        cy="188"
        rx="149"
        ry="145"
        fill="#182e25"
        opacity=".12"
      />
      <circle cx="194" cy="165" r="144" fill="#F9F7EA" />
      <circle cx="194" cy="165" r="121" stroke="#DADCC7" strokeWidth="2" />
      <circle cx="194" cy="165" r="110" fill="#E8E8D6" />
      <path
        d="M108 147c-29-28 2-53 16-47-6-30 41-41 48-11 29-14 44 16 24 33 20 24-9 52-34 37-18 27-46 14-54-12Z"
        fill="#6C8B48"
      />
      <path
        d="m112 128 62-24m-43 17 9 20m1-27 4-16"
        stroke="#A5BD6F"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <ellipse
        cx="161"
        cy="202"
        rx="57"
        ry="48"
        transform="rotate(-18 161 202)"
        fill="#FEFAED"
      />
      <path
        d="m136 177 6 3m16-10 6 3m19 12 5-2m-26 9 6 2m-31 4 6 2m18 14 6 3m-27 0 5-1m46-17 5 2m-26 28 5 2"
        stroke="#D9D6BF"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M228 125c27-14 57 4 61 29 3 23-17 54-40 64-14 7-35 0-38-17-3-22 0-51 17-76Z"
        fill="#B95B2B"
      />
      <path
        d="M231 131c21-12 45 1 49 24-9 4-16 13-23 24-9 15-20 27-35 22-6-18-2-54 9-70Z"
        fill="#DB8643"
      />
      <path
        d="m237 145 29 15m-35 4 22 11m-26 8 13 7"
        stroke="#B95B2B"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M169 108c-9-10 0-28 16-34 11-14 40-6 42 9 22-1 29 21 17 36-14 15-56 23-75-11Z"
        fill="#FFFDF3"
      />
      <circle cx="208" cy="100" r="21" fill="#F2BE42" />
      <circle cx="201" cy="93" r="6" fill="#F9D779" />
      <circle cx="222" cy="244" r="22" fill="#C8563D" />
      <circle cx="222" cy="244" r="16" fill="#E88E62" />
      <path
        d="m222 232-2 9-8-4m20 4-8 3 6 8m-11 1 2-6"
        stroke="#F8B893"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="m246 59 25-24m-13 12 18 2m-18-2-2-17m-200 224-20 19m10-9-15-3m15 3 2 16"
        stroke="#D5E796"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="322" cy="115" r="5" fill="#D5E796" />
      <circle cx="78" cy="72" r="4" fill="#D5E796" />
    </svg>
  );
}
