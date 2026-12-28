'use client';

import { useState } from 'react';
import { NavigoLink as Link } from '@/lib/navigo';
import { motion } from 'motion/react';
import {
  Code,
  Terminal,
  Cpu,
  Copy,
  Check,
  Search,
  Sparkles,
  ExternalLink,
  ChevronRight,
  Zap,
  Lock,
  FileText,
  Music,
  Globe,
  Image as ImageIcon,
  Mail,
  Bell,
  Palette,
  Key,
  RefreshCw,
  MapPin,
  ShieldCheck,
  Clock,
  Database,
  Type,
  Wand2,
  ArrowRight,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';

const DEV_TOOLS = [
  {
    id: 'autocorrect',
    name: 'AutoCorrect Engine',
    category: 'Text & NLP',
    icon: Type,
    description:
      'Text parsing, spell-checking, levendistance suggestion & layout input auto-fixer.',
    method: 'correct',
    color: '#ffe000',
  },
  {
    id: 'tone-correction',
    name: 'Tone Correction',
    category: 'Text & NLP',
    icon: Wand2,
    description:
      'Multi-tone analyzer & rewriter (formal, casual, professional, persuasive, empathetic).',
    method: 'adjustTone',
    color: '#ff00ef',
  },
  {
    id: 'text-array-matrix',
    name: 'Text & Array Matrix',
    category: 'Data & Math',
    icon: Cpu,
    description:
      'Sort, randomize, sentence case, math ops (min, max, sum, avg), and type conversion matrix.',
    method: 'matrixOp',
    color: '#0ef4ce',
  },
  {
    id: 'color-suggestion',
    name: 'Color Suggestion Engine',
    category: 'Design & Graphics',
    icon: Palette,
    description:
      'Detect format, suggest similar colors, match % comparison, shades, alpha & hue shift.',
    method: 'detect',
    color: '#ffad61ff',
  },
  {
    id: 'encryption',
    name: 'Encryption Engine',
    category: 'Security & Auth',
    icon: Lock,
    description:
      'AES-GCM / XOR salted encryption, decryption, salted hashing, and verification.',
    method: 'encrypt',
    color: '#8e61ffff',
  },
  {
    id: 'pdf-doc',
    name: 'PDF & Word Engine',
    category: 'Documents',
    icon: FileText,
    description:
      'Pure PDF 1.4 syntax generator & Word (.doc XML) builder/parser from scratch.',
    method: 'createPDF',
    color: '#ff61a8ff',
  },
  {
    id: 'audio-editing',
    name: 'Audio Editing API',
    category: 'Media & Sound',
    icon: Music,
    description:
      'Web Audio synthesizer, waveform tone generator, trim, volume gain, fade, and WAV export.',
    method: 'generateTone',
    color: '#a770ffff',
  },
  {
    id: 'country-data',
    name: 'Country Data Engine',
    category: 'Geo & Location',
    icon: Globe,
    description:
      'ISO codes, dial codes, flags, emoji rendering with fallback URL images, currencies.',
    method: 'getCountry',
    color: '#1afb0eff',
  },
  {
    id: 'image-editing',
    name: 'Image Editing API',
    category: 'Media & Sound',
    icon: ImageIcon,
    description:
      'Canvas pixel array ops: background removal, hue shift, color swap, saturation.',
    method: 'removeBackground',
    color: '#ff6161ff',
  },
  {
    id: 'email-engine',
    name: 'Email Template Engine',
    category: 'Utilities',
    icon: Mail,
    description:
      'Prebaked HTML email templates (OTP, professional, marketing, social) for Gmail/Outlook.',
    method: 'generateTemplate',
    color: '#ff2d55',
  },
  {
    id: 'alerting-toast',
    name: 'Alert & Toast Engine',
    category: 'Utilities',
    icon: Bell,
    description:
      'Audio-visual alert system with audio chime, haptic vibration API, screen flash, and accessibility.',
    method: 'trigger',
    color: '#ff9500',
  },
  {
    id: 'styling-engine',
    name: 'Styling Engine',
    category: 'Design & Graphics',
    icon: Zap,
    description:
      'Auto CSS decorator engine for liquid glass, glassmorphism, buttons, paddings, and script injection.',
    method: 'generateCSS',
    color: '#34c759',
  },
  {
    id: 'secure-state',
    name: 'Secure State Manager',
    category: 'Security & Auth',
    icon: Key,
    description:
      'Key-segregated encrypted state store, category isolation, one-time read/write for React/RN.',
    method: 'setSecretState',
    color: '#af52de',
  },
  {
    id: 'recaller',
    name: 'Recaller Fetch Engine',
    category: 'Networking',
    icon: RefreshCw,
    description:
      'High performance data fetcher with TTL cache, exponential retry, and request de-duplication.',
    method: 'fetchData',
    color: '#5ac8fa',
  },
  {
    id: 'location-engine',
    name: 'Location API Engine',
    category: 'Geo & Location',
    icon: MapPin,
    description:
      'Browser geolocation wrapper, lat/lng country mapping, Haversine distance, and accuracy check.',
    method: 'getCurrentLocation',
    color: '#ff3b30',
  },
  {
    id: 'password-utility',
    name: 'Password Utility',
    category: 'Security & Auth',
    icon: ShieldCheck,
    description:
      'Strength score (0-100), entropy bit evaluation, policy check, salted hash, and generator.',
    method: 'evaluate',
    color: '#32ade6',
  },
  {
    id: 'session-engine',
    name: 'Session Token Engine',
    category: 'Security & Auth',
    icon: Clock,
    description:
      'JWT-like HMAC session token creation, expiration verification, rotation, and comparison.',
    method: 'createSessionToken',
    color: '#007aff',
  },
  {
    id: 'db-validation',
    name: 'DB Validation Handler',
    category: 'Data & Math',
    icon: Database,
    description:
      'Type-safe schema validator, optional missing key null fallbacks, and required field enforcer.',
    method: 'validateAndSanitize',
    color: '#a2845e',
  },
];

const CATEGORIES = [
  'All',
  'Text & NLP',
  'Security & Auth',
  'Design & Graphics',
  'Data & Math',
  'Geo & Location',
  'Documents',
  'Media & Sound',
  'Networking',
  'Utilities',
];

export default function DeveloperHubPage() {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredTools = DEV_TOOLS.filter((t) => {
    const matchesSearch =
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.description.toLowerCase().includes(search.toLowerCase());
    const matchesCat =
      activeCategory === 'All' || t.category === activeCategory;
    return matchesSearch && matchesCat;
  });

  const copyFetchSnippet = (apiId: string, method: string) => {
    const code = `fetch('/dev/call/${apiId}', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: JSON.stringify({ method: '${method}', data: 'sample input' })\n}).then(res => res.json()).then(console.log);`;
    navigator.clipboard.writeText(code);
    setCopiedId(apiId);
    toast.success(`Copied fetch snippet for ${apiId}!`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className='container mx-auto py-12 max-w-7xl px-4 min-h-screen'>
      {/* Header */}
      <div className='w-full flex flex-col md:flex-row items-center justify-between gap-6 mb-12'>
        <div>
          <Link
            className='badge mb-4'
            href='/tools?category=utility'>
            <Terminal className='h-3.5 w-3.5' />
            Utility
          </Link>

          <h1 className='text-3xl md:text-5xl font-extrabold font-display leading-tight mb-4'>
            Developer <span className='gradient-text'>APIs & Tools</span>
          </h1>
          <p className='text-pw-muted max-w-2xl text-sm leading-relaxed'>
            Class-based productivity engines built from scratch. Call directly
            via TypeScript classes or API endpoints.
          </p>
        </div>

        {/* Search */}
        <div className='w-full md:w-[360px] relative flex-1'>
          <Search className='absolute left-3 top-5 z-10 -translate-y-1/2 h-5 w-5 text-pw-muted transition-colors' />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder='Search APIs...'
            className='card-glow pl-10 m-0 h-10 bg-pw-surface/50 border-white/10'
          />
        </div>
      </div>

      <div className='flex flex-col sm:flex-row items-center justify-between gap-4 mb-6 px-1 w-full'>
        <div className='flex items-center gap-2.5 w-full sm:w-auto justify-between'>
          <span className='text-xs font-bold text-pw-muted uppercase font-mono tracking-wider shrink-0'>
            Category:
          </span>
          <select
            value={activeCategory}
            onChange={(e) => {
              setActiveCategory(e.target.value);
              setSearch('');
            }}
            className='h-9 rounded-xl bg-pw-surface/50 border border-white/10 px-4 font-mono text-xs text-pw-text focus:outline-none focus:border-pw-primary cursor-pointer w-1/2 sm:w-56'>
            {CATEGORIES.map((cat) => (
              <option
                key={cat}
                value={cat}
                className='bg-pw-surface text-pw-text'>
                {cat.toUpperCase()}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Grid of APIs */}
      <div className='grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-6 '>
        {filteredTools.map((tool, i) => (
          <ApiCard
            copiedId={copiedId}
            copyFetchSnippet={copyFetchSnippet}
            tool={tool}
            key={tool.id + i}
          />
        ))}
      </div>

      {filteredTools.length === 0 && (
        <div className='flex flex-col items-center justify-center py-20 text-center'>
          <p className='text-pw-muted text-sm'>
            No matching Developer APIs found.
          </p>
          <Button
            variant='link'
            onClick={() => {
              setActiveCategory('All');
              setSearch('');
            }}
            className='mt-2 text-pw-primary text-xs'>
            Clear Category Filters
          </Button>
        </div>
      )}
    </div>
  );
}

const ApiCard = ({
  tool,
  copiedId,
  copyFetchSnippet,
}: {
  tool: any;
  copiedId: string | null;
  copyFetchSnippet: (apiId: string, method: string) => void;
}) => {
  return (
    <motion.div
      key={tool.id}
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}>
      <Card className='card-glow bkblur h-full max-h-fit flex flex-col p-4 group hover:border-pw-primary/30 transition-all cursor-pointer rounded-2xl gap-2'>
        <div className='relative flex flex-wrap gap-2 items-center'>
          <div
            className='w-12 h-12 rounded-2xl flex items-center justify-center bg-pw-surface border border-white/5 shadow-xl group-hover:scale-90 group-hover:shadow-pw-primary/5 transition-all duration-500'
            style={{
              backgroundColor: `${tool?.color}15`,
              borderColor: tool?.color || 'cyan',
            }}>
            <tool.icon
              className='h-6 w-6'
              style={{ color: tool.color }}
            />
          </div>

          <div className='flex items-start gap-1 flex-wrap flex-col'>
            <h3 className='text-lg font-bold font-display group-hover:text-pw-primary transition-colors flex gap-1 items-center'>
              {tool.name}
              <ArrowRight className='h-5 w-5 opacity-0 -translate-x-4 group-hover:opacity-100 group-hover:translate-x-0 transition-all' />
            </h3>
            <div className='flex items-center gap-1.5'>
              <div className='text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-white/2 border border-white/4 text-pw-muted'>
                {tool.category}
              </div>
              {(tool as any).proOnly && (
                <span className='text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 text-amber-500'>
                  PRO
                </span>
              )}
            </div>
          </div>
        </div>

        <p className='text-white/80 leading-relaxed tracking-wide flex-1 text-[12px] mb-2'>
          {tool.description}
        </p>

        <div className='flex items-center gap-2 pt-4 border-t border-white/5'>
          <Button
            onClick={() => copyFetchSnippet(tool.id, tool.method)}
            variant='outline'
            title={`Copy snippet for ${tool.name}`}
            className='flex-1 h-9 text-xs border-white/10 hover:bg-white/5 gap-1.5'>
            {copiedId === tool.id ?
              <Check className='h-3.5 w-3.5 text-emerald-400' />
            : <Copy className='h-3.5 w-3.5' />}
            Copy Fetch
          </Button>

          <Link href={`/dev/${tool.id}`}>
            <Button
              className='h-9 text-xs bg-pw-cyan/5 hover:bg-pw-cyan hover:text-black px-4 text-pw-cyan font-semibold gap-1'
              title={`View docs for ${tool.name}`}>
              Docs
              <ExternalLink className='h-3 w-3' />
            </Button>
          </Link>
        </div>
      </Card>
    </motion.div>
  );
};
