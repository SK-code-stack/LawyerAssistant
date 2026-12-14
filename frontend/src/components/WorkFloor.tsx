import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { SocialJob } from '../types';
import { AGENT_CHARACTERS, CHIEF_OF_STAFF_THOUGHTS } from '../services/mockData';
import { api } from '../services/api';
import { Clock, CheckCircle2, Bot, Loader2 } from 'lucide-react';

interface WorkFloorProps {
  job: SocialJob;
  onComplete: (completedJob?: SocialJob) => void;
  onFail?: (errorMessage: string) => void;
}

const REEL_STAGES = [
  'Developing your reel idea and creative concept.',
  'Writing and implementing your reel script.',
  'Preparing scenes and visual elements.',
  'Adding your advocate watermark to the reel.',
  'Tuning graphics and refining video presentation.',
  'Finalizing your reel for Instagram and social media.',
];

const POST_STAGES = [
  'Developing your post idea and creative concept.',
  'Writing engaging content for your post.',
  'Structuring your message and captions.',
  'Designing and refining post visuals.',
  'Applying relevant branding and advocate identity.',
  'Finalizing your post for social media publishing.',
];

const REEL_AGENT_TASKS: Record<string, string> = {
  researcher: 'Developing reel concept',
  writer: 'Writing reel script',
  designer: 'Preparing scenes & visuals',
  video_editor: 'Adding advocate watermark',
  compliance: 'Refining video presentation',
  publisher: 'Finalizing reel output',
};

const POST_AGENT_TASKS: Record<string, string> = {
  researcher: 'Developing post concept',
  writer: 'Writing post content',
  designer: 'Designing post visuals',
  compliance: 'Applying advocate branding',
  publisher: 'Finalizing post output',
};

const POST_THOUGHTS = [
  'Researcher Hamza is verifying statutory references and structuring your post concept.',
  'Writer Tariq is crafting clear, dignified legal commentary and captions.',
  'Designer Bilal is designing and refining your post visuals in your chambers palette.',
  'Compliance Officer Amina is verifying advocate branding and Bar Council compliance.',
  'Publisher Faisal is finalizing your post for social media publishing.',
];

export const WorkFloor: React.FC<WorkFloorProps> = ({ job, onComplete, onFail }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stageStep, setStageStep] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [chiefThoughtIndex, setChiefThoughtIndex] = useState(0);
  const [agentBubbles, setAgentBubbles] = useState<string[]>(
    AGENT_CHARACTERS.map((a) => a.activeBubbles[0])
  );

  const isReel = job.format === 'reel' || job.format === 'both';
  const contentLabel = isReel ? 'reel' : 'post';
  const activeStages = isReel ? REEL_STAGES : POST_STAGES;
  const visibleAgentIndices = isReel ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 4, 5];
  const activeAgentIndex = visibleAgentIndices[stageStep % visibleAgentIndices.length];
  const currentStageIndex = stageStep % activeStages.length;
  const isDelayed = stageStep >= activeStages.length;
  const activeThoughts = isReel ? CHIEF_OF_STAFF_THOUGHTS : POST_THOUGHTS;
  const progress = Math.min(92, Math.round(((currentStageIndex + 1) / activeStages.length) * 90));

  // 1. Continuous Stage Cycling & Live Backend Polling (Source of Truth)
  useEffect(() => {
    let isTerminated = false;
    let isPolling = false;
    const startTime = Date.now();

    const pollStatus = async () => {
      if (!job.id || isTerminated || isPolling) return;
      isPolling = true;
      try {
        const liveStatus = await api.getJobStatus(job.id);
        if (isTerminated || !liveStatus) return;

        if (liveStatus.status === 'completed' && Boolean(liveStatus.mediaUrl)) {
          isTerminated = true;
          clearInterval(pollInterval);
          clearInterval(stageInterval);
          clearInterval(elapsedInterval);
          setTimeout(() => onComplete(liveStatus), 600);
        } else if (liveStatus.status === 'failed') {
          isTerminated = true;
          clearInterval(pollInterval);
          clearInterval(stageInterval);
          clearInterval(elapsedInterval);
          onFail?.(
            liveStatus.statusMessage ||
              `${isReel ? 'Reel' : 'Post'} generation failed. Please try again.`
          );
        }
      } catch {
        // Temporary network/polling errors must not stop animations or fail the job
      } finally {
        isPolling = false;
      }
    };

    const pollInterval = setInterval(pollStatus, 3000);
    pollStatus();

    // Continuously advance through content-specific stages and cycle if API takes longer
    const stageInterval = setInterval(() => {
      if (!isTerminated) {
        setStageStep((prev) => prev + 1);
      }
    }, 3500);

    const elapsedInterval = setInterval(() => {
      if (!isTerminated) {
        setElapsedSeconds(Math.floor((Date.now() - startTime) / 1000));
      }
    }, 1000);

    // Rotate chief of staff guidance lines every 7 seconds
    const thoughtInterval = setInterval(() => {
      setChiefThoughtIndex((prev) => (prev + 1) % activeThoughts.length);
    }, 7000);

    // Rotate agent speech bubbles every 3.2 seconds
    const bubbleInterval = setInterval(() => {
      setAgentBubbles((prev) =>
        prev.map((_, idx) => {
          const char = AGENT_CHARACTERS[idx];
          const nextIdx = Math.floor(Math.random() * char.activeBubbles.length) % char.activeBubbles.length;
          return char.activeBubbles[nextIdx];
        })
      );
    }, 3200);

    return () => {
      isTerminated = true;
      clearInterval(pollInterval);
      clearInterval(stageInterval);
      clearInterval(elapsedInterval);
      clearInterval(thoughtInterval);
      clearInterval(bubbleInterval);
    };
  }, [job.id, isReel, activeThoughts.length, onComplete, onFail]);

  // 2. High Performance 60FPS Canvas "Tiny Office" Animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let tick = 0;
    let paperRunnerX = 120;
    let paperRunnerDirection = 1;

    // Responsive Canvas Resolution
    const width = 800;
    const height = 300;
    canvas.width = width;
    canvas.height = height;

    const render = () => {
      // Pause if tab is hidden
      if (document.hidden) {
        animationFrameId = requestAnimationFrame(render);
        return;
      }

      tick += 1;
      ctx.clearRect(0, 0, width, height);

      // Background Floor: Deep Navy Parquet Tiles
      ctx.fillStyle = '#0D1424';
      ctx.fillRect(0, 0, width, height);

      // Grid tile lines (calm law firm floorboards)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.lineWidth = 1;
      const tileSize = 24;
      for (let x = 0; x < width; x += tileSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += tileSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Office Decor: Top & Bottom Walls
      ctx.fillStyle = '#111A2E';
      ctx.fillRect(0, 0, width, 22);
      ctx.strokeStyle = 'rgba(200, 162, 74, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.lineTo(width, 22);
      ctx.stroke();

      // Law Firm Crest on back wall
      ctx.fillStyle = 'rgba(200, 162, 74, 0.4)';
      ctx.font = '10px Inter';
      ctx.textAlign = 'center';
      ctx.fillText('RANA SHUJAA FAROOQ ADV · SOCIAL MEDIA WORK FLOOR', width / 2, 15);

      // Corner Indoor Ficus Plant (Top Left)
      ctx.fillStyle = '#1A3326';
      ctx.beginPath();
      ctx.arc(30, 48, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3FB68B';
      ctx.beginPath();
      ctx.arc(28, 45, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#553C26';
      ctx.fillRect(25, 54, 10, 8); // Plant pot

      // Water Cooler & Tea Station (Top Right)
      ctx.fillStyle = '#16223A';
      ctx.fillRect(width - 45, 35, 22, 28);
      ctx.fillStyle = '#4895EF';
      ctx.beginPath();
      ctx.arc(width - 34, 34, 7, 0, Math.PI * 2);
      ctx.fill();

      // Render 6 Desks & Agents
      const deskSpacing = (width - 80) / 6;
      AGENT_CHARACTERS.forEach((agent, index) => {
        const deskX = 55 + index * deskSpacing;
        const deskY = 135;
        const isActive = index === activeAgentIndex;
        const isFinished = index < activeAgentIndex;

        // Skip Video Editor desk if not a reel
        if (!isReel && agent.id === 'video_editor') {
          // Inactive/bypassed desk
          ctx.fillStyle = 'rgba(22, 34, 58, 0.4)';
          ctx.fillRect(deskX - 30, deskY - 15, 60, 40);
          return;
        }

        // Active desk highlight ring
        if (isActive) {
          const glowAlpha = 0.2 + 0.15 * Math.sin(tick * 0.08);
          ctx.fillStyle = `rgba(200, 162, 74, ${glowAlpha})`;
          ctx.beginPath();
          ctx.ellipse(deskX, deskY + 10, 42, 32, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // 1. Desk Body (Mahogany / Midnight Navy finish)
        ctx.fillStyle = '#16223A';
        ctx.fillRect(deskX - 32, deskY - 14, 64, 42);
        ctx.strokeStyle = isActive ? '#C8A24A' : isFinished ? '#3FB68B' : 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = isActive ? 1.5 : 1;
        ctx.strokeRect(deskX - 32, deskY - 14, 64, 42);

        // Desk Drawer handles (Brass)
        ctx.fillStyle = '#C8A24A';
        ctx.fillRect(deskX - 26, deskY + 18, 10, 2);
        ctx.fillRect(deskX + 16, deskY + 18, 10, 2);

        // 2. Desktop Monitor
        ctx.fillStyle = '#0A1020';
        ctx.fillRect(deskX - 14, deskY - 10, 28, 16);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.strokeRect(deskX - 14, deskY - 10, 28, 16);

        // Monitor Screen Glowing Scanline
        const screenColor = isActive ? '#C8A24A' : isFinished ? '#3FB68B' : '#415A77';
        ctx.fillStyle = screenColor;
        ctx.fillRect(deskX - 12, deskY - 8, 24, 12);
        // Code lines on screen
        ctx.fillStyle = '#0A1020';
        const scanOffset = (tick % 16) / 2;
        ctx.fillRect(deskX - 10, deskY - 6 + (scanOffset % 8), 16, 1.5);
        ctx.fillRect(deskX - 10, deskY - 2, 12, 1.5);

        // Monitor Stand
        ctx.fillStyle = '#334155';
        ctx.fillRect(deskX - 3, deskY + 6, 6, 4);

        // 3. Desk Accessories (Papers, Tea Cup)
        // Legal paper folder
        ctx.fillStyle = '#F3EEE3';
        ctx.fillRect(deskX - 28, deskY - 6, 10, 13);
        ctx.fillStyle = '#E0A93B';
        ctx.fillRect(deskX - 28, deskY - 8, 6, 2);

        // Tea Cup
        ctx.fillStyle = '#DFBE6E';
        ctx.beginPath();
        ctx.arc(deskX + 22, deskY - 2, 3, 0, Math.PI * 2);
        ctx.fill();

        // 4. Pixel-Style Character Behind Desk
        const charY = deskY - 26;
        const bob = isActive ? Math.sin(tick * 0.15) * 1.5 : 0;

        // Chair
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(deskX, charY + 2, 14, 0, Math.PI * 2);
        ctx.fill();

        // Body / Shoulders
        ctx.fillStyle = agent.color;
        ctx.fillRect(deskX - 9, charY + 5 + bob, 18, 13);

        // Head (Pixel Face)
        ctx.fillStyle = '#F1D6B8';
        ctx.fillRect(deskX - 7, charY - 9 + bob, 14, 14);

        // Hair
        ctx.fillStyle = index % 2 === 0 ? '#1E293B' : '#422006';
        ctx.fillRect(deskX - 8, charY - 12 + bob, 16, 6);

        // Blinking Eyes (every 90 ticks)
        const isBlinking = tick % 110 > 102;
        ctx.fillStyle = '#0F172A';
        if (!isBlinking) {
          ctx.fillRect(deskX - 4, charY - 4 + bob, 2.5, 2.5);
          ctx.fillRect(deskX + 2, charY - 4 + bob, 2.5, 2.5);
        } else {
          ctx.fillRect(deskX - 4, charY - 3 + bob, 3, 1);
          ctx.fillRect(deskX + 2, charY - 3 + bob, 3, 1);
        }

        // Active Animated Typing Hands
        if (isActive) {
          const handAlt = (tick % 10 < 5) ? 1 : -1;
          ctx.fillStyle = '#F1D6B8';
          ctx.fillRect(deskX - 8, deskY - 6 + handAlt, 4, 4);
          ctx.fillRect(deskX + 4, deskY - 6 - handAlt, 4, 4);
        }

        // 5. Status Stamp Badge below desk
        ctx.font = 'bold 9px Inter';
        ctx.textAlign = 'center';
        if (isFinished) {
          ctx.fillStyle = '#3FB68B';
          ctx.fillText('✓ DONE', deskX, deskY + 40);
        } else if (isActive) {
          ctx.fillStyle = '#C8A24A';
          ctx.fillText('● ACTIVE', deskX, deskY + 40);
        } else {
          ctx.fillStyle = '#647087';
          ctx.fillText('STANDBY', deskX, deskY + 40);
        }

        // Agent Name
        ctx.font = '600 11px Inter';
        ctx.fillStyle = '#F3EEE3';
        ctx.fillText(agent.name, deskX, deskY + 54);
      });

      // 6. Walking Courier / Paper Runner passing files between desks
      const activeDeskX = 55 + activeAgentIndex * deskSpacing;
      const nextDeskX = 55 + Math.min(5, activeAgentIndex + 1) * deskSpacing;
      
      paperRunnerX += paperRunnerDirection * 0.9;
      if (paperRunnerX > nextDeskX) {
        paperRunnerDirection = -1;
      } else if (paperRunnerX < activeDeskX) {
        paperRunnerDirection = 1;
      }

      const runnerY = 230;
      const runnerWalkBob = Math.abs(Math.sin(tick * 0.18)) * 2.5;

      // Courier shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(paperRunnerX, runnerY + 12, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Courier Body
      ctx.fillStyle = '#C8A24A';
      ctx.fillRect(paperRunnerX - 4, runnerY - 6 - runnerWalkBob, 8, 12);
      // Courier Head
      ctx.fillStyle = '#F1D6B8';
      ctx.fillRect(paperRunnerX - 3, runnerY - 14 - runnerWalkBob, 6, 7);
      // Legal Dossier in hands
      ctx.fillStyle = '#F3EEE3';
      ctx.fillRect(paperRunnerX + (paperRunnerDirection > 0 ? 3 : -7), runnerY - 4 - runnerWalkBob, 5, 7);

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [activeAgentIndex, isReel]);

  return (
    <div className="w-full max-w-4xl mx-auto px-4 select-none">
      <div className="bg-[#111A2E] border border-white/[0.1] rounded-2xl p-4 sm:p-6 shadow-[0_15px_40px_rgba(0,0,0,0.5)] relative overflow-hidden">
        {/* Subtle decorative gold hairline top border */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#C8A24A] to-transparent opacity-60" />

        {/* Work Floor Header: Status & Countdown */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-4 border-b border-white/[0.08] gap-3">
          <div>
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#3FB68B] animate-pulse" />
              <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#F3EEE3]">
                Chambers Tiny Office · Production Floor
              </h3>
            </div>
            <p className="text-xs text-[#9AA4B8] mt-0.5">
              {visibleAgentIndices.length} autonomous agents assembling your {job.format === 'both' ? 'post & reel' : job.format} in {job.video_language || 'English'} for {job.platform === 'both' ? 'Instagram & Facebook' : job.platform}
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <div className="flex items-center space-x-3 bg-[#0A1020] px-3.5 py-1.5 rounded-xl border border-white/[0.06] shrink-0">
              <Clock className="w-4 h-4 text-[#C8A24A]" />
              <div className="text-right">
                <div className="text-xs font-semibold text-[#F3EEE3]">
                  {isDelayed ? `Still working (${elapsedSeconds}s)` : `Elapsed ${elapsedSeconds}s`}
                </div>
                <div className="text-[10px] text-[#9AA4B8]">
                  Stage {currentStageIndex + 1} of {activeStages.length}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Global Progress Bar */}
        <div className="w-full bg-[#0A1020] h-2.5 rounded-full overflow-hidden border border-white/[0.06] mb-5 p-[1px]">
          <motion.div
            className="h-full bg-gradient-to-r from-[#C8A24A] to-[#DFBE6E] rounded-full shadow-[0_0_12px_rgba(200,162,74,0.4)]"
            initial={{ width: '5%' }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
          />
        </div>

        {/* Current Working Stage & Commentary Line */}
        <div className="bg-[#16223A]/80 border border-[#C8A24A]/25 rounded-xl p-3 mb-5 flex items-start space-x-3 backdrop-blur-sm">
          <div className="w-7 h-7 rounded-full bg-[#C8A24A]/20 border border-[#C8A24A]/40 flex items-center justify-center shrink-0 mt-0.5">
            <Bot className="w-4 h-4 text-[#C8A24A]" />
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C8A24A] block">
              {activeStages[currentStageIndex]}
            </span>
            <p className="text-xs sm:text-sm text-[#F3EEE3] font-medium leading-relaxed">
              &ldquo;{activeThoughts[chiefThoughtIndex % activeThoughts.length]}&rdquo;
            </p>
          </div>
        </div>

        {/* The Tiny Office Canvas Stage */}
        <div className="relative rounded-xl overflow-hidden border border-white/[0.08] shadow-inner bg-[#0D1424]">
          <canvas
            ref={canvasRef}
            className="w-full h-auto block"
            style={{ maxHeight: '280px' }}
          />

          {/* Active Agent Speech Bubble Overlay directly on top of desk */}
          <div className="absolute top-7 left-0 right-0 pointer-events-none px-4">
            <div className="grid grid-cols-6 gap-2">
              {AGENT_CHARACTERS.map((agent, i) => {
                const isActive = i === activeAgentIndex;
                if (!isReel && agent.id === 'video_editor') return <div key={agent.id} />;
                return (
                  <div key={agent.id} className="flex justify-center">
                    {isActive ? (
                      <motion.div
                        initial={{ opacity: 0, y: 5, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        className="bg-[#111A2E]/95 border border-[#C8A24A] text-[#F3EEE3] text-[10px] sm:text-[11px] px-2 py-1.5 rounded-lg shadow-[0_4px_12px_rgba(0,0,0,0.6)] text-center max-w-[130px] font-medium backdrop-blur-md"
                      >
                        <span className="block text-[9px] text-[#C8A24A] font-bold">
                          {(isReel ? REEL_AGENT_TASKS[agent.id] : POST_AGENT_TASKS[agent.id]) || agent.task}
                        </span>
                        <span>{agentBubbles[i]}</span>
                      </motion.div>
                    ) : (
                      <div className="h-10" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Agent Task List Grid (Mobile friendly text checklist) */}
        <div className={`mt-4 grid grid-cols-2 sm:grid-cols-3 ${isReel ? 'lg:grid-cols-6' : 'lg:grid-cols-5'} gap-2`}>
          {AGENT_CHARACTERS.map((agent, index) => {
            if (!isReel && agent.id === 'video_editor') return null;
            const visiblePos = visibleAgentIndices.indexOf(index);
            const activeVisiblePos = visibleAgentIndices.indexOf(activeAgentIndex);
            const isCompleted = !isDelayed && visiblePos < activeVisiblePos;
            const isCurrent = index === activeAgentIndex;
            const taskLabel = (isReel ? REEL_AGENT_TASKS[agent.id] : POST_AGENT_TASKS[agent.id]) || agent.task;

            return (
              <div
                key={agent.id}
                className={`p-2 rounded-lg border text-xs transition-all ${
                  isCurrent
                    ? 'bg-[#16223A] border-[#C8A24A]/60 shadow-[0_0_10px_rgba(200,162,74,0.15)]'
                    : isCompleted
                    ? 'bg-[#111A2E]/60 border-[#3FB68B]/30 text-[#9AA4B8]'
                    : 'bg-[#0A1020]/40 border-white/[0.04] text-[#9AA4B8]/50'
                }`}
              >
                <div className="flex items-center space-x-1.5 mb-1">
                  {isCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#3FB68B] shrink-0" />
                  ) : isCurrent ? (
                    <span className="w-2 h-2 rounded-full bg-[#C8A24A] animate-ping shrink-0" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-white/20 shrink-0" />
                  )}
                  <span className={`font-semibold truncate ${isCurrent ? 'text-[#C8A24A]' : 'text-[#F3EEE3]'}`}>
                    {agent.name}
                  </span>
                </div>
                <div className="text-[10px] text-[#9AA4B8] truncate">
                  {taskLabel}
                </div>
              </div>
            );
          })}
        </div>

        {/* Dynamic Processing Message Below Characters */}
        <div
          data-testid="workfloor-processing-status"
          className="mt-4 bg-[#0A1020]/80 border border-white/[0.08] rounded-xl px-4 py-3 flex items-center justify-between gap-3"
        >
          <div className="flex items-center space-x-3 min-w-0">
            <Loader2 className="w-4 h-4 text-[#C8A24A] animate-spin shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold text-[#F3EEE3]">
                {isDelayed ? 'Still Processing...' : `Processing your ${contentLabel}...`}
              </div>
              <p className="text-[11px] sm:text-xs text-[#9AA4B8]">
                {isDelayed
                  ? 'Our models are working on your content. This may take a little longer. Kindly wait while we finalize everything.'
                  : 'Our models are working to create your content. Kindly wait.'}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-[#C8A24A] shrink-0 hidden sm:inline">
            {activeStages[currentStageIndex]}
          </span>
        </div>
      </div>
    </div>
  );
};
