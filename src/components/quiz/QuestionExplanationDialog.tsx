'use client';

import { capFirst } from '@/lib/utils';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';

export type QuestionExplanationPlacement = 'in-result' | 'in-question' | 'disable';

interface QuestionExplanationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  questionType?: string;
  questionText?: string;
  draft: string;
  onDraftChange: (value: string) => void;
  placement: QuestionExplanationPlacement;
  onPlacementChange: (value: QuestionExplanationPlacement) => void;
  onSave: () => void;
}

export default function QuestionExplanationDialog({
  open,
  onOpenChange,
  questionType,
  questionText,
  draft,
  onDraftChange,
  placement,
  onPlacementChange,
  onSave,
}: QuestionExplanationDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='w-[96vw] max-w-xl max-h-[90dvh] overflow-y-auto border-white/10 bg-pw-surface/60 bkblur backdrop-blur-md text-pw-text sm:rounded-2xl'>
        <DialogHeader className='pt-2'>
          <DialogTitle>Question explanation</DialogTitle>
          <DialogDescription>
            Write explanation/guidance for this question and choose where
            takers see it.
          </DialogDescription>
        </DialogHeader>
        <div className='space-y-3'>
          <div className='text-xs mb-3'>
            <p className='mb-1 w-fit text-center text-xs uppercase px-2 rounded-full bg-pw-cyan bkblur text-black'>
              {capFirst(questionType?.replaceAll('_', ' '))}
            </p>
            <p className='font-semibold'>
              {questionText || 'Untitled question'}
            </p>
          </div>
          <textarea
            autoFocus
            rows={7}
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            placeholder='Explain the reasoning or provide learning context...'
            className='w-full resize-y rounded-xl border border-white/10 bg-white/5 p-2 text-sm outline-none focus:border-pw-cyan'
          />
          <label className='block text-xs font-semibold text-pw-muted'>
            Display correct explanation
            <select
              value={placement}
              onChange={(event) =>
                onPlacementChange(event.target.value as QuestionExplanationPlacement)
              }
              className='mt-1 block h-10 w-full rounded-xl border border-white/10 bg-pw-surface px-3 text-sm text-pw-text'>
              <option value='in-question'>In Question</option>
              <option value='in-result'>In Result</option>
              <option value='disable'>Disable</option>
            </select>
          </label>
        </div>
        <DialogFooter className='rounded-2xl'>
          <Button variant='ghost' onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={onSave}>Save explanation</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
