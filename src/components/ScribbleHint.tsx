import React, { useState } from 'react';

interface ScribbleHintProps {
  children: React.ReactNode;
  color?: string;
  className?: string;
}

export const ScribbleHint: React.FC<ScribbleHintProps> = ({ children, color = "black", className = "" }) => {
  const [isHovered, setIsHovered] = useState(false);
  
  return (
    <div 
      className={`relative inline-block cursor-default ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ paddingBottom: '0.15em', color: 'black' }}
    >
      <span className="relative z-10">{children}</span>
      <svg className="absolute bottom-0 left-0 w-full h-[8px] pointer-events-none" preserveAspectRatio="none" viewBox="0 0 100 20">
        <path
          d="M2,15 Q18,19 34,15 T66,15 T98,15"
          fill="none"
          stroke={color}
          strokeWidth="3"
          style={{
            strokeOpacity: 0.25,
            strokeDasharray: 100,
            strokeDashoffset: isHovered ? 0 : 100,
            transition: 'stroke-dashoffset 0.4s ease-out',
            filter: 'url(#scribble-wobble)',
          }}
        />
      </svg>
    </div>
  );
};

