import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Heart, Sparkles, Star } from 'lucide-react';

export type ReactionType = 'like' | 'fire' | 'clap' | 'laugh' | 'wow' | 'adore';

export interface ReactionMeta {
  type: ReactionType;
  emoji: string;
  labelAr: string;
  labelEn: string;
  accentText: string;
  accentBg: string;
  ringColor: string;
  particleColors: string[];
  sparkEmojis: string[];
}

export const REACTIONS: ReactionMeta[] = [
  {
    type: 'like',
    emoji: '❤️',
    labelAr: 'أحببته',
    labelEn: 'Love',
    accentText: 'text-rose-500',
    accentBg: 'bg-rose-50 dark:bg-rose-950/35',
    ringColor: 'border-rose-400/70',
    particleColors: ['#f43f5e', '#fb7185', '#fda4af', '#ec4899'],
    sparkEmojis: ['❤️', '💖', '✨'],
  },
  {
    type: 'fire',
    emoji: '🔥',
    labelAr: 'رائع',
    labelEn: 'Fire',
    accentText: 'text-orange-500',
    accentBg: 'bg-orange-50 dark:bg-orange-950/35',
    ringColor: 'border-orange-400/70',
    particleColors: ['#f97316', '#fb923c', '#facc15', '#ef4444'],
    sparkEmojis: ['🔥', '⚡', '✨'],
  },
  {
    type: 'clap',
    emoji: '👏',
    labelAr: 'أحسنت',
    labelEn: 'Bravo',
    accentText: 'text-emerald-500',
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/35',
    ringColor: 'border-emerald-400/70',
    particleColors: ['#10b981', '#34d399', '#38bdf8', '#facc15'],
    sparkEmojis: ['👏', '🌟', '✨'],
  },
  {
    type: 'laugh',
    emoji: '😂',
    labelAr: 'أضحكني',
    labelEn: 'Haha',
    accentText: 'text-amber-500',
    accentBg: 'bg-amber-50 dark:bg-amber-950/35',
    ringColor: 'border-amber-400/70',
    particleColors: ['#f59e0b', '#fbbf24', '#fde047', '#fb7185'],
    sparkEmojis: ['😂', '😆', '✨'],
  },
  {
    type: 'wow',
    emoji: '😮',
    labelAr: 'مذهل',
    labelEn: 'Wow',
    accentText: 'text-sky-500',
    accentBg: 'bg-sky-50 dark:bg-sky-950/35',
    ringColor: 'border-sky-400/70',
    particleColors: ['#0ea5e9', '#38bdf8', '#818cf8', '#facc15'],
    sparkEmojis: ['😮', '💫', '✨'],
  },
  {
    type: 'adore',
    emoji: '😍',
    labelAr: 'عشق',
    labelEn: 'Adore',
    accentText: 'text-pink-500',
    accentBg: 'bg-pink-50 dark:bg-pink-950/35',
    ringColor: 'border-pink-400/70',
    particleColors: ['#ec4899', '#f472b6', '#f43f5e', '#fbbf24'],
    sparkEmojis: ['😍', '💕', '✨'],
  },
];

export const REACTION_MAP: Record<ReactionType, ReactionMeta> = REACTIONS.reduce(
  (acc, r) => {
    acc[r.type] = r;
    return acc;
  },
  {} as Record<ReactionType, ReactionMeta>
);

export interface ParticleSeed {
  id: string;
  kind: 'heart' | 'star' | 'sparkle' | 'dot' | 'emoji';
  color: string;
  emoji?: string;
  dx: number;
  dy: number;
  swayX: number;
  scale: number;
  rotate: number;
  delay: number;
  duration: number;
}

export interface ParticleBurst {
  id: string;
  mode: 'doubleTap' | 'button' | 'stream';
  reaction: ReactionType;
  x: number;
  y: number;
  particles: ParticleSeed[];
}

export function createParticleBurst(
  mode: 'doubleTap' | 'button' | 'stream',
  reaction: ReactionType = 'like',
  x = 0,
  y = 0
): ParticleBurst {
  const meta = REACTION_MAP[reaction] || REACTION_MAP.like;
  const count = mode === 'doubleTap' ? 16 : mode === 'stream' ? 5 : 10;
  const particles: ParticleSeed[] = [];

  for (let i = 0; i < count; i++) {
    const color = meta.particleColors[i % meta.particleColors.length];
    const kindPool: ParticleSeed['kind'][] =
      reaction === 'like' || reaction === 'adore'
        ? ['heart', 'sparkle', 'dot', 'emoji', 'heart']
        : ['emoji', 'star', 'sparkle', 'dot', 'emoji'];
    const kind = kindPool[i % kindPool.length];
    const emoji = meta.sparkEmojis[i % meta.sparkEmojis.length];

    if (mode === 'doubleTap') {
      // Radial burst combined with buoyant upward lift
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const radius = 58 + Math.random() * 68;
      const dx = Math.cos(angle) * radius;
      const dy = Math.sin(angle) * radius - (36 + Math.random() * 44);
      particles.push({
        id: `${i}_${Math.random().toString(36).slice(2, 6)}`,
        kind,
        color,
        emoji,
        dx,
        dy,
        swayX: (Math.random() - 0.5) * 26,
        scale: 0.72 + Math.random() * 0.6,
        rotate: (Math.random() - 0.5) * 60,
        delay: i * 0.015,
        duration: 0.78 + Math.random() * 0.32,
      });
    } else if (mode === 'stream') {
      // Graceful rising hearts for live video streams
      particles.push({
        id: `${i}_${Math.random().toString(36).slice(2, 6)}`,
        kind: i % 3 === 0 ? 'sparkle' : 'heart',
        color,
        emoji,
        dx: (Math.random() - 0.5) * 56,
        dy: -(130 + Math.random() * 110),
        swayX: (Math.random() - 0.5) * 34,
        scale: 0.75 + Math.random() * 0.55,
        rotate: (Math.random() - 0.5) * 38,
        delay: i * 0.06,
        duration: 1.15 + Math.random() * 0.4,
      });
    } else {
      // Button fountain upward burst
      const spread = (i / Math.max(1, count - 1) - 0.5) * 90 + (Math.random() - 0.5) * 18;
      particles.push({
        id: `${i}_${Math.random().toString(36).slice(2, 6)}`,
        kind,
        color,
        emoji,
        dx: spread,
        dy: -(56 + Math.random() * 62),
        swayX: (Math.random() - 0.5) * 22,
        scale: 0.65 + Math.random() * 0.5,
        rotate: (Math.random() - 0.5) * 50,
        delay: i * 0.02,
        duration: 0.7 + Math.random() * 0.28,
      });
    }
  }

  return {
    id: `burst_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    mode,
    reaction,
    x,
    y,
    particles,
  };
}

interface ReactionParticlesProps {
  bursts: ParticleBurst[];
  heroSize?: 'md' | 'lg';
}

export const ReactionParticlesOverlay: React.FC<ReactionParticlesProps> = ({
  bursts,
  heroSize = 'md',
}) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none overflow-visible z-40"
    >
      <AnimatePresence>
        {bursts.map((burst) => {
          const meta = REACTION_MAP[burst.reaction] || REACTION_MAP.like;
          const isLargeHero = heroSize === 'lg';

          return (
            <div
              key={burst.id}
              className="absolute pointer-events-none"
              style={{ left: burst.x, top: burst.y }}
            >
              {/* Expanding Shockwave Ring for double-tap */}
              {burst.mode === 'doubleTap' && !prefersReducedMotion && (
                <div className="-translate-x-1/2 -translate-y-1/2">
                  <motion.div
                    initial={{ scale: 0.25, opacity: 0.75 }}
                    animate={{ scale: isLargeHero ? 2.8 : 2.2, opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.62, ease: [0.16, 1, 0.3, 1] }}
                    className={`w-16 h-16 rounded-full border-2 ${meta.ringColor}`}
                  />
                </div>
              )}

              {/* Central Hero Pop for double-tap */}
              {burst.mode === 'doubleTap' && (
                <div className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2">
                  <motion.div
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0, scale: 0.9 }
                        : { opacity: 0, scale: 0.25, rotate: -14, y: 0 }
                    }
                    animate={
                      prefersReducedMotion
                        ? { opacity: [0, 1, 0], scale: 1 }
                        : {
                            opacity: [0, 1, 1, 0],
                            scale: [0.25, 1.28, 0.96, 1.18],
                            rotate: [-14, 8, -3, 0],
                            y: [0, -6, -10, -24],
                          }
                    }
                    exit={{ opacity: 0 }}
                    transition={{
                      duration: prefersReducedMotion ? 0.45 : 0.85,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="drop-shadow-[0_10px_25px_rgba(244,63,94,0.45)]"
                  >
                    {burst.reaction === 'like' ? (
                      <Heart
                        className={`${
                          isLargeHero ? 'w-28 h-28' : 'w-20 h-20'
                        } text-rose-500 fill-rose-500`}
                      />
                    ) : (
                      <span className={`${isLargeHero ? 'text-7xl' : 'text-5xl'} leading-none block`}>
                        {meta.emoji}
                      </span>
                    )}
                  </motion.div>
                </div>
              )}

              {/* Floating Particles */}
              {!prefersReducedMotion &&
                burst.particles.map((p) => (
                  <div
                    key={p.id}
                    className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2"
                  >
                    <motion.div
                      initial={{
                        x: 0,
                        y: 0,
                        scale: 0.2,
                        opacity: 0,
                        rotate: 0,
                      }}
                      animate={{
                        x: [0, p.dx * 0.65 + p.swayX, p.dx],
                        y: [0, p.dy * 0.55, p.dy],
                        scale: [0.2, p.scale * 1.1, p.scale * 0.85, 0.25],
                        opacity: [0, 1, 0.95, 0],
                        rotate: [0, p.rotate * 0.6, p.rotate],
                      }}
                      exit={{ opacity: 0 }}
                      transition={{
                        duration: p.duration,
                        delay: p.delay,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="will-change-transform"
                    >
                      {p.kind === 'heart' && (
                        <Heart
                          className="w-4 h-4 drop-shadow-sm"
                          style={{ color: p.color, fill: p.color }}
                        />
                      )}
                      {p.kind === 'star' && (
                        <Star
                          className="w-3.5 h-3.5 drop-shadow-sm"
                          style={{ color: p.color, fill: p.color }}
                        />
                      )}
                      {p.kind === 'sparkle' && (
                        <Sparkles className="w-3.5 h-3.5" style={{ color: p.color }} />
                      )}
                      {p.kind === 'dot' && (
                        <span
                          className="block w-2 h-2 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                      )}
                      {p.kind === 'emoji' && (
                        <span className="text-sm leading-none block select-none">{p.emoji}</span>
                      )}
                    </motion.div>
                  </div>
                ))}
            </div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
