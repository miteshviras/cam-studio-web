'use client';

import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  Smartphone,
  Wifi,
  Copy,
  Check,
  Globe,
  Radio,
  ExternalLink,
} from 'lucide-react';

interface MobileConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  otp: string;
  hostIps: string[];
  mainPort: number;
  auxPort: number | null;
}

export function MobileConnectModal({
  isOpen,
  onClose,
  otp,
  hostIps,
  mainPort,
  auxPort,
}: MobileConnectModalProps) {
  const [copiedIp, setCopiedIp] = useState<string | null>(null);
  const [copiedOtp, setCopiedOtp] = useState(false);

  if (!isOpen) return null;

  const primaryIp = hostIps[0] || '127.0.0.1';
  const mainAddress = `${primaryIp}:${mainPort}`;
  const webCameraUrl = typeof window !== 'undefined'
    ? `${window.location.protocol}//${mainAddress}/camera`
    : `http://${mainAddress}/camera`;

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    if (key === 'otp') {
      setCopiedOtp(true);
      setTimeout(() => setCopiedOtp(false), 2000);
    } else {
      setCopiedIp(key);
      setTimeout(() => setCopiedIp(null), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-xl rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl p-6 text-white max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-100">
                Connect Camera Phone (Flutter App)
              </h2>
              <p className="text-xs text-zinc-400">
                Supports up to 8 camera phones simultaneously over local Wi-Fi / Hotspot
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-850 text-zinc-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="py-5 space-y-6">
          {/* OTP Code Display */}
          <div className="p-4 rounded-xl bg-zinc-900/90 border border-zinc-800 text-center">
            <span className="text-[11px] font-bold text-zinc-400 tracking-widest uppercase">
              SESSION PAIRING OTP
            </span>
            <div className="flex items-center justify-center gap-2 my-2.5">
              {otp.split('').map((digit, i) => (
                <div
                  key={i}
                  className="w-11 h-14 rounded-lg bg-zinc-950 border border-zinc-700 text-2xl font-mono font-bold flex items-center justify-center text-white shadow-inner"
                >
                  {digit}
                </div>
              ))}
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => copyText(otp, 'otp')}
                className="text-xs font-medium px-3 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center gap-1.5 transition-colors"
              >
                {copiedOtp ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    Copied OTP
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy OTP
                  </>
                )}
              </button>
            </div>
          </div>

          {/* QR Code and Quick Addresses */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            {/* QR Code */}
            <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-white text-black shadow-lg">
              <QRCodeSVG
                value={webCameraUrl}
                size={160}
                level="M"
                includeMargin
              />
              <span className="text-[11px] font-bold text-zinc-700 mt-2">
                SCAN TO JOIN FROM BROWSER
              </span>
            </div>

            {/* Manual Connection Details */}
            <div className="space-y-3 text-xs">
              <div>
                <span className="font-semibold text-zinc-300 block mb-1">
                  Primary Host Address:
                </span>
                <div className="flex items-center justify-between p-2 rounded-lg bg-zinc-900 border border-zinc-800 font-mono">
                  <span className="text-emerald-400">{mainAddress}</span>
                  <button
                    onClick={() => copyText(mainAddress, 'main')}
                    className="p-1 hover:text-white text-zinc-400"
                  >
                    {copiedIp === 'main' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {auxPort && (
                <div>
                  <span className="font-semibold text-zinc-300 block mb-1">
                    Flutter Default Port Address:
                  </span>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-zinc-900 border border-zinc-800 font-mono">
                    <span className="text-zinc-300">{`${primaryIp}:${auxPort}`}</span>
                    <button
                      onClick={() => copyText(`${primaryIp}:${auxPort}`, 'aux')}
                      className="p-1 hover:text-white text-zinc-400"
                    >
                      {copiedIp === 'aux' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="p-2.5 rounded-lg bg-zinc-900/60 border border-zinc-800 text-zinc-400 space-y-1">
                <div className="flex items-center gap-1.5 text-zinc-300 font-medium">
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                  Same Wi-Fi Required
                </div>
                <p className="text-[11px]">
                  Ensure host PC and phone are connected to the same Wi-Fi router or mobile hotspot.
                </p>
              </div>
            </div>
          </div>

          {/* Step-by-Step Instructions */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              How to Connect with Cam-Studio-Flutter:
            </h4>
            <div className="space-y-2 text-xs text-zinc-300">
              <div className="flex items-start gap-2.5 p-2 rounded-lg bg-zinc-900/40 border border-zinc-800/80">
                <span className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center font-bold text-zinc-400 shrink-0">
                  1
                </span>
                <span>
                  Launch the <strong>Cam Studio</strong> Flutter app on your phone and tap <strong>&quot;Camera Unit&quot;</strong>.
                </span>
              </div>
              <div className="flex items-start gap-2.5 p-2 rounded-lg bg-zinc-900/40 border border-zinc-800/80">
                <span className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center font-bold text-zinc-400 shrink-0">
                  2
                </span>
                <span>
                  Select the discovered <strong>CamStudio-Host</strong> studio, or enter <strong>{mainAddress}</strong>.
                </span>
              </div>
              <div className="flex items-start gap-2.5 p-2 rounded-lg bg-zinc-900/40 border border-zinc-800/80">
                <span className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center font-bold text-zinc-400 shrink-0">
                  3
                </span>
                <span>
                  Enter the 6-digit OTP code <strong className="font-mono text-emerald-400">[{otp}]</strong> and tap <strong>&quot;Join Studio Session&quot;</strong>.
                </span>
              </div>
            </div>
          </div>

          {/* Web Camera Fallback */}
          <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-900/60 flex items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-indigo-300 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                Browser Web Camera Alternative
              </div>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Don&apos;t have the Flutter APK installed? Open the web camera directly on mobile Safari/Chrome.
              </p>
            </div>
            <a
              href={`/camera`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              Open Camera
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-zinc-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-medium text-white transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
