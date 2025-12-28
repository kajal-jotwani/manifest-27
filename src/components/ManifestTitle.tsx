import React, { useState } from 'react';

interface ManifestTitleProps {
  text: string;
  onChange: (val: string) => void;
}

export const ManifestTitle: React.FC<ManifestTitleProps> = ({ text, onChange }) => {
  const [isHovered, setIsHovered] = useState(false);
  const color = "#96f78a";
  const duration = "0.4s";
  const ease = "ease-out";

  return (
    <div 
      className="relative inline-block"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <input
        value={text}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        className="bg-transparent border-none text-2xl sm:text-3xl md:text-4xl lg:text-6xl font-heading font-black tracking-tighter focus:ring-0 uppercase italic text-black cursor-text relative z-10 p-0 w-full max-w-[200px] sm:max-w-none"
      />
      <svg className="absolute -bottom-2 left-0 w-full h-8 pointer-events-none overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 20">
        <path
          d="M2,15 Q18,19 34,15 T66,15 T98,15"
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          style={{
            strokeOpacity: 0.8,
            strokeDasharray: 100,
            strokeDashoffset: isHovered ? 0 : 100,
            transition: `stroke-dashoffset ${duration} ${ease}`,
            filter: 'url(#scribble-wobble)',
          }}
        />
      </svg>
    </div>
  );
};

