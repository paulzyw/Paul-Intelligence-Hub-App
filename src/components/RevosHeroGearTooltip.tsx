import { useId } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Sparkles } from 'lucide-react';
import type { HeroGearId } from './RevosHeroLayer1Svg';

export interface HoveredHeroGearState {
  id: HeroGearId;
  top: number;
  left: number;
  placement: 'left' | 'right' | 'top' | 'bottom';
}

interface ModuleTooltipCopy {
  number: string;
  title: string;
  subtitle: string;
}

const MODULE_TOOLTIPS: Record<Exclude<HeroGearId, 'intelligence'>, ModuleTooltipCopy> = {
  gtm: {
    number: '01',
    title: 'GTMOS',
    subtitle: 'Revenue Strategy',
  },
  lead: {
    number: '02',
    title: 'Lead Qualification',
    subtitle: 'Identify Revenue Potential',
  },
  pipeline: {
    number: '03',
    title: 'Pipeline Assessment',
    subtitle: 'Evaluate Deal Quality and Winability',
  },
};

function ChamferedHudTooltip({ content }: { content: ModuleTooltipCopy }) {
  const uid = useId().replace(/:/g, '');
  const topRimGradId = `hud-top-rim-${uid}`;
  const rimGlowId = `hud-rim-glow-${uid}`;

  return (
    <div className="relative w-[280px] select-none">
      {/* Ambient radial outer glow matching the chamfered HUD frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-1 rounded-2xl bg-[radial-gradient(circle_at_85%_15%,rgba(0,195,255,0.22),transparent_55%)] blur-md"
      />

      {/* Clipped bg-hero-primary surface */}
      <div
        className="relative overflow-hidden bg-bg-hero-primary/95 px-6 py-5 backdrop-blur-md shadow-[0_20px_50px_rgba(0,0,0,0.65)] [clip-path:polygon(16px_0%,calc(100%-16px)_0%,100%_16px,100%_calc(100%-16px),calc(100%-16px)_100%,16px_100%,0%_calc(100%-16px),0%_16px)]"
      >
        {/* Subtle internal directional blue HUD sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_92%_8%,rgba(10,159,222,0.22)_0%,rgba(10,159,222,0.06)_45%,transparent_75%)]"
        />

        <div className="relative z-10 flex flex-col">
          <span className="text-[26px] font-extrabold leading-none tracking-tight text-[#00c8ff] [text-shadow:0_0_14px_rgba(0,200,255,0.48)] mb-2">
            {content.number}
          </span>
          <h3 className="text-[19px] font-bold leading-snug tracking-tight text-text-hero-primary mb-1">
            {content.title}
          </h3>
          <p className="text-[15px] font-normal leading-snug text-text-hero-primary/85">
            {content.subtitle}
          </p>
        </div>
      </div>

      {/* Crisp octagonal double wireframe + glowing corner rims */}
      <svg
        aria-hidden="true"
        viewBox="0 0 280 150"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      >
        <defs>
          <linearGradient id={topRimGradId} x1="45%" y1="0%" x2="100%" y2="45%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="52%" stopColor="#38bdf8" stopOpacity="0.95" />
            <stop offset="78%" stopColor="#7dd3fc" stopOpacity="1" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
          </linearGradient>
          <filter id={rimGlowId} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Primary crisp outer wireframe */}
        <polygon
          points="16,1 264,1 279,16 279,134 264,149 16,149 1,134 1,16"
          fill="none"
          stroke="rgba(186, 230, 253, 0.55)"
          strokeWidth="1.25"
          vectorEffect="non-scaling-stroke"
        />

        {/* Top-left inner stepped technical rail */}
        <polyline
          points="5.5,32 5.5,18 18,5.5 40,5.5"
          fill="none"
          stroke="rgba(186, 230, 253, 0.35)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />

        {/* Bottom-left inner stepped technical rail */}
        <polyline
          points="5.5,102 5.5,132 18,144.5 92,144.5"
          fill="none"
          stroke="rgba(186, 230, 253, 0.32)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />

        {/* Bottom-right inner stepped technical rail */}
        <polyline
          points="274.5,108 274.5,132 262,144.5 230,144.5"
          fill="none"
          stroke="rgba(125, 211, 252, 0.45)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />

        {/* Top-right luminous cyan HUD rim */}
        <polyline
          points="136,1 264,1 279,16 279,72"
          fill="none"
          stroke={`url(#${topRimGradId})`}
          strokeWidth="2"
          filter={`url(#${rimGlowId})`}
          vectorEffect="non-scaling-stroke"
        />

        {/* Bottom-right subtle cyan edge highlight */}
        <polyline
          points="279,112 279,134 264,149 224,149"
          fill="none"
          stroke="rgba(56, 189, 248, 0.72)"
          strokeWidth="1.5"
          filter={`url(#${rimGlowId})`}
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {/* Luminous beacon node on the left border edge */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-[1px] top-[44%] -translate-x-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center"
      >
        <span className="absolute h-4 w-4 rounded-full bg-[#00c8ff]/55 blur-[4px]" />
        <span className="relative h-2 w-2 rounded-full bg-white shadow-[0_0_8px_2px_#38bdf8]" />
      </span>
    </div>
  );
}

function AiReasoningTooltip() {
  return (
    <div className="relative w-[224px] select-none">
      {/* Ambient AI accent aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-1 rounded-2xl bg-accent/20 blur-md"
      />

      <div className="relative overflow-hidden rounded-2xl border border-accent/45 bg-bg-hero-primary/95 px-4 py-3.5 backdrop-blur-xl shadow-[0_18px_46px_rgba(0,0,0,0.65)]">
        {/* Top neural energy beam */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-accent to-transparent"
        />

        {/* Subtle radial AI core illumination */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(95%_110%_at_18%_50%,color-mix(in_srgb,var(--accent)_20%,transparent)_0%,transparent_70%)]"
        />

        {/* Precision corner reticles */}
        <span aria-hidden="true" className="pointer-events-none absolute left-1.5 top-1.5 h-2 w-2 border-l border-t border-accent/60 rounded-tl-[2px]" />
        <span aria-hidden="true" className="pointer-events-none absolute right-1.5 top-1.5 h-2 w-2 border-r border-t border-accent/60 rounded-tr-[2px]" />
        <span aria-hidden="true" className="pointer-events-none absolute left-1.5 bottom-1.5 h-2 w-2 border-l border-b border-accent/60 rounded-bl-[2px]" />
        <span aria-hidden="true" className="pointer-events-none absolute right-1.5 bottom-1.5 h-2 w-2 border-r border-b border-accent/60 rounded-br-[2px]" />

        <div className="relative z-10 flex items-center gap-3.5">
          {/* AI Orbital Core Emblem */}
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/35 bg-accent/10">
            <svg
              aria-hidden="true"
              viewBox="0 0 36 36"
              className="ai-tooltip-orbital pointer-events-none absolute inset-0 h-full w-full p-0.5 text-accent/70"
            >
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.1"
                strokeDasharray="3 4"
              />
            </svg>
            <Sparkles className="relative h-4 w-4 text-accent drop-shadow-[0_0_8px_var(--accent)]" />
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <h3 className="text-[16px] font-bold leading-none tracking-tight text-text-hero-primary">
              AI Reasoning
            </h3>
            {/* Purely visual neural signal wave */}
            <div aria-hidden="true" className="flex items-center gap-1">
              <span className="h-1 w-6 rounded-full bg-gradient-to-r from-accent to-accent/40" />
              <span className="h-1 w-2.5 rounded-full bg-accent/60" />
              <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_6px_var(--accent)]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RevosHeroGearTooltip({ hoveredGear }: { hoveredGear: HoveredHeroGearState | null }) {
  return (
    <AnimatePresence>
      {hoveredGear && (
        <motion.div
          key={hoveredGear.id}
          initial={{
            opacity: 0,
            scale: 0.94,
            y: hoveredGear.placement === 'top' ? 6 : hoveredGear.placement === 'bottom' ? -6 : 4,
          }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 4 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="pointer-events-none fixed z-50"
          style={{
            top: hoveredGear.top,
            left: hoveredGear.left,
          }}
        >
          {hoveredGear.id === 'intelligence' ? (
            <AiReasoningTooltip />
          ) : (
            <ChamferedHudTooltip content={MODULE_TOOLTIPS[hoveredGear.id]} />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
