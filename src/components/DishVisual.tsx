import React, { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { Dish } from '../types/tasteguard';

interface DishVisualProps {
  dish: Dish;
  className?: string;
}

const TONE_MAP: Record<Dish['visualTone'], string> = {
  terracotta: 'from-[#FDE6DC] via-[#FAF0E8] to-[#F3DFD3] text-[#AB3504]',
  emerald: 'from-[#E6F6EB] via-[#F2F8F3] to-[#DDF0E2] text-[#006E2D]',
  amber: 'from-[#FEF2D6] via-[#FAF6EC] to-[#F4E6C3] text-[#92400E]',
  stone: 'from-[#EFECE6] via-[#F7F5F1] to-[#E7E2D9] text-[#5E5F5D]',
  sage: 'from-[#E9EFE7] via-[#F3F5F0] to-[#DCE5D9] text-[#3B5238]',
  plum: 'from-[#F2E6E9] via-[#F8F3F4] to-[#E8D8DC] text-[#7B2D3E]',
};

export const DishVisual: React.FC<DishVisualProps> = ({ dish, className = 'h-44 w-full' }) => {
  const [imgError, setImgError] = useState(false);

  if (dish.imageUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-[#F1F1EE] ${className}`}>
        <img
          src={dish.imageUrl}
          alt={dish.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center bg-gradient-to-br p-4 text-center ${TONE_MAP[dish.visualTone]} ${className}`}
      role="img"
      aria-label={dish.name}
    >
      <UtensilsCrossed className="mb-2 h-8 w-8 opacity-75" strokeWidth={1.75} />
      <p className="max-w-[85%] text-sm font-bold leading-tight text-[#1A1C1A]">{dish.name}</p>
      <p className="mt-1 text-xs font-medium opacity-80">{dish.cuisine}</p>
    </div>
  );
};
