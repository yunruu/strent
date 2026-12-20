import { getShopItemById } from '@/data';

function resolveVisualKey(itemIdOrKey?: string): string | undefined {
  if (!itemIdOrKey) return undefined;
  return getShopItemById(itemIdOrKey)?.visual_key ?? itemIdOrKey;
}

export function MascotBackgroundLayer({
  itemId,
  muted = false,
}: {
  itemId?: string;
  muted?: boolean;
}) {
  const key = resolveVisualKey(itemId);

  return (
    <g opacity={muted ? 0.65 : 1}>
      {key === 'bg_garage' && (
        <g>
          <rect width="320" height="220" fill="#131418" />
          {/* Concrete block lines */}
          <g stroke="#22242c" strokeWidth="1" opacity="0.8">
            <line x1="0" y1="36" x2="320" y2="36" />
            <line x1="0" y1="72" x2="320" y2="72" />
            <line x1="0" y1="108" x2="320" y2="108" />
            <line x1="0" y1="144" x2="320" y2="144" />
            <line x1="64" y1="0" x2="64" y2="36" />
            <line x1="160" y1="0" x2="160" y2="36" />
            <line x1="256" y1="0" x2="256" y2="36" />
            <line x1="112" y1="36" x2="112" y2="72" />
            <line x1="208" y1="36" x2="208" y2="72" />
          </g>
          {/* Squat rack silhouette */}
          <g fill="#1e2028" stroke="#2f323d" strokeWidth="2">
            <rect x="44" y="34" width="10" height="146" rx="2" />
            <rect x="266" y="34" width="10" height="146" rx="2" />
            <rect x="44" y="42" width="232" height="8" rx="2" />
            {/* Barbell on J-cups */}
            <rect x="30" y="96" width="260" height="5" rx="2.5" fill="#52525b" stroke="none" />
            <rect x="36" y="80" width="9" height="37" rx="3" fill="#3f3f46" />
            <rect x="275" y="80" width="9" height="37" rx="3" fill="#3f3f46" />
          </g>
          {/* Overhead shop light */}
          <rect x="118" y="8" width="84" height="7" rx="3.5" fill="#d4d4d8" opacity="0.7" />
          <polygon points="122,15 198,15 245,178 75,178" fill="#8a8aff" opacity="0.06" />
          {/* Rubber mat floor */}
          <rect x="0" y="176" width="320" height="44" fill="#0c0c0f" />
          <line x1="0" y1="176" x2="320" y2="176" stroke="#27272a" strokeWidth="2" />
        </g>
      )}

      {key === 'bg_neon_gym' && (
        <g>
          <defs>
            <linearGradient id="neonWall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#090912" />
              <stop offset="100%" stopColor="#141126" />
            </linearGradient>
          </defs>
          <rect width="320" height="220" fill="url(#neonWall)" />
          {/* Neon geometric strips */}
          <line x1="22" y1="28" x2="96" y2="28" stroke="#8a8aff" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="224" y1="28" x2="298" y2="28" stroke="#22d3ee" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="28" y1="42" x2="72" y2="42" stroke="#a3e635" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />
          {/* Neon arch behind mascot */}
          <path
            d="M 88 176 L 88 86 A 72 72 0 0 1 232 86 L 232 176"
            fill="none"
            stroke="#8a8aff"
            strokeWidth="3"
            opacity="0.55"
          />
          <path
            d="M 102 176 L 102 92 A 58 58 0 0 1 218 92 L 218 176"
            fill="none"
            stroke="#22d3ee"
            strokeWidth="1.5"
            opacity="0.35"
          />
          {/* Floor grid */}
          <rect x="0" y="176" width="320" height="44" fill="#09090e" />
          <line x1="0" y1="176" x2="320" y2="176" stroke="#8a8aff" strokeWidth="1.5" opacity="0.7" />
          <g stroke="#8a8aff" strokeWidth="1" opacity="0.18">
            <line x1="60" y1="176" x2="20" y2="220" />
            <line x1="120" y1="176" x2="100" y2="220" />
            <line x1="200" y1="176" x2="220" y2="220" />
            <line x1="260" y1="176" x2="300" y2="220" />
          </g>
        </g>
      )}

      {key === 'bg_rooftop' && (
        <g>
          <defs>
            <linearGradient id="dawnSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e1b4b" />
              <stop offset="52%" stopColor="#5b3466" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.75" />
            </linearGradient>
          </defs>
          <rect width="320" height="176" fill="url(#dawnSky)" />
          {/* Rising sun */}
          <circle cx="160" cy="142" r="42" fill="#fde68a" opacity="0.28" />
          <circle cx="160" cy="142" r="26" fill="#fbbf24" opacity="0.55" />
          {/* Distant skyline */}
          <path
            d="M0 176 L0 132 L24 132 L24 114 L52 114 L52 140 L78 140 L78 104 L106 104 L106 146 L218 146 L218 110 L248 110 L248 134 L276 134 L276 98 L302 98 L302 128 L320 128 L320 176 Z"
            fill="#141320"
            opacity="0.9"
          />
          {/* Rooftop railing */}
          <line x1="0" y1="156" x2="320" y2="156" stroke="#3f3f46" strokeWidth="2.5" />
          <g stroke="#27272a" strokeWidth="2">
            <line x1="32" y1="156" x2="32" y2="176" />
            <line x1="96" y1="156" x2="96" y2="176" />
            <line x1="224" y1="156" x2="224" y2="176" />
            <line x1="288" y1="156" x2="288" y2="176" />
          </g>
          {/* Rooftop deck */}
          <rect x="0" y="176" width="320" height="44" fill="#18181b" />
          <line x1="0" y1="176" x2="320" y2="176" stroke="#52525b" strokeWidth="2" />
        </g>
      )}

      {key === 'bg_dojo' && (
        <g>
          <rect width="320" height="220" fill="#1c1613" />
          {/* Shoji screen panel */}
          <rect x="74" y="24" width="172" height="148" rx="4" fill="#2c2520" stroke="#4a382c" strokeWidth="4" />
          <rect x="82" y="32" width="156" height="132" fill="#e7dec8" opacity="0.13" />
          <g stroke="#4a382c" strokeWidth="2">
            <line x1="160" y1="24" x2="160" y2="172" />
            <line x1="118" y1="24" x2="118" y2="172" />
            <line x1="202" y1="24" x2="202" y2="172" />
            <line x1="74" y1="62" x2="246" y2="62" />
            <line x1="74" y1="100" x2="246" y2="100" />
            <line x1="74" y1="138" x2="246" y2="138" />
          </g>
          {/* Timber side pillars */}
          <rect x="18" y="0" width="18" height="176" fill="#3a2a20" />
          <rect x="284" y="0" width="18" height="176" fill="#3a2a20" />
          {/* Warm wood floor */}
          <rect x="0" y="176" width="320" height="44" fill="#291f18" />
          <line x1="0" y1="176" x2="320" y2="176" stroke="#574133" strokeWidth="2" />
          <line x1="0" y1="196" x2="320" y2="196" stroke="#3a2a20" strokeWidth="1" />
        </g>
      )}

      {(!key ||
        (key !== 'bg_garage' &&
          key !== 'bg_neon_gym' &&
          key !== 'bg_rooftop' &&
          key !== 'bg_dojo')) && (
        <g>
          <defs>
            <radialGradient id="defaultSpotlight" cx="50%" cy="42%" r="58%">
              <stop offset="0%" stopColor="#8a8aff" stopOpacity="0.22" />
              <stop offset="68%" stopColor="#14141b" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#0b0b0f" stopOpacity="1" />
            </radialGradient>
          </defs>
          <rect width="320" height="220" fill="url(#defaultSpotlight)" />
          {/* Minimal studio wall accent */}
          <circle cx="160" cy="116" r="76" fill="none" stroke="#8a8aff" strokeWidth="1" opacity="0.16" />
          <circle cx="160" cy="116" r="56" fill="none" stroke="#8a8aff" strokeWidth="1" strokeDasharray="4 6" opacity="0.22" />
          {/* Studio floor */}
          <rect x="0" y="176" width="320" height="44" fill="#0d0d12" />
          <line x1="0" y1="176" x2="320" y2="176" stroke="#27272a" strokeWidth="1.5" />
        </g>
      )}
    </g>
  );
}

export function MascotHatLayer({ itemId }: { itemId?: string }) {
  const key = resolveVisualKey(itemId);
  if (!key) return null;

  switch (key) {
    case 'hat_sweatband':
      return (
        <g>
          <path
            d="M 118 93 Q 160 85 202 93 L 200 103 Q 160 95 120 103 Z"
            fill="#a3e635"
            stroke="#18181b"
            strokeWidth="2"
          />
          <path
            d="M 124 96 Q 160 90 196 96"
            fill="none"
            stroke="#ecfccb"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            opacity="0.85"
          />
        </g>
      );

    case 'hat_gym_cap':
      return (
        <g>
          {/* Backwards brim */}
          <path
            d="M 192 84 Q 216 83 221 91 Q 214 96 195 94 Z"
            fill="#8a8aff"
            stroke="#18181b"
            strokeWidth="2"
          />
          {/* Cap dome */}
          <path
            d="M 119 91 C 122 65 198 65 201 91 Q 160 85 119 91 Z"
            fill="#27272a"
            stroke="#18181b"
            strokeWidth="2"
          />
          {/* Top button & front emblem */}
          <circle cx="160" cy="68" r="3.5" fill="#8a8aff" />
          <rect x="150" y="76" width="20" height="7" rx="3.5" fill="#8a8aff" />
        </g>
      );

    case 'hat_beanie':
      return (
        <g>
          <circle cx="160" cy="58" r="7" fill="#8a8aff" stroke="#18181b" strokeWidth="2" />
          <path
            d="M 119 90 C 121 60 199 60 201 90 Z"
            fill="#3f3f46"
            stroke="#18181b"
            strokeWidth="2"
          />
          {/* Knit ribs */}
          <path d="M 140 65 L 136 86 M 160 62 L 160 85 M 180 65 L 184 86" stroke="#52525b" strokeWidth="2" />
          {/* Folded cuff */}
          <rect
            x="116"
            y="84"
            width="88"
            height="13"
            rx="6"
            fill="#27272a"
            stroke="#18181b"
            strokeWidth="2"
          />
          <rect x="176" y="87" width="12" height="7" rx="2" fill="#8a8aff" />
        </g>
      );

    case 'hat_viking_helm':
      return (
        <g>
          {/* Left & right curved horns */}
          <path
            d="M 124 81 C 106 79 97 65 103 52 C 107 62 114 68 128 71 Z"
            fill="#f4f4f5"
            stroke="#18181b"
            strokeWidth="2"
          />
          <path
            d="M 196 81 C 214 79 223 65 217 52 C 213 62 206 68 192 71 Z"
            fill="#f4f4f5"
            stroke="#18181b"
            strokeWidth="2"
          />
          {/* Steel dome */}
          <path
            d="M 118 90 C 122 61 198 61 202 90 Z"
            fill="#71717a"
            stroke="#18181b"
            strokeWidth="2"
          />
          {/* Center ridge & rim */}
          <rect x="155" y="63" width="10" height="27" rx="3" fill="#a1a1aa" stroke="#18181b" strokeWidth="1.5" />
          <rect x="116" y="85" width="88" height="9" rx="4" fill="#52525b" stroke="#18181b" strokeWidth="2" />
          <circle cx="130" cy="89.5" r="2" fill="#e4e4e7" />
          <circle cx="160" cy="89.5" r="2" fill="#e4e4e7" />
          <circle cx="190" cy="89.5" r="2" fill="#e4e4e7" />
        </g>
      );

    case 'hat_crown':
      return (
        <g>
          <path
            d="M 129 88 L 125 60 L 145 73 L 160 54 L 175 73 L 195 60 L 191 88 Z"
            fill="#facc15"
            stroke="#713f12"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="129" y="81" width="62" height="8" rx="3" fill="#eab308" stroke="#713f12" strokeWidth="1.5" />
          <circle cx="160" cy="72" r="4" fill="#8a8aff" stroke="#ffffff" strokeWidth="1" />
          <circle cx="141" cy="77" r="2.8" fill="#22d3ee" />
          <circle cx="179" cy="77" r="2.8" fill="#22d3ee" />
        </g>
      );

    default:
      return null;
  }
}

export function MascotGlassesLayer({ itemId }: { itemId?: string }) {
  const key = resolveVisualKey(itemId);
  if (!key) return null;

  switch (key) {
    case 'glasses_sport':
      return (
        <g>
          <path
            d="M 125 109 Q 160 105 195 109 L 191 121 Q 173 124 162 117 L 158 117 Q 147 124 129 121 Z"
            fill="#18181b"
            stroke="#a3e635"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 132 112 L 146 111 L 138 119 Z"
            fill="#a3e635"
            opacity="0.45"
          />
          <path
            d="M 168 111 L 182 112 L 174 119 Z"
            fill="#a3e635"
            opacity="0.45"
          />
        </g>
      );

    case 'glasses_specs':
      return (
        <g>
          <rect
            x="128"
            y="106"
            width="28"
            height="16"
            rx="5"
            fill="#8a8aff"
            fillOpacity="0.16"
            stroke="#fafafa"
            strokeWidth="2.2"
          />
          <rect
            x="164"
            y="106"
            width="28"
            height="16"
            rx="5"
            fill="#8a8aff"
            fillOpacity="0.16"
            stroke="#fafafa"
            strokeWidth="2.2"
          />
          <line x1="156" y1="113" x2="164" y2="113" stroke="#fafafa" strokeWidth="2.2" />
          <line x1="133" y1="110" x2="139" y2="110" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
          <line x1="169" y1="110" x2="175" y2="110" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
        </g>
      );

    case 'glasses_visor':
      return (
        <g>
          <rect
            x="124"
            y="105"
            width="72"
            height="17"
            rx="8.5"
            fill="#22d3ee"
            fillOpacity="0.34"
            stroke="#22d3ee"
            strokeWidth="2.2"
          />
          <line x1="132" y1="113.5" x2="188" y2="113.5" stroke="#a5f3fc" strokeWidth="1.5" strokeDasharray="6 4" />
          <circle cx="184" cy="110" r="2" fill="#8a8aff" />
        </g>
      );

    default:
      return null;
  }
}

export function MascotHandheldLayer({ itemId }: { itemId?: string }) {
  const key = resolveVisualKey(itemId);
  if (!key) return null;

  switch (key) {
    case 'handheld_dumbbell':
      return (
        <g transform="translate(216 122) rotate(-22)">
          <rect x="-15" y="-3.5" width="30" height="7" rx="3" fill="#d4d4d8" stroke="#18181b" strokeWidth="1.5" />
          <rect x="-24" y="-12" width="11" height="24" rx="3.5" fill="#27272a" stroke="#8a8aff" strokeWidth="1.8" />
          <rect x="13" y="-12" width="11" height="24" rx="3.5" fill="#27272a" stroke="#8a8aff" strokeWidth="1.8" />
        </g>
      );

    case 'handheld_shaker':
      return (
        <g transform="translate(217 123) rotate(10)">
          <path
            d="M -10 -14 L 10 -14 L 8 16 Q 0 19 -8 16 Z"
            fill="#27272a"
            stroke="#e4e4e7"
            strokeWidth="1.6"
          />
          {/* Liquid level */}
          <path d="M -8.5 -2 L 8.5 -2 L 7.5 14 Q 0 16.5 -7.5 14 Z" fill="#8a8aff" opacity="0.85" />
          {/* Lid */}
          <rect x="-11.5" y="-20" width="23" height="6.5" rx="2.5" fill="#8a8aff" stroke="#18181b" strokeWidth="1.5" />
          <rect x="2" y="-24" width="6" height="4" rx="1.5" fill="#fafafa" />
        </g>
      );

    case 'handheld_chalk':
      return (
        <g transform="translate(217 124) rotate(8)">
          <path
            d="M -11 -10 L 11 -10 L 13 12 Q 0 17 -13 12 Z"
            fill="#3f3f46"
            stroke="#18181b"
            strokeWidth="1.8"
          />
          <rect x="-11" y="-12" width="22" height="5" rx="2.5" fill="#8a8aff" />
          {/* Chalk puffs */}
          <circle cx="-4" cy="-18" r="4" fill="#fafafa" opacity="0.85" />
          <circle cx="4" cy="-21" r="3" fill="#fafafa" opacity="0.7" />
          <circle cx="9" cy="-16" r="2.5" fill="#fafafa" opacity="0.6" />
        </g>
      );

    case 'handheld_gold_kb':
      return (
        <g transform="translate(218 124) rotate(8)">
          {/* Handle */}
          <path
            d="M -9 -8 C -9 -22 9 -22 9 -8"
            fill="none"
            stroke="#facc15"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Bell body */}
          <circle cx="0" cy="4" r="14" fill="#eab308" stroke="#713f12" strokeWidth="2" />
          <path d="M -6 -2 A 8 8 0 0 1 4 -5" fill="none" stroke="#fef08a" strokeWidth="2.5" strokeLinecap="round" />
          <text
            x="0"
            y="8"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="800"
            fill="#422006"
          >
            24
          </text>
        </g>
      );

    default:
      return null;
  }
}
