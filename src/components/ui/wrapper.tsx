import { capFirst, cn } from '@/lib/utils';
import { ChevronDown, Crown } from 'lucide-react';
import React, { useState } from 'react';
import { Card } from './card';
import { motion, AnimatePresence } from 'motion/react';
import { NavigoLink as Link } from '@/lib/navigo';

interface WrapperT {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  hide?: boolean;
  capTitle?: boolean;
  children: React.ReactNode;
  color?: 'primary' | 'cyan' | 'success' | 'danger' | 'warning';
  defaultOpen?: boolean;
  premium?: boolean;
}

export default function Wrapper({
  title,
  description,
  icon,
  capTitle,
  children,
  color = 'primary',
  defaultOpen = false,
  premium = false,
  hide,
}: WrapperT) {
  const headerText = capTitle ? title.toUpperCase() : capFirst(title);
  const [open, setOpen] = useState(defaultOpen);

  const colorMap = {
    primary: 'pw-primary',
    cyan: 'pw-cyan',
    success: 'pw-success',
    danger: 'pw-danger',
    warning: 'pw-warning',
  };

  const activeColor = colorMap[color];

  if(hide) return;

  return (
    <Card
      className='w-full flex flex-col gap-0 bg-transparent overflow-hidden ring-0 sm:ring-1 border-none sm:border-white/4 sm:bg-white/[0.02] p-0 sm:bkblur rounded-2xl'
      key={title + '-pw-quiz-wrapper'}>
      <div
        onClick={() => setOpen(!open)}
        className={cn(
          'w-full cursor-pointer flex items-center justify-between p-2 sm:p-3 bg-white/4 sm:bg-white/[0.02] sm:hover:bg-white/4 transition-colors group flex-1 border border-white/4 ',
          !open && 'rounded-2xl',
        )}>
        <div className='flex items-center gap-3 flex-1'>
          {icon && (
            <div
              className={cn(
                'h-8 w-8 rounded-lg inline-flex items-center justify-center transition-all text-xl',
                `bg-${activeColor}/10 text-${activeColor} group-hover:scale-110`,
              )}>
              {icon}
            </div>
          )}
          <div className='max-w-[90%]'>
            <p className='text-sm font-bold tracking-tight'>{headerText}</p>
            {description && (
              <p className='text-[10px] text-pw-muted leading-tight mt-0.5'>
                {description}
              </p>
            )}
          </div>
        </div>

        <div className='flex items-center gap-2'>
          {premium && (
            <span
              className='flex items-center gap-0.5 text-pw-warning'
              title='Premium feature'>
              <Crown className='h-3.5 w-3.5' />
            </span>
          )}

          <ChevronDown
            className={cn(
              'h-4 w-4 text-pw-muted transition-transform duration-300',
              open && 'rotate-180 text-pw-text',
            )}
          />
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            aria-disabled={premium}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className={cn('relative', premium && 'cursor-not-allowed')}>
            {premium && (
              <div
                className='inset-0 absolute w-full h-full p-2 bg-black/50 flex items-center justify-center text-center font-bold font-display'
                title='Premium feature'>
                <Link
                  href='/pricing'
                  target='_self'
                  className='text-pw-primary underline mr-1'>
                  Upgrade{' '}
                </Link>
                to use this feature
              </div>
            )}
            <div
              className={cn(
                'p-1 sm:p-2 pt-0 relative',
                premium &&
                  'select-none pointer-events-none opacity-50 blur-[2px]',
              )}
              aria-disabled={premium}>
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
