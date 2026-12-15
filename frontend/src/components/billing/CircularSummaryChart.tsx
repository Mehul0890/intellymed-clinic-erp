import React from 'react';
import { DollarSign, Heart, Hourglass } from 'lucide-react';

interface CircularSummaryChartProps {
  totalAmount: number;
  received: number;
  requested: number;
  nonInsurance: number;
  currencySymbol: string;
}

function formatCompact(value: number, symbol: string): string {
  if (value >= 1000) {
    const k = (value / 1000).toFixed(1).replace('.', ',');
    return `${symbol === '$' ? '' : symbol}${k}k`;
  }
  return `${symbol}${value.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

export const CircularSummaryChart: React.FC<CircularSummaryChartProps> = ({
  totalAmount,
  received,
  requested,
  nonInsurance,
  currencySymbol,
}) => {
  const sum = Math.max(received + requested + nonInsurance, 1);
  const size = 220;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Gap between rounded arc segments
  const gap = 22;
  const usable = Math.max(circumference - gap * 3, circumference * 0.7);

  const segYellow = Math.max((nonInsurance / sum) * usable, 24);
  const segPink = Math.max((received / sum) * usable, 24);
  const segBlue = Math.max((requested / sum) * usable, 24);

  // Normalize so segments + 3 gaps fit circumference
  const totalSegs = segYellow + segPink + segBlue;
  const scale = usable / totalSegs;
  const yLen = segYellow * scale;
  const pLen = segPink * scale;
  const bLen = segBlue * scale;

  const yOffset = circumference * 0.62;
  const pOffset = yOffset - yLen - gap;
  const bOffset = pOffset - pLen - gap;

  return (
    <div className="relative mx-auto flex h-[230px] w-[230px] items-center justify-center select-none">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        {/* Track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#ECE8DC"
          strokeWidth={strokeWidth}
        />

        {/* Yellow Segment (Non-insurance) */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#F5DF7D"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${yLen} ${circumference}`}
          strokeDashoffset={yOffset}
          className="transition-all duration-500"
        />

        {/* Pink Segment (Payments received) */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#F7C2E1"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${pLen} ${circumference}`}
          strokeDashoffset={pOffset}
          className="transition-all duration-500"
        />

        {/* Blue Segment (Payments requested) */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#B8D4F6"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${bLen} ${circumference}`}
          strokeDashoffset={bOffset}
          className="transition-all duration-500"
        />
      </svg>

      {/* Floating circular icon badges matching reference */}
      <div
        title={`Non-insurance: ${currencySymbol}${nonInsurance.toLocaleString()}`}
        className="absolute left-3 top-14 flex h-8 w-8 items-center justify-center rounded-full border-2 border-clinic-cream bg-clinic-yellow text-clinic-black shadow-sm"
      >
        <DollarSign className="h-4 w-4" />
      </div>
      <div
        title={`Payments received: ${currencySymbol}${received.toLocaleString()}`}
        className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-clinic-cream bg-clinic-pink text-clinic-black shadow-sm"
      >
        <Heart className="h-4 w-4" />
      </div>
      <div
        title={`Payments requested: ${currencySymbol}${requested.toLocaleString()}`}
        className="absolute bottom-6 left-6 flex h-8 w-8 items-center justify-center rounded-full border-2 border-clinic-cream bg-clinic-blue text-clinic-black shadow-sm"
      >
        <Hourglass className="h-4 w-4" />
      </div>

      {/* Centered Metric */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-4xl font-extrabold tracking-tight text-clinic-black">
          {formatCompact(totalAmount, currencySymbol)}
        </span>
        <span className="mt-0.5 text-[11px] font-medium text-clinic-muted">Total volume</span>
      </div>
    </div>
  );
};
