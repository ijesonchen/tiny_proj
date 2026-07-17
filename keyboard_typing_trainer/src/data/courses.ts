import type { Course } from '../domain/types'

const repeatDrill = (parts: string[], repeat = 2): string =>
  Array.from({ length: repeat }, () => parts.join(' ')).join(' ')

export const COURSES: Course[] = [
  {
    id: 'home-row',
    order: 1,
    stage: 'home',
    shortTitle: 'Home Row',
    title: 'Find Your Home Row',
    description: 'Anchor your fingers on F and J, then explore the middle row.',
    target: repeatDrill(['asdf', 'jkl;', 'ask', 'dad', 'fall', 'salad', 'flash']),
    caseSensitive: false,
    accent: '#f2b84b',
  },
  {
    id: 'top-row',
    order: 2,
    stage: 'top',
    shortTitle: 'Top Row',
    title: 'Reach for the Top Row',
    description: 'Reach up, then return every finger to its home key.',
    target: repeatDrill([
      'type',
      'quiet',
      'writer',
      'power',
      'your',
      'idea',
      'today',
    ]),
    caseSensitive: false,
    accent: '#4e8d7c',
  },
  {
    id: 'bottom-row',
    order: 3,
    stage: 'bottom',
    shortTitle: 'Bottom Row',
    title: 'Explore the Bottom Row',
    description: 'Reach down with a relaxed hand and return to home row.',
    target: repeatDrill([
      'mix',
      'zoom',
      'calm',
      'brave',
      'next',
      'move',
      'climb',
    ]),
    caseSensitive: false,
    accent: '#5d78b6',
  },
  {
    id: 'capital-letters',
    order: 4,
    stage: 'shift',
    shortTitle: 'Capital Letters',
    title: 'Team Up with Shift',
    description: 'Use the opposite hand for Shift while typing capital letters.',
    target: repeatDrill([
      'Aim',
      'Build',
      'Create',
      'Dream',
      'Explore',
      'Focus',
      'Grow',
    ]),
    caseSensitive: true,
    accent: '#bd6b8f',
  },
  {
    id: 'numbers',
    order: 5,
    stage: 'numbers',
    shortTitle: 'Numbers',
    title: 'Map the Number Row',
    description: 'Keep your eyes up while each finger visits the number row.',
    target: repeatDrill([
      '1 2 3 4 5',
      '6 7 8 9 0',
      '12',
      '34',
      '56',
      '78',
      '90',
    ]),
    caseSensitive: true,
    accent: '#d9794b',
  },
  {
    id: 'symbols',
    order: 6,
    stage: 'symbols',
    shortTitle: 'Symbols',
    title: 'Meet Useful Symbols',
    description: 'Pair symbols with the opposite Shift key.',
    target: repeatDrill([
      '!',
      '?',
      '@',
      '#',
      '$',
      '%',
      '&',
      '*',
      '( )',
      '+',
      '-',
      '=',
    ]),
    caseSensitive: true,
    accent: '#7a66a8',
  },
  {
    id: 'word-trail',
    order: 7,
    stage: 'passage',
    shortTitle: 'Word Trail',
    title: 'Take the Full Word Trail',
    description: 'Put every row together in a steady, accurate rhythm.',
    target: repeatDrill([
      'steady hands',
      'bright ideas',
      'small steps',
      'kind words',
      'strong focus',
      'daily practice',
    ]),
    caseSensitive: false,
    accent: '#3a8d5d',
  },
]

export function getCourse(courseId: string): Course | undefined {
  return COURSES.find((course) => course.id === courseId)
}

export function getNextCourse(courseId: string): Course | undefined {
  const current = getCourse(courseId)
  return current
    ? COURSES.find((course) => course.order === current.order + 1)
    : undefined
}
