// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
export const blogStrings = {
  title: 'Blog',
  metaDescription: 'Debate tips and news explainers from the DebateRizz council.',
  loadError: 'We could not load the blog. Please try again.',
  empty: 'No posts yet. Check back soon.',
  readMore: (title: string) => `Read: ${title}`,
  pageLabel: 'Blog pages',
  previous: 'Previous',
  next: 'Next',
  pageOf: (p: number, total: number) => `Page ${p} of ${total}`,
  published: (date: string) => `Published ${date}`,
  notFound: 'We could not find that post.',
  backToBlog: 'Back to the blog',
  byCouncil: 'From the DebateRizz council',

  writeTitle: 'Write a blog post',
  writeIntro:
    'Debate tips and news explainers. A different council member reads it before it goes public. Do not use student names or photos.',
  titleLabel: 'Title',
  bodyLabel: 'Post',
  bodyHint: 'Use ## for headings and - for lists. Plain text only.',
  titleProblem: 'The title needs 1 to 120 characters.',
  bodyProblem: 'The post needs some text, and at most 20,000 characters.',
  send: 'Send for review',
  sent: 'Thank you! Your post is with a second council member.',
  sendError: 'We could not send your post. Please try again.',
};
