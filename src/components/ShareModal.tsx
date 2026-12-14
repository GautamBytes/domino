import React, { useState } from 'react';
import { Share2, X, ShieldCheck, Copy, Check, AlertCircle } from 'lucide-react';
import type { ComparisonVerdict } from '../domain/comparison';
import type { StorageMode } from '../lib/api';

interface ShareModalProps {
  open: boolean;
  verdict: ComparisonVerdict;
  saving: boolean;
  shareError: string | null;
  createdUrl: string | null;
  storageMode: StorageMode | null;
  onConfirmShare: () => Promise<void>;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  open,
  verdict,
  saving,
  shareError,
  createdUrl,
  storageMode,
  onConfirmShare,
  onClose,
}) => {
  const [optedIn, setOptedIn] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    if (!createdUrl) return;
    try {
      await navigator.clipboard.writeText(createdUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#172126]/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share Comparison Link"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#DDD1BC] bg-[#FCF9F2] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8DEC9] flex items-center justify-between bg-[#FBF7EE]">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#1E6B52]" />
            <h3 className="font-bold text-base text-[#172126]">Share Comparison Snapshot</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="p-1 rounded-lg hover:bg-[#EDE4D3] text-[#4C5B64] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-[#E6DCC9] bg-[#F5EFE3] p-3.5 text-xs text-[#3B4952] space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-[#172126]">
              <ShieldCheck className="w-4 h-4 text-[#1E6B52]" />
              <span>Privacy &amp; Anyone-With-Link Notice</span>
            </div>
            <p>
              The link includes facility and station names, routes, staffing, financial assumptions,
              incidents, decisions and results. Leave out confidential details. Only people with the link can
              open it. Local previews work on this computer only.
            </p>
          </div>

          {verdict.kind === 'mismatched' && (
            <div className="rounded-xl border border-[#C68122]/45 bg-[#C68122]/10 p-3 text-xs text-[#7A4B0B]">
              <strong>Unmatched workloads notice:</strong> Shop A and Shop B currently run different workloads
              ({verdict.reasonLabels.join(', ')}). The shared link will keep them clearly labeled as
              unmatched.
            </div>
          )}

          {!createdUrl ? (
            <>
              <label className="flex items-start gap-2.5 text-xs text-[#172126] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={optedIn}
                  onChange={(e) => setOptedIn(e.target.checked)}
                  className="mt-0.5 accent-[#1E6B52] cursor-pointer"
                />
                <span>
                  I understand anyone with this generated link can view the saved configuration and financial
                  assumptions.
                </span>
              </label>

              {shareError && (
                <div className="rounded-xl border border-[#C63F2C]/40 bg-[#C63F2C]/10 p-3 text-xs text-[#9E2E1D] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{shareError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-[#D4C6AC] bg-[#FCF9F2] text-xs font-semibold text-[#3B4952] hover:bg-[#EDE4D3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!optedIn || saving}
                  onClick={() => void onConfirmShare()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E6B52] hover:bg-[#16523E] text-[#FCF9F2] text-xs font-semibold disabled:opacity-45 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {saving ? 'Creating link...' : 'Create Shareable Link'}
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#1E6B52]/35 bg-[#1E6B52]/[0.07] p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#16523E]">Shareable Link Ready</span>
                  <span className="font-mono-num text-[11px] px-2 py-0.5 rounded-full bg-[#FCF9F2] border border-[#DDD1BC] text-[#3B4952]">
                    {storageMode === 'netlify-database'
                      ? 'Saved to Netlify Database'
                      : 'Local Preview Storage'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={createdUrl}
                    aria-label="Generated shareable link"
                    className="flex-1 font-mono-num text-xs rounded-lg border border-[#D4C6AC] bg-white px-2.5 py-1.5 text-[#172126]"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#172126] text-[#FCF9F2] text-xs font-semibold hover:bg-[#27353D] cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[#8BF0C6]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-[#172126] text-[#FCF9F2] text-xs font-semibold hover:bg-[#27353D] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
