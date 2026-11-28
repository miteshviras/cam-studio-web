'use client';

import React, { useEffect, useEffectEvent, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { copyToClipboard } from '@/lib/clipboard';
import { CameraSlotData } from '@/types/cam-studio';
import {
  X,
  Loader2,
  CheckCircle2,
  Smartphone,
  Wifi,
  Copy,
  Check,
  Globe,
  ExternalLink,
  Download,
  QrCode,
} from 'lucide-react';

const FLUTTER_APK_DOWNLOAD_URL =
  'https://github.com/miteshviras/Cam-Studio-Flutter/releases/download/latest-debug/cam-studio-debug.apk';
const FLUTTER_RELEASES_URL =
  'https://github.com/miteshviras/Cam-Studio-Flutter/releases';

interface MobileConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  otp: string;
  hostIps: string[];
  mainPort: number;
  auxPort: number | null;
  httpsPort?: number | null;
  slots: CameraSlotData[];
}

export function MobileConnectModal({
  isOpen,
  onClose,
  otp,
  hostIps,
  mainPort,
  auxPort,
  httpsPort,
  slots,
}: MobileConnectModalProps) {
  const [copiedIp, setCopiedIp] = useState<string | null>(null);
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [showApkQr, setShowApkQr] = useState(false);

  // Cameras already connected when the modal opened; only a camera that joins after that closes it.
  const [known, setKnown] = useState<Set<string> | null>(null);
  if (isOpen && !known) setKnown(new Set(slots.filter(s => s.isConnected && s.id).map(s => s.id!)));
  if (!isOpen && known) setKnown(null);

  const newcomer = known
    ? slots.find(s => s.isConnected && !s.isVirtual && s.id && !known.has(s.id))
    : undefined;
  // Ready once video frames are actually flowing (the track unmutes), not just when the track exists.
  const ready = !!newcomer?.stream?.getVideoTracks().some(t => !t.muted);

  // Parents pass an inline onClose and slots re-render often (audio meters), so keep the timer off its identity.
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(close, 800);
    return () => clearTimeout(timer);
  }, [ready]);

  if (!isOpen) return null;

  const primaryIp = hostIps[0] || '127.0.0.1';
  const flutterPort = auxPort || 8080;
  const flutterAddress = `${primaryIp}:${flutterPort}`;
  const mainAddress = `${primaryIp}:${mainPort}`;
  // Browsers block the camera on plain http:// LAN addresses, so the shared link uses the HTTPS port.
  // The Flutter app reads host/port from the query, so the same QR works for both.
  const webCameraBase = httpsPort ? `https://${primaryIp}:${httpsPort}` : `http://${mainAddress}`;
  const qrConnectUrl = `${webCameraBase}/camera?host=${primaryIp}&port=${flutterPort}&otp=${otp}`;
  const webCameraLink = `${webCameraBase}/camera?otp=${otp}`;

  const copyText = async (text: string, key: string) => {
    await copyToClipboard(text);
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
        className="relative w-full max-w-xl rounded-2xl bg-[#0f1117] border border-[#262b3a] shadow-2xl p-6 text-white max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#262b3a]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white font-mono uppercase tracking-wide">
                Connect Camera Phone (Flutter / Web)
              </h2>
              <p className="text-xs text-[#8a90a2]">
                Supports up to 8 camera phones simultaneously over local Wi-Fi / Hotspot
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#1d212d] text-[#8a90a2] hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* A camera joined: show its progress instead of the pairing details */}
        {newcomer ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-center" role="status">
            {ready ? (
              <CheckCircle2 className="w-12 h-12 text-emerald-400" />
            ) : (
              <Loader2 className="w-12 h-12 text-emerald-400 animate-spin" />
            )}
            <div className="text-sm font-semibold">
              {ready ? `${newcomer.name} connected` : `${newcomer.name} joined`}
            </div>
            <div className="text-xs text-[#8a90a2]">
              {ready ? 'Closing…' : 'Starting video…'}
            </div>
          </div>
        ) : (
        <div className="py-5 space-y-6">
          {/* OTP Code Display */}
          <div className="p-4 rounded-xl bg-[#161922] border border-[#262b3a] text-center shadow-inner">
            <span className="text-[11px] font-bold text-[#8a90a2] tracking-widest uppercase font-mono">
              SESSION PAIRING OTP
            </span>
            <div className="flex items-center justify-center gap-2 my-2.5">
              {otp.split('').map((digit, i) => (
                <div
                  key={i}
                  className="w-11 h-14 rounded-lg bg-[#0b0d13] border border-[#262b3a] text-2xl font-mono font-bold flex items-center justify-center text-white shadow-inner"
                >
                  {digit}
                </div>
              ))}
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => copyText(otp, 'otp')}
                className="text-xs font-medium px-3 py-1 rounded bg-[#1d212d] hover:bg-[#262b3a] text-white flex items-center gap-1.5 transition-colors font-mono"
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
                value={qrConnectUrl}
                size={160}
                level="M"
                includeMargin
              />
              <span className="text-[11px] font-bold text-zinc-800 mt-2 text-center">
                SCAN WITH APP OR BROWSER
              </span>
              <span className="text-[10px] text-zinc-500 text-center">
                Auto-fills Host & OTP for 1-Tap Connect
              </span>
            </div>

            {/* Manual Connection Details */}
            <div className="space-y-3 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-emerald-400">
                    Flutter Camera App (Port 8080):
                  </span>
                  <span className="text-[10px] text-zinc-400 font-mono">Dedicated Stream</span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-lg bg-zinc-900 border border-emerald-500/40 font-mono shadow-sm">
                  <span className="text-emerald-400 font-bold">{flutterAddress}</span>
                  <button
                    onClick={() => copyText(flutterAddress, 'flutter')}
                    className="p-1 hover:text-white text-zinc-400"
                    title="Copy Flutter Port Address"
                  >
                    {copiedIp === 'flutter' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <span className="font-semibold text-zinc-400 block mb-1">
                  Web Switcher Host (Port 3000):
                </span>
                <div className="flex items-center justify-between p-2 rounded-lg bg-zinc-900 border border-zinc-800 font-mono">
                  <span className="text-zinc-300">{mainAddress}</span>
                  <button
                    onClick={() => copyText(mainAddress, 'main')}
                    className="p-1 hover:text-white text-zinc-400"
                    title="Copy Web Host Address"
                  >
                    {copiedIp === 'main' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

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

          {/* Step-by-Step Instructions + Direct Android APK Download */}
          <div className="space-y-2.5">
            <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    Cam Studio Android App (APK)
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Direct download from Cam-Studio-Flutter GitHub releases (latest workflow build).
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowApkQr(v => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition-colors ${
                      showApkQr
                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                        : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-300'
                    }`}
                    title="Show QR code to download APK directly on your Android phone"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Phone QR</span>
                  </button>
                  <a
                    href={FLUTTER_APK_DOWNLOAD_URL}
                    download="cam-studio-debug.apk"
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download APK</span>
                  </a>
                </div>
              </div>

              {showApkQr && (
                <div className="pt-2 border-t border-emerald-500/20 flex flex-col sm:flex-row items-center gap-3">
                  <div className="p-2 rounded-lg bg-white text-black shrink-0">
                    <QRCodeSVG
                      value={FLUTTER_APK_DOWNLOAD_URL}
                      size={112}
                      level="M"
                      includeMargin={false}
                    />
                  </div>
                  <div className="space-y-1 text-[11px] text-zinc-300">
                    <div className="font-semibold text-white">Scan with Android camera to install APK</div>
                    <p className="text-zinc-400">
                      Open the downloaded <code className="text-emerald-300">cam-studio-debug.apk</code> and allow <strong>Install unknown apps</strong> if prompted.
                    </p>
                    <a
                      href={FLUTTER_RELEASES_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 underline"
                    >
                      <span>View all releases on GitHub</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}
            </div>

            <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 pt-1">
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

          {/* Web Camera link: any laptop / PC / phone browser can join as a camera */}
          <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-900/60 space-y-2 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-bold text-indigo-300 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  Web Camera Link
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Open on any laptop, PC or phone on this Wi-Fi to use its webcam or phone camera. No app needed.
                </p>
              </div>
              <a
                href={webCameraLink}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
              >
                Open
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-zinc-900 border border-indigo-900/60 font-mono">
              <span className="text-indigo-200 truncate min-w-0">{webCameraLink}</span>
              <button
                onClick={() => copyText(webCameraLink, 'webcam')}
                className="p-1 hover:text-white text-zinc-400 shrink-0"
                title="Copy web camera link"
              >
                {copiedIp === 'webcam' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">
              {httpsPort
                ? 'First time on each device the browser warns about the certificate. Choose Advanced → Proceed; it is this studio computer.'
                : 'HTTPS is off, so only this computer can use its camera from the link. Start the server with HTTPS_PORT set to share it.'}
            </p>
          </div>
        </div>
        )}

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
