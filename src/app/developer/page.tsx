import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  BriefcaseBusiness,
  Code2,
  GraduationCap,
  Linkedin,
  MessageCircle,
  Music2,
  Youtube,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Developer Profile',
  description: 'A little more about the person building Ping World.',
  robots: { index: false, follow: false },
};

const skills = [
  'TypeScript', 'JavaScript', 'React', 'Next.js', 'React Native',
  'Node.js', 'HTML & CSS', 'Product Engineering',
];

const links = [
  {
    label: 'PoshCodes',
    detail: 'Developer website',
    href: 'https://pascodes-tech.netlify.app',
    icon: Code2,
  },
  {
    label: 'WhatsApp',
    detail: 'Direct contact',
    href: 'https://wa.me/2349016561308',
    icon: MessageCircle,
  },
  {
    label: 'Ping World on LinkedIn',
    detail: 'Product page',
    href: 'https://www.linkedin.com/company/ping-world',
    icon: Linkedin,
  },
  {
    label: 'Ping World on YouTube',
    detail: 'Product channel',
    href: 'https://www.youtube.com/@ping-world',
    icon: Youtube,
  },
  {
    label: 'Music',
    detail: 'Creative work and production',
    href: 'https://www.youtube.com/@poshxmusic',
    icon: Music2,
  },
];

export default function DeveloperProfilePage() {
  return (
    <main className='relative min-h-dvh overflow-hidden bg-pw-bg px-4 py-8 text-pw-text sm:px-6 sm:py-12'>
      <div className='pointer-events-none absolute -left-40 top-0 h-96 w-96 rounded-full bg-pw-primary/10 blur-[120px]' />
      <div className='pointer-events-none absolute -right-40 top-1/3 h-96 w-96 rounded-full bg-pw-secondary/10 blur-[120px]' />
      <div className='relative mx-auto max-w-5xl'>
        <Link href='/' className='inline-flex items-center gap-2 text-sm text-pw-muted transition-colors hover:text-pw-primary'>
          <ArrowLeft className='h-4 w-4' /> Back to Ping World
        </Link>

        <section className='mt-8 grid gap-5 lg:grid-cols-[1.35fr_0.65fr]'>
          <Card className='relative overflow-hidden rounded-3xl border-pw-primary/20 bg-pw-surface/85 p-6 sm:p-9'>
            <div className='mb-6 inline-flex items-center gap-2 rounded-full border border-pw-primary/20 bg-pw-primary/10 px-3 py-1 text-xs font-semibold text-pw-primary'>
              <Code2 className='h-3.5 w-3.5' /> The person behind the tools
            </div>
            <p className='text-xs font-semibold uppercase tracking-[0.22em] text-pw-muted'>Developer profile</p>
            <h1 className='mt-3 max-w-3xl font-display text-3xl font-extrabold leading-tight sm:text-5xl'>
              Paschal Ngaoka <span className='gradient-text'>Nzubechukwu</span>
            </h1>
            <p className='mt-4 text-lg font-semibold text-pw-primary'>Software Developer &amp; Digital Product Builder</p>
            <p className='mt-5 max-w-2xl text-sm leading-7 text-pw-muted sm:text-base'>
              I build practical web and mobile products, shared systems and tools that make complex workflows easier.
              My work spans frontend engineering, application architecture and turning useful ideas into working digital products.
            </p>
            <div className='mt-7 flex flex-wrap gap-3'>
              <Link href='https://pascodes-tech.netlify.app' target='_blank' rel='noreferrer'>
                <Button className='btn-primary gap-2'>Visit PoshCodes <ArrowUpRight className='h-4 w-4' /></Button>
              </Link>
              <Link href='https://ping-world.vercel.app' target='_blank' rel='noreferrer'>
                <Button variant='outline' className='gap-2 border-pw-primary/25'>Explore Ping World <ArrowUpRight className='h-4 w-4' /></Button>
              </Link>
            </div>
          </Card>

          <Card className='rounded-3xl border-pw-primary/15 bg-pw-surface/75 p-6 sm:p-7'>
            <div className='flex items-center gap-3'>
              <div className='grid h-12 w-12 place-items-center rounded-2xl bg-pw-primary/10 text-pw-primary'>
                <BriefcaseBusiness className='h-6 w-6' />
              </div>
              <div>
                <p className='text-xs uppercase tracking-widest text-pw-muted'>Founder</p>
                <h2 className='text-xl font-bold'>PoshCodes</h2>
              </div>
            </div>
            <p className='mt-5 text-sm leading-6 text-pw-muted'>
              An independent development brand focused on building websites, applications and digital products.
            </p>
            <div className='mt-6 border-t border-pw-border pt-5'>
              <p className='text-xs uppercase tracking-widest text-pw-muted'>Building since</p>
              <p className='mt-1 font-display text-3xl font-bold'>2019</p>
            </div>
          </Card>
        </section>

        <section className='mt-5 grid gap-5 md:grid-cols-2'>
          <Card className='rounded-3xl border-pw-primary/15 bg-pw-surface/75 p-6 sm:p-7'>
            <div className='flex items-center gap-3'>
              <Code2 className='h-5 w-5 text-pw-primary' />
              <h2 className='text-lg font-bold'>What I work with</h2>
            </div>
            <p className='mt-3 text-sm leading-6 text-pw-muted'>
              Full-stack web development, cross-platform mobile development, reusable application engines and product architecture.
            </p>
            <div className='mt-5 flex flex-wrap gap-2'>
              {skills.map((skill) => (
                <span key={skill} className='rounded-full border border-pw-primary/20 bg-pw-primary/5 px-3 py-1.5 text-xs font-medium text-pw-text'>
                  {skill}
                </span>
              ))}
            </div>
          </Card>

          <Card className='rounded-3xl border-pw-primary/15 bg-pw-surface/75 p-6 sm:p-7'>
            <div className='flex items-center gap-3'>
              <GraduationCap className='h-5 w-5 text-pw-primary' />
              <h2 className='text-lg font-bold'>Beyond software</h2>
            </div>
            <p className='mt-3 text-sm leading-6 text-pw-muted'>
              I study Medical Laboratory Science at the University of Calabar, with a focus in Clinical Biochemistry.
              That scientific training shapes how I approach evidence, systems and problem-solving.
            </p>
            <p className='mt-4 flex items-center gap-2 text-sm text-pw-muted'>
              <Music2 className='h-4 w-4 text-pw-primary' /> Music production and creative experimentation
            </p>
          </Card>
        </section>

        <section className='mt-5'>
          <Card className='rounded-3xl border-pw-primary/15 bg-pw-surface/75 p-6 sm:p-7'>
            <h2 className='text-lg font-bold'>Find my work</h2>
            <p className='mt-2 text-sm text-pw-muted'>A few places to explore projects, product updates and contact links.</p>
            <div className='mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3'>
              {links.map(({ label, detail, href, icon: Icon }) => (
                <Link key={label} href={href} target='_blank' rel='noreferrer' className='group flex min-w-0 items-center gap-3 rounded-2xl border border-pw-border bg-pw-surface-muted/35 p-3 transition-colors hover:border-pw-primary/40 hover:bg-pw-primary/5'>
                  <span className='grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-pw-primary/10 text-pw-primary'>
                    <Icon className='h-5 w-5' />
                  </span>
                  <span className='min-w-0 flex-1'>
                    <span className='block truncate text-sm font-semibold'>{label}</span>
                    <span className='block truncate text-xs text-pw-muted'>{detail}</span>
                  </span>
                  <ArrowUpRight className='h-4 w-4 shrink-0 text-pw-muted transition-colors group-hover:text-pw-primary' />
                </Link>
              ))}
            </div>
          </Card>
        </section>

        <footer className='py-8 text-center text-xs text-pw-muted'>
          A hidden corner of Ping World · Built with curiosity by PoshCodes
        </footer>
      </div>
    </main>
  );
}
