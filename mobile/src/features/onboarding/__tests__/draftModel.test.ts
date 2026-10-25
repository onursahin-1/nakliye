import type { DocumentSlot, OnboardingView } from '@/features/onboarding/api';
import { draftActions, evaluateDraft, initialDraft, planSubmission } from '@/features/onboarding/draftModel';
import { sampleDocument, sampleOnboarding } from '@/test/fetchMock';

const view = sampleOnboarding() as OnboardingView;
const [license, src, adr] = view.documents as DocumentSlot[];
const photo = { uri: 'file:///a.jpg', name: 'a.jpg', mimeType: 'image/jpeg' };

describe('draftModel', () => {
  it('needs both sides and a date for the license', () => {
    let draft = draftActions.setFile(initialDraft(license), 0, photo);
    expect(evaluateDraft(license, draft).ready).toBe(false);

    draft = draftActions.setFile(draft, 1, photo);
    draft = draftActions.setDate(draft, '12.08.2031');

    const state = evaluateDraft(license, draft);
    expect(state.ready).toBe(true);
    expect(state.validUntil).toBe('2031-08-12');
    expect(state.pickedFiles).toHaveLength(2);
  });

  it('cannot mark the license as without expiry', () => {
    const draft = draftActions.toggleNoExpiry(draftActions.setFile(draftActions.setFile(initialDraft(license), 0, photo), 1, photo));

    expect(evaluateDraft(license, draft).ready).toBe(false);
  });

  it('sends no date for SRC marked without expiry', () => {
    const draft = draftActions.toggleNoExpiry(draftActions.setFile(initialDraft(src), 0, photo));

    expect(evaluateDraft(src, draft)).toMatchObject({ ready: true, validUntil: null });
  });

  it('plans uploads, missing and incomplete documents', () => {
    const drafts = {
      src: draftActions.toggleNoExpiry(draftActions.setFile(initialDraft(src), 0, photo)),
      adr: draftActions.setDate(initialDraft(adr), '14.12.2035'),
    };

    const plan = planSubmission(view, drafts);

    expect(plan.uploads.map((u) => u.type)).toEqual(['src']);
    expect(plan.missing).toEqual(['driverLicense']);
    expect(plan.incomplete).toEqual(['adr']);
  });

  it('treats uploaded documents as done and rejected ones as missing', () => {
    const withDocs = {
      ...view,
      documents: [
        { ...license, current: sampleDocument('driverLicense') },
        { ...src, current: sampleDocument('src', { status: 'rejected' }) },
        adr,
      ],
    } as OnboardingView;

    expect(planSubmission(withDocs, {})).toEqual({ uploads: [], missing: ['src'], incomplete: [] });
  });

  it('cancels a change back to the uploaded document', () => {
    const changing = draftActions.startChange(src);
    expect(changing.changing).toBe(true);

    expect(draftActions.clear(src).changing).toBe(false);
  });
});
