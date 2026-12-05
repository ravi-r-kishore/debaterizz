// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
import type { UrlProblem } from './evidence';

export const pasteStrings = {
  // evidence
  listLabel: 'Your sources',
  remove: 'Remove',
  titleLabel: 'Title of the source',
  titleNeeded: 'Please type a title. We do not open links, so the title comes from you.',
  linkLabel: 'Link',
  linkHint: 'Starts with https://. We never open your link; readers can.',
  showsLabel: 'What it shows, in one line',
  typeLabel: 'Type',
  typeNews: 'News',
  typeStudy: 'Study',
  typeOfficial: 'Official',
  typeOther: 'Other',
  add: 'Add this source',
  urlProblem: {
    empty: 'Please add a link.',
    not_https: 'Links must start with https://',
    invalid: 'That does not look like a web address we can use. Check it and try again.',
    blocked: 'The council has blocked this website, so it cannot be used as a source.',
  } satisfies Record<UrlProblem, string>,

  // paste
  imagesRemoved: 'Pictures were taken out. Only text, lists, bold, italic and links are kept.',
  pasteWhole: 'Paste a whole document',
  pasteWholeHelp:
    'Paste your document into the box. We will split it by its headings. Please check each part and choose where it goes.',
  pasteBoxLabel: 'Paste your document here',
  partHeading: (h: string | null) => (h ? `Part: ${h}` : 'Part before the first heading'),
  chooseSection: 'Put this in',
  skipPart: 'Leave this part out',
  addParts: 'Add the checked parts',
  appendNote: 'Parts are added after what you already wrote in that section.',
  nothingFound: 'We could not find any text in what you pasted.',
  close: 'Close',
};
