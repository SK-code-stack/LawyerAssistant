"use client";

import React, { useEffect, useRef } from "react";
import { OrbState } from "@/lib/types";

interface AstrolabeOrbProps {
  state: OrbState;
  audioVolume?: number;
  onClick?: () => void;
}

export const AstrolabeOrb: React.FC<AstrolabeOrbProps> = ({
  state,
  audioVolume = 0,
  onClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let angle = 0;
    let pulseAngle = 0;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2 - 10;

      const volumeBump = state === "listening" ? audioVolume * 28 : 0;
      const baseR = 86 + volumeBump;

      let speed = 0.007;
      let glowOpacity = 0.25;

      if (state === "listening") {
        speed = 0.024;
        glowOpacity = 0.45 + audioVolume * 0.4;
      } else if (state === "patient") {
        speed = 0.004; // Very steady, calm breathing
        glowOpacity = 0.28 + Math.sin(pulseAngle * 1.5) * 0.08;
      } else if (state === "working") {
        speed = -0.028; // Counter-rotating workroom focus
        glowOpacity = 0.38 + Math.sin(pulseAngle * 3) * 0.12;
      } else if (state === "speaking") {
        speed = 0.015;
        glowOpacity = 0.42 + Math.sin(pulseAngle * 2.5) * 0.18;
      } else if (state === "done") {
        speed = 0.006;
        glowOpacity = 0.5;
      }

      angle += speed;
      pulseAngle += 0.04;

      // 1. Engraved Elliptical Platform
      const platformY = cy + 104;
      const platformRx = 135;
      const platformRy = 28;

      const underGlow = ctx.createRadialGradient(cx, platformY + 6, 10, cx, platformY + 6, platformRx * 1.2);
      underGlow.addColorStop(0, "rgba(201, 162, 75, 0.22)");
      underGlow.addColorStop(0.6, "rgba(201, 162, 75, 0.05)");
      underGlow.addColorStop(1, "rgba(7, 11, 20, 0)");
      ctx.fillStyle = underGlow;
      ctx.beginPath();
      ctx.ellipse(cx, platformY + 6, platformRx * 1.2, platformRy * 1.3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(cx, platformY, platformRx, platformRy, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(201, 162, 75, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(cx, platformY, platformRx * 0.75, platformRy * 0.75, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(201, 162, 75, 0.3)";
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 2. Soft Inner Radial Glow
      const coreGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, baseR * 1.35);
      coreGrad.addColorStop(0, `rgba(232, 201, 121, ${glowOpacity * 0.85})`);
      coreGrad.addColorStop(0.45, `rgba(201, 162, 75, ${glowOpacity * 0.4})`);
      coreGrad.addColorStop(1, "rgba(7, 11, 20, 0)");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.35, 0, Math.PI * 2);
      ctx.fill();

      // 3. 5 Concentric Rings
      const rings = [
        { r: baseR * 1.18, rot: angle * 0.8, tiltX: 1, tiltY: 0.95, dash: [4, 6], lw: 1.2, color: "rgba(201, 162, 75, 0.45)" },
        { r: baseR * 1.02, rot: -angle * 1.1, tiltX: 0.9, tiltY: 1, dash: [], lw: 1.6, color: "rgba(232, 201, 121, 0.85)" },
        { r: baseR * 0.82, rot: angle * 1.4, tiltX: 1, tiltY: 0.75, dash: [8, 10], lw: 1.2, color: "rgba(201, 162, 75, 0.65)" },
        { r: baseR * 0.62, rot: -angle * 1.7, tiltX: 0.8, tiltY: 1, dash: [2, 5], lw: 1.4, color: "rgba(232, 201, 121, 0.75)" },
        { r: baseR * 0.42, rot: angle * 0.6, tiltX: 1, tiltY: 1, dash: [], lw: 1.5, color: "rgba(201, 162, 75, 0.9)" },
      ];

      rings.forEach((ring) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ring.rot);
        ctx.scale(ring.tiltX, ring.tiltY);
        ctx.beginPath();
        ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.lw;
        if (ring.dash.length) ctx.setLineDash(ring.dash);
        ctx.stroke();
        ctx.restore();
      });

      // 4. Astrolabe Cardinal Ticks
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle * 0.35);
      for (let i = 0; i < 36; i++) {
        const theta = (i * Math.PI * 2) / 36;
        const isMajor = i % 6 === 0;
        const inner = baseR * 1.2;
        const outer = inner + (isMajor ? 7 : 3.5);

        ctx.beginPath();
        ctx.moveTo(Math.cos(theta) * inner, Math.sin(theta) * inner);
        ctx.lineTo(Math.cos(theta) * outer, Math.sin(theta) * outer);
        ctx.strokeStyle = isMajor ? "rgba(232, 201, 121, 0.85)" : "rgba(201, 162, 75, 0.35)";
        ctx.lineWidth = isMajor ? 1.5 : 1;
        ctx.stroke();
      }
      ctx.restore();

      // 5. Central Astrolabe Node
      ctx.beginPath();
      ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = state === "working" ? "#C9A24B" : state === "done" ? "#E8C979" : "#E8C979";
      ctx.shadowColor = "rgba(232, 201, 121, 0.85)";
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [state, audioVolume]);

  const stateTexts: Record<OrbState, { urdu: string; eng: string; colorClass: string }> = {
    idle: {
      urdu: "حکم کا منتظر",
      eng: "Awaiting your instruction",
      colorClass: "text-brass",
    },
    listening: {
      urdu: "سن رہا ہوں…",
      eng: "Listening to your voice",
      colorClass: "text-brass-glow animate-pulse",
    },
    patient: {
      urdu: "آپ سوچ رہے ہیں، میں انتظار کر رہا ہوں…",
      eng: "Pondering… listening patiently",
      colorClass: "text-brass-glow",
    },
    working: {
      urdu: "آپ کے ٹاسک پر کام ہو رہا ہے…",
      eng: "Agents collaborating on task",
      colorClass: "text-brass-glow animate-pulse",
    },
    speaking: {
      urdu: "جواب دے رہا ہوں…",
      eng: "Speaking response",
      colorClass: "text-ivory",
    },
    done: {
      urdu: "کام مکمل ہو گیا ہے",
      eng: "Task draft finalized",
      colorClass: "text-brass-glow",
    },
  };

  const current = stateTexts[state];

  return (
    <div className="flex flex-col items-center justify-center select-none w-full">
      <div
        onClick={onClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onClick?.();
        }}
        aria-label={`Armillary Astrolabe Orb: ${current.eng}`}
        className="relative cursor-pointer flex items-center justify-center group focus:outline-none"
      >
        <canvas
          ref={canvasRef}
          width={320}
          height={260}
          className="block transition-transform duration-300 group-hover:scale-[1.02]"
        />

        {state === "idle" && (
          <div className="absolute inset-0 z-20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-[#070B14]/85 rounded-full text-xs font-sans tracking-widest uppercase text-brass text-center p-4 border border-brass/35">
            TAP TO SPEAK / بولنے کے لیے دبائیں
          </div>
        )}
      </div>

      <div className="text-center space-y-0.5 mt-0.5">
        <div className={`font-urdu-clean text-lg sm:text-xl font-medium ${current.colorClass} truncate max-w-[500px]`}>
          {current.urdu}
        </div>
        <div className="text-[11px] font-sans tracking-[0.22em] text-ivory-muted uppercase font-semibold">
          {current.eng}
        </div>
      </div>
    </div>
  );
};
