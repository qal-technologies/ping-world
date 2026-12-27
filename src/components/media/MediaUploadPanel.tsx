'use client';

import { useRef, useState } from 'react';
import { Upload, Image as ImageIcon, Music2, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface MediaUploadPanelProps {
  onFileSelected: (file: File) => void;
}

export default function MediaUploadPanel({ onFileSelected }: MediaUploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const selectFile = (file?: File) => {
    if (file) onFileSelected(file);
  };

  return (
    <Card
      className={cn(
        'mx-auto flex min-h-[300px] max-w-3xl flex-col items-center justify-center gap-5 border border-dashed p-8 text-center transition-colors',
        isDragging
          ? 'border-pw-primary bg-pw-primary/10'
          : 'border-white/15 bg-pw-surface/30',
      )}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        selectFile(event.dataTransfer.files?.[0]);
      }}
    >
      <input
        ref={inputRef}
        type='file'
        accept='image/*,audio/*,video/*'
        className='sr-only'
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          selectFile(file);
        }}
      />
      <div className='flex h-14 w-14 items-center justify-center rounded-2xl border border-pw-primary/25 bg-pw-primary/10 text-pw-primary'>
        <Upload className='h-6 w-6' />
      </div>
      <div className='space-y-2'>
        <h2 className='text-xl font-semibold text-pw-text'>Choose a file to edit</h2>
        <p className='mx-auto max-w-lg text-sm text-pw-muted'>
          Drop an image, audio track or video here. Ping World detects the file type and opens the matching editor.
        </p>
      </div>
      <Button type='button' onClick={() => inputRef.current?.click()} className='gap-2'>
        <Upload className='h-4 w-4' />
        Browse files
      </Button>
      <div className='flex flex-wrap items-center justify-center gap-4 text-xs text-pw-muted'>
        <span className='inline-flex items-center gap-1.5'><ImageIcon className='h-3.5 w-3.5' /> Images · 25 MB</span>
        <span className='inline-flex items-center gap-1.5'><Music2 className='h-3.5 w-3.5' /> Audio · 100 MB</span>
        <span className='inline-flex items-center gap-1.5'><Video className='h-3.5 w-3.5' /> Video · 250 MB</span>
      </div>
      <p className='text-[11px] text-pw-muted/80'>Files are processed locally in this browser.</p>
    </Card>
  );
}
