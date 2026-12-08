export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="#282828" />
      <rect x="1" y="1" width="38" height="38" rx="9" stroke="#3E3E3E" strokeWidth="1.5" />
      {/* Revision cycle arc */}
      <path
        d="M28.5 14.5C26.5 10.9 22.7 8.8 18.5 9.2C13.3 9.7 9.4 14.1 9.5 19.3C9.6 25 14.2 29.5 20 29.5C24.5 29.5 28.4 26.6 29.8 22.5"
        stroke="#FFA116"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M29.8 10.6V15.3H25.1"
        stroke="#FFA116"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Code brackets inside */}
      <path
        d="M17.2 16L13.8 19.5L17.2 23"
        stroke="#EFF1F6"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M22.8 16L26.2 19.5L22.8 23"
        stroke="#EFF1F6"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
