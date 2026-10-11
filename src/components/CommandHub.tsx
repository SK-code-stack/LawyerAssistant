import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { PlatformChoice, FormatChoice } from '../types';
import {
  Share2,
  Video,
  FileText,
  Sparkles,
  ArrowRight,
  Bot,
  Users,
  ShieldCheck,
  TrendingUp,
  Play,
  Scale,
} from 'lucide-react';
import { AGENT_CHARACTERS } from '../services/mockData';

const InstagramIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
);

const FacebookIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

interface CommandHubProps {
  onLaunchCampaign: (params: {
    topic: string;
    platform: PlatformChoice;
    format: FormatChoice;
  }) => void;
  onOpenLiveWorkroom: () => void;
  onOpenHistory: () => void;
}

export const CommandHub: React.FC<CommandHubProps> = ({
  onLaunchCampaign,
  onOpenLiveWorkroom,
  onOpenHistory,
}) => {
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformChoice>('both');
  const [selectedFormat, setSelectedFormat] = useState<FormatChoice>('reel');
  const [customTopic, setCustomTopic] = useState('');

  const PRESET_TOPICS = [
    {
      title: 'Khula Decree Execution',
      statute: 'Section 10(4) Family Courts Act 1964',
      badge: 'High Engagement',
      platform: 'both' as PlatformChoice,
      format: 'reel' as FormatChoice,
      prompt: 'Instagram aur Facebook dono pe aik reel banao khula pe',
    },
    {
      title: 'Child Custody & Visitation Guidelines',
      statute: 'Guardian and Wards Act Section 25',
      badge: 'Parent Awareness',
      platform: 'facebook' as PlatformChoice,
      format: 'post' as FormatChoice,
      prompt: 'Child custody guidelines awareness post on Facebook',
    },
    {
      title: 'Talaq-e-Tafweez: Clause 18 Rights',
      statute: 'Muslim Family Laws Ordinance 1961',
      badge: 'Key Legal Advice',
      platform: 'instagram' as PlatformChoice,
      format: 'post' as FormatChoice,
      prompt: 'Talaq-e-Tafweez Clause 18 post for Instagram',
    },
    {
      title: 'Maintenance Arrears & Property Attachment',
      statute: 'Family Courts (Amendment) Act 2015',
      badge: 'Court Decree',
      platform: 'both' as PlatformChoice,
      format: 'both' as FormatChoice,
      prompt: 'Maintenance arrears execution and property attachment post for Facebook and Instagram',
    },
  ];

  const handleLaunch = (topicToUse?: string) => {
    const topic = topicToUse || customTopic.trim() || 'Khula Procedure under Family Courts Act 1964';
    onLaunchCampaign({
      topic,
      platform: selectedPlatform,
      format: selectedFormat,
    });
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-6 mt-4 mb-8">
      {/* 1. Fast Campaign Deck (Instagram / Facebook Options) */}
      <section className="bg-[#111A2E] border border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden">
        {/* Top Gold Hairline Accent */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#C8A24A] to-transparent opacity-70" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-3 border-b border-white/[0.06]">
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-[#16223A] border border-[#C8A24A]/40 text-[#C8A24A]">
              <Share2 className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-serif text-base sm:text-lg font-semibold text-[#F3EEE3]">
                Social Media Command Deck
              </h3>
              <p className="text-xs text-[#9AA4B8]">
                Select target networks & formats for Advocate Rana Shujha
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-[#3FB68B] bg-[#3FB68B]/10 border border-[#3FB68B]/20 px-2 py-0.5 rounded-full self-start sm:self-auto flex items-center space-x-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3FB68B] animate-pulse" />
            <span>Meta API Ready</span>
          </span>
        </div>

        {/* Segmented Controls: Platform & Format */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          {/* Target Platform */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#9AA4B8] mb-1.5">
              1. Where to publish:
            </label>
            <div className="grid grid-cols-3 gap-1.5 bg-[#0A1020] p-1 rounded-xl border border-white/[0.06]">
              {(
                [
                  { id: 'instagram', label: 'Instagram', icon: InstagramIcon },
                  { id: 'facebook', label: 'Facebook', icon: FacebookIcon },
                  { id: 'both', label: 'Both', icon: Share2 },
                ] as const
              ).map((p) => {
                const active = selectedPlatform === p.id;
                const Icon = p.icon;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPlatform(p.id)}
                    className={`py-2 px-1.5 rounded-lg text-xs font-medium transition-all flex items-center justify-center space-x-1 ${
                      active
                        ? 'bg-[#16223A] text-[#C8A24A] font-semibold border border-[#C8A24A]/40 shadow-sm'
                        : 'text-[#9AA4B8] hover:text-[#F3EEE3]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#9AA4B8] mb-1.5">
              2. What format:
            </label>
            <div className="grid grid-cols-3 gap-1.5 bg-[#0A1020] p-1 rounded-xl border border-white/[0.06]">
              {(
                [
                  { id: 'reel', label: 'Reel', icon: Video },
                  { id: 'post', label: 'Post', icon: FileText },
                  { id: 'both', label: 'Both', icon: Sparkles },
                ] as const
              ).map((f) => {
                const active = selectedFormat === f.id;
                const Icon = f.icon;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFormat(f.id)}
                    className={`py-2 px-1.5 rounded-lg text-xs font-medium transition-all flex items-center justify-center space-x-1 ${
                      active
                        ? 'bg-[#16223A] text-[#C8A24A] font-semibold border border-[#C8A24A]/40 shadow-sm'
                        : 'text-[#9AA4B8] hover:text-[#F3EEE3]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{f.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Instant Legal Advisory Presets */}
        <div className="space-y-2 mb-4">
          <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#9AA4B8]">
            3. Tap a legal advisory to dispatch to agents:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PRESET_TOPICS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setSelectedPlatform(preset.platform);
                  setSelectedFormat(preset.format);
                  handleLaunch(preset.title);
                }}
                className="p-3 rounded-xl bg-[#0A1020]/80 border border-white/[0.06] hover:border-[#C8A24A]/50 hover:bg-[#16223A]/70 text-left transition-all group flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#C8A24A]/10 text-[#C8A24A] border border-[#C8A24A]/20">
                      {preset.badge}
                    </span>
                    <span className="text-[10px] text-[#9AA4B8] capitalize">
                      {preset.platform === 'both' ? 'IG + FB' : preset.platform} · {preset.format}
                    </span>
                  </div>
                  <h4 className="text-xs sm:text-sm font-semibold text-[#F3EEE3] group-hover:text-[#DFBE6E] transition-colors leading-snug">
                    {preset.title}
                  </h4>
                  <p className="text-[11px] text-[#9AA4B8] mt-0.5 line-clamp-1">
                    {preset.statute}
                  </p>
                </div>
                <div className="mt-2 pt-2 border-t border-white/[0.04] flex items-center justify-between text-[11px] text-[#C8A24A]">
                  <span className="font-medium">1-Click Dispatch</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Custom Input or Launch Button */}
        <div className="pt-2 border-t border-white/[0.06] flex flex-col sm:flex-row items-center gap-2">
          <input
            type="text"
            value={customTopic}
            onChange={(e) => setCustomTopic(e.target.value)}
            placeholder="Or type custom topic (e.g. Dower recovery execution timeline)..."
            className="flex-1 w-full bg-[#0A1020] border border-white/[0.08] focus:border-[#C8A24A] rounded-xl px-3 py-2.5 text-xs text-[#F3EEE3] placeholder-[#9AA4B8]/50 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => handleLaunch()}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#C8A24A] text-[#0A1020] hover:bg-[#DFBE6E] font-semibold text-xs transition-all shadow-[0_0_15px_rgba(200,162,74,0.3)] flex items-center justify-center space-x-1.5 shrink-0"
          >
            <span>Launch with Agent Team</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* 2. Autonomous Agent Team Showcase ("The Tiny Office") */}
      <section className="bg-[#111A2E] border border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-3 border-b border-white/[0.06]">
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-[#16223A] border border-[#3FB68B]/40 text-[#3FB68B]">
              <Bot className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-serif text-base sm:text-lg font-semibold text-[#F3EEE3]">
                Autonomous Agent Team · Tiny Office
              </h3>
              <p className="text-xs text-[#9AA4B8]">
                6 specialized agents work collaboratively on your legal command
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenLiveWorkroom}
            className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[#16223A] hover:bg-[#C8A24A]/20 border border-[#C8A24A]/30 text-[#DFBE6E] text-xs font-semibold flex items-center space-x-1.5 transition-all"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Inspect Live Workroom</span>
          </button>
        </div>

        {/* 6 Agent Roster Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {AGENT_CHARACTERS.map((agent) => (
            <div
              key={agent.id}
              className="bg-[#0A1020]/90 p-2.5 rounded-xl border border-white/[0.05] flex items-start space-x-2.5"
            >
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                style={{ backgroundColor: `${agent.color}20`, color: agent.color, border: `1px solid ${agent.color}40` }}
              >
                {agent.name[0]}
              </div>
              <div className="min-w-0">
                <div className="flex items-center space-x-1">
                  <h4 className="text-xs font-bold text-[#F3EEE3] truncate">
                    {agent.name}
                  </h4>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#3FB68B]" />
                </div>
                <p className="text-[10px] text-[#C8A24A] truncate">
                  {agent.title}
                </p>
                <p className="text-[10px] text-[#9AA4B8] truncate mt-0.5">
                  &ldquo;{agent.task}&rdquo;
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Social Media Archive & Audience Metrics Banner */}
      <section className="bg-gradient-to-r from-[#111A2E] via-[#16223A] to-[#111A2E] border border-white/[0.08] rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center space-x-3 text-left w-full sm:w-auto">
          <div className="w-10 h-10 rounded-xl bg-[#0A1020] border border-[#C8A24A]/30 flex items-center justify-center text-[#C8A24A] shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-semibold text-[#F3EEE3]">
              62.5K Reach · 6,250 Likes · 3,350 Shares
            </div>
            <div className="text-[11px] text-[#9AA4B8]">
              Published legal advisories on Instagram & Facebook
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenHistory}
          className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#16223A] hover:bg-white/10 border border-white/10 text-xs text-[#F3EEE3] font-medium transition-colors flex items-center justify-center space-x-1.5 shrink-0"
        >
          <span>View Archive & Metrics</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>
    </div>
  );
};
