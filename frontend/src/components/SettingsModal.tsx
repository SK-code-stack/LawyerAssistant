import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  RotateCcw,
  Settings,
  KeyRound,
  Eye,
  EyeOff,
  Stamp,
  Lock,
} from 'lucide-react';
import { api } from '../services/api';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type SettingsTab = 'outro' | 'watermark' | 'meta' | 'security';

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wmFileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>('outro');

  // Outro Card State
  const [activeCardUrl, setActiveCardUrl] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');

  // Watermark PNG State
  const [activeWatermarkUrl, setActiveWatermarkUrl] = useState<string>('');
  const [defaultWatermarkPath, setDefaultWatermarkPath] = useState<string>('/api/settings/watermark/?asset=default');
  const [hasCustomWatermark, setHasCustomWatermark] = useState<boolean>(false);
  const [selectedWmFile, setSelectedWmFile] = useState<File | null>(null);
  const [wmPreviewUrl, setWmPreviewUrl] = useState<string>('');

  // Meta Credentials State
  const [metaPageId, setMetaPageId] = useState<string>('');
  const [metaIgId, setMetaIgId] = useState<string>('');
  const [metaToken, setMetaToken] = useState<string>('');
  const [maskedToken, setMaskedToken] = useState<string>('');
  const [hasToken, setHasToken] = useState<boolean>(false);
  const [showToken, setShowToken] = useState<boolean>(false);

  // Security / Change Password State
  const [oldPassword, setOldPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>('');
  const [showPassFields, setShowPassFields] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg(null);
    setSelectedFile(null);
    setPreviewUrl('');
    setSelectedWmFile(null);
    setWmPreviewUrl('');
    setMetaToken('');
    setShowToken(false);
    setOldPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setShowPassFields(false);
    setIsLoading(true);

    Promise.all([api.getOutroCard(), api.getWatermark(), api.getMetaSettings()])
      .then(([outroData, wmData, metaData]) => {
        if (outroData?.active_outro_card_url) {
          setActiveCardUrl(outroData.active_outro_card_url);
        }
        if (wmData) {
          setActiveWatermarkUrl(wmData.active_watermark_url || '');
          setHasCustomWatermark(Boolean(wmData.has_custom_watermark));
          if (wmData.default_preview_path) {
            setDefaultWatermarkPath(wmData.default_preview_path);
          }
        }
        if (metaData) {
          setMetaPageId(metaData.meta_page_id || '');
          setMetaIgId(metaData.meta_instagram_account_id || '');
          setHasToken(Boolean(metaData.has_access_token));
          setMaskedToken(metaData.access_token_masked || '');
        }
      })
      .finally(() => setIsLoading(false));
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      if (wmPreviewUrl) {
        URL.revokeObjectURL(wmPreviewUrl);
      }
    };
  }, [previewUrl, wmPreviewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isMp4 = file.type === 'video/mp4' || file.name.toLowerCase().endsWith('.mp4');
    const maxBytes = isMp4 ? 25 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      setStatusMsg({ type: 'error', text: isMp4 ? 'MP4 outro must be under 25 MB.' : 'Image must be under 5 MB.' });
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setStatusMsg(null);
  };

  const handleSaveCard = async () => {
    if (!selectedFile) return;
    setIsSaving(true);
    setStatusMsg(null);
    try {
      const res = await api.uploadOutroCard(selectedFile);
      setActiveCardUrl(res.active_outro_card_url);
      setSelectedFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      setStatusMsg({
        type: 'success',
        text: 'Outro card saved. It will be attached for 3 seconds at the end of all videos.',
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Failed to upload outro card.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefault = async () => {
    setIsSaving(true);
    setStatusMsg(null);
    try {
      const res = await api.resetOutroCard();
      setActiveCardUrl(res.active_outro_card_url);
      setSelectedFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      setStatusMsg({
        type: 'success',
        text: 'Reset to default Chambers outro card.',
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Failed to reset outro card.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleWatermarkFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'image/png' && !file.name.toLowerCase().endsWith('.png')) {
      setStatusMsg({ type: 'error', text: 'Watermark must be a transparent PNG (.png) file.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatusMsg({ type: 'error', text: 'Watermark PNG must be under 5 MB.' });
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const ratio = img.width / (img.height || 1);
      if (Math.abs(ratio - 9 / 16) > 0.03) {
        URL.revokeObjectURL(objectUrl);
        setSelectedWmFile(null);
        setStatusMsg({
          type: 'error',
          text: `Watermark must have a 9:16 portrait aspect ratio (recommended 1080×1920, got ${img.width}×${img.height}).`,
        });
        return;
      }
      if (wmPreviewUrl) URL.revokeObjectURL(wmPreviewUrl);
      setSelectedWmFile(file);
      setWmPreviewUrl(objectUrl);
      setStatusMsg(null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setStatusMsg({ type: 'error', text: 'Could not read PNG file. Please select a valid PNG.' });
    };
    img.src = objectUrl;
  };

  const handleSaveWatermark = async () => {
    if (!selectedWmFile) return;
    setIsSaving(true);
    setStatusMsg(null);
    try {
      const res = await api.uploadWatermark(selectedWmFile);
      setActiveWatermarkUrl(res.active_watermark_url || '');
      setHasCustomWatermark(Boolean(res.has_custom_watermark));
      setSelectedWmFile(null);
      if (wmPreviewUrl) URL.revokeObjectURL(wmPreviewUrl);
      setWmPreviewUrl('');
      setStatusMsg({
        type: 'success',
        text: 'Transparent PNG watermark saved. All generated Reels will reuse this asset automatically.',
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Failed to upload watermark PNG.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetWatermark = async () => {
    setIsSaving(true);
    setStatusMsg(null);
    try {
      const res = await api.resetWatermark();
      setActiveWatermarkUrl(res.active_watermark_url || '');
      setHasCustomWatermark(Boolean(res.has_custom_watermark));
      setSelectedWmFile(null);
      if (wmPreviewUrl) URL.revokeObjectURL(wmPreviewUrl);
      setWmPreviewUrl('');
      setStatusMsg({
        type: 'success',
        text: 'Reset to default 1080×1920 transparent PNG watermark (Rana Shujaa Farooq).',
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Failed to reset watermark.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusMsg(null);
    try {
      const res = await api.saveMetaSettings({
        meta_page_id: metaPageId.trim(),
        meta_instagram_account_id: metaIgId.trim(),
        meta_page_access_token: metaToken.trim() || undefined,
      });
      setMetaPageId(res.meta_page_id);
      setMetaIgId(res.meta_instagram_account_id);
      setHasToken(res.has_access_token);
      setMaskedToken(res.access_token_masked);
      setMetaToken('');
      setStatusMsg({
        type: 'success',
        text: 'Meta credentials updated. Publishing will use these settings immediately.',
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Failed to save Meta credentials.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    if (!oldPassword || !newPassword) {
      setStatusMsg({ type: 'error', text: 'Current password and new password are required.' });
      return;
    }
    if (newPassword.length < 6) {
      setStatusMsg({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setStatusMsg({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    setIsSaving(true);
    try {
      const res = await api.changePassword(oldPassword, newPassword);
      setOldPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setStatusMsg({
        type: 'success',
        text: res.message || 'Password updated successfully.',
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Failed to update password.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const resolvedActiveUrl =
    activeCardUrl && activeCardUrl.startsWith('/') && import.meta.env.VITE_BACKEND_URL
      ? `${import.meta.env.VITE_BACKEND_URL}${activeCardUrl}`
      : activeCardUrl;
  const displayedImage = previewUrl || resolvedActiveUrl;
  const isOutroMp4 = selectedFile
    ? selectedFile.type === 'video/mp4' || selectedFile.name.toLowerCase().endsWith('.mp4')
    : Boolean(resolvedActiveUrl && resolvedActiveUrl.toLowerCase().split('?')[0].endsWith('.mp4'));

  const rawWmUrl = activeWatermarkUrl || defaultWatermarkPath;
  const resolvedWatermarkUrl =
    rawWmUrl && rawWmUrl.startsWith('/') && import.meta.env.VITE_BACKEND_URL
      ? `${import.meta.env.VITE_BACKEND_URL}${rawWmUrl}`
      : rawWmUrl;
  const displayedWatermark = wmPreviewUrl || resolvedWatermarkUrl;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto pointer-events-none"
          >
            <div className="w-full max-w-lg max-h-[92dvh] flex flex-col bg-[#111A2E] border border-white/[0.1] rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.75)] overflow-hidden pointer-events-auto relative">
              <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#C8A24A] to-transparent opacity-70" />

              {/* Header */}
              <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between bg-[#0D1526]">
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#16223A] border border-[#C8A24A]/40 flex items-center justify-center">
                    <Settings className="w-4 h-4 text-[#C8A24A]" />
                  </div>
                  <div>
                    <h3 className="font-serif text-lg font-semibold text-[#F3EEE3]">
                      Chambers Settings
                    </h3>
                    <p className="text-[11px] text-[#9AA4B8]">
                      Manage 3s video outro card & Meta Graph API credentials
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Settings"
                  className="p-1.5 rounded-lg bg-[#0A1020] border border-white/10 text-[#9AA4B8] hover:text-[#F3EEE3] hover:border-white/25 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="px-5 pt-3 bg-[#0D1526] border-b border-white/[0.08] flex space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('outro');
                    setStatusMsg(null);
                  }}
                  className={`px-3 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors flex items-center space-x-1.5 ${
                    activeTab === 'outro'
                      ? 'border-[#C8A24A] text-[#C8A24A] bg-[#111A2E]'
                      : 'border-transparent text-[#9AA4B8] hover:text-[#F3EEE3]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Outro Card (3s)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('watermark');
                    setStatusMsg(null);
                  }}
                  className={`px-3 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors flex items-center space-x-1.5 ${
                    activeTab === 'watermark'
                      ? 'border-[#C8A24A] text-[#C8A24A] bg-[#111A2E]'
                      : 'border-transparent text-[#9AA4B8] hover:text-[#F3EEE3]'
                  }`}
                >
                  <Stamp className="w-3.5 h-3.5" />
                  <span>Watermark PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('meta');
                    setStatusMsg(null);
                  }}
                  className={`px-3 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors flex items-center space-x-1.5 ${
                    activeTab === 'meta'
                      ? 'border-[#C8A24A] text-[#C8A24A] bg-[#111A2E]'
                      : 'border-transparent text-[#9AA4B8] hover:text-[#F3EEE3]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Meta API</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('security');
                    setStatusMsg(null);
                  }}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors flex items-center space-x-1.5 ${
                    activeTab === 'security'
                      ? 'border-[#C8A24A] text-[#C8A24A] bg-[#111A2E]'
                      : 'border-transparent text-[#9AA4B8] hover:text-[#F3EEE3]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Security</span>
                </button>
              </div>

              {/* Body */}
              {activeTab === 'outro' ? (
                <>
                  <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
                    <div className="bg-[#0A1020] border border-[#C8A24A]/25 rounded-xl p-3 text-xs text-[#9AA4B8] space-y-1">
                      <div className="font-semibold text-[#DFBE6E]">Recommended Outro Asset</div>
                      <div>1080 × 1920 px · 9:16 Vertical · 3s MP4 (under 25 MB) or PNG/JPG (under 5 MB)</div>
                    </div>

                    <div className="flex flex-col items-center">
                      <div className="w-40 aspect-[9/16] rounded-xl bg-[#0A1020] border border-white/[0.1] overflow-hidden flex items-center justify-center relative">
                        {isLoading ? (
                          <span className="text-xs text-[#9AA4B8]">Loading...</span>
                        ) : displayedImage && isOutroMp4 ? (
                          <video
                            src={displayedImage}
                            controls
                            muted
                            loop
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        ) : displayedImage ? (
                          <img
                            src={displayedImage}
                            alt="3-Second Video Outro Card"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="text-center p-3 text-[#9AA4B8]">
                            <ImageIcon className="w-7 h-7 mx-auto mb-1.5 text-[#C8A24A]/60" />
                            <span className="text-[11px] block">Default Chambers Card</span>
                          </div>
                        )}
                        {previewUrl ? (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#C8A24A] text-[#0A1020] text-[10px] font-bold">
                            New Preview
                          </span>
                        ) : resolvedActiveUrl ? (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#3FB68B] text-[#0A1020] text-[10px] font-bold">
                            Active Card
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="video/mp4,image/png,image/jpeg,image/jpg"
                      onChange={handleFileChange}
                      className="hidden"
                    />

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full py-3 px-4 rounded-xl border border-dashed border-[#C8A24A]/50 bg-[#0A1020] hover:bg-[#16223A] text-sm font-medium text-[#F3EEE3] flex items-center justify-center space-x-2 transition-colors"
                    >
                      <Upload className="w-4 h-4 text-[#C8A24A]" />
                      <span>{selectedFile ? selectedFile.name : 'Choose 3s MP4 Outro or Image Card'}</span>
                    </button>

                    {statusMsg && (
                      <div
                        className={`p-3 rounded-xl text-xs flex items-start space-x-2 border ${
                          statusMsg.type === 'success'
                            ? 'bg-[#3FB68B]/10 border-[#3FB68B]/30 text-[#3FB68B]'
                            : 'bg-red-500/10 border-red-500/30 text-red-400'
                        }`}
                      >
                        {statusMsg.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                        <span>{statusMsg.text}</span>
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#0D1526] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleResetDefault}
                      disabled={isSaving}
                      className="px-3 py-2 rounded-xl border border-white/10 text-xs text-[#9AA4B8] hover:text-[#F3EEE3] hover:bg-white/5 flex items-center space-x-1.5 transition-colors disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Default</span>
                    </button>

                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl border border-white/10 text-xs font-medium text-[#9AA4B8] hover:text-[#F3EEE3]"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveCard}
                        disabled={!selectedFile || isSaving}
                        className="px-4 py-2 rounded-xl bg-[#C8A24A] hover:bg-[#DFBE6E] text-[#0A1020] text-xs font-semibold shadow-[0_0_15px_rgba(200,162,74,0.3)] transition-all disabled:opacity-40"
                      >
                        {isSaving ? 'Uploading...' : 'Save & Use on All Videos'}
                      </button>
                    </div>
                  </div>
                </>
              ) : activeTab === 'watermark' ? (
                <>
                  <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
                    <div className="bg-[#0A1020] border border-[#C8A24A]/25 rounded-xl p-3 text-xs text-[#9AA4B8] space-y-1">
                      <div className="font-semibold text-[#DFBE6E]">Reusable Transparent PNG Watermark</div>
                      <div>1080 × 1920 px · 9:16 Portrait · Transparent PNG (under 5 MB) · Applied only to AI video content (never the 3s outro)</div>
                    </div>

                    <div className="flex flex-col items-center">
                      <div
                        className="w-40 aspect-[9/16] rounded-xl border border-white/[0.1] overflow-hidden flex items-center justify-center relative"
                        style={{
                          backgroundColor: '#0A1020',
                          backgroundImage:
                            'linear-gradient(45deg, #121c33 25%, transparent 25%), linear-gradient(-45deg, #121c33 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #121c33 75%), linear-gradient(-45deg, transparent 75%, #121c33 75%)',
                          backgroundSize: '16px 16px',
                          backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
                        }}
                      >
                        {isLoading ? (
                          <span className="text-xs text-[#9AA4B8]">Loading...</span>
                        ) : displayedWatermark ? (
                          <img
                            src={displayedWatermark}
                            alt="Transparent PNG Video Watermark"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="text-center p-3 text-[#9AA4B8]">
                            <Stamp className="w-7 h-7 mx-auto mb-1.5 text-[#C8A24A]/60" />
                            <span className="text-[11px] block">Default PNG Watermark</span>
                          </div>
                        )}
                        {wmPreviewUrl ? (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#C8A24A] text-[#0A1020] text-[10px] font-bold">
                            New Preview
                          </span>
                        ) : hasCustomWatermark ? (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#3FB68B] text-[#0A1020] text-[10px] font-bold">
                            Custom Active
                          </span>
                        ) : (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#16223A] border border-[#C8A24A]/40 text-[#DFBE6E] text-[10px] font-bold">
                            Default PNG
                          </span>
                        )}
                      </div>
                    </div>

                    <input
                      ref={wmFileInputRef}
                      type="file"
                      accept="image/png"
                      onChange={handleWatermarkFileChange}
                      className="hidden"
                    />

                    <button
                      type="button"
                      onClick={() => wmFileInputRef.current?.click()}
                      className="w-full py-3 px-4 rounded-xl border border-dashed border-[#C8A24A]/50 bg-[#0A1020] hover:bg-[#16223A] text-sm font-medium text-[#F3EEE3] flex items-center justify-center space-x-2 transition-colors"
                    >
                      <Upload className="w-4 h-4 text-[#C8A24A]" />
                      <span>{selectedWmFile ? selectedWmFile.name : 'Upload / Replace Transparent PNG'}</span>
                    </button>

                    {statusMsg && (
                      <div
                        className={`p-3 rounded-xl text-xs flex items-start space-x-2 border ${
                          statusMsg.type === 'success'
                            ? 'bg-[#3FB68B]/10 border-[#3FB68B]/30 text-[#3FB68B]'
                            : 'bg-red-500/10 border-red-500/30 text-red-400'
                        }`}
                      >
                        {statusMsg.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                        <span>{statusMsg.text}</span>
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#0D1526] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleResetWatermark}
                      disabled={isSaving}
                      className="px-3 py-2 rounded-xl border border-white/10 text-xs text-[#9AA4B8] hover:text-[#F3EEE3] hover:bg-white/5 flex items-center space-x-1.5 transition-colors disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Default</span>
                    </button>

                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl border border-white/10 text-xs font-medium text-[#9AA4B8] hover:text-[#F3EEE3]"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveWatermark}
                        disabled={!selectedWmFile || isSaving}
                        className="px-4 py-2 rounded-xl bg-[#C8A24A] hover:bg-[#DFBE6E] text-[#0A1020] text-xs font-semibold shadow-[0_0_15px_rgba(200,162,74,0.3)] transition-all disabled:opacity-40"
                      >
                        {isSaving ? 'Uploading...' : 'Save Watermark PNG'}
                      </button>
                    </div>
                  </div>
                </>
              ) : activeTab === 'meta' ? (
                <form onSubmit={handleSaveMeta}>
                  <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
                    <div className="bg-[#0A1020] border border-[#C8A24A]/25 rounded-xl p-3 text-xs text-[#9AA4B8]">
                      Update your Facebook Page & Instagram credentials here whenever your Meta access token expires.
                    </div>

                    <div>
                      <label htmlFor="meta-page-id" className="block text-xs uppercase tracking-wider font-semibold text-[#9AA4B8] mb-1.5">
                        META_PAGE_ID (Facebook Page ID)
                      </label>
                      <input
                        id="meta-page-id"
                        type="text"
                        value={metaPageId}
                        onChange={(e) => setMetaPageId(e.target.value)}
                        placeholder="e.g. 123456789012345"
                        className="w-full bg-[#0A1020] border border-white/[0.1] focus:border-[#C8A24A] rounded-xl px-3.5 py-2.5 text-sm text-[#F3EEE3] placeholder-[#9AA4B8]/40 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="meta-ig-id" className="block text-xs uppercase tracking-wider font-semibold text-[#9AA4B8] mb-1.5">
                        META_INSTAGRAM_ACCOUNT_ID
                      </label>
                      <input
                        id="meta-ig-id"
                        type="text"
                        value={metaIgId}
                        onChange={(e) => setMetaIgId(e.target.value)}
                        placeholder="e.g. 17841400000000000"
                        className="w-full bg-[#0A1020] border border-white/[0.1] focus:border-[#C8A24A] rounded-xl px-3.5 py-2.5 text-sm text-[#F3EEE3] placeholder-[#9AA4B8]/40 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="meta-access-token" className="text-xs uppercase tracking-wider font-semibold text-[#9AA4B8]">
                          META_PAGE_ACCESS_TOKEN
                        </label>
                        {hasToken && (
                          <span className="text-[11px] text-[#3FB68B]">
                            Active: {maskedToken}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id="meta-access-token"
                          type={showToken ? 'text' : 'password'}
                          value={metaToken}
                          onChange={(e) => setMetaToken(e.target.value)}
                          placeholder={
                            hasToken
                              ? 'Paste new token to replace current token'
                              : 'Paste EAAG... Meta Page Access Token'
                          }
                          className="w-full bg-[#0A1020] border border-white/[0.1] focus:border-[#C8A24A] rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-[#F3EEE3] placeholder-[#9AA4B8]/40 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowToken(!showToken)}
                          aria-label={showToken ? 'Hide token' : 'Show token'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9AA4B8] hover:text-[#F3EEE3] p-1"
                        >
                          {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {statusMsg && (
                      <div
                        className={`p-3 rounded-xl text-xs flex items-start space-x-2 border ${
                          statusMsg.type === 'success'
                            ? 'bg-[#3FB68B]/10 border-[#3FB68B]/30 text-[#3FB68B]'
                            : 'bg-red-500/10 border-red-500/30 text-red-400'
                        }`}
                      >
                        {statusMsg.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                        <span>{statusMsg.text}</span>
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#0D1526] flex items-center justify-end space-x-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-xl border border-white/10 text-xs font-medium text-[#9AA4B8] hover:text-[#F3EEE3]"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 py-2 rounded-xl bg-[#C8A24A] hover:bg-[#DFBE6E] text-[#0A1020] text-xs font-semibold shadow-[0_0_15px_rgba(200,162,74,0.3)] transition-all disabled:opacity-40"
                    >
                      {isSaving ? 'Saving...' : 'Save Meta Credentials'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleChangePassword} className="flex flex-col flex-1 min-h-0">
                  <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
                    <div className="bg-[#0A1020] border border-[#C8A24A]/25 rounded-xl p-3 text-xs text-[#9AA4B8] space-y-1">
                      <div className="font-semibold text-[#DFBE6E]">Change Password</div>
                      <p>Update your account password by confirming your current password below.</p>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-[#F3EEE3] mb-1.5">
                          Current Password
                        </label>
                        <div className="relative">
                          <input
                            type={showPassFields ? 'text' : 'password'}
                            value={oldPassword}
                            onChange={(e) => setOldPassword(e.target.value)}
                            placeholder="Enter current password"
                            autoComplete="current-password"
                            className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#0A1020] border border-white/10 text-xs text-[#F3EEE3] placeholder-[#9AA4B8]/50 focus:outline-none focus:border-[#C8A24A]/60"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassFields(!showPassFields)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9AA4B8] hover:text-[#F3EEE3]"
                            tabIndex={-1}
                          >
                            {showPassFields ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#F3EEE3] mb-1.5">
                          New Password
                        </label>
                        <input
                          type={showPassFields ? 'text' : 'password'}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          autoComplete="new-password"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1020] border border-white/10 text-xs text-[#F3EEE3] placeholder-[#9AA4B8]/50 focus:outline-none focus:border-[#C8A24A]/60"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#F3EEE3] mb-1.5">
                          Confirm New Password
                        </label>
                        <input
                          type={showPassFields ? 'text' : 'password'}
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          placeholder="Re-enter new password"
                          autoComplete="new-password"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1020] border border-white/10 text-xs text-[#F3EEE3] placeholder-[#9AA4B8]/50 focus:outline-none focus:border-[#C8A24A]/60"
                        />
                      </div>
                    </div>

                    {statusMsg && (
                      <div
                        className={`p-3 rounded-xl text-xs flex items-start space-x-2 border ${
                          statusMsg.type === 'success'
                            ? 'bg-[#3FB68B]/10 border-[#3FB68B]/30 text-[#3FB68B]'
                            : 'bg-red-500/10 border-red-500/30 text-red-400'
                        }`}
                      >
                        {statusMsg.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                        <span>{statusMsg.text}</span>
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#0D1526] flex items-center justify-end space-x-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-xl border border-white/10 text-xs font-medium text-[#9AA4B8] hover:text-[#F3EEE3]"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 py-2 rounded-xl bg-[#C8A24A] hover:bg-[#DFBE6E] text-[#0A1020] text-xs font-semibold shadow-[0_0_15px_rgba(200,162,74,0.3)] transition-all disabled:opacity-40"
                    >
                      {isSaving ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
