import type { Economy } from '../domain/financeSettings';
import React, { useState } from 'react';
import { Copy, Check, Download, Printer, X, FileText } from 'lucide-react';
import { buildDecisionReportJson, buildDecisionReportMarkdown } from '../domain/report';
import type { SimulationResult } from '../domain/types';

interface ReportModalProps {
  economy: Economy;
  open: boolean;
  resultA: SimulationResult;
  resultB: SimulationResult;
  selectedGiftId: string | null;
  permalinkUrl: string | null;
  onClose: () => void;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const ReportModal: React.FC<ReportModalProps> = ({
  economy,
  open,
  resultA,
  resultB,
  selectedGiftId,
  permalinkUrl,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const markdown = buildDecisionReportMarkdown({
    economy,
    resultA,
    resultB,
    selectedGiftId,
    permalinkUrl,
  });
  const json = buildDecisionReportJson({
    economy,
    resultA,
    resultB,
    selectedGiftId,
    permalinkUrl,
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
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
      aria-label="Export Capacity Decision Report"
    >
      <div className="w-full max-w-3xl max-h-[88vh] rounded-2xl border border-[#DFD4C0] bg-[#FCF9F2] shadow-xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8DEC9] flex items-center justify-between bg-[#FBF7EE]">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#1F6B52]" />
            <h3 className="font-bold text-base text-[#172126]">Export Capacity Decision Report</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="p-1 rounded-lg hover:bg-[#EFE7D8] text-[#4E5D66] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[#EFE7D8] flex flex-wrap items-center gap-2 bg-[#F6F1E7]">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#172126] text-[#FCF9F2] text-xs font-semibold hover:bg-[#27353D] cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#8BF0C6]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied Markdown' : 'Copy Markdown'}
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `domino-decision-seed-${resultA.config.seed}.md`,
                markdown,
                'text/markdown;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4C6AC] bg-[#FCF9F2] hover:bg-[#EFE7D8] text-[#172126] text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download .md
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `domino-decision-seed-${resultA.config.seed}.json`,
                json,
                'application/json;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4C6AC] bg-[#FCF9F2] hover:bg-[#EFE7D8] text-[#172126] text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download .json
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4C6AC] bg-[#FCF9F2] hover:bg-[#EFE7D8] text-[#172126] text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
        </div>

        <div id="domino-printable-report" className="p-5 overflow-y-auto flex-1">
          <pre className="whitespace-pre-wrap font-mono-num text-xs leading-relaxed text-[#172126] bg-white border border-[#E6DCC9] rounded-xl p-4">
            {markdown}
          </pre>
        </div>
      </div>
    </div>
  );
};
