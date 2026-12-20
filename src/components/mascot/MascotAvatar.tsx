import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import {
  MascotBackgroundLayer,
  MascotGlassesLayer,
  MascotHandheldLayer,
  MascotHatLayer,
} from '@/components/mascot/MascotLayers';
import { cn } from '@/lib/utils';
import type { EquippedItems, PetMood } from '@/types';

export type MascotReaction = 'none' | 'eat' | 'equip' | 'revive';

export interface MascotAvatarProps {
  mood: PetMood;
  equippedItems?: EquippedItems;
  name?: string;
  reaction?: MascotReaction;
  reactionKey?: number;
  compact?: boolean;
  className?: string;
}

const MOOD_PALETTES: Record<
  PetMood,
  {
    body: string;
    bodyShade: string;
    belly: string;
    cheek: string;
    aura: string;
  }
> = {
  thriving: {
    body: '#8a8aff',
    bodyShade: '#6969e8',
    belly: '#c7c7ff',
    cheek: '#f472b6',
    aura: '#8a8aff',
  },
  hungry: {
    body: '#7c7ce6',
    bodyShade: '#5f5fc7',
    belly: '#c4c4f7',
    cheek: '#fbbf24',
    aura: '#f59e0b',
  },
  tired: {
    body: '#676b99',
    bodyShade: '#52557d',
    belly: '#a5a8cc',
    cheek: '#94a3b8',
    aura: '#64748b',
  },
  sick: {
    body: '#6f857a',
    bodyShade: '#566960',
    belly: '#a9bdb2',
    cheek: '#86efac',
    aura: '#ef4444',
  },
};

function MascotFace({
  mood,
  celebrating,
}: {
  mood: PetMood;
  celebrating: boolean;
}) {
  if (celebrating) {
    return (
      <g>
        {/* Joyful curved eyes */}
        <path
          d="M 135 115 Q 143 106 151 115"
          fill="none"
          stroke="#09090b"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M 169 115 Q 177 106 185 115"
          fill="none"
          stroke="#09090b"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Big happy open smile */}
        <path
          d="M 150 124 Q 160 137 170 124 Z"
          fill="#09090b"
        />
        <path d="M 155 129 Q 160 133 165 129" fill="none" stroke="#f472b6" strokeWidth="2.4" strokeLinecap="round" />
      </g>
    );
  }

  switch (mood) {
    case 'thriving':
      return (
        <g>
          {/* Bright energetic eyes with catchlights */}
          <circle cx="143" cy="113" r="6" fill="#09090b" />
          <circle cx="177" cy="113" r="6" fill="#09090b" />
          <circle cx="145" cy="111" r="2.2" fill="#fafafa" />
          <circle cx="179" cy="111" r="2.2" fill="#fafafa" />
          {/* Confident happy smile */}
          <path
            d="M 150 124 Q 160 133 170 124"
            fill="none"
            stroke="#09090b"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      );

    case 'hungry':
      return (
        <g>
          {/* Big yearning eyes */}
          <circle cx="143" cy="113" r="6.5" fill="#09090b" />
          <circle cx="177" cy="113" r="6.5" fill="#09090b" />
          <circle cx="145" cy="110.5" r="2.6" fill="#fafafa" />
          <circle cx="179" cy="110.5" r="2.6" fill="#fafafa" />
          <circle cx="141.5" cy="115.5" r="1.2" fill="#fafafa" />
          <circle cx="175.5" cy="115.5" r="1.2" fill="#fafafa" />
          {/* Open hungry 'o' mouth */}
          <ellipse cx="160" cy="127" rx="5.5" ry="4.5" fill="#09090b" />
        </g>
      );

    case 'tired':
      return (
        <g>
          {/* Half-closed sleepy eyes */}
          <circle cx="143" cy="115" r="5" fill="#09090b" />
          <circle cx="177" cy="115" r="5" fill="#09090b" />
          <path
            d="M 136 112 L 150 114 M 170 114 L 184 112"
            stroke="#52557d"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line x1="136" y1="113" x2="150" y2="114.5" stroke="#09090b" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="170" y1="114.5" x2="184" y2="113" stroke="#09090b" strokeWidth="2.2" strokeLinecap="round" />
          {/* Small flat yawn mouth */}
          <ellipse cx="160" cy="127" rx="4" ry="2.8" fill="#09090b" opacity="0.85" />
        </g>
      );

    case 'sick':
      return (
        <g>
          {/* Dizzy X eyes */}
          <g stroke="#09090b" strokeWidth="2.6" strokeLinecap="round">
            <line x1="138" y1="109" x2="148" y2="119" />
            <line x1="148" y1="109" x2="138" y2="119" />
            <line x1="172" y1="109" x2="182" y2="119" />
            <line x1="182" y1="109" x2="172" y2="119" />
          </g>
          {/* Wavy dizzy mouth + thermometer */}
          <path
            d="M 151 128 Q 155.5 124 160 128 Q 164.5 132 169 128"
            fill="none"
            stroke="#09090b"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {/* Tiny thermometer */}
          <g transform="translate(167 128) rotate(24)">
            <rect x="0" y="-2" width="16" height="4" rx="2" fill="#fafafa" stroke="#18181b" strokeWidth="1" />
            <rect x="9" y="-1" width="5" height="2" rx="1" fill="#ef4444" />
          </g>
        </g>
      );
  }
}

export function MascotAvatar({
  mood,
  equippedItems = {},
  name = 'Spot',
  reaction = 'none',
  reactionKey = 0,
  compact = false,
  className,
}: MascotAvatarProps) {
  const [activeReaction, setActiveReaction] = useState<MascotReaction>('none');

  useEffect(() => {
    if (reaction === 'none' || reactionKey === 0) return;
    setActiveReaction(reaction);
    const timeout = window.setTimeout(() => {
      setActiveReaction('none');
    }, 1350);
    return () => window.clearTimeout(timeout);
  }, [reaction, reactionKey]);

  const celebrating = activeReaction !== 'none';
  const palette = MOOD_PALETTES[mood];

  const bodyAnimation = celebrating
    ? {
        y: [0, -18, 2, -10, 0],
        scaleX: [1, 0.94, 1.07, 0.98, 1],
        scaleY: [1, 1.08, 0.92, 1.04, 1],
        rotate: activeReaction === 'equip' ? [0, -6, 6, -3, 0] : [0, -3, 3, 0],
      }
    : mood === 'thriving'
      ? {
          y: [0, -7, 0],
          scaleY: [1, 1.03, 1],
          scaleX: [1, 0.98, 1],
          rotate: [0, -1.5, 1.5, 0],
        }
      : mood === 'hungry'
        ? {
            x: [0, -2, 2, -1.5, 1.5, 0],
            y: [0, -2, 0],
            rotate: [-2, 2, -2],
          }
        : mood === 'tired'
          ? {
              y: [0, 3.5, 0],
              scaleY: [1, 0.96, 1],
              scaleX: [1, 1.025, 1],
            }
          : {
              y: [2, 5, 2],
              rotate: [-3.5, 3.5, -3.5],
              scaleY: [0.96, 0.94, 0.96],
            };

  const bodyTransition = celebrating
    ? { duration: 0.72, ease: 'easeInOut' as const }
    : mood === 'thriving'
      ? { duration: 1.7, repeat: Infinity, ease: 'easeInOut' as const }
      : mood === 'hungry'
        ? { duration: 1.4, repeat: Infinity, ease: 'easeInOut' as const }
        : mood === 'tired'
          ? { duration: 3.4, repeat: Infinity, ease: 'easeInOut' as const }
          : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' as const };

  return (
    <div
      role="img"
      aria-label={`${name} is feeling ${mood}`}
      className={cn(
        'relative w-full overflow-hidden rounded-2xl border border-border/80 bg-[#0b0b0f] select-none',
        compact ? 'aspect-[16/9]' : 'aspect-[16/11]',
        className,
      )}
    >
      <svg
        viewBox="0 0 320 220"
        className="block h-full w-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Layer 1: Equipped Room Background */}
        <MascotBackgroundLayer itemId={equippedItems.background} muted={mood === 'sick'} />

        {/* Ambient mood glow behind mascot */}
        {mood === 'thriving' && (
          <motion.circle
            cx="160"
            cy="124"
            r="60"
            fill={palette.aura}
            initial={{ opacity: 0.12, scale: 0.96 }}
            animate={{ opacity: [0.1, 0.22, 0.1], scale: [0.96, 1.05, 0.96] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '160px 124px' }}
          />
        )}

        {/* Floor Shadow */}
        <motion.ellipse
          cx="160"
          cy="185"
          rx="44"
          ry="8.5"
          fill="#000000"
          opacity={0.48}
          animate={
            celebrating
              ? { scaleX: [1, 0.75, 1.08, 1] }
              : mood === 'thriving'
                ? { scaleX: [1, 0.88, 1] }
                : { scaleX: 1 }
          }
          transition={bodyTransition}
          style={{ transformOrigin: '160px 185px' }}
        />

        {/* Layer 2: Animated Mascot Character + Cosmetics */}
        <motion.g
          animate={bodyAnimation}
          transition={bodyTransition}
          style={{ transformOrigin: '160px 176px' }}
        >
          {/* Legs */}
          <rect x="135" y="156" width="16" height="26" rx="8" fill={palette.bodyShade} stroke="#18181b" strokeWidth="2.2" />
          <rect x="169" y="156" width="16" height="26" rx="8" fill={palette.bodyShade} stroke="#18181b" strokeWidth="2.2" />
          {/* Sneaker stripes */}
          <rect x="134" y="172" width="18" height="10" rx="5" fill="#18181b" />
          <rect x="168" y="172" width="18" height="10" rx="5" fill="#18181b" />
          <line x1="138" y1="177" x2="148" y2="177" stroke="#8a8aff" strokeWidth="2" strokeLinecap="round" />
          <line x1="172" y1="177" x2="182" y2="177" stroke="#8a8aff" strokeWidth="2" strokeLinecap="round" />

          {/* Left Arm (flexes up when thriving or celebrating) */}
          <motion.path
            d={
              mood === 'thriving' || celebrating
                ? 'M 119 132 C 102 128 96 112 106 102 C 111 98 117 104 113 111 C 110 116 114 120 120 122'
                : mood === 'tired' || mood === 'sick'
                  ? 'M 118 130 C 105 138 104 152 112 155 C 118 157 122 148 122 140'
                  : 'M 118 130 C 102 132 100 144 108 148 C 115 151 120 144 121 138'
            }
            fill={palette.bodyShade}
            stroke="#18181b"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Right Arm (positioned to hold equipped handhelds) */}
          <path
            d={
              equippedItems.handheld || mood === 'thriving' || celebrating
                ? 'M 201 132 C 216 128 222 116 214 108 C 209 104 203 110 207 116 C 209 119 206 122 200 123'
                : mood === 'tired' || mood === 'sick'
                  ? 'M 202 130 C 215 138 216 152 208 155 C 202 157 198 148 198 140'
                  : 'M 202 130 C 218 132 220 144 212 148 C 205 151 200 144 199 138'
            }
            fill={palette.bodyShade}
            stroke="#18181b"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Ears (droop slightly when tired/sick) */}
          <g
            transform={
              mood === 'tired' || mood === 'sick' ? 'translate(0 5)' : undefined
            }
          >
            <path
              d="M 124 94 L 118 68 Q 134 72 144 85 Z"
              fill={palette.body}
              stroke="#18181b"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path d="M 126 88 L 123 74 Q 132 77 137 85 Z" fill={palette.belly} opacity="0.7" />
            <path
              d="M 196 94 L 202 68 Q 186 72 176 85 Z"
              fill={palette.body}
              stroke="#18181b"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path d="M 194 88 L 197 74 Q 188 77 183 85 Z" fill={palette.belly} opacity="0.7" />
          </g>

          {/* Main Torso & Head */}
          <rect
            x="116"
            y="82"
            width="88"
            height="84"
            rx="38"
            fill={palette.body}
            stroke="#18181b"
            strokeWidth="2.4"
          />
          {/* Subtle top specular highlight */}
          <path
            d="M 138 92 Q 160 85 182 92"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.22"
          />

          {/* Belly patch */}
          <ellipse cx="160" cy="144" rx="24" ry="16" fill={palette.belly} opacity="0.88" />
          {/* Tiny lightning bolt chest badge */}
          <path
            d="M 162 135 L 154 145 L 160 145 L 158 153 L 166 143 L 160 143 Z"
            fill={palette.bodyShade}
            opacity="0.85"
          />

          {/* Cheeks */}
          <ellipse cx="131" cy="123" rx="6" ry="3.5" fill={palette.cheek} opacity="0.55" />
          <ellipse cx="189" cy="123" rx="6" ry="3.5" fill={palette.cheek} opacity="0.55" />

          {/* Face Expression */}
          <MascotFace mood={mood} celebrating={celebrating} />

          {/* Layer 3: Equipped Glasses */}
          <MascotGlassesLayer itemId={equippedItems.glasses} />

          {/* Layer 4: Equipped Hat */}
          <MascotHatLayer itemId={equippedItems.hat} />

          {/* Layer 5: Equipped Handheld */}
          <MascotHandheldLayer itemId={equippedItems.handheld} />
        </motion.g>

        {/* Mood ambient particles */}
        {!celebrating && mood === 'thriving' && (
          <g>
            <motion.path
              d="M 94 74 L 97 67 L 100 74 L 107 77 L 100 80 L 97 87 L 94 80 L 87 77 Z"
              fill="#8a8aff"
              animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.15, 0.8] }}
              transition={{ duration: 1.8, repeat: Infinity }}
              style={{ transformOrigin: '97px 77px' }}
            />
            <motion.path
              d="M 225 64 L 227 59 L 229 64 L 234 66 L 229 68 L 227 73 L 225 68 L 220 66 Z"
              fill="#a3e635"
              animate={{ opacity: [0.25, 0.95, 0.25], scale: [0.85, 1.15, 0.85] }}
              transition={{ duration: 2.1, repeat: Infinity, delay: 0.6 }}
              style={{ transformOrigin: '227px 66px' }}
            />
          </g>
        )}

        {!celebrating && mood === 'hungry' && (
          <motion.g
            animate={{ opacity: [0.35, 0.95, 0.35], y: [0, -2, 0] }}
            transition={{ duration: 1.2, repeat: Infinity }}
          >
            {/* Subtle tummy rumble arcs */}
            <path d="M 102 140 Q 96 146 102 152" fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
            <path d="M 95 137 Q 88 146 95 155" fill="none" stroke="#f59e0b" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
          </motion.g>
        )}

        {!celebrating && mood === 'tired' && (
          <motion.g
            fill="#a1a1aa"
            fontWeight="800"
            animate={{ opacity: [0.2, 0.9, 0.2], y: [4, -8, 4] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          >
            <text x="208" y="84" fontSize="13">
              z
            </text>
            <text x="220" y="70" fontSize="16">
              Z
            </text>
          </motion.g>
        )}

        {!celebrating && mood === 'sick' && (
          <motion.g
            animate={{ rotate: [0, 360] }}
            transition={{ duration: 5, repeat: Infinity, ease: 'linear' }}
            style={{ transformOrigin: '160px 58px' }}
          >
            <circle cx="144" cy="56" r="3" fill="#facc15" opacity="0.85" />
            <circle cx="176" cy="60" r="2.5" fill="#ef4444" opacity="0.85" />
            <circle cx="160" cy="48" r="2" fill="#fafafa" opacity="0.75" />
          </motion.g>
        )}

        {/* Interactive celebration burst (eat / equip / revive) */}
        <AnimatePresence>
          {celebrating && (
            <motion.g
              key={reactionKey}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: [0, 1, 1, 0], scale: [0.75, 1.1, 1.18, 1.25], y: [8, -10, -18, -26] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.2, ease: 'easeOut' }}
              style={{ transformOrigin: '160px 100px' }}
            >
              <circle cx="104" cy="82" r="5" fill="#8a8aff" />
              <circle cx="218" cy="78" r="5" fill="#a3e635" />
              <circle cx="160" cy="42" r="4.5" fill="#facc15" />
              <text
                x="160"
                y="58"
                textAnchor="middle"
                fontSize="13"
                fontWeight="800"
                fill="#fafafa"
              >
                {activeReaction === 'eat'
                  ? 'YUM!'
                  : activeReaction === 'revive'
                    ? 'REVIVED!'
                    : 'FRESH!'}
              </text>
            </motion.g>
          )}
        </AnimatePresence>
      </svg>
    </div>
  );
}
