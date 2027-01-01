'use client';

import { useRef, useState } from 'react';
import { Upload, Image as ImageIcon, Music2, Video } from 'lucide-react';

interface MediaUploadPanelProps {
  onFileSelected: (file: File) => void;
}

export default function MediaUploadPanel({ onFileSelected }: MediaUploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const acceptFile = (file?: File) => {
    if (file) onFileSelected(file);
  };

  return (
    <section
      aria-label="Select media to edit"
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        acceptFile(event.dataTransfer.files?.[0]);
      }}
      className={`mx-auto flex min-h-[320px] max-w-3xl flex-col items-center justify-center rounded-3xl border border-dashed p-8 text-center transition-colors ${dragging ? "border-pw-primary bg-pw-primary/10" : "border-white/15 bg-white/[0.025]"}`}
    >
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-pw-primary/10 text-pw-primary">
        <Upload className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="text-lg font-bold text-pw-text">Choose media to edit</h2>
      <p className="mt-2 max-w-md text-sm text-pw-muted">
        Select an image, audio or video file. Processing stays on this device.
      </p>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="mt-6 rounded-xl bg-pw-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pw-primary"
      >
        Browse files
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,audio/*,video/*"
        className="sr-only"
        aria-label="Choose an image, audio or video file"
        onChange={(event) => { acceptFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }}
      />
      <div className="mt-8 flex flex-wrap items-center justify-center gap-5 text-xs text-pw-muted">
        <span className="inline-flex items-center gap-1.5"><ImageIcon className="h-4 w-4" /> Images</span>
        <span className="inline-flex items-center gap-1.5"><Music2 className="h-4 w-4" /> Audio</span>
        <span className="inline-flex items-center gap-1.5"><Video className="h-4 w-4" /> Video</span>
      </div>
    </section>
  );
}
