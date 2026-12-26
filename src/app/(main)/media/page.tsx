'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload,
  UserCircle,
  CreditCard,
  Wand2,
  X,
  Lightbulb,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import ProfilePicMaker from '@/components/media/ProfilePicMaker';
import BusinessCardMaker from '@/components/media/BusinessCardMaker';
import { useRouter, useSearchParams } from 'next/navigation';
import AudioVisualizer from '@/components/dev-engines/AudioVisualizer';
import VideoEditor from '@/components/media/VideoEditor';
import { classifyMediaFile } from '@ping-world/core';
import { MEDIA_UPLOAD_LIMITS_MB } from '@ping-world/platform-web/media-limits';
import ImageEditor, {
  DEFAULT_FILTER_VALUES,
} from '@/components/media/ImageEditor';
import type { CanvasElement } from '@/components/media/types';
export type { CanvasElement } from '@/components/media/types';


function MediaUploadPanel({ onFileSelected }: { onFileSelected: (file: File) => void }) {
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) onFileSelected(file);
  };

  return (
    <section className='mx-auto flex max-w-3xl flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-white/15 bg-white/[0.025] px-6 py-16 text-center'>
      <span className='flex h-14 w-14 items-center justify-center rounded-2xl bg-pw-primary/10 text-pw-primary'>
        <Upload className='h-7 w-7' />
      </span>
      <div className='space-y-2'>
        <h2 className='text-xl font-bold text-pw-text'>Choose media to edit</h2>
        <p className='max-w-md text-sm text-pw-muted'>Select an image, audio recording or video. Processing stays on this device.</p>
      </div>
      <label className='inline-flex cursor-pointer items-center gap-2 rounded-xl bg-pw-primary px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110'>
        <Upload className='h-4 w-4' />
        Choose a file
        <input
          type='file'
          accept='image/*,audio/*,video/*'
          onChange={handleChange}
          className='sr-only'
          aria-label='Choose an image, audio or video file'
        />
      </label>
      <p className='text-[11px] text-pw-muted'>Image, audio and video formats supported by this browser.</p>
    </section>
  );
}

type StudioMode = 'editor' | 'profile' | 'bizcard';

export default function ImageToolkitPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // ── URL-driven Tab Routing ──────────────────────────────────────
  const urlTab = searchParams.get('tab');
  const [studioMode, setStudioMode] = useState<StudioMode>(
    urlTab === 'profile' || urlTab === 'bizcard' ? urlTab : 'editor',
  );
  const [selectedMediaFile, setSelectedMediaFile] = useState<File | null>(null);

  const handleTabChange = (val: StudioMode) => {
    setStudioMode(val);
    if (val === 'profile' || val === 'bizcard') setSelectedMediaFile(null);
    setIsEditorFullscreen(false);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', val);
    router.replace(url.pathname + url.search, { scroll: false });
  };

  const [isEditorFullscreen, setIsEditorFullscreen] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [showToolbar, setShowToolbar] = useState(true);

  // Transform states
  const [rotation, setRotation] = useState<number>(0); // 0, 90, 180, 270
  const [flipH, setFlipH] = useState<boolean>(false);
  const [flipV, setFlipV] = useState<boolean>(false);
  const [filters, setFilters] = useState(DEFAULT_FILTER_VALUES);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [canvasElements, setCanvasElements] = useState<CanvasElement[]>([]);
  const selectedMediaKind = selectedMediaFile
    ? classifyMediaFile(selectedMediaFile)
    : null;

  const handleMediaFile = (file: File) => {
    const kind = classifyMediaFile(file);
    if (kind === 'unsupported') {
      toast.error('Choose an image, audio or video file. Other file types are not accepted here.');
      return;
    }
    const limits = MEDIA_UPLOAD_LIMITS_MB;
    if (file.size > limits[kind] * 1024 * 1024) {
      toast.error(`Choose a ${kind} file under ${limits[kind]} MB for local editing.`);
      return;
    }

    setSelectedMediaFile(file);
    setImage(null);
    setIsEditorFullscreen(false);
    setShowToolbar(true);
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setFilters(DEFAULT_FILTER_VALUES);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setCanvasElements([]);

    const nextMode: StudioMode = 'editor';
    setStudioMode(nextMode);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', nextMode);
    router.replace(url.pathname + url.search, { scroll: false });
  };

  const handleMediaUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) handleMediaFile(file);
  };

  return (
    <AnimatePresence>
      <div
        className={cn(
          'container mx-auto px-6 py-12 max-w-7xl min-h-[calc(100vh-64px)] pb-20 relative',
          isEditorFullscreen &&
            image &&
            studioMode === 'editor' &&
            'fixed inset-0 z-[80] !m-0 !h-[100dvh] !w-full !max-w-none !p-0 !pb-0 overflow-hidden bg-[#090a13]/20 backdrop-blur-2xl place-self-center',
        )}>
        <div
          className={cn(
            'flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8',
            isEditorFullscreen && 'hidden',
          )}>
          <div>
            <div className='badge mb-4'>
              <Lightbulb className='h-3.5 w-3.5' />
              Workspace
            </div>
            <h1 className='text-4xl font-extrabold font-display leading-[1.1]'>
              Media <span className='gradient-text'>Studio.</span>
            </h1>
            <p className='mt-2 text-pw-muted'>
              Edit images, audio and video in one workspace. The matching editor opens automatically; files stay on this device.
            </p>
          </div>
          {selectedMediaFile && (
            <div className='flex items-center gap-2'>
              <label className='inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-xs font-bold hover:bg-white/5'>
                <Upload className='h-4 w-4' />
                Change media
                <input type='file' accept='image/*,audio/*,video/*' onChange={handleMediaUpload} className='sr-only' />
              </label>
            </div>
          )}
        </div>

        <div
          className={cn(
            'flex sticky gap-1 items-center w-full px-1 justify-center',
            isEditorFullscreen ? 'gap-2 my-2' : 'sticky top-21 z-[40] mb-8',
          )}>
          {/* ─── Studio Mode Switcher ─── */}
          <div
            className={cn(
              'flex bg-white/5 border border-white/5 bkblur rounded-3xl p-0.5 w-fit max-w-full scrollable-row no-scrollbar backdrop-blur-md justify-start items-center',
            )}
            style={{ placeSelf: 'center', gap: 0 }}>
            {(
              [
                {
                  id: 'editor',
                  label: 'Editor',
                  icon: <Wand2 className='h-4 w-4' />,
                  only: isEditorFullscreen,
                },
                {
                  id: 'profile',
                  label: 'Profile Pic Maker',
                  icon: <UserCircle className='h-4 w-4' />,
                },
                {
                  id: 'bizcard',
                  label: 'Business Card',
                  icon: <CreditCard className='h-4 w-4' />,
                },
              ] as { id: StudioMode; label: string; icon: React.ReactNode; only?: boolean }[]
            ).map((m) => (
              <Button
                key={m.id}
                variant='ghost'
                onClick={() => handleTabChange(m.id)}
                className={cn(
                  'h-9 gap-2 rounded-3xl text-xs font-bold px-4 transition-all hover:px-6',
                  studioMode === m.id ?
                    'bg-pw-primary text-white shadow-lg shadow-pw-primary/25 hover:bg-pw-primary/80'
                  : 'text-white/80 hover:text-white hover:bg-white/10',
                  isEditorFullscreen && m.id !== 'editor' && 'hidden',
                )}>
                {m.icon}
                {m.label}
              </Button>
            ))}
          </div>

          {isEditorFullscreen && (
            <Button
              variant='ghost'
              onClick={() => {
                setIsEditorFullscreen(false);
                setShowToolbar(true);
              }}
              className='z-90 h-9 w-9 bg-pw-primary/20 hover:bg-pw-primary/70 text-pw-primary backdrop-blur-xl rounded-full bkblur'>
              <X className='h-3.5 w-3.5' />
            </Button>
          )}
        </div>

        {studioMode === 'profile' && (
          <motion.div
            key='profile'
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}>
            <ProfilePicMaker />
          </motion.div>
        )}

        {studioMode === 'bizcard' && (
          <motion.div
            key='bizcard'
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}>
            <BusinessCardMaker />
          </motion.div>
        )}

        {studioMode === 'editor' && selectedMediaKind === 'audio' && (
          <AudioVisualizer initialFile={selectedMediaFile} />
        )}

        {studioMode === 'editor' && selectedMediaKind === 'video' && (
          <VideoEditor initialFile={selectedMediaFile} />
        )}

        {studioMode === 'editor' && (selectedMediaKind === null || selectedMediaKind === 'unsupported') && (
          <MediaUploadPanel onFileSelected={handleMediaFile} />
        )}

        {studioMode === 'editor' && selectedMediaKind === 'image' && (
          <ImageEditor
              canvasElements={canvasElements}
              filters={filters}
              flipH={flipH}
              flipV={flipV}
              image={image}
              initialFile={selectedMediaFile}
              isEditorFullscreen={isEditorFullscreen}
              pan={pan}
              rotation={rotation}
              setCanvasElements={setCanvasElements}
              setFilters={setFilters}
              setFlipH={setFlipH}
              setFlipV={setFlipV}
              setImage={setImage}
              setIsEditorFullscreen={setIsEditorFullscreen}
              setPan={setPan}
              setRotation={setRotation}
              setShowToolbar={setShowToolbar}
              setZoom={setZoom}
              showToolbar={showToolbar}
              zoom={zoom}
              key={selectedMediaFile?.lastModified ?? 'image-editor'}
          />
        )}
      </div>
    </AnimatePresence>
  );
}
