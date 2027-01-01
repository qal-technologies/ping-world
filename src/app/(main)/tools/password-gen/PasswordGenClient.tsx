'use client';
import { ThemedSlider } from '@/components/ui/themed-slider';

import { useEffect, useRef, useState } from 'react';
import { estimateSecurePasswordEntropy, generateSecurePassword } from '@ping-world/core';
import { getBrowserRandomBytes } from '@ping-world/platform-web';
import SimilarTools from '@/components/shared/SimilarTools';
import {
  Lock,
  Key,
  Copy,
  Check,
  RefreshCw,
  Sliders,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function PasswordGeneratorPage() {
  const [password, setPassword] = useState('');
  const [length, setLength] = useState(16);
  const [includeUppercase, setIncludeUppercase] = useState(true);
  const [includeLowercase, setIncludeLowercase] = useState(true);
  const [includeNumbers, setIncludeNumbers] = useState(true);
  const [includeSymbols, setIncludeSymbols] = useState(true);
  const [isCopied, setIsCopied] = useState(false);
  const [entropyBits, setEntropyBits] = useState<number | null>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const generatePassword = () => {
    const selectedSets = [
      includeUppercase ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '',
      includeLowercase ? 'abcdefghijklmnopqrstuvwxyz' : '',
      includeNumbers ? '0123456789' : '',
      includeSymbols ? '!@#$%^&*()_+`|}{[]:;?><,./-=' : '',
    ].filter(Boolean);

    if (!selectedSets.length) {
      toast.error('Please select at least one character type!');
      return;
    }

    try {
      const generated = generateSecurePassword(length, selectedSets, getBrowserRandomBytes);
      setPassword(generated);
      setEntropyBits(estimateSecurePasswordEntropy(length, selectedSets));
      setIsCopied(false);
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = null;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Secure password generation failed.');
    }
  };

  const copyToClipboard = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setIsCopied(true);
      toast.success('Password copied to clipboard!');
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = setTimeout(() => {
        setIsCopied(false);
        copyTimeoutRef.current = null;
      }, 2000);
    } catch {
      toast.error('Clipboard access was unavailable. Select and copy the password manually.');
    }
  };

  const getStrength = () => {
    if (!password || entropyBits === null)
      return { label: 'Not generated', color: 'text-pw-muted bg-pw-surface' };
    if (entropyBits < 40)
      return { label: 'Weak', color: 'text-pw-danger bg-pw-danger/10 border-pw-danger/20' };
    if (entropyBits < 60)
      return { label: 'Fair', color: 'text-pw-warning bg-pw-warning/10 border-pw-warning/20' };
    if (entropyBits < 80)
      return { label: 'Strong', color: 'text-pw-success bg-pw-success/10 border-pw-success/20' };
    return { label: 'Very strong', color: 'text-pw-success bg-pw-success/10 border-pw-success/20' };
  };

  const strength = getStrength();

  useEffect(() => () => {
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
  }, []);

  return (
    <div className='container mx-auto max-w-4xl min-h-[calc(100vh-64px)] px-3 py-8 pb-16 sm:px-6 sm:py-12'>
      <div className='mb-8 flex flex-col justify-between gap-6 sm:mb-12 md:flex-row md:items-end'>
        <div>
          <div className='badge mb-4'>
            <Lock className='h-3.5 w-3.5' />
            Cyber Suite
          </div>
          <h1 className='text-4xl font-extrabold font-display leading-[1.1]'>
            Secure <span className='gradient-text'>Password Generator.</span>
          </h1>
          <p className='mt-2 text-pw-muted'>
            Create strong passwords with browser cryptography. Nothing is uploaded or persisted by this tool.
          </p>
        </div>
      </div>

      <div className='grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-12 md:gap-8'>
        {/* Output Panel */}
        <div className='md:col-span-7 space-y-6'>
          <Card className='bg-transparent ring-0 sm:ring-1 p-0 sm:card-glow sm:p-1'>
            <div className='flex gap-3 m-1'>
              <div className='flex-1 bg-white/5 border border-white/10 rounded-2xl h-12 px-4 flex items-center justify-between text-lg font-mono tracking-wider overflow-x-auto select-all'>
                {password ?
                  password
                : <span className='text-pw-muted/40 text-xs sm:text-sm font-sans font-normal'>
                    Your password...
                  </span>
                }
              </div>
              <Button
                onClick={generatePassword}
                className='btn-primary h-11 w-11 shrink-0 rounded-full'>
                <RefreshCw className='h-5 w-5' />
              </Button>
            </div>

            {password && (
              <div className='flex items-center justify-between p-2 pl-3 rounded-xl border border-purple/6 bg-purple/[1.02]'>
                <div className='flex items-center gap-3'>
                  <div>
                    <p className='text-xs text-pw-muted font-bold uppercase'>
                      Strength estimate
                    </p>
                    <span
                      className={cn(
                        'text-xs font-bold px-2 py-0.5 rounded-full border inline-block mt-1',
                        strength.color,
                      )}>
                      {strength.label}
                    </span>
                    <p className='mt-1 text-[10px] text-pw-muted'>~{Math.round(entropyBits ?? 0)} bits estimated</p>
                  </div>
                </div>

                <Button
                  onClick={copyToClipboard}
                  variant='outline'
                  className='h-8 px-4 border-white/10 hover:bg-pw-primary/10 gap-2 text-[10px] rounded-4xl'>
                  {isCopied ?
                    <Check className='h-4 w-4 text-pw-success' />
                  : <Copy className='h-4 w-4' />}
                  Copy
                </Button>
              </div>
            )}
          </Card>

          {/* Quick Info */}
          <div className='p-4 sm:p-6 rounded-2xl border border-pw-primary/20 bg-pw-primary/5'>
            <h3 className='text-sm font-bold flex items-center gap-2 mb-2 text-pw-primary'>
              <Key className='h-4 w-4' /> Generated on this device
            </h3>
            <p className='text-xs text-pw-muted leading-relaxed'>
              Uses cryptographic random bytes from your browser. Passwords remain in page memory; this tool does not upload or persist them.
            </p>
          </div>
        </div>

        <div className='divider sm:hidden my-3' />

        {/* Configuration Panel */}
        <div className='md:col-span-5 space-y-6'>
          <Card className='bg-transparent ring-0 sm:ring-1 px-1  sm:card-glow sm:p-8 space-y-6'>
            <h3 className='text-lg font-bold flex items-center gap-2'>
              <Sliders className='h-5 w-5 text-pw-primary' /> Settings
            </h3>

            {/* Length slider */}
            <div className='space-y-2'>
              <div className='flex justify-between items-center'>
                <span className='text-xs font-bold text-pw-muted uppercase'>
                  Length
                </span>
                <span className='text-sm font-mono font-bold text-pw-primary'>
                  {length} chars
                </span>
              </div>
              <ThemedSlider

                min={8}
                max={64}
                value={length}
                onChange={(e) => setLength(Number(e.target.value))}
                className='w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-pw-primary'
              />
            </div>

            {/* Checkboxes */}
            <div className='space-y-3 pt-2'>
              <label htmlFor='password-uppercase' className='flex cursor-pointer select-none items-center gap-3 text-sm font-medium text-pw-text'>
                <Checkbox id='password-uppercase' checked={includeUppercase} onCheckedChange={setIncludeUppercase} ariaLabel='Include uppercase letters' compact />
                Uppercase (A-Z)
              </label>
              <label htmlFor='password-lowercase' className='flex cursor-pointer select-none items-center gap-3 text-sm font-medium text-pw-text'>
                <Checkbox id='password-lowercase' checked={includeLowercase} onCheckedChange={setIncludeLowercase} ariaLabel='Include lowercase letters' compact />
                Lowercase (a-z)
              </label>
              <label htmlFor='password-numbers' className='flex cursor-pointer select-none items-center gap-3 text-sm font-medium text-pw-text'>
                <Checkbox id='password-numbers' checked={includeNumbers} onCheckedChange={setIncludeNumbers} ariaLabel='Include numbers' compact />
                Numbers (0-9)
              </label>
              <label htmlFor='password-symbols' className='flex cursor-pointer select-none items-center gap-3 text-sm font-medium text-pw-text'>
                <Checkbox id='password-symbols' checked={includeSymbols} onCheckedChange={setIncludeSymbols} ariaLabel='Include symbols' compact />
                Symbols (!@#$%)
              </label>
            </div>

            <Button
              onClick={generatePassword}
              className='w-full btn-primary h-12 text-sm font-bold'>
              Generate Secure Key
            </Button>
          </Card>
        </div>
      </div>

      {/* jules edit: Suggest similar tools at the bottom */}
      <SimilarTools currentToolId="password-gen" />
    </div>
  );
}
