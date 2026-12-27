'use client';

import Link from 'next/link';
import { motion, type Variants } from 'motion/react';
import { ArrowRight, Globe } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { tools } from '@/lib/general/data';
import { useRouter } from 'next/navigation';
import { useAppContext } from '@/context/AppContext';
import { COMPANY } from '@/lib/config/company';

const stagger: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.08 },
  },
};

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5 },
  },
};

export const HeroSection = () => {
  const router = useRouter();
  const { isLoggedIn } = useAppContext();
  let toolClicked = 0;
  let devClicked = 0;

  const introMsg: {
    type: 'new' | 'info';
    info: string;
    link?: { href?: string; title?: string };
  } = {
    type: 'info',
    info: 'Quiz builder, Anonymous messaging, Image toolkit, URL shortener, creator hub.',
  };

  useEffect(() => {
    devClicked = 0;
    toolClicked = 0;
  }, []);
  return (
    <section className='relative overflow-hidden min-h-[92vh] lg:h-[80vh]'>
      {/** Black hole effect */}
      <div className='globe-div'>
        <div className='globe' />
      </div>

      {/* Decorative Beauty Objects */}
      <div className='beauty-obj w-32 h-32 top-[10%] left-[15%] opacity-10' />
      <div
        className='beauty-obj w-48 h-48 bottom-[20%] right-[10%] opacity-5 animate-float'
        style={{ animationDelay: '-3s' }}
      />
      <div
        className='beauty-obj w-20 h-20 top-[40%] right-[25%] opacity-10'
        style={{ animationDelay: '-7s' }}
      />

      {/* Background orbs */}
      <div className='orb orb-accent w-[500px] h-[500px] -top-40 -left-40 opacity-40 blur-all' />
      <div className='orb orb-secondary w-[400px] h-[400px] -bottom-20 -right-20 opacity-30 blur-all' />

      <div className='relative mx-auto max-w-7xl px-6 py-24 md:py-34 lg:py-42'>
        <motion.div
          initial='hidden'
          animate='visible'
          variants={stagger}
          className='flex flex-col items-center text-center'>
          {/* Title */}
          <motion.h1
            variants={fadeUp}
            className='text-4xl md:text-6xl lg:hidden font-extrabold font-display tracking-tight leading-[1.05] max-w-4xl'>
            Your world of <span className='gradient-text'>tools.</span>
          </motion.h1>

          {/* Title */}
          <motion.h1
            onDoubleClick={() => {
              devClicked++;

              if (devClicked === 4) {
                window.open(COMPANY.developer.contact);
              }
            }}
            variants={fadeUp}
            className='hidden lg:text-8xl lg:inline-flex font-extrabold font-display tracking-tight leading-[1.05] max-w-4xl'>
            Ping <span className='gradient-text'>World</span>
          </motion.h1>

          <motion.h4
            onDoubleClick={() => {
              toolClicked++;

              if (toolClicked === 2) {
                router.push(isLoggedIn ? '/dashboard' : '/tools');
              }
            }}
            variants={fadeUp}
            className='hidden text-2xl lg:block font-display tracking-tight leading-[1.05] max-w-2xl'>
            Your world of{' '}
            <span
              className='gradient-text'
              onDoubleClick={() => router.push('/tools')}>
              tools.
            </span>
          </motion.h4>

          {/* Information */}
          <motion.p
            variants={fadeUp}
            className='mt-6 mx-4 max-w-2xl flex flex-col items-center gap-0.5'>
            <motion.p
              variants={fadeUp}
              className='flex items-start p-0 gap-1 leading-tight justify-center w-fit text-md md:text-base text-pw-muted '>
              {introMsg.type === 'new' ?
                <div className='w-2 h-2 bg-pw-cyan rounded-full mt-1' />
              : null}
              <span className='w-fit'>{introMsg.info}</span>
            </motion.p>
            {introMsg.link && introMsg.link?.href?.trim() && (
              <motion.a
                href={introMsg.link.href}
                target='_blank'
                className='text-xs p-0 border-b border-dashed border-pw-muted/20 text-pw-cyan hover:text-pw-cyan hover:border-pw-muted'>
                {'>>'} {introMsg.link?.title || 'Explore'}
              </motion.a>
            )}
          </motion.p>

          {/* CTA Buttons */}
          <motion.div
            variants={fadeUp}
            className='mt-30 lg:mt-20 flex flex-col gap-4 sm:flex-row'>
            <Link
              href='/tools'
              className='btn-primary text-base px-10 py-3 w-[300px]'>
              Explore Tools
            </Link>
            <Link
              href='/register'
              className='btn-ghost text-base px-10 py-2'>
              Get Started Free
            </Link>
          </motion.div>

          {/* Stats */}
          <motion.div
            variants={fadeUp}
            className='mt-20 lg:mt-10 grid grid-cols-3 gap-15 md:gap-20 lg:gap-30'>
            {[
              { value: '20+', label: 'Free Tools' },
              { value: '∞', label: 'No Limits' },
              { value: '0', label: 'Cost' },
            ].map((stat) => (
              <div
                key={stat.label}
                className='text-center'>
                <div className='text-2xl md:text-3xl font-bold font-display gradient-text'>
                  {stat.value}
                </div>
                <div className='text-xs md:text-sm text-pw-muted mt-1'>
                  {stat.label}
                </div>
              </div>
            ))}
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};

export const ToolsGrid = () => {
  return (
    <section className='relative py-30 md:py-48 px-6 overflow-hidden gap-4 flex flex-col'>
      <div className='absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-pw-primary/5 rounded-full blur-[150px] -z-10' />

      <div className='mx-auto max-w-7xl items-center'>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className='text-center mb-24'>
          <h2 className='text-4xl md:text-6xl font-extrabold font-display leading-[1.1]'>
            Powerful tools for <br />
            <span className='gradient-text'>Everyone.</span>
          </h2>
          <p className='mt-6 max-w-2xl mx-auto leading-tight justify-center w-fit text-md md:text-base text-pw-muted'>
            Take a test drive of our core utility suite. Built with speed,
            privacy, and user experience at the forefront.
          </p>
        </motion.div>

        <div className='grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-8'>
          {tools.slice(0, 4).map((tool, i) => (
            <motion.div
              key={tool.title}
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.1 }}
              viewport={{ once: true }}>
              <Link href={tool.href}>
                <Card className='card-glow p-3 h-full flex flex-col group hover:border-pw-primary/50 transition-all cursor-pointer relative overflow-hidden rounded-2xl gap-3'>
                  <div className='relative flex flex-wrap gap-3 items-center'>
                    <div className='absolute top-0 right-0 opacity-5 group-hover:opacity-10 transition-opacity blur-[1px] group-hover:blur-none'>
                      <tool.icon
                        className='h-18 w-18'
                        style={{ color: tool.color }}
                      />
                    </div>

                    <div className='flex h-16 w-16 items-center justify-center rounded-2xl bg-pw-surface border border-white/5 shadow-2xl group-hover:scale-110 group-hover:shadow-pw-primary/10 transition-all duration-500'>
                      <tool.icon
                        className='h-8 w-8'
                        style={{ color: tool.color }}
                      />
                    </div>

                    <div className='flex items-start gap-1 flex-wrap flex-col'>
                      <h3 className='text-xl font-bold font-display group-hover:text-pw-primary transition-colors'>
                        {tool.title}
                      </h3>
                      <span className='text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-white/2.5 border border-white/5 text-pw-muted'>
                        {tool.tag}
                      </span>
                    </div>
                  </div>

                  <p className='text-pw-muted leading-relaxed flex-1 text-sm'>
                    {tool.description}
                  </p>

                  <div className='mt-4 pt-3 border-t border-white/5 flex items-center justify-between group-hover:border-pw-primary/20 transition-all'>
                    <div className='flex items-center gap-2 text-sm font-bold text-pw-text group-hover:text-pw-cyan transition-colors px-1'>
                      Use Tool{' '}
                      <ArrowRight className='h-4 w-4 transition-transform group-hover:translate-x-2' />
                    </div>
                  </div>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>

      <div
        className='min-w-full flex-col flex items-center mt-1'
        style={{ placeSelf: 'center' }}>
        <a
          title='Browse other Ping World Tools'
          className='w-1/2 max-w-[350px] p-2 rounded-full text-center bg-pw-primary/30 bkblur border border-transparent hover:border-pw-primary/20 hover:scale-[1.05]'
          target='_self'
          href='/tools'
          about='Tools'>
          Browse Tools
        </a>
      </div>
    </section>
  );
};

export const CTASection = () => {
  const [isUser, setIsUser] = useState(false);
  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        setIsUser(true);
      }
    };
    getUser();
  }, []);
  return (
    <section className='relative py-20 md:py-28'>
      <div className='mx-auto max-w-3xl px-6 text-center'>
        <motion.div
          initial='hidden'
          whileInView='visible'
          viewport={{ once: true }}
          variants={stagger}>
          <motion.div
            variants={fadeUp}
            className='card-glow p-10 md:p-14 relative overflow-hidden'>
            <div className='orb orb-primary w-[300px] h-[300px] -top-24 -right-24 opacity-25' />
            <div className='orb orb-secondary w-[200px] h-[200px] -bottom-16 -left-16 opacity-20' />
            <div className='relative z-10'>
              <Globe className='h-10 w-10 text-pw-primary mx-auto mb-5 animate-float' />
              <h2 className='text-xl md:text-2xl font-extrabold font-display'>
                Ready to explore?
              </h2>
              <p className='mt-4 text-white/70 max-w-xl mx-auto text-sm'>
                {isUser ?
                  'Navigate to your dashboard to access and use the tools and features available to you.'
                : 'Sign up for free and unlock cloud synced workflow, premium tools and more.'
                }
              </p>
              <div className='mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center'>
                <Link
                  href={isUser ? '/dashboard' : '/register'}
                  className='btn-primary text-base px-8 py-3'>
                  {isUser ? 'Go to Dashboard' : 'Create Account'}
                </Link>
                <Link
                  href='/tools'
                  className='btn-ghost text-base px-8 py-3'>
                  Explore Tools
                </Link>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};
