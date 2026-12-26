'use client';

import {
  ChevronDown,
  Circle,
  Coffee,
  Contrast,
  Download,
  Droplets,
  Eraser,
  Fullscreen,
  Layers,
  MoreVertical,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Scaling,
  Scissors,
  Sun,
  Upload,
  ZoomIn,
  ZoomOut,
  Crop as CropIcon,
  Sparkles as BlurIcon,
  type LucideIcon,
  FlipHorizontal,
  FlipVertical,
  Check,
  Trash2,
  Square,
  Undo2,
} from 'lucide-react';
import NextImage from 'next/image';
import { Button } from '../ui/button';
import { cn } from '@/lib/utils';
import { Card } from '../ui/card';
import { Input } from '../ui/input';
import { motion } from 'framer-motion';
import {
  useEffect,
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { toast } from 'sonner';
import { classifyMediaFile } from '@ping-world/core';
import { canvasToBlob, cropImageToCanvas, detectBrowserRuntime, removeColorBackground, trimTransparentCanvas } from '@ping-world/platform-web';
import { tagImageBlob } from '@/lib/pingworld-attribution';
import { downloadBlob } from '@/lib/image/download-blob';
import { ThemedSlider } from '../ui/themed-slider';
import type { CanvasElement } from '@/components/media/types';

interface Filter {
  name: string;
  className: string;
  values: {
    brightness: number;
    contrast: number;
    saturate: number;
    grayscale: number;
    sepia: number;
    hueRotate: number;
    blur: number;
    invert: number;
  };
}

const getMaxImagePixels = () =>
  detectBrowserRuntime().memoryClass === 'constrained'
    ? 12_000_000
    : 40_000_000;

const DEFAULT_FILTER_VALUES = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  grayscale: 0,
  sepia: 0,
  hueRotate: 0,
  blur: 0,
  invert: 0,
};

const PRESET_FILTERS: Filter[] = [
  { name: 'Normal', className: '', values: DEFAULT_FILTER_VALUES },
  {
    name: 'Vintage',
    className: 'sepia-[0.5] contrast-[1.1]',
    values: { ...DEFAULT_FILTER_VALUES, sepia: 50, contrast: 110 },
  },
  {
    name: 'Noir',
    className: 'grayscale contrast-[1.2]',
    values: { ...DEFAULT_FILTER_VALUES, grayscale: 100, contrast: 120 },
  },
  {
    name: 'Vibrant',
    className: 'saturate-[1.5]',
    values: { ...DEFAULT_FILTER_VALUES, saturate: 150 },
  },
  {
    name: 'Cinematic',
    className: 'contrast-[1.3] saturate-[0.9]',
    values: { ...DEFAULT_FILTER_VALUES, contrast: 130, saturate: 90 },
  },
  {
    name: 'Cyberpunk',
    className: 'hue-rotate-[120deg] saturate-[1.8]',
    values: { ...DEFAULT_FILTER_VALUES, hueRotate: 120, saturate: 180 },
  },
  {
    name: 'Fade',
    className: 'brightness-[1.1] contrast-[0.9] saturate-[0.8]',
    values: {
      ...DEFAULT_FILTER_VALUES,
      brightness: 110,
      contrast: 90,
      saturate: 80,
    },
  },
];

type AdjustmentKey =
  | 'brightness'
  | 'contrast'
  | 'saturate'
  | 'grayscale'
  | 'sepia'
  | 'blur'
  | 'invert';

const ADJUSTMENT_CONTROLS: {
  key: AdjustmentKey;
  label: string;
  min: number;
  max: number;
  unit: string;
  icon: LucideIcon;
}[] = [
  {
    key: 'brightness',
    label: 'Brightness',
    min: 20,
    max: 200,
    unit: '%',
    icon: Sun,
  },
  {
    key: 'contrast',
    label: 'Contrast',
    min: 20,
    max: 200,
    unit: '%',
    icon: Contrast,
  },
  {
    key: 'saturate',
    label: 'Saturation',
    min: 0,
    max: 200,
    unit: '%',
    icon: Droplets,
  },
  {
    key: 'grayscale',
    label: 'Grayscale',
    min: 0,
    max: 100,
    unit: '%',
    icon: Circle,
  },
  { key: 'sepia', label: 'Sepia', min: 0, max: 100, unit: '%', icon: Coffee },
  { key: 'blur', label: 'Blur', min: 0, max: 20, unit: 'px', icon: BlurIcon },
  {
    key: 'invert',
    label: 'Invert',
    min: 0,
    max: 100,
    unit: '%',
    icon: RotateCcw,
  },
];

export default function ImageEditor ({
  isEditorFullscreen,
  setIsEditorFullscreen,
  image,
  initialFile = null,
  setImage,
  setShowToolbar,
  showToolbar,
  filters,
  setFilters,
  flipH,
  flipV,
  setFlipH,
  setFlipV,
  setZoom,
  zoom,
  pan,
  setPan,
  rotation,
  setRotation,
  canvasElements,
  setCanvasElements,
}: {
  image: string | null;
  initialFile?: File | null;
  setImage: (v: string | null) => void;
  isEditorFullscreen: boolean;
  setIsEditorFullscreen: (v: boolean) => void;
  setShowToolbar: (v: boolean) => void;
  showToolbar: boolean;
  filters: typeof DEFAULT_FILTER_VALUES;
  setFilters: (v: SetStateAction<typeof DEFAULT_FILTER_VALUES>) => void;
  setFlipH: (v: SetStateAction<boolean>) => void;
  setFlipV: (v: SetStateAction<boolean>) => void;
  setZoom: (v: SetStateAction<number>) => void;
  zoom: number;
  flipV: boolean;
  flipH: boolean;
  pan: {x: number; y: number;};
  setPan: (v: SetStateAction<{x: number; y: number;}>) => void;
  rotation: number;
  setRotation: (v: SetStateAction<number>) => void;
  canvasElements: CanvasElement[];
  setCanvasElements: (v: SetStateAction<CanvasElement[]>) => void;
}) {
  const [activeTab, setActiveTab] = useState<
    'adjust' | 'filters' | 'transform' | 'crop' | 'bg'
  >('adjust');

  const [focusedAdjustment, setFocusedAdjustment] =
    useState<AdjustmentKey | null>('brightness');

  const [isPointerAdjusting, setIsPointerAdjusting] = useState(false);
  const [selectedCanvasElementId, setSelectedCanvasElementId] = useState<
    string | null
  >(null);
  const draggingElementRef = useRef<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  // Filters state
  const [imageEditingHistory, setImageEditingHistory] = useState([]);

  // Resizing states
  const [originalWidth, setOriginalWidth] = useState<number>(0);
  const [originalHeight, setOriginalHeight] = useState<number>(0);
  const [resizeWidth, setResizeWidth] = useState<number>(0);
  const [resizeHeight, setResizeHeight] = useState<number>(0);
  const [maintainAspect, setMaintainAspect] = useState<boolean>(true);

  // Background removal / Key color tolerance state
  const [bgRemoveColor, setBgRemoveColor] = useState<string>('#ffffff');
  const [bgTolerance, setBgTolerance] = useState<number>(40);
  const [bgFeather, setBgFeather] = useState<number>(0);
  const [preset, setPreset] = useState('');

  // Crop states
  const [cropBox, setCropBox] = useState({x: 10, y: 10, w: 80, h: 90}); // Percentage-based crop box
  const [isCropping, setIsCropping] = useState(false);
  const cropStartRef = useRef<{x: number; y: number;} | null>(null);
  const adjustmentStartRef = useRef<{
    y: number;
    value: number;
    key: AdjustmentKey;
  } | null>(null);
  const panStartRef = useRef<{
    x: number;
    y: number;
    startX: number;
    startY: number;
  } | null>(null);

  const [fileName, setFileName] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Format states
  const [exportFormat, setExportFormat] = useState<
    'image/png' | 'image/jpeg' | 'image/webp'
  >('image/png');

  useEffect(() => {
    if(!isEditorFullscreen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if(event.key === 'Escape') {
        setIsEditorFullscreen(false);
        setShowToolbar(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEditorFullscreen]);

  // Extract dimensions when img loads
  const handleImageLoad = () => {
    if (imgRef.current) {
      const w = imgRef.current.naturalWidth;
      const h = imgRef.current.naturalHeight;
      if (w * h > getMaxImagePixels()) {
        setImage(null);
        setFileName('');
        toast.error('This image exceeds the safe pixel limit for the current device.');
        return;
      }
      setOriginalWidth(w);
      setOriginalHeight(h);
      setResizeWidth(w);
      setResizeHeight(h);
    }
  };

  // Ensure maintain aspect ratio on resizing inputs
  const handleWidthChange = (val: number) => {
    const safeWidth = Math.max(1, Math.min(8192, Math.round(val || 1)));
    setResizeWidth(safeWidth);
    if(maintainAspect && originalWidth > 0) {
      setResizeHeight(
        Math.max(
          1,
          Math.min(
            8192,
            Math.round((safeWidth / originalWidth) * originalHeight),
          ),
        ),
      );
    }
  };

  const handleHeightChange = (val: number) => {
    const safeHeight = Math.max(1, Math.min(8192, Math.round(val || 1)));
    setResizeHeight(safeHeight);
    if(maintainAspect && originalHeight > 0) {
      setResizeWidth(
        Math.max(
          1,
          Math.min(
            8192,
            Math.round((safeHeight / originalHeight) * originalWidth),
          ),
        ),
      );
    }
  };

  const handleReset = () => {
    // if (
    //   DEFAULT_FILTER_VALUES !== filters ||
    //   rotation !== 0 ||
    //   flipH ||
    //   flipV ||
    //   zoom !== 1
    // ) {
    setFilters(DEFAULT_FILTER_VALUES);
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setZoom(1);
    setPan({x: 0, y: 0});
    if(originalWidth > 0) {
      setResizeWidth(originalWidth);
      setResizeHeight(originalHeight);
    }
    setCropBox({x: 10, y: 10, w: 80, h: 80});
    toast.success('All edits reset!');
    // }
  };

  // Run reusable pixel color-keying locally in the browser.
  const performBgRemoval = () => {
    if (!image || !imgRef.current) return;
    try {
      const processed = removeColorBackground(
        imgRef.current,
        bgRemoveColor,
        bgTolerance,
        getMaxImagePixels(),
        bgFeather,
      );
      setImage(processed.toDataURL('image/png'));
      toast.success('Color-key background removal applied.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Background removal failed.');
    }
  };

  const performTrimTransparent = () => {
    if (!image || !imgRef.current) return;
    try {
      const processed = trimTransparentCanvas(
        imgRef.current,
        1,
        getMaxImagePixels(),
      );
      setImage(processed.toDataURL('image/png'));
      toast.success('Transparent edges trimmed successfully!');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Transparent edges could not be trimmed.');
    }
  };

  // Apply crop selection through the shared browser image engine.
  const performCrop = () => {
    if (!image || !imgRef.current) return;
    const sourceW = imgRef.current.naturalWidth;
    const sourceH = imgRef.current.naturalHeight;
    try {
      const processed = cropImageToCanvas(
        imgRef.current,
        {
          x: (cropBox.x / 100) * sourceW,
          y: (cropBox.y / 100) * sourceH,
          width: (cropBox.w / 100) * sourceW,
          height: (cropBox.h / 100) * sourceH,
        },
        filterString,
        getMaxImagePixels(),
      );
      setImage(processed.toDataURL('image/png'));
      setCropBox({ x: 10, y: 10, w: 80, h: 80 });
      toast.success('Image cropped successfully!');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The browser could not process this crop.');
    }
  };

  const filterString = `
        brightness(${filters.brightness}%)
        contrast(${filters.contrast}%)
        saturate(${filters.saturate}%)
        grayscale(${filters.grayscale}%)
        sepia(${filters.sepia}%)
        hue-rotate(${filters.hueRotate}deg)
        blur(${filters.blur}px)
        invert(${filters.invert}%)
      `;

  const handleDownload = async () => {
    if(!image || !canvasRef.current || !imgRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if(!ctx) return;

    const img = imgRef.current;
    if (!img.complete || !img.naturalWidth || !img.naturalHeight) {
      toast.error('Wait for the image to finish loading before exporting.');
      return;
    }
    // Swap output dimensions for quarter-turn rotations so the image stays inside the canvas.
    const sourceWidth = Math.max(
      1,
      Math.min(8192, Math.round(resizeWidth || img.naturalWidth)),
    );
    const sourceHeight = Math.max(
      1,
      Math.min(8192, Math.round(resizeHeight || img.naturalHeight)),
    );
    if(sourceWidth * sourceHeight > getMaxImagePixels()) {
      toast.error(
        'Requested export exceeds the safe pixel limit for this device. Reduce the dimensions first.',
      );
      return;
    }
    const quarterTurn = Math.abs(rotation % 180) === 90;
    canvas.width = quarterTurn ? sourceHeight : sourceWidth;
    canvas.height = quarterTurn ? sourceWidth : sourceHeight;

    const formatLabel = exportFormat.split('/')[1] || 'png';
    try {
      if (exportFormat === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.save();
      try {
        // Setup transformation matrix inside canvas.
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        if (flipH) ctx.scale(-1, 1);
        if (flipV) ctx.scale(1, -1);
        ctx.filter = filterString;
        ctx.drawImage(
          img,
          -sourceWidth / 2,
          -sourceHeight / 2,
          sourceWidth,
          sourceHeight,
        );
        // Filters apply to the source photo only; overlays remain crisp and true-colour.
        ctx.filter = 'none';
        canvasElements.forEach((element) => {
          const x = (element.x / 100) * sourceWidth - sourceWidth / 2;
          const y = (element.y / 100) * sourceHeight - sourceHeight / 2;
          ctx.fillStyle = element.color;
          if (element.type === 'rectangle') {
            ctx.fillRect(
              x - sourceWidth * 0.08,
              y - sourceHeight * 0.06,
              sourceWidth * 0.16,
              sourceHeight * 0.12,
            );
          } else if (element.type === 'circle') {
            ctx.beginPath();
            ctx.arc(
              x,
              y,
              Math.min(sourceWidth, sourceHeight) * 0.07,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          } else {
            ctx.font = `bold ${Math.max(16, sourceWidth * 0.045)}px sans-serif`;
            ctx.fillText(element.text || 'Text', x, y, sourceWidth * 0.8);
          }
        });
      } finally {
        ctx.restore();
      }

      const blob = await canvasToBlob(canvas, exportFormat, 0.92);
      const attributedBlob = await tagImageBlob(blob);
      if (attributedBlob.type !== exportFormat) {
        throw new Error('The image metadata step changed the selected export format.');
      }
      downloadBlob(
        attributedBlob,
        `pingworld-${fileName.replace(/\\.[^/.]+$/, '') || 'img'}-${Date.now()}.${formatLabel}`,
      );
      toast.success(`Image exported as ${formatLabel.toUpperCase()} successfully!`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The browser could not prepare this image for download.');
    }
  };

  // Dynamic slider input fallback styling for extreme compatibility
  const SliderInput = ({
    label,
    min,
    max,
    value,
    unit = '',
    onChange,
    className,
  }: {
    label: string;
    min: number;
    max: number;
    value: number;
    unit?: string;
    className?: string;
    onChange: (val: number) => void;
  }) => (
    <div className={cn('space-y-1 px-2 w-full', className)}>
      <div className='flex items-center justify-between'>
        <label className='text-xs font-bold text-white/80 text-shadow-md uppercase'>
          {label}
        </label>
        <span className='text-xs font-mono'>
          {value}
          {unit}
        </span>
      </div>
      <ThemedSlider
        min={min}
        max={max}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className='w-full h-2 appearance-none cursor-pointer accent-pw-primary'
      />
    </div>
  );

  const loadImageFile = useCallback((file: File) => {
    if (classifyMediaFile(file) !== 'image') {
      toast.error('This editor accepts image files only.');
      return;
    }
    if (file.type === 'image/svg+xml' || /\\.svg$/i.test(file.name)) {
      toast.error('SVG files are not supported by this pixel editor yet. Export the SVG as PNG or WebP first.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error('Choose an image under 25 MB for in-browser editing.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (typeof result !== 'string') {
        toast.error('Could not read this image.');
        return;
      }
      const probe = new Image();
      probe.onload = () => {
        if (
          !probe.naturalWidth ||
          !probe.naturalHeight ||
          probe.naturalWidth * probe.naturalHeight > 40_000_000
        ) {
          setImage(null);
          toast.error('This image exceeds the 40-megapixel editing limit.');
          return;
        }
        setFileName(file.name);
        setImage(result);
        setIsEditorFullscreen(true);
        setCanvasElements([]);
        setFilters(DEFAULT_FILTER_VALUES);
        setRotation(0);
        setFlipH(false);
        setFlipV(false);
        setZoom(1);
        setPan({ x: 0, y: 0 });
      };
      probe.onerror = () => toast.error('This image could not be decoded.');
      probe.src = result;
    };
    reader.onerror = () => toast.error('Could not read this image.');
    reader.readAsDataURL(file);
  }, [setFileName, setImage, setIsEditorFullscreen, setCanvasElements, setFilters, setRotation, setFlipH, setFlipV, setZoom, setPan]);

  useEffect(() => {
    if (initialFile) loadImageFile(initialFile);
  }, [initialFile, loadImageFile]);

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) loadImageFile(file);
  };

  if(!image ){
    return (
      <motion.div
      initial={{opacity: 0, y: 20}}
      animate={{opacity: 1, y: 0}}
      className='relative'>
      <div
        onClick={() => document.getElementById('image-upload')?.click()}
        className='flex flex-col items-center justify-center py-20 px-3 sm:py-30 text-center border-2 border-dashed border-white/5 rounded-3xl bg-white/[0.01] hover:bg-white/[0.03] transition-colors cursor-pointer group relative'>
        <input
          id='image-upload'
          type='file'
          accept='image/*'
          onChange={handleUpload}
          className='hidden'
        />
        <div className='w-24 h-24 rounded-2xl bg-pw-surface border border-white/10 flex items-center justify-center mb-6 shadow-2xl group-hover:scale-110 transition-transform'>
          <Upload className='h-10 w-10 text-pw-primary' />
        </div>
        <h3 className='text-2xl font-bold font-display mb-2'>
          Upload an Image
        </h3>
        <p className='text-pw-muted text-xs sm:text-sm max-w-sm'>
          Drag and drop or click to pick an image. All processing
          happens in your browser for 100% privacy.
        </p>
      </div>
    </motion.div >
  )
}

  if (image)
    return (
      <div
        className={cn(
          'grid grid-cols-1 gap-2',
          !isEditorFullscreen && 'lg:grid-cols-12',
          isEditorFullscreen && 'relative h-full gap-0',
        )}>
        {isEditorFullscreen && (
            <div className='absolute right-1 top-2 z-30 flex sm:flex-row flex-col gap-1 bg-black/30 bkblur p-1 rounded-full h-fit items-center justify-evenly sm:px-2 shadow-md'>
              <Button
                variant='ghost'
                onClick={handleReset}
                className={'rounded-full'}>
                <RefreshCw className='h-4 w-4' />
              </Button>

              <Button
                variant='ghost'
                onClick={handleDownload}
                className='rounded-full'>
                <Download className='h-4 w-4' />
              </Button>

              <Button
                variant='ghost'
                className={'rounded-full'}>
                <MoreVertical className='h-4 w-4' />
              </Button>
            </div>
        )}

        {/* Main Editor Canvas Area */}
        <div
          className={cn(
            !isEditorFullscreen && 'lg:col-span-7',
            'flex flex-col gap-6',
            isEditorFullscreen && 'h-full w-full',
          )}>
          <Card
            className={cn(
              'overflow-hidden bg-pw-surface/50 border-white/5 min-h-[400px] flex items-center justify-center p-0 relative bkblur rounded-3xl',
              isEditorFullscreen &&
                'h-full min-h-0 bg-pw-surface/20 pt-2 pb-[40vh] w-full max-w-4xl place-self-center rounded-3xl',
            )}>
            <div className='top-2 w-full z-100 absolute flex justify-between px-2'>
              <Button
                variant='ghost'
                className={
                  'p-1 bg-black/40 rounded-full h-10 w-10 bkblur shadow-md border-none text-white'
                }
                onClick={() =>
                  document.getElementById('image-upload')?.click()
                }>
                <Upload className='h-10 w-10 ' />
                <input
                  id='image-upload'
                  type='file'
                  accept='image/*'
                  onChange={handleUpload}
                  className='hidden'
                />
              </Button>

              <Button
                variant='ghost'
                className={
                  !isEditorFullscreen ?
                    'p-1 bg-black/40 rounded-full h-10 w-10 bkblur border-none shadow-md text-white'
                  : 'hidden'
                }
                onClick={() => setIsEditorFullscreen(true)}>
                <Fullscreen className='h-10 w-10' />
              </Button>
            </div>

            <div
              ref={stageRef}
              className='relative max-w-full w-full h-full max-h-full flex items-center justify-center'>
              <NextImage
                ref={imgRef}
                src={image || ''}
                width={1280}
                height={900}
                unoptimized
                onLoad={handleImageLoad}
                onDoubleClick={() => {
                  if (!focusedAdjustment) return;
                  setFilters((current: any) => ({
                    ...current,
                    [focusedAdjustment]:
                      DEFAULT_FILTER_VALUES[focusedAdjustment],
                  }));
                  toast.success(
                    `${ADJUSTMENT_CONTROLS.find((item) => item.key === focusedAdjustment)?.label} reset`,
                  );
                }}
                alt='Editing Image'
                draggable={false}
                onPointerDown={(event: any) => {
                  if (activeTab === 'adjust' && focusedAdjustment) {
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    adjustmentStartRef.current = {
                      y: event.clientY,
                      value: filters[focusedAdjustment],
                      key: focusedAdjustment,
                    };
                    setIsPointerAdjusting(true);
                    return;
                  }
                  if (
                    activeTab === 'adjust' &&
                    !focusedAdjustment &&
                    zoom > 1
                  ) {
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    panStartRef.current = {
                      x: event.clientX,
                      y: event.clientY,
                      startX: pan.x,
                      startY: pan.y,
                    };
                    return;
                  }
                  if (activeTab !== 'crop') return;
                  const rect = event.currentTarget.getBoundingClientRect();
                  if (!rect.width || !rect.height) return;
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  const x = Math.max(
                    0,
                    Math.min(
                      100,
                      ((event.clientX - rect.left) / rect.width) * 100,
                    ),
                  );
                  const y = Math.max(
                    0,
                    Math.min(
                      100,
                      ((event.clientY - rect.top) / rect.height) * 100,
                    ),
                  );
                  cropStartRef.current = { x, y };
                  setCropBox({ x, y, w: 0, h: 0 });
                  setIsCropping(true);
                }}
                onPointerMove={(event: any) => {
                  const adjustmentStart = adjustmentStartRef.current;
                  if (adjustmentStart && activeTab === 'adjust') {
                    const config = ADJUSTMENT_CONTROLS.find(
                      (item) => item.key === adjustmentStart.key,
                    )!;
                    const delta =
                      Math.round(
                        ((adjustmentStart.y - event.clientY) / 3) * 2,
                      ) / 2;
                    const nextValue = Math.max(
                      config.min,
                      Math.min(config.max, adjustmentStart.value + delta),
                    );
                    setFilters((current: any) => ({
                      ...current,
                      [adjustmentStart.key]: nextValue,
                    }));
                    return;
                  }
                  const panStart = panStartRef.current;
                  if (panStart && activeTab === 'adjust') {
                    setPan({
                      x: panStart.startX + event.clientX - panStart.x,
                      y: panStart.startY + event.clientY - panStart.y,
                    });
                    return;
                  }
                  const start = cropStartRef.current;
                  if (!start || activeTab !== 'crop') return;
                  const rect = event.currentTarget.getBoundingClientRect();
                  const x = Math.max(
                    0,
                    Math.min(
                      100,
                      ((event.clientX - rect.left) / rect.width) * 100,
                    ),
                  );
                  const y = Math.max(
                    0,
                    Math.min(
                      100,
                      ((event.clientY - rect.top) / rect.height) * 100,
                    ),
                  );

                  setCropBox({
                    x: Math.min(start.x, x),
                    y: Math.min(start.y, y),
                    w: Math.abs(x - start.x),
                    h: Math.abs(y - start.y),
                  });
                }}
                onPointerUp={(event: any) => {
                  if (adjustmentStartRef.current) {
                    adjustmentStartRef.current = null;
                    setIsPointerAdjusting(false);
                    if (event.currentTarget.hasPointerCapture(event.pointerId))
                      event.currentTarget.releasePointerCapture(
                        event.pointerId,
                      );
                    return;
                  }
                  if (panStartRef.current) {
                    panStartRef.current = null;
                    if (event.currentTarget.hasPointerCapture(event.pointerId))
                      event.currentTarget.releasePointerCapture(
                        event.pointerId,
                      );
                    return;
                  }
                  if (!cropStartRef.current) return;
                  cropStartRef.current = null;
                  setIsCropping(false);
                  if (event.currentTarget.hasPointerCapture(event.pointerId))
                    event.currentTarget.releasePointerCapture(event.pointerId);
                }}
                onPointerCancel={() => {
                  adjustmentStartRef.current = null;
                  cropStartRef.current = null;
                  panStartRef.current = null;
                  setIsPointerAdjusting(false);
                  setIsCropping(false);
                }}
                className={cn(
                  'w-full max-w-full h-full rounded-lg transition-all',
                  isEditorFullscreen ?
                    'max-h-[calc(100dvh-40vh)] max-w-[96vw] rounded-xl'
                  : 'max-h-[60vh]',
                  (activeTab === 'crop' ||
                    (activeTab === 'adjust' &&
                      (focusedAdjustment || zoom > 1))) &&
                    'touch-none select-none',
                  activeTab === 'crop' && 'cursor-crosshair',
                  activeTab === 'adjust' &&
                    focusedAdjustment &&
                    'cursor-ns-resize',
                  activeTab === 'adjust' &&
                    !focusedAdjustment &&
                    zoom > 1 &&
                    'cursor-grab',
                )}
                style={{
                  filter: filterString,
                  transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg) scale(${zoom}) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
                  objectFit: 'contain',
                }}
              />

              {canvasElements.length > 0 && (
                <svg
                  className='absolute inset-0 h-full w-full overflow-visible'
                  viewBox='0 0 100 100'
                  preserveAspectRatio='none'
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg) scale(${zoom}) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
                    touchAction: 'none',
                  }}
                  onPointerMove={(event) => {
                    const id = draggingElementRef.current;
                    if (!id || !stageRef.current) return;
                    const rect = stageRef.current.getBoundingClientRect();
                    const x = Math.max(
                      0,
                      Math.min(
                        100,
                        ((event.clientX - rect.left) / rect.width) * 100,
                      ),
                    );
                    const y = Math.max(
                      0,
                      Math.min(
                        100,
                        ((event.clientY - rect.top) / rect.height) * 100,
                      ),
                    );
                    setCanvasElements((items) =>
                      items.map((item) =>
                        item.id === id ? { ...item, x, y } : item,
                      ),
                    );
                  }}
                  onPointerUp={() => {
                    draggingElementRef.current = null;
                  }}>
                  {canvasElements.map((item) => (
                    <g
                      key={item.id}
                      onPointerDown={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setSelectedCanvasElementId(item.id);
                        draggingElementRef.current = item.id;
                        event.currentTarget.ownerSVGElement?.setPointerCapture(
                          event.pointerId,
                        );
                      }}
                      style={{ cursor: 'move', pointerEvents: 'all' }}>
                      {item.type === 'rectangle' ?
                        <rect
                          x={item.x - 8}
                          y={item.y - 6}
                          width='16'
                          height='12'
                          rx='1.5'
                          fill={item.color}
                          stroke='white'
                          strokeWidth='0.5'
                        />
                      : item.type === 'circle' ?
                        <circle
                          cx={item.x}
                          cy={item.y}
                          r='7'
                          fill={item.color}
                          stroke='white'
                          strokeWidth='0.5'
                        />
                      : <text
                          x={item.x}
                          y={item.y}
                          fill={item.color}
                          stroke='white'
                          strokeWidth='0.2'
                          fontSize='6'
                          fontWeight='bold'>
                          {item.text || 'Text'}
                        </text>
                      }
                    </g>
                  ))}
                </svg>
              )}

              {activeTab === 'adjust' &&
                focusedAdjustment &&
                (() => {
                  const control = ADJUSTMENT_CONTROLS.find(
                    (item) => item.key === focusedAdjustment,
                  )!;
                  const Icon = control.icon;
                  return (
                    <div
                      className={cn(
                        'absolute top-0 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full border border-white/5 bg-black/65 px-3 py-1.5 text-xs text-white shadow-lg bkblur transition-opacity',
                        isPointerAdjusting ? 'opacity-100' : 'opacity-75',
                      )}>
                      <Icon className='h-3.5 w-3.5 text-pw-primary' />
                      <span>{control.label}</span>
                      <span className='font-mono tabular-nums'>
                        {filters[focusedAdjustment]}
                        {control.unit}
                      </span>
                    </div>
                  );
                })()}

              {!isEditorFullscreen ||
                (isEditorFullscreen && !showToolbar && (
                  <motion.div
                    exit={{ y: 5, opacity: 0 }}
                    initial={{ y: 5, opacity: 0 }}
                    animate={{ y: 1, opacity: 1 }}
                    className={cn(
                      'absolute z-10 flex items-center gap-1 rounded-full border border-white/5 bg-black/60 text-white shadow-lg backdrop-blur-md',
                      isEditorFullscreen ? 'bottom-2 px-2' : 'right-1',
                    )}
                    aria-label='Image zoom controls'>
                    <button
                      type='button'
                      aria-label='Zoom out'
                      title='Zoom out'
                      disabled={zoom <= 0.5}
                      onClick={() =>
                        setZoom((value: number) =>
                          Math.max(0.5, Math.round((value - 0.25) * 100) / 100),
                        )
                      }
                      className='grid h-8 w-8 place-items-center rounded-full hover:bg-white/10 disabled:opacity-40'>
                      <ZoomOut className='h-4 w-4' />
                    </button>
                    <button
                      type='button'
                      aria-label='Reset zoom'
                      title='Reset zoom'
                      onClick={() => {
                        setZoom(1);
                        setPan({ x: 0, y: 0 });
                      }}
                      className='min-w-12 px-1 text-[10px] font-mono tabular-nums hover:text-pw-primary'>
                      {Math.round(zoom * 100)}%
                    </button>
                    <button
                      type='button'
                      aria-label='Zoom in'
                      title='Zoom in'
                      disabled={zoom >= 3}
                      onClick={() =>
                        setZoom((value) =>
                          Math.min(3, Math.round((value + 0.25) * 100) / 100),
                        )
                      }
                      className='grid h-8 w-8 place-items-center rounded-full hover:bg-white/10 disabled:opacity-40'>
                      <ZoomIn className='h-4 w-4' />
                    </button>
                  </motion.div>
                ))}
              {/* Visual Crop Guide overlay when crop tab is active */}
              {activeTab === 'crop' && (
                <div
                  className='absolute border-2 border-dashed border-pw-primary bg-pw-primary/10 rounded'
                  style={{
                    left: `${cropBox.x}%`,
                    top: `${cropBox.y}%`,
                    width: `${cropBox.w}%`,
                    height: `${cropBox.h}%`,
                    pointerEvents: 'none',
                  }}>
                  <div className='absolute -top-2 -left-2 w-4 h-4 bg-pw-primary rounded-full' />
                  <div className='absolute -top-2 -right-2 w-4 h-4 bg-pw-primary rounded-full' />
                  <div className='absolute -bottom-2 -left-2 w-4 h-4 bg-pw-primary rounded-full' />
                  <div className='absolute -bottom-2 -right-2 w-4 h-4 bg-pw-primary rounded-full' />
                </div>
              )}

              <canvas
                ref={canvasRef}
                className='hidden'
              />
            </div>
          </Card>
        </div>

        {/* Sidebar Controls */}
        <div
          className={cn(
            !isEditorFullscreen && 'lg:col-span-5',
            'flex flex-col gap-4 flex-1',
            isEditorFullscreen &&
              'fixed inset-x-0 bottom-0 z-20 h-fit max-h-[45vh] gap-2 px-2 bg-transparent pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 w-full max-w-[800px] left-1/2 -translate-x-1/2',
          )}>
          {isEditorFullscreen && showToolbar && (
            <motion.div
              exit={{ y: 5, opacity: 0 }}
              initial={{ y: 5, opacity: 0 }}
              animate={{ y: 1, opacity: 1 }}
              className={cn(
                'absolute z-50 flex items-center gap-1 rounded-full border border-white/5 bg-black/60 text-white shadow-lg backdrop-blur-md bkblur top-[-35px]',
              )}
              aria-label='Image zoom controls'>
              <button
                type='button'
                aria-label='Zoom out'
                title='Zoom out'
                disabled={zoom <= 0.5}
                onClick={() =>
                  setZoom((value: number) =>
                    Math.max(0.5, Math.round((value - 0.25) * 100) / 100),
                  )
                }
                className='grid h-8 w-8 place-items-center rounded-full hover:bg-white/10 disabled:opacity-40'>
                <ZoomOut className='h-4 w-4' />
              </button>
              <button
                type='button'
                aria-label='Reset zoom'
                title='Reset zoom'
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className='min-w-12 px-1 text-[10px] font-mono tabular-nums hover:text-pw-primary'>
                {Math.round(zoom * 100)}%
              </button>
              <button
                type='button'
                aria-label='Zoom in'
                title='Zoom in'
                disabled={zoom >= 3}
                onClick={() =>
                  setZoom((value) =>
                    Math.min(3, Math.round((value + 0.25) * 100) / 100),
                  )
                }
                className='grid h-8 w-8 place-items-center rounded-full hover:bg-white/10 disabled:opacity-40'>
                <ZoomIn className='h-4 w-4' />
              </button>
            </motion.div>
          )}

          {isEditorFullscreen && (
            <Button
              onClick={() => setShowToolbar(!showToolbar)}
              variant='outline'
              className='absolute top-[-45px] z-50 right-1 p-1 w-12 h-10 bg-pw-surface/10 bkblur items-center flex shadow-md rounded-full border border-white/5 bg-black/60 text-white shadow-lg shadow-pw-primary/20 backdrop-blur-md'>
              <ChevronDown
                className={cn('h-12 w-12', !showToolbar && 'rotate-180')}
              />
            </Button>
          )}

          <div
            className='flex gap-1 bg-black/8 border border-white/5 rounded-3xl overflow-x-auto scrollable-row items-center bkblur p-0.5 shadow-md text-shadow-md w-full max-w-2xl place-self-center'
            style={{ paddingBottom: 0.5, gap: 0 }}>
            {[
              { title: 'Adjust', icon: Scaling, id: 'adjust' },
              { title: 'Filters', icon: Palette, id: 'filters' },
              { title: 'Transform', icon: RotateCw, id: 'transform' },
              { title: 'Crop', icon: Scissors, id: 'crop' },
              { title: 'BG Tools', icon: Eraser, id: 'bg' },
            ].map((btn, i) => (
              <Button
                key={i + btn.id}
                variant='ghost'
                onClick={() => {
                  setActiveTab(btn.id as any);
                  !showToolbar && setShowToolbar(true);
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

          {showToolbar && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}>
              <Card
                className={cn(
                  'p-2 flex flex-col gap-1 rounded-[30px] pb-4',
                  isEditorFullscreen ?
                    'border-0 border-none bg-black/5 bkblur max-h-[30vh] overflow-y-auto flex-1 no-scrollbar shadow-lg backdrop-blur-md'
                  : 'bg-card',
                )}>
                {activeTab === 'adjust' && (
                  <div className='space-y-2 flex items-center flex-col max-w-full relative pb-2'>
                    <div
                      className={cn(
                        'flex items-center justify-between w-full max-w-[100%] gap-1 scrollable-row shrink-0 flex-1',
                        !isEditorFullscreen &&
                          'border border-white/5 bg-white/[0.03] rounded-[26px] p-1',
                      )}
                      role='group'
                      aria-label='Image adjustments'>
                      {ADJUSTMENT_CONTROLS.map(({ key, label, icon: Icon }) => (
                        <button
                          key={key}
                          type='button'
                          title={`${label} (double-click image to reset)`}
                          aria-label={label}
                          aria-pressed={focusedAdjustment === key}
                          onClick={() =>
                            setFocusedAdjustment((current) =>
                              current === key ? null : key,
                            )
                          }
                          className={cn(
                            'flex h-12 w-12 items-center justify-center rounded-full transition-all shrink-0',
                            focusedAdjustment === key ?
                              'bg-pw-primary text-white shadow-sm shadow-pw-primary/10'
                            : 'text-white/80 hover:bg-white/10 hover:text-white',
                          )}>
                          <Icon className='h-6 w-6' />
                        </button>
                      ))}
                    </div>

                    {focusedAdjustment ?
                      (() => {
                        const activeKey = focusedAdjustment;
                        const control = ADJUSTMENT_CONTROLS.find(
                          (item) => item.key === activeKey,
                        )!;
                        return (
                          <>
                            <SliderInput
                              label={control.label}
                              min={control.min}
                              max={control.max}
                              value={filters[activeKey]}
                              unit={control.unit}
                              onChange={(value) =>
                                setFilters((current) => ({
                                  ...current,
                                  [activeKey]: value,
                                }))
                              }
                            />
                            <p className='text-[10px] text-pw-muted select-none'>
                              Drag on the image to adjust; double-tap to reset
                              this value.
                            </p>
                          </>
                        );
                      })()
                    : <p className='text-[10px] mt-5 text-pw-muted px-2 text-center'>
                        No adjustment selected. Choose an icon to edit, or use
                        the zoom controls and drag the zoomed image to pan.
                      </p>
                    }
                    {!isEditorFullscreen && (
                      <Button
                        variant='ghost'
                        onClick={handleReset}
                        className='w-fit px-5 h-10 rounded-full ring-0 bg-pw-danger/10 text-pw-danger hover:bg-pw-danger/20 mt-4'>
                        <RefreshCw className='h-4 w-4 mr-2' /> Reset Edits
                      </Button>
                    )}

                    <div className='flex flex-wrap items-center gap-2 border-t border-white/10 pt-2 w-full'>
                      <span className='mr-1 text-[10px] font-bold uppercase tracking-wider text-pw-muted'>
                        Elements
                      </span>
                      {(['rectangle', 'circle', 'text'] as const).map(
                        (type) => (
                          <Button
                            key={type}
                            type='button'
                            variant='outline'
                            className='h-8 gap-1 text-xs rounded-2xl px-3 items-center justify-between flex bg-pw-primary/15 bkblur'
                            onClick={() => {
                              const text =
                                type === 'text' ?
                                  window
                                    .prompt(
                                      'Text to place on the image',
                                      'Your text',
                                    )
                                    ?.slice(0, 200)
                                : undefined;
                              if (type === 'text' && !text) return;
                              const newId = crypto.randomUUID();
                              setCanvasElements((items) => [
                                ...items,
                                {
                                  id: newId,
                                  type,
                                  x: 50,
                                  y: 50,
                                  color: '#f97316',
                                  text,
                                },
                              ]);
                              setSelectedCanvasElementId(newId);
                              toast.success(
                                `${type === 'text' ? 'Text' : type} added. Drag it into position.`,
                              );
                            }}>
                            {type == 'circle' ?
                              <Circle className='h-3.5 w-3.5' />
                            : type === 'rectangle' ?
                              <Square className='h-3.5 w-3.5' />
                            : <Plus className='h-3.5 w-3.5' />}
                            {type}
                          </Button>
                        ),
                      )}
                      {selectedCanvasElementId &&
                        canvasElements.some(
                          (item) => item.id === selectedCanvasElementId,
                        ) && (
                          <>
                            <input
                              aria-label='Selected element color'
                              type='color'
                              className='h-8 w-9 rounded border-0 bg-transparent p-0'
                              value={
                                canvasElements.find(
                                  (item) => item.id === selectedCanvasElementId,
                                )?.color || '#f97316'
                              }
                              onChange={(event) =>
                                setCanvasElements((items) =>
                                  items.map((item) =>
                                    item.id === selectedCanvasElementId ?
                                      { ...item, color: event.target.value }
                                    : item,
                                  ),
                                )
                              }
                            />
                            <Button
                              type='button'
                              variant='ghost'
                              className='h-8 px-2 text-xs text-pw-danger'
                              onClick={() => {
                                setCanvasElements((items) =>
                                  items.filter(
                                    (item) =>
                                      item.id !== selectedCanvasElementId,
                                  ),
                                );
                                setSelectedCanvasElementId(null);
                              }}>
                              <Trash2 className='mr-1 h-3.5 w-3.5' />
                              Remove
                            </Button>
                          </>
                        )}
                    </div>
                  </div>
                )}

                {activeTab === 'filters' && (
                  <div className='flex items-center h-30 shrink-0 w-full gap-3 scrollable-row'>
                    {PRESET_FILTERS.map((f) => (
                      <button
                        key={f.name}
                        onClick={() => setFilters(f.values)}
                        className={cn(
                          'flex flex-col items-center gap-1 p-1 rounded-2xl border border-white/5 bg-white/5 hover:border-pw-primary/50 transition-all group h-30',
                          JSON.stringify(filters) ===
                            JSON.stringify(f.values) &&
                            'border-pw-primary bg-pw-primary/10 shadow-lg shadow-pw-primary',
                        )}>
                        <div className='w-28 h-full aspect-video rounded-xl overflow-hidden relative'>
                          <NextImage
                            src={image || ''}
                            alt={f.name}
                            width={640}
                            height={360}
                            unoptimized
                            className={cn(
                              'w-full h-full object-cover',
                              f.className,
                            )}
                          />
                          {JSON.stringify(filters) ===
                            JSON.stringify(f.values) && (
                            <div className='absolute inset-0 bg-pw-primary/20 flex items-center justify-center'>
                              <Check className='h-6 w-6 text-white' />
                            </div>
                          )}
                        </div>
                        <span className='text-xs font-medium'>{f.name}</span>
                      </button>
                    ))}
                  </div>
                )}

                {activeTab === 'transform' && (
                  <div className='space-y-4'>
                    <div className='flex flex-wrap gap-2'>
                      <Button
                        variant='outline'
                        onClick={() => setRotation((prev) => (prev + 90) % 360)}
                        className='h-10 border-white/5 bg-pw-surface/80 hover:bg-pw-primary/90 bkblur flex items-center justify-center gap-2 rounded-full px-4'>
                        <RotateCw className='h-4 w-4' /> Rotate 90°
                      </Button>
                      <Button
                        variant='outline'
                        onClick={() => setFlipH((prev) => !prev)}
                        className={cn(
                          'h-10 border-white/5 bg-pw-surface/80 hover:bg-pw-primary/90 bkblur flex items-center justify-center gap-2 rounded-full px-4',
                          flipH && 'bg-pw-primary/40 border-pw-primary',
                        )}>
                        <FlipHorizontal className='h-4 w-4' /> Flip H
                      </Button>
                      <Button
                        variant='outline'
                        onClick={() => setFlipV((prev) => !prev)}
                        className={cn(
                          'h-10 border-white/10 bg-pw-surface/80 hover:bg-pw-primary/90 bkblur flex items-center justify-center gap-2 rounded-full px-4',
                          flipV && 'bg-pw-primary/40 border-pw-primary',
                        )}>
                        <FlipVertical className='h-4 w-4' /> Flip V
                      </Button>
                    </div>

                    <div className='divider my-2' />

                    <div className='space-y-2'>
                      <p className='text-xs font-bold text-white/80 uppercase text-shadow-md'>
                        Image Resizing
                      </p>
                      <select
                        value={preset}
                        aria-label='Resize preset'
                        defaultValue=''
                        onChange={(e) => {
                          const preset = e.target.value;
                          setPreset(preset);
                          if (preset === 'original') {
                            setResizeWidth(originalWidth);
                            setResizeHeight(originalHeight);
                          } else if (preset) {
                            const [width, height] = preset
                              .split('x')
                              .map(Number);
                            if (
                              maintainAspect &&
                              originalWidth &&
                              originalHeight
                            ) {
                              const scale = Math.min(
                                width / originalWidth,
                                height / originalHeight,
                              );
                              setResizeWidth(
                                Math.max(1, Math.round(originalWidth * scale)),
                              );
                              setResizeHeight(
                                Math.max(1, Math.round(originalHeight * scale)),
                              );
                            } else {
                              setResizeWidth(width);
                              setResizeHeight(height);
                            }
                          }
                          e.currentTarget.value = '';
                        }}
                        className='h-9 w-full rounded-lg border border-white/10 bg-pw-surface px-3 text-xs text-white focus:border-pw-primary focus:outline-none cursor-pointer'>
                        <option
                          value=''
                          disabled>
                          Quick size preset…
                        </option>
                        <option value='original'>
                          Original · {originalWidth} × {originalHeight}
                        </option>
                        <option value='512x512'>
                          Avatar · 512 × 512 (fit)
                        </option>
                        <option value='1080x1080'>
                          Social square · 1080 × 1080 (fit)
                        </option>
                        <option value='1280x720'>HD · 1280 × 720 (fit)</option>
                        <option value='1920x1080'>
                          Full HD · 1920 × 1080 (fit)
                        </option>
                      </select>
                      <div className='grid grid-cols-2 gap-4'>
                        <div>
                          <label className='text-[10px] text-pw-muted font-bold block mb-1'>
                            WIDTH (PX)
                          </label>
                          <Input
                            type='number'
                            min={1}
                            max={8192}
                            value={resizeWidth}
                            onChange={(e) =>
                              handleWidthChange(Number(e.target.value))
                            }
                            className='glass bkblur border-white/10 h-10 animate-none'
                          />
                        </div>
                        <div>
                          <label className='text-[10px] text-pw-muted font-bold block mb-1'>
                            HEIGHT (PX)
                          </label>
                          <Input
                            type='number'
                            min={1}
                            max={8192}
                            value={resizeHeight}
                            onChange={(e) =>
                              handleHeightChange(Number(e.target.value))
                            }
                            className='glass bkblur border-white/10 h-10 animate-none'
                          />
                        </div>
                      </div>
                      <label className='flex items-center gap-2 text-xs text-pw-muted cursor-pointer w-fit select-none'>
                        <input
                          type='checkbox'
                          checked={maintainAspect}
                          onChange={(e) => setMaintainAspect(e.target.checked)}
                          className='rounded border-white/10 bg-white/5 h-4 w-4 accent-pw-primary'
                        />
                        Lock Aspect Ratio
                      </label>
                    </div>

                    <div className='space-y-2 pt-4 border-t border-white/5'>
                      <p className='text-xs font-bold text-pw-muted uppercase'>
                        Export Format
                      </p>
                      <select
                        aria-label='Export image format'
                        value={exportFormat}
                        onChange={(e) =>
                          setExportFormat(e.target.value as typeof exportFormat)
                        }
                        className='h-10 w-full rounded-lg border border-white/10 bg-pw-surface px-3 text-xs font-semibold text-white focus:border-pw-primary focus:outline-none bkblur'>
                        <option value='image/png'>
                          PNG · lossless transparency
                        </option>
                        <option value='image/jpeg'>
                          JPEG · smaller photos
                        </option>
                        <option value='image/webp'>
                          WebP · compact modern image
                        </option>
                      </select>
                    </div>
                  </div>
                )}

                {activeTab === 'crop' && (
                  <div className='space-y-4 p-1'>
                    <p className='text-xs text-white/80 mb-2 uppercase font-bold tracking-widest p-1'>
                      Image Crop
                    </p>

                    <div className='space-y-4 mt-5'>
                      <SliderInput
                        label='Crop X Position'
                        min={0}
                        max={80}
                        value={cropBox.x}
                        unit='%'
                        onChange={(val) => setCropBox({ ...cropBox, x: val })}
                      />
                      <SliderInput
                        label='Crop Y Position'
                        min={0}
                        max={80}
                        value={cropBox.y}
                        unit='%'
                        onChange={(val) => setCropBox({ ...cropBox, y: val })}
                      />
                      <SliderInput
                        label='Crop Width'
                        min={10}
                        max={100 - cropBox.x}
                        value={cropBox.w}
                        unit='%'
                        onChange={(val) => setCropBox({ ...cropBox, w: val })}
                      />
                      <SliderInput
                        label='Crop Height'
                        min={10}
                        max={100 - cropBox.y}
                        value={cropBox.h}
                        unit='%'
                        onChange={(val) => setCropBox({ ...cropBox, h: val })}
                      />
                      <div className='mt-4 flex items-center gap-2 justify-evenly flex-wrap'>
                        <Button
                          onClick={performCrop}
                          className='flex-1 btn-primary h-10 gap-2'>
                          <CropIcon className='h-4 w-4' /> Apply Selected Crop
                        </Button>

                        <Button className='btn-secondary h-10 rounded-full' title='Undo Crop'>
                          <Undo2/>
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'bg' && (
                  <div className='space-y-4 p-1'>
                    <p className='text-xs text-white/80 mb-2 uppercase font-bold tracking-widest p-1'>
                      Background Eraser
                    </p>

                    {/* Add a picker functionality here */}
                    <div className='space-y-4'>
                      <div className='flex items-center gap-3'>
                        <div className='flex-1'>
                          <label className='text-xs text-white/80 font-bold block mb-1'>
                            Target Eraser Color
                          </label>
                          <div className='flex gap-2'>
                            <input
                              type='color'
                              value={bgRemoveColor}
                              onChange={(e) => setBgRemoveColor(e.target.value)}
                              className='w-10 h-10 rounded cursor-pointer border-none bg-transparent'
                            />
                            <Input
                              value={bgRemoveColor}
                              onChange={(e) => setBgRemoveColor(e.target.value)}
                              className='bg-white/5 border-white/10 h-10 text-xs font-mono bkblur'
                            />
                          </div>
                        </div>
                      </div>

                      <SliderInput
                        label='Color Match Tolerance'
                        min={10}
                        max={150}
                        value={bgTolerance}
                        onChange={(val) => setBgTolerance(val)}
                      />

                      <SliderInput
                        label='Edge Feather'
                        min={0}
                        max={50}
                        value={bgFeather}
                        onChange={(val) => setBgFeather(val)}
                      />

                      <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4'>
                        <Button
                          onClick={performBgRemoval}
                          className='w-full btn-primary h-11 gap-2'>
                          <Eraser className='h-4 w-4' /> Apply Color Key
                        </Button>
                        <Button
                          onClick={performTrimTransparent}
                          variant='outline'
                          className='w-full h-11 gap-2'>
                          Trim Transparent Edges
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            </motion.div>
          )}
          {!isEditorFullscreen && (
            <div className='bg-white/5 border border-white/5 rounded-2xl p-3 sm:p-6'>
              <h4 className='text-sm font-bold flex items-center gap-2 mb-4'>
                <Layers className='h-4 w-4 text-pw-secondary' /> Active Image
                Specs
              </h4>
              <div className='space-y-3'>
                <div className='flex justify-between text-xs'>
                  <span className='text-pw-muted'>Original Specs</span>
                  <span className='text-pw-success font-mono'>
                    {originalWidth} x {originalHeight} px
                  </span>
                </div>
                <div className='flex justify-between text-xs'>
                  <span className='text-pw-muted'>Target Output</span>
                  <span className='text-pw-success font-mono'>
                    {resizeWidth} x {resizeHeight} px
                  </span>
                </div>
                <div className='flex justify-between text-xs'>
                  <span className='text-pw-muted'>Output Format</span>
                  <span className='text-pw-success font-mono uppercase'>
                    {exportFormat.split('/')[1] || 'png'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
}

export { DEFAULT_FILTER_VALUES };
