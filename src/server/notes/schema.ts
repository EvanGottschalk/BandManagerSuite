import { z } from 'zod';
import { MANAGER_NOTE_KINDS, MANAGER_NOTE_LIMITS } from '@config/ai';
import { VALIDATION_COPY } from '@config/copy';

export const noteFormSchema = z.object({
  kind: z.enum(MANAGER_NOTE_KINDS, VALIDATION_COPY.generic),
  text: z
    .string()
    .trim()
    .min(1, VALIDATION_COPY.noteTextRequired)
    .max(MANAGER_NOTE_LIMITS.textMaxLength, VALIDATION_COPY.tooLong),
});

export const NOTE_FORM_FIELDS = ['kind', 'text'] as const;
export type NoteFormField = (typeof NOTE_FORM_FIELDS)[number];

export type NoteFormState = {
  fieldErrors?: Partial<Record<NoteFormField, string>>;
  formError?: string;
  values?: Record<NoteFormField, string>;
  savedAt?: number;
};

export type ManagerNoteView = {
  id: string;
  kind: (typeof MANAGER_NOTE_KINDS)[number];
  text: string;
  updatedAt: string;
};
