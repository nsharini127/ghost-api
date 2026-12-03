export default function GhostIcon({ size = 28, bob = true, className = '' }) {
  const cls = ['ghost-icon', bob ? 'ghost-icon--bob' : '', className].filter(Boolean).join(' ');
  return (
    <svg
      className={cls}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M16 3C9.9 3 6 7.4 6 13v14.2c0 .8.9 1.2 1.5.7l2.4-2.1c.4-.3.9-.3 1.3 0l2.1 1.8c.4.3.9.3 1.3 0l1.4-1.2c.4-.3.9-.3 1.3 0l1.4 1.2c.4.3.9.3 1.3 0l2.1-1.8c.4-.3.9-.3 1.3 0l2.4 2.1c.6.5 1.5.1 1.5-.7V13C26 7.4 22.1 3 16 3Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <ellipse cx="12.5" cy="13" rx="1.7" ry="2.3" fill="currentColor" />
      <ellipse cx="19.5" cy="13" rx="1.7" ry="2.3" fill="currentColor" />
      <ellipse cx="16" cy="18.5" rx="1.9" ry="2.2" fill="currentColor" fillOpacity="0.8" />
    </svg>
  );
}
