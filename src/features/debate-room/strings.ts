// Every user-visible word for this feature, kept in one place so the app can be translated later.
// Change wording here, never inside a component.
import { chatStrings } from '../chat/chat';
import { pollStrings } from '../poll/debatePoll';
import { poiStrings } from '../timer/poi';
import { timerStrings } from '../timer/sharedTimer';

const sideName = (side: 'prop' | 'opp') => (side === 'prop' ? 'Proposition' : 'Opposition');
const sideLetter = (side: 'prop' | 'opp') => (side === 'prop' ? 'P' : 'O');

export const roomStrings = {
  back: 'Back to the debate details',
  roomLabel: 'Live debate room',
  openMeet: 'Open Meet',
  timerTitle: 'Timer',
  speakersTitle: 'Speakers',
  queueTitle: poiStrings.title,
  sideTitle: 'Chat, links and poll',
  openSide: 'Open chat, links and poll',
  closeSide: 'Close chat, links and poll',
  tabsLabel: 'Side panel',
  tabPoll: 'Poll',
  speechOf: (n: number, total: number) => `Speech ${n} of ${total}`,
  speechName: (side: 'prop' | 'opp', kind: 'substantive' | 'reply', pos: number) =>
    kind === 'reply' ? `${sideName(side)} reply` : `${sideName(side)} ${pos}`,
  slotShort: (side: 'prop' | 'opp', kind: 'substantive' | 'reply', pos: number) =>
    kind === 'reply' ? `${sideLetter(side)} reply` : `${sideLetter(side)}${pos}`,
  current: 'speaking now',
  phases: {
    idle: 'Ready to start',
    'protected-start': 'Protected time: no POIs',
    'poi-open': 'POIs are open',
    'protected-end': 'Protected time: no POIs',
    overrun: 'Over time',
    none: 'No POIs in a reply',
    finished: 'All speeches are done',
  },
  paused: 'Paused',
  timeUp: 'Time is up',
  secondsLeft: (n: number) => `${n} seconds left`,
  minutesLeft: (n: number) => (n === 1 ? '1 minute left' : `${n} minutes left`),
  overBy: (t: string) => `Over by ${t}`,
  timerControls: 'Timer controls',
  waiting: 'waiting',
  offered: 'floor offered',
  helpButton: 'Keyboard help',
  helpTitle: 'Keyboard help',
  helpClose: 'Close',
  helpIntro: 'These keys work on this page when you are not typing in a box.',
  keys: [
    ['P', 'Ask a point of information'],
    ['?', 'Open this help'],
    ['Esc', 'Close this help or the side panel'],
    ['Left and Right arrows', 'Move between Chat, Links and Poll when a tab is selected'],
    ['Tab', 'Move to the next control'],
  ] as const,
  chat: chatStrings,
  poll: pollStrings,
  poi: poiStrings,
  timer: timerStrings,
} as const;
