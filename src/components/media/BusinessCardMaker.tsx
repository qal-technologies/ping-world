'use client';

import React, { useEffect, useState, useRef } from 'react';
import { MAX_IMAGE_UPLOAD_BYTES } from '@ping-world/platform-web/media-limits';
import { QRCodeSVG } from 'qrcode.react';
import { createBusinessCardQrPayload } from '@ping-world/core';
import { captureElementToBlob } from '@ping-world/platform-web/dom-capture';
import Image from 'next/image';
import {
  Download,
  Upload,
  Trash2,
  Type,
  Building2,
  Phone,
  Mail,
  Globe,
  MapPin,
  Palette,
  RotateCcw,
  Layers,
  ArrowLeftRight,
  Check,
  Lock,
  Crown,
  Terminal,
  Shield,
  Sparkles,
  Wifi,
  Diamond,
  LayoutGrid,
  Layout,
  Square,
  User,
  ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { tagImageBlob } from '@/lib/pingworld-attribution';
import { downloadBlob } from '@/lib/image/download-blob';
import { cn } from '@/lib/utils';
import { useAppContext } from '@/context/AppContext';
import { motion } from 'framer-motion';
import { LinkedInIcon, XBrandIcon } from '@/components/icons/brand-icons';

/* ─────────────────────────────── Types ──────────────────────────────── */

export type CardLayoutType =
  | 'classic-split'
  | 'executive-minimal'
  | 'cyber-terminal'
  | 'gold-crest'
  | 'bold-split'
  | 'holo-glass';

interface CardData {
  name: string;
  title: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  linkedin: string;
  twitter: string;
  address: string;
  logoUrl: string | null;
}

/** Keep QR output large enough to scan from a normal phone camera. */
function BusinessCardQrCode({ value, size = 80 }: { value: string; size?: number }) {
  return (
    <QRCodeSVG
      value={value}
      size={size}
      level="M"
      includeMargin
      bgColor="#ffffff"
      fgColor="#111827"
      title="Scan to open the business website, email or contact card"
      style={{ width: size, height: size, display: "block", flexShrink: 0 }}
    />
  );
}

type TemplateId =
  | 'midnight'
  | 'aurora'
  | 'monochrome'
  | 'coral'
  | 'forest'
  | 'slate'
  | 'glassmorphism'
  | 'techcyber'
  | 'goldelite'
  | 'executiveminimal'
  | 'modernvertical'
  | 'holochrome'
  | 'matrixcode'
  | 'luxuryrose';

interface Template {
  id: TemplateId;
  name: string;
  bg: string;
  accent: string;
  textPrimary: string;
  textMuted: string;
  isPremium?: boolean;
  layoutType: CardLayoutType;
}

/* ─────────────────────────────── Templates ──────────────────────────── */

const TEMPLATES: Template[] = [
  {
    id: 'midnight',
    name: 'Midnight',
    bg: 'bg-gradient-to-br from-[#0A0C1B] via-[#11152e] to-[#1a1040]',
    accent: '#0EBAE1',
    textPrimary: 'text-white',
    textMuted: 'text-white/50',
    isPremium: false,
    layoutType: 'classic-split',
  },
  {
    id: 'aurora',
    name: 'Aurora',
    bg: 'bg-gradient-to-br from-[#0f2027] via-[#203a43] to-[#2c5364]',
    accent: '#38EF7D',
    textPrimary: 'text-white',
    textMuted: 'text-white/50',
    isPremium: false,
    layoutType: 'holo-glass',
  },
  {
    id: 'monochrome',
    name: 'Mono',
    bg: 'bg-gradient-to-br from-[#1a1a1a] to-[#2d2d2d]',
    accent: '#e5e5e5',
    textPrimary: 'text-white',
    textMuted: 'text-white/40',
    isPremium: false,
    layoutType: 'executive-minimal',
  },
  {
    id: 'coral',
    name: 'Coral',
    bg: 'bg-gradient-to-br from-[#FF512F] to-[#DD2476]',
    accent: '#ffffff',
    textPrimary: 'text-white',
    textMuted: 'text-white/70',
    isPremium: false,
    layoutType: 'bold-split',
  },
  {
    id: 'forest',
    name: 'Forest',
    bg: 'bg-gradient-to-br from-[#134e4a] via-[#065f46] to-[#064e3b]',
    accent: '#6ee7b7',
    textPrimary: 'text-white',
    textMuted: 'text-white/50',
    isPremium: false,
    layoutType: 'classic-split',
  },
  {
    id: 'slate',
    name: 'Slate',
    bg: 'bg-gradient-to-br from-[#e2e8f0] to-[#f8fafc]',
    accent: '#334155',
    textPrimary: 'text-black',
    textMuted: 'text-pw-muted',
    isPremium: false,
    layoutType: 'executive-minimal',
  },
  /* Premium Distinct Architectures */
  {
    id: 'techcyber',
    name: 'Cyber Neon HUD',
    bg: 'bg-gradient-to-tr from-black via-[#041228] to-[#032a30]',
    accent: '#22D3EE',
    textPrimary: 'text-cyan-100',
    textMuted: 'text-cyan-400/60',
    isPremium: true,
    layoutType: 'cyber-terminal',
  },
  {
    id: 'matrixcode',
    name: 'Matrix Terminal',
    bg: 'bg-gradient-to-b from-[#021808] to-[#010a04]',
    accent: '#22c55e',
    textPrimary: 'text-emerald-300',
    textMuted: 'text-emerald-600',
    isPremium: true,
    layoutType: 'cyber-terminal',
  },
  {
    id: 'goldelite',
    name: 'Gold Luxury Crest',
    bg: 'bg-gradient-to-br from-[#1A1408] via-[#2A1F0C] to-[#0F0D05]',
    accent: '#FBBF24',
    textPrimary: 'text-amber-100',
    textMuted: 'text-amber-300/60',
    isPremium: true,
    layoutType: 'gold-crest',
  },
  {
    id: 'luxuryrose',
    name: 'Rose Royalty',
    bg: 'bg-gradient-to-tr from-[#2a1b1b] via-[#3d2326] to-[#1a0f12]',
    accent: '#fb7185',
    textPrimary: 'text-rose-100',
    textMuted: 'text-rose-300/60',
    isPremium: true,
    layoutType: 'gold-crest',
  },
  {
    id: 'executiveminimal',
    name: 'Executive Swiss',
    bg: 'bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#020617]',
    accent: '#38BDF8',
    textPrimary: 'text-slate-800',
    textMuted: 'text-slate-400',
    isPremium: true,
    layoutType: 'executive-minimal',
  },
  {
    id: 'modernvertical',
    name: 'Dynamic Two-Tone',
    bg: 'bg-gradient-to-tr from-rose-600 via-red-800 to-indigo-950',
    accent: '#F43F5E',
    textPrimary: 'text-rose-50',
    textMuted: 'text-rose-200/70',
    isPremium: true,
    layoutType: 'bold-split',
  },
  {
    id: 'glassmorphism',
    name: 'Glassmorphic NFC',
    bg: 'bg-gradient-to-br from-purple-900 via-indigo-900 to-slate-900',
    accent: '#C084FC',
    textPrimary: 'text-white',
    textMuted: 'text-purple-200/60',
    isPremium: true,
    layoutType: 'holo-glass',
  },
  {
    id: 'holochrome',
    name: 'Holo Prism',
    bg: 'bg-gradient-to-br from-[#1e1b4b] via-[#312e81] to-[#0f172a]',
    accent: '#38BDF8',
    textPrimary: 'text-white',
    textMuted: 'text-cyan-200/70',
    isPremium: true,
    layoutType: 'holo-glass',
  },
];

const LAYOUT_DEFINITIONS: {
  id: CardLayoutType;
  label: string;
  icon: any;
  isPremium?: boolean;
}[] = [
  {
    id: 'classic-split',
    label: 'Classic Split',
    icon: Layers,
    isPremium: false,
  },
  {
    id: 'executive-minimal',
    label: 'Executive Swiss',
    icon: LayoutGrid,
    isPremium: false,
  },
  {
    id: 'bold-split',
    label: 'Two-Tone Asymmetric',
    icon: Shield,
    isPremium: false,
  },
  {
    id: 'cyber-terminal',
    label: 'Cyber Terminal HUD',
    icon: Terminal,
    isPremium: true,
  },
  {
    id: 'gold-crest',
    label: 'Imperial Gold Crest',
    icon: Diamond,
    isPremium: true,
  },
  {
    id: 'holo-glass',
    label: 'Glassmorphic NFC',
    icon: Sparkles,
    isPremium: true,
  },
];

/* ─────────────────────────────── Card Preview ───────────────────────── */

function BusinessCardPreview({
  data,
  template,
  showBack,
  logoDataUrl,
  qrValue,
  layoutType,
  isExporting = false,
  isPremium = false,
}: {
  data: CardData;
  template: Template;
  showBack: boolean;
  logoDataUrl: string | null;
  qrValue: string;
  layoutType?: CardLayoutType;
  isExporting?: boolean;
  isPremium?: boolean;
}) {
  const qrActionLabel =
    qrValue.startsWith('mailto:') ? 'EMAIL LINK'
    : /^https?:\/\//i.test(qrValue) ? 'WEBSITE LINK'
    : 'CONTACT CARD';

  const activeLayout = layoutType || template.layoutType || 'classic-split';

  return (
    /* 3.5" × 2" ratio → 350px × 200px at 1× */
    <div
      className={cn(
        'relative w-[350px] h-[200px] rounded-2xl overflow-hidden shadow-2xl',
        'ring-1 ring-white/10 select-none shrink-0 relative',
        template.bg,
      )}
      style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* Subtle non-intrusive preview watermark on screen (removed during 6x export) */}
      {!isPremium && !isExporting && (
        <div className='absolute inset-x-0 bottom-0 pointer-events-none select-none z-30 flex items-center justify-center overflow-hidden'>
          <div className=' flex flex-col items-center gap-1 opacity-[0.15]'>
            <div className='h-[1px] w-48 bg-white/40' />
            <div className='flex items-center gap-1.5 text-[8px] pb-1 font-black tracking-[0.25em] text-white uppercase font-mono'>
              <span>PINGWORLD</span>
              <span>•</span>
              <span>CARD PREVIEW</span>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          LAYOUT 1: CYBER TERMINAL HUD (techcyber, matrixcode)
          ========================================================================= */}
      {activeLayout === 'cyber-terminal' && (
        <div className='absolute inset-0 font-mono p-4 flex flex-col justify-between text-left'>
          {/* Cyber HUD Corner crosshairs */}
          <span
            className='absolute top-2 left-2 text-[10px] opacity-60'
            style={{ color: template.accent }}>
            ┌ [SYS:ID]
          </span>
          <span
            className='absolute top-2 right-2 text-[10px] opacity-60'
            style={{ color: template.accent }}>
            [0x7F] ┐
          </span>
          <span
            className='absolute bottom-2 left-2 text-[10px] opacity-60'
            style={{ color: template.accent }}>
            └ PING_NET
          </span>
          <span
            className='absolute bottom-2 right-2 text-[10px] opacity-60'
            style={{ color: template.accent }}>
            STATUS:ACTIVE ┘
          </span>

          {!showBack ?
            /* Cyber Front */
            <div className='flex flex-col justify-between h-full pt-3 pb-2 z-10'>
              {/* Top status bar */}
              <div className='flex items-center justify-between border-b border-white/10 pb-1.5'>
                <div className='flex items-center gap-1.5'>
                  <Terminal
                    className='h-3 w-3'
                    style={{ color: template.accent }}
                  />
                  <span
                    className='text-[9px] font-bold tracking-widest uppercase opacity-80'
                    style={{ color: template.accent }}>
                    {data.company || 'CYBER_SEC // PINGWORLD'}
                  </span>
                </div>
                <span
                  className='w-1.5 h-1.5 rounded-full animate-ping'
                  style={{ background: template.accent }}
                />
              </div>

              {/* Main ID & Details */}
              <div className='flex items-center gap-3.5 my-auto'>
                {/* HUD Bracket Avatar */}
                <div className='relative shrink-0'>
                  {logoDataUrl ?
                    <Image
                      src={logoDataUrl}
                      alt='Logo'
                      width={48}
                      height={48}
                      unoptimized
                      className='w-12 h-12 rounded-lg object-contain bg-black/40 border'
                      style={{ borderColor: `${template.accent}66` }}
                    />
                  : <div
                      className='w-12 h-12 rounded-lg bg-black/50 border flex items-center justify-center font-black text-lg'
                      style={{
                        borderColor: `${template.accent}66`,
                        color: template.accent,
                      }}>
                      {data.name ? data.name.charAt(0).toUpperCase() : 'X'}
                    </div>
                  }
                  <span
                    className='absolute -top-1 -left-1 text-[8px]'
                    style={{ color: template.accent }}>
                    +
                  </span>
                  <span
                    className='absolute -bottom-1 -right-1 text-[8px]'
                    style={{ color: template.accent }}>
                    +
                  </span>
                </div>

                <div className='flex-1 min-w-0 space-y-0.5'>
                  <p
                    className={cn(
                      'text-sm font-black tracking-wider truncate',
                      template.textPrimary,
                    )}>
                    {data.name ?
                      `> ${data.name.toUpperCase()}`
                    : '> OPERATOR NAME'}
                  </p>
                  <p
                    className='text-[10px] font-bold truncate opacity-90'
                    style={{ color: template.accent }}>
                    {data.title ? `[ ${data.title} ]` : '[ SPECIALIST ]'}
                  </p>
                  <div className='text-[8px] space-y-0.5 pt-1 text-white/70'>
                    {data.email && (
                      <p className='truncate'>MAIL: {data.email}</p>
                    )}
                    {data.phone && (
                      <p className='truncate'>COMM: {data.phone}</p>
                    )}
                    {data.website && (
                      <p className='truncate'>HTTP: {data.website}</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          : /* Cyber Back */
            <div className='flex items-center justify-between h-full pt-4 pb-2 px-3 z-10'>
              <div className='space-y-1.5 flex-1 min-w-0 pr-4'>
                <p
                  className='text-xs font-black tracking-widest'
                  style={{ color: template.accent }}>
                  // {data.company || 'SECURE ACCESS'}
                </p>
                <div className='text-[8px] space-y-0.5 opacity-75 text-white/80'>
                  {data.address && (
                    <p className='truncate'>LOC: {data.address}</p>
                  )}
                  {data.linkedin && (
                    <p className='truncate'>NET: {data.linkedin}</p>
                  )}
                  {data.twitter && (
                    <p className='truncate'>SIG: {data.twitter}</p>
                  )}
                </div>
                <div className='pt-1'>
                  <span className='text-[7px] px-1.5 py-0.5 rounded bg-white/5 border border-white/10 uppercase tracking-widest'>
                    VERIFIED_NODE
                  </span>
                </div>
              </div>
              <div
                className='p-2 rounded-xl bg-black/60 border shrink-0 flex flex-col items-center gap-1'
                style={{ borderColor: `${template.accent}66` }}>
                <BusinessCardQrCode value={qrValue} size={80} />
                <span className='text-[7px] font-bold tracking-tighter'>
                  {qrActionLabel}
                </span>
              </div>
            </div>
          }
        </div>
      )}

      {/* =========================================================================
          LAYOUT 2: EXECUTIVE SWISS MINIMALIST (executiveminimal, slate, monochrome)
          ========================================================================= */}
      {activeLayout === 'executive-minimal' && (
        <div className='absolute inset-0 p-6 flex flex-col justify-between text-center'>
          {!showBack ?
            /* Executive Front */
            <div className='flex flex-col justify-between h-full'>
              <div className='flex items-center justify-between border-b border-white/15 pb-2'>
                <span
                  className='text-[9px] font-black uppercase tracking-[0.25em]'
                  style={{ color: template.accent }}>
                  {data.company || 'ENTERPRISE PARTNERS'}
                </span>
                {logoDataUrl && (
                  <Image
                    src={logoDataUrl}
                    alt='Logo'
                    width={80}
                    height={20}
                    unoptimized
                    className='h-5 w-20 object-contain'
                  />
                )}
              </div>

              <div className='my-auto py-2 space-y-1'>
                <p
                  className={cn(
                    'text-lg font-extrabold tracking-tight truncate font-display',
                    template.textPrimary,
                  )}>
                  {data.name || 'Alexander Wright'}
                </p>
                <p
                  className='text-[10px] font-semibold uppercase tracking-[0.2em]'
                  style={{ color: template.accent }}>
                  {data.title || 'Managing Director'}
                </p>
              </div>

              <div
                className={cn(
                  'flex items-center justify-center gap-3 pt-2 border-t border-white/15 text-[8.5px] font-medium tracking-wider',
                  template.textMuted,
                )}>
                {data.phone && <span className='truncate'>{data.phone}</span>}
                {data.phone && data.email && (
                  <span className='opacity-60'>|</span>
                )}
                {data.email && <span className='truncate'>{data.email}</span>}
                {data.email && data.website && (
                  <span className='opacity-60'>|</span>
                )}
                {data.website && (
                  <span className='truncate'>{data.website}</span>
                )}
              </div>
            </div>
          : /* Executive Back */
            <div className='flex flex-col items-center justify-center h-full space-y-2.5'>
              <div
                className='w-12 h-12 rounded-full border-2 flex items-center justify-center text-sm font-black'
                style={{
                  borderColor: template.accent,
                  color: template.accent,
                }}>
                {data.company ? data.company.charAt(0).toUpperCase() : 'W'}
              </div>
              <p
                className={cn(
                  'text-xs font-bold uppercase tracking-[0.2em]',
                  template.textPrimary,
                )}>
                {data.company || 'Enterprise Partners'}
              </p>
              {data.address && (
                <p
                  className={cn(
                    'text-[9px] max-w-[220px] truncate',
                    template.textMuted,
                  )}>
                  {data.address}
                </p>
              )}
            </div>
          }
        </div>
      )}

      {/* =========================================================================
          LAYOUT 3: IMPERIAL GOLD CREST (goldelite, luxuryrose)
          ========================================================================= */}
      {activeLayout === 'gold-crest' && (
        <div className='absolute inset-0 p-3'>
          {/* Double Gold-Foil Inset Border */}
          <div className='w-full h-full border border-amber-400/40 rounded-xl p-4 flex flex-col justify-between relative shadow-inner'>
            <div className='absolute inset-1 border border-amber-400/20 rounded-lg pointer-events-none' />

            {!showBack ?
              /* Gold Crest Front */
              <>
                <div className='flex items-center justify-between relative z-10'>
                  <div className='flex items-center gap-1.5'>
                    <Diamond className='h-3.5 w-3.5 text-amber-400' />
                    <span className='text-[8.5px] font-serif uppercase tracking-[0.2em] text-amber-300/90'>
                      {data.company || 'The Royal Crest'}
                    </span>
                  </div>
                  {logoDataUrl && (
                    <Image
                      src={logoDataUrl}
                      alt='Logo'
                      width={24}
                      height={24}
                      unoptimized
                      className='h-6 w-6 rounded-full border border-amber-400/40 object-contain'
                    />
                  )}
                </div>

                <div className='space-y-0.5 relative z-10'>
                  <h2
                    className={cn(
                      'text-lg font-serif font-bold tracking-wide truncate',
                      template.textPrimary,
                    )}>
                    {data.name || 'Lord Harrison Vance'}
                  </h2>
                  <p className='text-[9.5px] uppercase tracking-[0.25em] font-semibold text-amber-400'>
                    {data.title || 'Private Wealth Counsel'}
                  </p>
                </div>

                <div className='flex items-center gap-2 text-[8px] text-amber-200/70 border-t border-amber-400/20 pt-1.5 relative z-10'>
                  {data.email && <span className='truncate'>{data.email}</span>}
                  {data.email && data.phone && (
                    <span className='text-amber-400'>•</span>
                  )}
                  {data.phone && <span className='truncate'>{data.phone}</span>}
                  {data.phone && data.website && (
                    <span className='text-amber-400'>•</span>
                  )}
                  {data.website && (
                    <span className='truncate'>{data.website}</span>
                  )}
                </div>
              </>
            : /* Gold Crest Back */
              <div className='flex flex-col items-center justify-center h-full space-y-2 relative z-10'>
                <div className='w-10 h-10 rounded-full bg-amber-400/10 border border-amber-400 flex items-center justify-center text-amber-400 text-sm font-serif font-black shadow-lg shadow-amber-400/20'>
                  {data.name ? data.name.charAt(0).toUpperCase() : 'H'}
                </div>
                <p className='text-xs font-serif font-bold text-amber-200 uppercase tracking-widest'>
                  {data.company || 'The Royal Crest'}
                </p>
                <div className='h-[1px] w-24 bg-gradient-to-r from-transparent via-amber-400/60 to-transparent' />
                <div className='flex items-center gap-2'>
                  <BusinessCardQrCode value={qrValue} size={80} />
                  <span className='text-[8px] text-amber-300/80 font-mono'>
                    VIP ACCESS PRIVILEGE
                  </span>
                </div>
              </div>
            }
          </div>
        </div>
      )}

      {/* =========================================================================
          LAYOUT 4: TWO-TONE DYNAMIC SPLIT (modernvertical, coral, forest)
          ========================================================================= */}
      {activeLayout === 'bold-split' && (
        <div className='absolute inset-0 flex'>
          {/* Left Contrast Vertical Pillar (32%) */}
          <div className='w-[32%] h-full bg-black/40 border-r border-white/10 flex flex-col justify-between p-3.5 items-center text-center'>
            <div
              className='w-9 h-9 rounded-xl flex items-center justify-center font-black text-white text-base shadow-md'
              style={{ background: template.accent }}>
              {logoDataUrl ?
                <Image
                  src={logoDataUrl}
                  alt='Logo'
                  width={220}
                  height={220}
                  unoptimized
                  className='w-full h-full rounded-xl object-contain'
                />
              : data.name ?
                data.name.charAt(0).toUpperCase()
              : 'P'}
            </div>
            <span className='text-[8.5px] font-black uppercase tracking-[0.2em] [writing-mode:vertical-rl] rotate-180 opacity-70 truncate max-h-[85px]'>
              {data.company || 'PINGWORLD STUDIO'}
            </span>
            <span
              className='w-2 h-2 rounded-full'
              style={{ background: template.accent }}
            />
          </div>

          {/* Right Main Detail Body (68%) */}
          <div className='w-[68%] h-full p-4 flex flex-col justify-between text-left'>
            {!showBack ?
              /* Bold Split Front */
              <>
                <div className='space-y-1'>
                  <h2
                    className={cn(
                      'text-base font-black truncate',
                      template.textPrimary,
                    )}>
                    {data.name || 'Jordan Rivera'}
                  </h2>
                  <span
                    className='inline-block text-[9px] font-bold px-2 py-0.5 rounded-full border shadow-sm truncate'
                    style={{
                      background: `${template.accent}25`,
                      borderColor: `${template.accent}55`,
                      color: template.accent,
                    }}>
                    {data.title || 'Creative Director'}
                  </span>
                </div>

                <div className='space-y-1 text-[8.5px] font-medium text-white/80'>
                  {data.email && (
                    <div className='flex items-center gap-1.5 truncate'>
                      <Mail
                        className='h-2.5 w-2.5 shrink-0'
                        style={{ color: template.accent }}
                      />
                      <span className='truncate'>{data.email}</span>
                    </div>
                  )}
                  {data.phone && (
                    <div className='flex items-center gap-1.5 truncate'>
                      <Phone
                        className='h-2.5 w-2.5 shrink-0'
                        style={{ color: template.accent }}
                      />
                      <span className='truncate'>{data.phone}</span>
                    </div>
                  )}
                  {data.website && (
                    <div className='flex items-center gap-1.5 truncate'>
                      <Globe
                        className='h-2.5 w-2.5 shrink-0'
                        style={{ color: template.accent }}
                      />
                      <span className='truncate'>{data.website}</span>
                    </div>
                  )}
                </div>
              </>
            : /* Bold Split Back */
              <div className='flex flex-col justify-between h-full'>
                <div>
                  <p
                    className={cn(
                      'text-sm font-black truncate',
                      template.textPrimary,
                    )}>
                    {data.company || 'Company Headquarters'}
                  </p>
                  {data.address && (
                    <p className='text-[8.5px] text-white/70 truncate mt-1'>
                      {data.address}
                    </p>
                  )}
                </div>

                <div className='flex items-center gap-3 pt-2 border-t border-white/10'>
                  <BusinessCardQrCode value={qrValue} size={80} />
                  <div className='text-[8px] space-y-0.5 text-white/70 truncate'>
                    {data.linkedin && (
                      <p className='truncate'>in/{data.linkedin}</p>
                    )}
                    {data.twitter && (
                      <p className='truncate'>@{data.twitter}</p>
                    )}
                  </div>
                </div>
              </div>
            }
          </div>
        </div>
      )}

      {/* =========================================================================
          LAYOUT 5: GLASSMORPHIC FLOATING NFC (glassmorphism, holochrome, aurora)
          ========================================================================= */}
      {activeLayout === 'holo-glass' && (
        <div className='absolute inset-0 p-3 flex items-center justify-center'>
          {/* Floating Frosted Glass Capsule */}
          <div className='w-full h-full rounded-xl backdrop-blur-xl bg-white/[0.08] border border-white/25 shadow-2xl p-3.5 flex flex-col justify-between relative overflow-hidden text-left'>
            {/* Holographic light sheen reflection */}
            <div className='absolute -inset-full bg-gradient-to-tr from-transparent via-white/10 to-transparent rotate-45 pointer-events-none' />

            {!showBack ?
              /* Holo Front */
              <>
                <div className='flex items-center justify-between'>
                  <div className='flex items-center gap-2'>
                    {logoDataUrl ?
                      <Image
                        src={logoDataUrl}
                        alt='Logo'
                        width={32}
                        height={32}
                        unoptimized
                        className='w-8 h-8 rounded-lg object-contain bg-black/20 border border-white/20'
                      />
                    : <div
                        className='w-8 h-8 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center text-xs font-black'
                        style={{ color: template.accent }}>
                        {data.name ? data.name.charAt(0).toUpperCase() : 'N'}
                      </div>
                    }
                    <span className='text-[9px] font-bold uppercase tracking-widest text-white/90 truncate'>
                      {data.company || 'NFC DIGITAL CARD'}
                    </span>
                  </div>
                  <div className='flex items-center gap-1 text-[8px] font-mono text-white/70 bg-white/10 px-2 py-0.5 rounded-full border border-white/15'>
                    <Wifi className='h-2.5 w-2.5 rotate-90 text-pw-cyan animate-pulse' />
                    <span>NFC</span>
                  </div>
                </div>

                <div className='space-y-0.5'>
                  <h2
                    className={cn(
                      'text-base font-extrabold tracking-tight truncate',
                      template.textPrimary,
                    )}>
                    {data.name || 'Morgan Taylor'}
                  </h2>
                  <p
                    className='text-[9.5px] font-semibold truncate'
                    style={{ color: template.accent }}>
                    {data.title || 'Product Architect'}
                  </p>
                </div>

                <div className='flex flex-wrap gap-2 text-[8px] text-white/80'>
                  {data.email && (
                    <span className='bg-white/5 px-2 py-0.5 rounded-md border border-white/10 truncate max-w-[140px]'>
                      {data.email}
                    </span>
                  )}
                  {data.phone && (
                    <span className='bg-white/5 px-2 py-0.5 rounded-md border border-white/10 truncate'>
                      {data.phone}
                    </span>
                  )}
                </div>
              </>
            : /* Holo Back */
              <div className='flex flex-col items-center justify-center h-full space-y-2 text-center'>
                <div className='p-2 rounded-xl bg-white/10 border border-white/20 shadow-inner'>
                  <BusinessCardQrCode value={qrValue} size={80} />
                </div>
                <p className='text-[9px] font-bold text-white uppercase tracking-widest'>
                  TAP OR SCAN TO CONNECT
                </p>
                <span className='text-[7.5px] text-white/60 font-mono'>
                  INSTANT DIGITAL VCARD
                </span>
              </div>
            }
          </div>
        </div>
      )}

      {/* =========================================================================
          LAYOUT 6: CLASSIC SPLIT (midnight, etc.)
          ========================================================================= */}
      {activeLayout === 'classic-split' && (
        <div className='absolute inset-0 flex items-center p-6 gap-4 text-left'>
          {/* Accent Line */}
          <div
            className='absolute left-0 top-0 bottom-0 w-1 rounded-full'
            style={{ background: template.accent }}
          />

          {!showBack ?
            /* Classic Front */
            <>
              <div className='shrink-0'>
                {logoDataUrl ?
                  <Image
                    src={logoDataUrl}
                    alt='Logo'
                    width={56}
                    height={56}
                    unoptimized
                    className='w-14 h-14 rounded-xl object-contain bg-white/10'
                  />
                : <div
                    className='w-14 h-14 rounded-xl flex items-center justify-center text-xl font-black'
                    style={{
                      background: `${template.accent}22`,
                      color: template.accent,
                      border: `1.5px solid ${template.accent}55`,
                    }}>
                    {data.name ? data.name.charAt(0).toUpperCase() : '?'}
                  </div>
                }
              </div>

              <div className='flex-1 min-w-0 space-y-0.5'>
                <p
                  className={cn(
                    'text-base font-black leading-tight truncate',
                    template.textPrimary,
                  )}>
                  {data.name || 'Your Name'}
                </p>
                <p
                  className='text-[11px] font-semibold leading-tight truncate'
                  style={{ color: template.accent }}>
                  {data.title || 'Job Title'}
                </p>
                <p
                  className={cn(
                    'text-[10px] font-medium truncate',
                    template.textMuted,
                  )}>
                  {data.company}
                </p>

                <div
                  className={cn(
                    'pt-2 space-y-0.5',
                    template.textMuted,
                    'text-[9px] font-medium',
                  )}>
                  {data.email && (
                    <div className='flex items-center gap-1 truncate'>
                      <Mail className='h-2.5 w-2.5 shrink-0' />
                      {data.email}
                    </div>
                  )}
                  {data.phone && (
                    <div className='flex items-center gap-1 truncate'>
                      <Phone className='h-2.5 w-2.5 shrink-0' />
                      {data.phone}
                    </div>
                  )}
                  {data.website && (
                    <div className='flex items-center gap-1 truncate'>
                      <Globe className='h-2.5 w-2.5 shrink-0' />
                      {data.website}
                    </div>
                  )}
                </div>
              </div>
            </>
          : /* Classic Back */
            <div className='w-full flex flex-col items-center justify-center gap-3 text-center'>
              <p
                className={cn(
                  'text-base font-black tracking-wide',
                  template.textPrimary,
                )}>
                {data.company || 'Company Name'}
              </p>
              <div
                className={cn(
                  'flex flex-wrap gap-2 text-[8.5px] font-semibold justify-center',
                  template.textMuted,
                )}>
                {data.address && (
                  <span className='flex items-center gap-1'>
                    <MapPin className='h-2.5 w-2.5' />
                    {data.address}
                  </span>
                )}
                {data.linkedin && (
                  <span className='flex items-center gap-1'>
                    <LinkedInIcon className='h-2.5 w-2.5' />
                    {data.linkedin}
                  </span>
                )}
                {data.twitter && (
                  <span className='flex items-center gap-1'>
                    <XBrandIcon className='h-2.5 w-2.5' />
                    {data.twitter}
                  </span>
                )}
              </div>
              <div
                className='w-10 h-10 rounded-lg flex items-center justify-center'
                style={{
                  background: `${template.accent}22`,
                  border: `1.5px solid ${template.accent}55`,
                }}>
                <BusinessCardQrCode value={qrValue} size={80} />
              </div>
            </div>
          }
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────── Main ───────────────────────────────── */

const EMPTY: CardData = {
  name: '',
  title: '',
  company: '',
  phone: '',
  email: '',
  website: '',
  linkedin: '',
  twitter: '',
  address: '',
  logoUrl: null,
};

export default function BusinessCardMaker() {
  const { premiumTier, isFeatureUnlocked, username, isLoggedIn } =
    useAppContext();
  // The media route and subscription key were renamed to the shared `images` ID.
  const isPremium = isFeatureUnlocked('images');
  const isPro = premiumTier === 'pro';

  const [data, setData] = useState<CardData>(EMPTY);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const logoObjectUrlRef = useRef<string | null>(null);
  const pendingLogoUrlsRef = useRef(new Set<string>());
  const logoUploadSequenceRef = useRef(0);

  useEffect(() => () => {
    logoUploadSequenceRef.current += 1;
    if (logoObjectUrlRef.current) URL.revokeObjectURL(logoObjectUrlRef.current);
    for (const url of pendingLogoUrlsRef.current) URL.revokeObjectURL(url);
    pendingLogoUrlsRef.current.clear();
  }, []);
  const [templateId, setTemplateId] = useState<TemplateId>('midnight');
  const [activeLayout, setActiveLayout] =
    useState<CardLayoutType>('classic-split');
  const [showBack, setShowBack] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [activeTab, setActiveTab] = useState('layout');
  const [orientation, setOrientation] = useState('slide');
  const [activeFace, setActiveFace] = useState<'front' | 'back'>('front');
  const [infoTab, setInfoTab] = useState('personal');

  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);

  const template = TEMPLATES.find((t) => t.id === templateId) ?? TEMPLATES[0];
  const qrValue = createBusinessCardQrPayload(data);
  const qrIsWebsite = /^https?:\/\//i.test(qrValue);
  const qrIsEmail = qrValue.startsWith("mailto:");
  const qrDestinationLabel = qrIsWebsite
    ? qrValue
    : qrIsEmail
      ? qrValue.slice("mailto:".length).split("?")[0]
      : "Contact card (vCard)";

  const set = (k: keyof CardData) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setData((prev) => ({ ...prev, [k]: e.target.value }));

  const clearLogo = () => {
    logoUploadSequenceRef.current += 1;
    if (logoObjectUrlRef.current) URL.revokeObjectURL(logoObjectUrlRef.current);
    logoObjectUrlRef.current = null;
    setLogoDataUrl(null);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose an image file for the business logo.');
      return;
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      toast.error(`Choose a logo image under ${Math.round(MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024))} MB.`);
      return;
    }
    const sequence = ++logoUploadSequenceRef.current;
    const objectUrl = URL.createObjectURL(file);
    pendingLogoUrlsRef.current.add(objectUrl);
    const probe = new window.Image();
    probe.onload = () => {
      pendingLogoUrlsRef.current.delete(objectUrl);
      if (sequence !== logoUploadSequenceRef.current) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      if (!probe.naturalWidth || !probe.naturalHeight || probe.naturalWidth * probe.naturalHeight > 40_000_000) {
        URL.revokeObjectURL(objectUrl);
        toast.error('This logo exceeds the 40-megapixel image limit.');
        return;
      }
      const previousUrl = logoObjectUrlRef.current;
      logoObjectUrlRef.current = objectUrl;
      setLogoDataUrl(objectUrl);
      if (previousUrl && previousUrl !== objectUrl) URL.revokeObjectURL(previousUrl);
    };
    probe.onerror = () => {
      pendingLogoUrlsRef.current.delete(objectUrl);
      URL.revokeObjectURL(objectUrl);
      if (sequence === logoUploadSequenceRef.current) {
        toast.error('This logo image could not be decoded.');
      }
    };
    probe.src = objectUrl;
  };

  const exportCard = async (side: 'front' | 'back') => {
    const ref = side === 'front' ? frontRef : backRef;
    const source = ref.current;
    if (!source) return;
    setExporting(true);
    try {
      const blob = await captureElementToBlob(source, {
        backgroundColor: null,
        scale: 6,
        maxPixels: 8_000_000,
        type: 'image/png',
        omitSelectors: ['.pointer-events-none.select-none.z-30'],
      });
      const attributedBlob = await tagImageBlob(blob);
      if (attributedBlob.type !== 'image/png') {
        throw new Error('The export metadata step changed the PNG format.');
      }
      downloadBlob(attributedBlob, `business-card-${side}-${Date.now()}.png`);
      toast.success(`${side === 'front' ? 'Front' : 'Back'} card exported!`);
    } catch (e) {
      toast.error(`Export failed. Please try again.  ${e}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className='grid grid-cols-1 xl:grid-cols-12 gap-8 items-start'>
      {/* ───── Live Preview ───── */}
      <div className='xl:col-span-7 flex flex-col items-center gap-4 p-2 sm:p-4'>
        <div
          onClick={() => {
            if (orientation === 'flip') {
              const face = activeFace === 'front' ? 'back' : 'front';
              setActiveFace(face);
            }
          }}
          className={cn(
            'relative',
            orientation === 'slide' ?
              'flex items-center gap-4 w-full scrollable-row'
            : 'flex flex-col gap-4 items-center',
          )}>
          {/* Front preview */}
          {(orientation !== 'flip' ||
            (orientation === 'flip' && activeFace === 'front')) && (
            <motion.div
              initial={{ opacity: 0, z: 20 }}
              animate={{ opacity: 1, z: 0 }}
              exit={{ opacity: 0, z: 20 }}
              ref={frontRef}
              id='front-face'
              title='Front side preview'>
              <BusinessCardPreview
                data={data}
                template={template}
                layoutType={activeLayout}
                showBack={false}
                logoDataUrl={logoDataUrl}
                qrValue={qrValue}
                isPremium={isPremium}
                isExporting={exporting}
              />
            </motion.div>
          )}

          {/* Back preview */}
          {(orientation !== 'flip' ||
            (orientation === 'flip' && activeFace === 'back')) && (
            <motion.div
              initial={{ opacity: 0, z: 20 }}
              animate={{ opacity: 1, z: 0 }}
              exit={{ opacity: 0, z: 20 }}
              id='back-face'
              ref={backRef}
              className={cn(
                orientation === 'stack' &&
                  'opacity-80 hover:opacity-100 transition-opacity cursor-pointer',
              )}
              title='Back side preview'>
              <BusinessCardPreview
                data={data}
                template={template}
                layoutType={activeLayout}
                showBack={true}
                logoDataUrl={logoDataUrl}
                qrValue={qrValue}
                isPremium={isPremium}
                isExporting={exporting}
              />
            </motion.div>
          )}

          {orientation === 'slide' && (
            <button
              className='!w-10 !h-10 bg-pw-surface/40 bkblur backdrop-blur-md p-2 border-none rounded-full sticky right-1 flex items-center shadow-md'
              onClick={() => {
                orientation === 'slide' &&
                  document?.getElementById('back-face')?.scrollIntoView({
                    inline: 'center',
                    behavior: 'smooth',
                    block: 'nearest',
                  });
              }}>
              <ChevronRight />
            </button>
          )}
        </div>
        <div className='flex w-full max-w-[350px] items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2 text-[10px]'>
          <span className='shrink-0 text-pw-muted'>QR destination</span>
          {qrIsWebsite ? (
            <a href={qrValue} target='_blank' rel='noopener noreferrer' className='min-w-0 truncate font-semibold text-pw-primary underline-offset-2 hover:underline'>
              {qrDestinationLabel}
            </a>
          ) : qrIsEmail ? (
            <a href={qrValue} className='min-w-0 truncate font-semibold text-pw-primary underline-offset-2 hover:underline'>
              {qrDestinationLabel}
            </a>
          ) : (
            <span className='min-w-0 truncate font-semibold text-pw-text'>{qrDestinationLabel}</span>
          )}
        </div>
        {orientation === 'flip' && (
          <p className='text-[10px] text-pw-muted mt-0'>
            Tap on the card to flip to the opposite side.
          </p>
        )}

        {/* Export buttons */}
        <div className='flex gap-3 flex-wrap justify-center my-2'>
          {(orientation !== 'flip' ||
            (orientation === 'flip' && activeFace === 'front')) && (
            <Button
              onClick={() => exportCard('front')}
              disabled={exporting}
              className={cn('btn-ghost h-10 !px-4 rounded-2xl font-bold gap-2 text-xs shadow-lg shadow-pw-primary/20', isPro && 'btn-premium')}>
              <Download className='h-4 w-4' />
              Export Front
            </Button>
          )}

          {(orientation !== 'flip' ||
            (orientation === 'flip' && activeFace === 'back')) && (
            <Button
              onClick={() => exportCard('back')}
              disabled={exporting}
              variant='outline'
              className='h-10 px-4 rounded-xl bg-white/5 border-white/10 hover:bg-white/10 font-bold gap-2 text-xs'>
              <Download className='h-4 w-4' />
              Export Back
            </Button>
          )}
        </div>
      </div>

      {/* ───── Controls ───── */}
      <div className='xl:col-span-5 space-y-5'>
        <Card className='p-0.5 ring-0 sm:ring-1 bg-transparent rounded-none sm:p-3 sm:bg-white/[0.02] sm:border sm:border-white/10 sm:rounded-3xl sm:backdrop-blur-xl sm:shadow-xl'>
          <div
            className='flex gap-1 bg-black/8 border border-white/5 rounded-3xl overflow-x-auto scrollable-row items-center bkblur p-0.5 shadow-md text-shadow-md w-full max-w-sm place-self-center'
            style={{ paddingBottom: 0.5, gap: 0 }}>
            {[
              { title: 'Layout', icon: Layout, id: 'layout' },
              { title: 'Color', icon: Palette, id: 'color' },
              { title: 'Info', icon: User, id: 'info' },
            ].map((btn, i) => (
              <Button
                key={i + btn.id}
                variant='ghost'
                onClick={() => {
                  setActiveTab(btn.id as any);
                }}
                className={cn(
                  'flex-1 h-9 gap-1.5 rounded-2xl text-xs shrink-0 hover:bg-pw-primary/60 hover:px-5',
                  activeTab === btn.id &&
                    'bg-pw-primary text-white shadow-lg hover:bg-pw-primary',
                )}>
                <btn.icon className='h-3.5 w-3.5' /> {btn.title}
              </Button>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}>
            <Card
              className={cn(
                'p-2 flex flex-col gap-1 sm:p-0 rounded-[20px] sm:rounded-none pb-4 border-0 border-none sm:ring-0 bg-black/5 sm:bg-transparent backdrop-blur-md sm:backdrop-blur-none max-h-[30vh] overflow-y-auto flex-1 no-scrollbar shadow-lg sm:shadow-none',
              )}>
              {/* Physical Layout Architecture Selector */}
              {activeTab === 'layout' && (
                <div className='space-y-2 px-2 pt-2'>
                  <div className='flex items-center justify-between'>
                    <label className='text-[12px] font-bold text-white/80 uppercase tracking-widest block flex items-center gap-1.5'>
                      Layout
                    </label>
                  </div>

                  <div className='flex items-center gap-2 scrollable-row'>
                    {LAYOUT_DEFINITIONS.map((l) => {
                      const isLocked = l.isPremium && !isPremium;
                      const IconComp = l.icon;
                      const isSelected = activeLayout === l.id;

                      return (
                        <button
                          key={l.id}
                          type='button'
                          onClick={() => {
                            if (isLocked) {
                              toast.info(
                                `Upgrade to Pro to unlock the "${l.label}" physical div layout!`,
                              );
                              return;
                            }
                            setActiveLayout(l.id);
                          }}
                          className={cn(
                            'h-16 rounded-xl text-xs font-bold border transition-all relative flex flex-col items-center justify-center p-2 gap-1 text-center',
                            isSelected ?
                              'bg-pw-primary/15 border-pw-primary text-white shadow-lg ring-1 ring-pw-primary/50'
                            : 'bg-white/5 border-white/10 text-pw-muted hover:text-white',
                            isLocked &&
                              'opacity-50 grayscale hover:opacity-60 cursor-not-allowed',
                          )}>
                          <IconComp
                            className={cn(
                              'h-4 w-4',
                              isSelected ? 'text-pw-primary' : 'text-pw-muted',
                            )}
                          />
                          <span className='text-[10px] font-semibold truncate w-full'>
                            {l.label}
                          </span>
                          {l.isPremium && (
                            <span className='absolute top-1 right-1.5 text-[8px] text-pw-warning flex items-center gap-0.5'>
                              {isLocked ?
                                <Lock className='h-2 w-2' />
                              : <Crown className='h-2 w-2' />}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className='w-full mt-6'>
                    <label className='text-[10px] font-bold text-white/80 uppercase tracking-widest block flex items-center gap-1.5'>
                      Card Orientatioin
                    </label>
                    <select
                      aria-label='Set Card Orientation'
                      value={orientation}
                      onChange={(e) =>
                        setOrientation(
                          e.target.value as 'stack' | 'slide' | 'flip',
                        )
                      }
                      className='h-10 w-full rounded-lg border border-white/10 bg-pw-surface px-3 text-xs font-semibold text-white focus:border-pw-primary focus:outline-none bkblur cursor-pointer'>
                      <option value='stack'>Stack</option>
                      <option value='slide'>Slide</option>
                      <option value='flip'>Flip</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Templates Color Palette */}
              {activeTab === 'color' && (
                <div className='space-y-2 px-2 pt-2'>
                  <label className='text-[10px] font-bold text-pw-muted uppercase tracking-widest block'>
                    Theme Color
                  </label>
                  <div className='flex flex-col items-start flex-1 gap-2'>
                    <h4>Basic</h4>
                    <div className='flex flex-wrap gap-2 items-center mb-5'>
                      {TEMPLATES.filter((temp) => !temp.isPremium).map((t) => {
                        const isLocked = t.isPremium && !isPremium;
                        return (
                          <>
                            <button
                              key={t.id}
                              type='button'
                              disabled={isLocked}
                              onClick={() => {
                                if (isLocked) {
                                  toast.info(
                                    `Unlock "${t.name}" premium business card style with a Pro upgrade!`,
                                  );
                                  return;
                                }
                                setTemplateId(t.id);
                                setActiveLayout(t.layoutType);
                              }}
                              className={cn(
                                'h-10 rounded-2xl text-xs font-bold border-2 transition-all relative flex flex-col items-center justify-center p-1 px-6 border-none',
                                t.bg,
                                templateId === t.id ?
                                  'border-white scale-105 shadow-md ring-2 ring-pw-primary/40'
                                : 'border-transparent opacity-75 hover:opacity-100',
                                t.textPrimary,
                                isLocked &&
                                  'opacity-50 grayscale hover:opacity-60 cursor-not-allowed text-white/80',
                              )}>
                              <span className='truncate w-full text-center'>
                                {t.name}
                              </span>
                              {t.isPremium && (
                                <span
                                  className={cn(
                                    'text-[9px] font-mono flex items-center gap-0.5 mt-0.5',
                                    isLocked ?
                                      'text-pw-warning font-bold'
                                    : 'text-amber-300',
                                  )}>
                                  {isLocked ?
                                    <Lock className='h-2.5 w-2.5' />
                                  : <Crown className='h-2.5 w-2.5' />}
                                  {isLocked ? 'LOCKED' : 'PRO'}
                                </span>
                              )}
                            </button>
                          </>
                        );
                      })}
                    </div>

                    {username?.trim() && isLoggedIn && (
                      <>
                        <h4>Premium</h4>
                        <div className='flex flex-wrap gap-2 items-center mb-5'>
                          {TEMPLATES.filter((temp) => temp.isPremium).map(
                            (t) => {
                              const isLocked = t.isPremium && !isPremium;
                              return (
                                <>
                                  <button
                                    key={t.id}
                                    type='button'
                                    disabled={isLocked}
                                    onClick={() => {
                                      if (isLocked) {
                                        toast.info(
                                          `Unlock "${t.name}" premium business card style with a Pro upgrade!`,
                                        );
                                        return;
                                      }
                                      setTemplateId(t.id);
                                      setActiveLayout(t.layoutType);
                                    }}
                                    className={cn(
                                      'h-10 rounded-2xl text-xs font-bold border-2 transition-all relative flex flex-col items-center justify-center p-1 px-6 border-none',
                                      t.bg,
                                      templateId === t.id ?
                                        'border-white scale-105 shadow-md ring-2 ring-pw-primary/40'
                                      : 'border-transparent opacity-75 hover:opacity-100',
                                      t.textPrimary,
                                      isLocked &&
                                        'opacity-50 grayscale hover:opacity-60 cursor-not-allowed text-white/80',
                                    )}>
                                    <span className='truncate w-full text-center'>
                                      {t.name}
                                    </span>
                                    {t.isPremium && (
                                      <span
                                        className={cn(
                                          'text-[9px] font-mono flex items-center gap-0.5 mt-0.5',
                                          isLocked ?
                                            'text-pw-warning font-bold'
                                          : 'text-amber-300',
                                        )}>
                                        {isLocked ?
                                          <Lock className='h-2.5 w-2.5' />
                                        : <Crown className='h-2.5 w-2.5' />}
                                        {isLocked ? 'LOCKED' : 'PRO'}
                                      </span>
                                    )}
                                  </button>
                                </>
                              );
                            },
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Identity & Details */}
              {activeTab === 'info' && (
                <div className='space-y-2 px-2 pt-1.5'>
                  <div className='flex flex-wrap items-center gap-2 justify-between'>
                    <label>Info</label>
                    <div
                      className='w-fit p-1 rounded-full bg-white/5 items-center flex gap-1 transition-all scrollable-row shadow-md'
                      style={{ gap: 5 }}>
                      {['personal', 'contact', 'socials', 'logo'].map((t) => (
                        <button
                          key={t}
                          onClick={() => setInfoTab(t)}
                          className={cn(
                            'capitalize w-fit px-3 hover:bg-white/6 rounded-3xl text-white hover:px-4 text-xs h-6',
                            t === infoTab && 'bg-pw-secondary shadow-md',
                          )}>
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  {infoTab === 'personal' && (
                    <>
                      <label className='text-[10px] font-bold text-pw-muted uppercase tracking-widest flex items-center gap-1'>
                        <Type className='h-3 w-3' /> Personal
                      </label>

                      <div className='space-y-2.5'>
                        {[
                          {
                            key: 'name',
                            placeholder: 'Full Name',
                            icon: <Type className='h-3.5 w-3.5' />,
                          },
                          {
                            key: 'title',
                            placeholder: 'Job Title',
                            icon: <Layers className='h-3.5 w-3.5' />,
                          },
                          {
                            key: 'company',
                            placeholder: 'Company',
                            icon: <Building2 className='h-3.5 w-3.5' />,
                          },
                        ].map(({ key, placeholder, icon }) => (
                          <div
                            key={key}
                            className='relative'>
                            <span className='absolute left-3 top-1/2 -translate-y-1/2 text-pw-muted'>
                              {icon}
                            </span>
                            <Input
                              value={(data as any)[key]}
                              onChange={set(key as keyof CardData)}
                              placeholder={placeholder}
                              className='pl-9 bg-white/4 border-white/8 text-sm h-9 rounded-lg placeholder:text-pw-muted/50 bkblur'
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {infoTab === 'contact' && (
                    <>
                      <label className='text-[10px] font-bold text-pw-muted uppercase tracking-widest flex items-center gap-1'>
                        <Phone className='h-3 w-3' /> Contact
                      </label>
                      <div className='space-y-2.5'>
                        {[
                          {
                            key: 'email',
                            placeholder: 'Email',
                            icon: <Mail className='h-3.5 w-3.5' />,
                          },
                          {
                            key: 'phone',
                            placeholder: 'Phone',
                            icon: <Phone className='h-3.5 w-3.5' />,
                          },
                          {
                            key: 'website',
                            placeholder: 'Website',
                            icon: <Globe className='h-3.5 w-3.5' />,
                          },
                        ].map(({ key, placeholder, icon }) => (
                          <div
                            key={key}
                            className='relative'>
                            <span className='absolute left-3 top-1/2 -translate-y-1/2 text-pw-muted'>
                              {icon}
                            </span>
                            <Input
                              value={(data as any)[key]}
                              onChange={set(key as keyof CardData)}
                              placeholder={placeholder}
                              className='pl-9 bg-white/4 border-white/8 text-sm h-9 rounded-lg placeholder:text-pw-muted/50 bkblur'
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {infoTab === 'socials' && (
                    <>
                      <label className='text-[10px] font-bold text-pw-muted uppercase tracking-widest flex items-center gap-1'>
                        Socials
                      </label>
                      <div className='space-y-2.5'>
                        {[
                          {
                            key: 'linkedin',
                            placeholder: 'LinkedIn handle',
                            icon: <LinkedInIcon className='h-3.5 w-3.5' />,
                          },
                          {
                            key: 'twitter',
                            placeholder: 'X / Twitter',
                            icon: <XBrandIcon className='h-3.5 w-3.5' />,
                          },
                        ].map(({ key, placeholder, icon }) => (
                          <div
                            key={key}
                            className='relative'>
                            <span className='absolute left-3 top-1/2 -translate-y-1/2 text-pw-muted'>
                              {icon}
                            </span>
                            <Input
                              value={(data as any)[key]}
                              onChange={set(key as keyof CardData)}
                              placeholder={placeholder}
                              className='pl-9 bg-white/4 border-white/8 text-sm h-9 rounded-lg placeholder:text-pw-muted/50 bkblur'
                            />
                          </div>
                        ))}

                        <label className='mt-5 text-xs text-pw-muted tracking-wider'>Address</label>
                        <div
                          key={'user-address-input'}
                          className='relative'>
                          <span className='absolute left-3 top-1/2 -translate-y-1/2 text-pw-muted'>
                          <MapPin className='h-3.5 w-3.5' />
                          </span>
                          <Input
                            value={(data as any)['address']}
                            onChange={set('address' as keyof CardData)}
                            placeholder={'Address'}
                            className='pl-9 bg-white/4 border-white/8 text-sm h-9 rounded-lg placeholder:text-pw-muted/50 bkblur'
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {/* Logo upload */}
                  {infoTab === 'logo' && (
                    <>
                      <div className='pt-2'>
                        <label className='text-[10px] font-bold text-pw-muted uppercase tracking-widest block mb-2'>
                          Company / Business Logo 
                        </label>
                        <div className='flex items-center gap-3'>
                          {logoDataUrl ?
                            <div
                              className='relative w-20 h-20 rounded-xl bg-white/10 border border-white/10 p-1 flex items-center justify-center shrink-0'
                              onClick={() =>
                                document
                                  ?.getElementById('company-logo-upload')
                                  ?.click()
                              }>
                              <Image
                                src={logoDataUrl}
                                alt='Logo'
                                width={220}
                                height={100}
                                unoptimized
                                className='max-w-full max-h-full object-contain'
                              />
                              <button
                                type='button'
                                onClick={clearLogo}
                                className='absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-pw-danger text-white flex items-center justify-center text-[9px]'>
                                ×
                              </button>
                            </div>
                          : <label className='flex-1 cursor-pointer'>
                              <input
                                id='company-logo-upload'
                                type='file'
                                accept='image/*'
                                onChange={handleLogoUpload}
                                className='hidden'
                              />
                              <div className='w-full h-full min-h-20 rounded-xl bg-pw-secondary/4 border border-pw-secondary/10 hover:bg-pw-secondary/10 flex items-center justify-center gap-2 text-xs font-semibold text-white/80 hover:text-white transition-all'>
                                <Upload className='h-3.5 w-3.5' />
                                {logoDataUrl ? 'Replace Logo' : 'Upload Logo'}
                              </div>
                            </label>
                          }
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </Card>
          </motion.div>
        </Card>
      </div>
    </div>
  );
}
