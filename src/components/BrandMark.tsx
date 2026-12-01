import React from 'react';

export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="1" y="1" width="26" height="26" rx="7" fill="#0B1510" stroke="#00D084" strokeOpacity="0.45" strokeWidth="1.5" />
        <path
          d="M8.5 19V9L14.8 16.2V9M19.5 9L15.8 14L19.5 19"
          stroke="#00D084"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="font-display font-bold tracking-tight text-[#F5FFF8] text-lg">
        NEXORA MEET
      </span>
    </span>
  );
}
