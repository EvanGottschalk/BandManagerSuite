import { describe, expect, it } from 'vitest';
import { BAND_CONTEXT_LABELS, BIO_LENGTH_GUIDANCE, BIO_MODE_INSTRUCTIONS } from '@config/ai_prompts';
import { buildBioPrompt } from '@/server/ai/bio';
import { buildBandContext, type BandContextInput } from '@/server/ai/context';

const BAND: BandContextInput = {
  name: 'Night Delay',
  tagline: null,
  genres: ['synth-pop', 'darkwave'],
  location: null,
  formedYear: 2019,
  influences: null,
  goals: null,
  bioShort: 'Existing short bio.',
  bioLong: null,
  members: [
    { name: 'A', role: 'Vocals' },
    { name: 'B', role: null },
  ],
};

describe('buildBandContext', () => {
  it('includes the facts the band entered and marks the rest as not provided', () => {
    const text = buildBandContext(BAND, { includeBios: false });
    expect(text).toContain(`${BAND_CONTEXT_LABELS.name}: Night Delay`);
    expect(text).toContain(`${BAND_CONTEXT_LABELS.genres}: synth-pop, darkwave`);
    expect(text).toContain(`${BAND_CONTEXT_LABELS.formedYear}: 2019`);
    expect(text).toContain(`${BAND_CONTEXT_LABELS.members}: A (Vocals), B`);
    expect(text).toContain(`${BAND_CONTEXT_LABELS.location}: ${BAND_CONTEXT_LABELS.notProvided}`);
    expect(text).not.toContain('Existing short bio.');
  });

  it('includes current bios only when asked', () => {
    expect(buildBandContext(BAND, { includeBios: true })).toContain('Existing short bio.');
  });
});

describe('buildBioPrompt', () => {
  it('asks for a new bio using the band facts', () => {
    const prompt = buildBioPrompt(BAND, 'short', 'write', '');
    expect(prompt).toContain(BIO_MODE_INSTRUCTIONS.write);
    expect(prompt).toContain(BIO_LENGTH_GUIDANCE.short);
    expect(prompt).toContain('Existing short bio.');
  });

  it('includes the draft under edit when tightening', () => {
    const prompt = buildBioPrompt(BAND, 'long', 'tighten', 'My draft bio');
    expect(prompt).toContain(BIO_MODE_INSTRUCTIONS.tighten);
    expect(prompt).toContain(BIO_LENGTH_GUIDANCE.long);
    expect(prompt).toContain(`${BAND_CONTEXT_LABELS.existingBio}\nMy draft bio`);
  });
});
