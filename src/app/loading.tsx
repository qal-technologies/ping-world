'use client';

import Image from 'next/image';

export default function Loading() {
  return (
    <div className='min-h-screen bg-[#0A0C1B] flex flex-col items-center justify-center p-1 font-body relative overflow-hidden noise'>
      {/* Background gradients */}

      <div className='absolute -top-15 -right-12 w-80 h-70 bg-yellow-500/8 rounded-full blur-[80px] animate-float' />
      <div className='absolute -bottom-25 -left-14 w-100 h-80 bg-purple-500/8 rounded-xl blur-[80px] animate-pulse-glow' />

      {/* Background gradients */}
      <div className='absolute -top-45 -left-25 w-100 h-100 bg-red-500/10 rounded-full blur-[80px] animate-float' />
      <div className='absolute -bottom-45 -right-30 w-120 h-100 bg-cyan-600/10 rounded-full blur-[80px] animate-float' />

      <div className='flex flex-col items-center relative z-10'>
        <div className='rounded-3xl bg-white/2.5 border border-pw-primary/10 p-2.5 flex items-center justify-center shadow-2xl bkblur relative mb-8 animate-pulse-glow stagger-10'>
          <Image
            width={44}
            height={44}
            src='/images/logo.png'
            alt='Ping World Logo'
            className='object-contain h-15 w-15 selection-none'
          />
          <span className='absolute inset-0 rounded-3xl border-2 border-pw-primary/60 animate-ping opacity-25 stagger-10' />
        </div>

        {/* Pulsing loading state & custom progress dot sequence */}
        <div className='text-center space-y-1 flex flex-col items-center'>
          <h2 className='text-md font-bold font-display tracking-widest text-white uppercase animate-pulse'>
            <span className='gradient-text'>Ping World</span>
          </h2>
          <div className='flex items-center justify-center gap-1 pb-0.5'>
            <span className='w-1 h-1 rounded-full bg-pw-primary animate-bounce [animation-delay:-0.35s]' />
            <span className='w-1 h-1 rounded-full bg-pw-cyan animate-bounce [animation-delay:-0.15s]' />
            <span className='w-1 h-1 rounded-full bg-pw-primary animate-bounce' />
          </div>
        </div>
      </div>
    </div>
  );
}
