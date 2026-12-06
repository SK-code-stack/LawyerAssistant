import React from 'react';
import { motion } from 'framer-motion';

interface AmbientMotesProps {
  isReducedMotion?: boolean;
  compact?: boolean;
}

// 7 subtle motes with staggered positions and timing
const MOTES = [
  { id: 1, x: 22, y: 78, size: 2, delay: 0, duration: 7 },
  { id: 2, x: 74, y: 82, size: 2.5, delay: 1.8, duration: 8.5 },
  { id: 3, x: 38, y: 65, size: 1.5, delay: 3.2, duration: 6.8 },
  { id: 4, x: 82, y: 45, size: 2, delay: 4.5, duration: 7.6 },
  { id: 5, x: 18, y: 35, size: 2, delay: 2.1, duration: 8 },
  { id: 6, x: 62, y: 25, size: 1.5, delay: 5.6, duration: 9 },
  { id: 7, x: 48, y: 88, size: 2.5, delay: 0.8, duration: 7.2 },
];

export const AmbientMotes: React.FC<AmbientMotesProps> = ({
  isReducedMotion = false,
  compact = false,
}) => {
  if (isReducedMotion || compact) return null;

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden rounded-full"
      aria-hidden="true"
    >
      {MOTES.map((mote) => (
        <motion.div
          key={mote.id}
          className="absolute rounded-full"
          style={{
            left: `${mote.x}%`,
            top: `${mote.y}%`,
            width: `${mote.size}px`,
            height: `${mote.size}px`,
            backgroundColor: '#DFBE6E',
            boxShadow: '0 0 6px 1px rgba(223, 190, 110, 0.65)',
          }}
          animate={{
            y: [-6, -42],
            opacity: [0, 0.65, 0],
            scale: [0.7, 1.2, 0.6],
          }}
          transition={{
            duration: mote.duration,
            delay: mote.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      ))}
    </div>
  );
};
