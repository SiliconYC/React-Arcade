import { PAIR_COLORS, PairColorId } from '../game/types';

interface PairSymbolIconProps {
  color: PairColorId;
  linked: boolean;
  size?: number;
}

export function PairSymbolIcon({ color, linked, size = 16 }: PairSymbolIconProps) {
  const spec = PAIR_COLORS[color];

  if (linked) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-label={`${spec.label} linked`}
        className="shrink-0"
      >
        <path
          d="M4.5 10.5L8.2 14.2L15.8 6.4"
          stroke={spec.lightHex}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-label={`${spec.label} unlinked`}
      className="shrink-0"
    >
      {spec.symbol === 'ring' && (
        <>
          <circle cx="10" cy="10" r="6" stroke={spec.lightHex} strokeWidth="2.1" />
          <circle cx="10" cy="10" r="2.2" fill={spec.lightHex} />
        </>
      )}
      {spec.symbol === 'diamond' && (
        <path
          d="M10 3.5L16.5 10L10 16.5L3.5 10Z"
          stroke={spec.lightHex}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      )}
      {spec.symbol === 'square' && (
        <rect
          x="4.5"
          y="4.5"
          width="11"
          height="11"
          rx="2.5"
          stroke={spec.lightHex}
          strokeWidth="2.1"
        />
      )}
      {spec.symbol === 'orbit' && (
        <>
          <circle cx="10" cy="10" r="6" stroke={spec.lightHex} strokeWidth="2.1" />
          <circle cx="10" cy="10" r="2.4" stroke={spec.lightHex} strokeWidth="1.8" />
        </>
      )}
      {spec.symbol === 'star' && (
        <path
          d="M10 2.8L12.1 7.9L17.2 10L12.1 12.1L10 17.2L7.9 12.1L2.8 10L7.9 7.9Z"
          fill={spec.lightHex}
        />
      )}
      {spec.symbol === 'triangle' && (
        <path
          d="M10 4L16.2 15H3.8Z"
          stroke={spec.lightHex}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      )}
      {spec.symbol === 'plus' && (
        <path
          d="M10 4.2V15.8M4.2 10H15.8"
          stroke={spec.lightHex}
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
