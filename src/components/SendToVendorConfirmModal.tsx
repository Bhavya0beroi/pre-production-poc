import React, { useState } from 'react';
import { X, Copy, Check, ExternalLink } from 'lucide-react';
import { ENABLE_VENDOR_CONFIRM } from '../lib/appConstants';

interface SendToVendorConfirmModalProps {
  shootId: string;
  shootName: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function SendToVendorConfirmModal({ shootId, shootName, onConfirm, onClose }: SendToVendorConfirmModalProps) {
  const [copied, setCopied] = useState(false);

  const vendorLink = `${window.location.origin}/?vendor=${encodeURIComponent(shootId)}`;

  const copyToClipboard = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(vendorLink).catch(() => fallbackCopy(vendorLink));
    } else {
      fallbackCopy(vendorLink);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const fallbackCopy = (text: string) => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
    } catch {
      /* silent */
    }
    document.body.removeChild(ta);
  };

  const handleConfirm = () => {
    onConfirm();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <div
        className="relative w-full flex flex-col overflow-hidden"
        style={{
          maxWidth: 560,
          background: '#FFFFFF',
          borderRadius: 16,
          boxShadow: '0 25px 80px rgba(0, 0, 0, 0.25)',
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="send-to-vendor-title"
      >
        <header
          className="flex items-start justify-between flex-shrink-0"
          style={{ padding: '20px 24px', borderBottom: '1px solid #E2E8F0' }}
        >
          <div className="min-w-0 pr-4">
            <h2
              id="send-to-vendor-title"
              className="font-semibold"
              style={{ fontSize: 18, color: '#0F172A', lineHeight: 1.3 }}
            >
              Send to Vendor
            </h2>
            <p style={{ fontSize: 13, color: '#64748B', marginTop: 2 }}>{shootName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex-shrink-0 p-0 border-0 bg-transparent cursor-pointer"
            style={{ color: '#64748B' }}
            aria-label="Close"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </header>

        <div
          className="flex flex-col flex-1 min-h-0"
          style={{ padding: 24, gap: 20 }}
        >
          <p style={{ fontSize: 15, color: '#334155', margin: 0, lineHeight: 1.5 }}>
            Copy this link and send it to{' '}
            <span className="font-semibold" style={{ color: '#0F172A' }}>
              Gopala Media
            </span>{' '}
            to get their quote:
          </p>

          <div className="w-full min-w-0">
            <label
              className="block font-medium"
              style={{ fontSize: 13, color: '#334155', marginBottom: 6 }}
            >
              Vendor Quote Form Link
            </label>
            <div className="flex items-stretch w-full min-w-0" style={{ gap: 8 }}>
              <input
                type="text"
                value={vendorLink}
                readOnly
                className="min-w-0 flex-1 outline-none"
                style={{
                  height: 42,
                  padding: '0 12px',
                  fontSize: 14,
                  border: '1px solid #E2E8F0',
                  borderRadius: 8,
                  background: '#F8FAFC',
                  color: '#334155',
                  textOverflow: 'ellipsis',
                  boxSizing: 'border-box',
                }}
                onClick={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                onClick={copyToClipboard}
                className="flex-shrink-0 inline-flex items-center justify-center border-0 cursor-pointer font-medium whitespace-nowrap"
                style={{
                  height: 42,
                  padding: '0 16px',
                  background: '#2563EB',
                  color: '#FFFFFF',
                  borderRadius: 8,
                  fontSize: 14,
                  gap: 6,
                }}
              >
                {copied ? (
                  <>
                    <Check size={16} strokeWidth={2.5} />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy size={16} strokeWidth={2} />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: 10,
              padding: 16,
            }}
          >
            <p
              className="font-semibold flex items-center"
              style={{
                fontSize: 14,
                color: '#0F172A',
                marginBottom: 10,
                gap: 6,
                marginTop: 0,
              }}
            >
              <ExternalLink size={16} style={{ color: '#2563EB', flexShrink: 0 }} />
              Next Steps
            </p>
            <ol
              style={{
                margin: 0,
                paddingLeft: 20,
                fontSize: 14,
                color: '#475569',
                lineHeight: 1.5,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                listStyleType: 'decimal',
              }}
            >
              <li>Copy the link above using the Copy button</li>
              <li>
                Send this link to Gopala Media via email, WhatsApp or however you normally reach them
              </li>
              <li>
                {ENABLE_VENDOR_CONFIRM
                  ? 'Click "Confirm Sent to Vendor" below to mark this as "Waiting for Quote"'
                  : 'The shoot moves to approval automatically once the vendor submits their quote'}
              </li>
            </ol>
          </div>
        </div>

        <footer
          className="flex flex-shrink-0 justify-end"
          style={{
            padding: '16px 24px',
            borderTop: '1px solid #E2E8F0',
            background: '#FFFFFF',
            gap: 12,
          }}
        >
          {ENABLE_VENDOR_CONFIRM ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer font-normal border"
                style={{
                  padding: '10px 20px',
                  borderRadius: 8,
                  fontSize: 14,
                  background: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  color: '#334155',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="cursor-pointer font-medium border-0"
                style={{
                  padding: '10px 20px',
                  borderRadius: 8,
                  fontSize: 14,
                  background: '#2563EB',
                  color: '#FFFFFF',
                }}
              >
                Confirm Sent to Vendor
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer font-medium border-0"
              style={{
                padding: '10px 20px',
                borderRadius: 8,
                fontSize: 14,
                background: '#2563EB',
                color: '#FFFFFF',
              }}
            >
              Done
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}