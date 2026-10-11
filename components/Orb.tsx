"use client";

import React, { useEffect, useRef } from "react";
import { OrbState } from "@/lib/types";

interface OrbProps {
  state: OrbState;
  audioVolume?: number; // 0.0 to 1.0 from microphone
  onClick?: () => void;
}

export const Orb: React.FC<OrbProps> = ({ state, audioVolume = 0, onClick }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let angle = 0;
    let pulseAngle = 0;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;

      // Base radius with slight volume response
      const volumeBump = state === "listening" ? audioVolume * 22 : 0;
      const baseRadius = 78 + volumeBump;

      // Dynamic rotation speeds per state
      let speed = 0.008;
      let glowColor = "rgba(201, 162, 75, 0.22)";
      let coreGlow = "rgba(232, 201, 121, 0.12)";

      if (state === "listening") {
        speed = 0.022;
        glowColor = "rgba(232, 201, 121, 0.45)";
        coreGlow = "rgba(232, 201, 121, 0.3)";
      } else if (state === "patient") {
        speed = 0.005;
        glowColor = "rgba(201, 162, 75, 0.35)";
        coreGlow = "rgba(201, 162, 75, 0.15)";
      } else if (state === "working") {
        speed = 0.035;
        glowColor = "rgba(201, 162, 75, 0.5)";
        coreGlow = "rgba(139, 42, 49, 0.25)"; // touch of dignified oxblood pulse
      } else if (state === "speaking") {
        speed = 0.016;
        const speechPulse = Math.sin(pulseAngle * 3) * 8;
        glowColor = `rgba(232, 201, 121, ${0.35 + Math.sin(pulseAngle * 2) * 0.15})`;
        coreGlow = `rgba(201, 162, 75, ${0.25 + speechPulse * 0.01})`;
      } else if (state === "done") {
        speed = 0.008;
        glowColor = "rgba(232, 201, 121, 0.6)";
        coreGlow = "rgba(201, 162, 75, 0.4)";
      }

      angle += speed;
      pulseAngle += 0.03;

      // Inner Core Aura
      const radialGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, baseRadius * 1.3);
      radialGrad.addColorStop(0, coreGlow);
      radialGrad.addColorStop(0.5, glowColor);
      radialGrad.addColorStop(1, "rgba(7, 11, 20, 0)");
      ctx.fillStyle = radialGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.35, 0, Math.PI * 2);
      ctx.fill();

      // Concentric Armillary Rings
      const ringSpecs = [
        { r: baseRadius * 1.15, rot: angle * 1.1, dash: [4, 6], color: "rgba(201, 162, 75, 0.35)", lw: 1 },
        { r: baseRadius, rot: -angle * 0.9, dash: [], color: "rgba(201, 162, 75, 0.75)", lw: 1.5 },
        { r: baseRadius * 0.82, rot: angle * 1.4, dash: [8, 12], color: "rgba(232, 201, 121, 0.5)", lw: 1 },
        { r: baseRadius * 0.62, rot: -angle * 1.8, dash: [2, 4], color: "rgba(201, 162, 75, 0.6)", lw: 1 },
        { r: baseRadius * 0.42, rot: angle * 0.5, dash: [], color: "rgba(201, 162, 75, 0.85)", lw: 1.5 },
      ];

      ringSpecs.forEach((ring) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ring.rot);
        ctx.beginPath();
        ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.lw;
        if (ring.dash.length) {
          ctx.setLineDash(ring.dash);
        }
        ctx.stroke();
        ctx.restore();
      });

      // Astrolabe Cardinal Ticks
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle * 0.4);
      for (let i = 0; i < 24; i++) {
        const theta = (i * Math.PI) / 12;
        const isMajor = i % 6 === 0;
        const tickInner = baseRadius * 1.18;
        const tickOuter = tickInner + (isMajor ? 8 : 4);

        ctx.beginPath();
        ctx.moveTo(Math.cos(theta) * tickInner, Math.sin(theta) * tickInner);
        ctx.lineTo(Math.cos(theta) * tickOuter, Math.sin(theta) * tickOuter);
        ctx.strokeStyle = isMajor ? "rgba(232, 201, 121, 0.75)" : "rgba(201, 162, 75, 0.3)";
        ctx.lineWidth = isMajor ? 1.5 : 1;
        ctx.stroke();
      }
      ctx.restore();

      // Center Concentrated Core Node
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = state === "working" ? "var(--oxblood)" : "var(--brass-glow)";
      ctx.shadowColor = "rgba(232, 201, 121, 0.8)";
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [state, audioVolume]);

  const stateLabels: Record<OrbState, { urdu: string; eng: string; color: string }> = {
    idle: {
      urdu: "حکم کا منتظر",
      eng: "Awaiting your instruction",
      color: "text-brass",
    },
    listening: {
      urdu: "سن رہا ہوں…",
      eng: "Listening to your voice",
      color: "text-brass-glow animate-pulse",
    },
    patient: {
      urdu: "آپ سوچ رہے ہیں، میں انتظار کر رہا ہوں…",
      eng: "Listening patiently",
      color: "text-brass-glow",
    },
    working: {
      urdu: "غور و خوض جاری ہے…",
      eng: "Deliberating instruction",
      color: "text-brass",
    },
    speaking: {
      urdu: "جواب دے رہا ہوں…",
      eng: "Speaking response",
      color: "text-ivory",
    },
    done: {
      urdu: "کام مکمل ہو گیا",
      eng: "Directive completed",
      color: "text-brass-glow font-bold",
    },
  };

  const currentLabel = stateLabels[state];

  return (
    <div className="flex flex-col items-center justify-center select-none py-1">
      {/* Interactive Armillary Sphere Canvas */}
      <div
        onClick={onClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            onClick?.();
          }
        }}
        aria-label={`Armillary Orb: ${currentLabel.eng}`}
        className="relative group cursor-pointer flex items-center justify-center"
      >
        {/* Subtle circular pedestal platform */}
        <div className="absolute w-[270px] h-[270px] rounded-full border border-slateLine/40 bg-dark/40 shadow-[0_0_50px_rgba(7,11,20,0.9)] pointer-events-none" />
        <canvas
          ref={canvasRef}
          width={280}
          height={280}
          className="relative z-10 block transition-transform duration-300 group-hover:scale-[1.02]"
        />
        {/* Floating tooltip invitation on idle */}
        {state === "idle" && (
          <div className="absolute inset-0 z-20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-dark/70 rounded-full text-xs font-sans tracking-widest uppercase text-brass text-center p-4">
            Tap to Speak / بولنے کے لیے دبائیں
          </div>
        )}
      </div>

      {/* State Indicators */}
      <div className="mt-2 text-center space-y-0.5">
        <div className={`font-urdu text-xl sm:text-2xl ${currentLabel.color} tracking-wide`}>
          {currentLabel.urdu}
        </div>
        <div className="text-[12px] sm:text-[13px] font-sans tracking-[0.22em] text-ivory-faint uppercase font-medium">
          {currentLabel.eng}
        </div>
      </div>
    </div>
  );
};
