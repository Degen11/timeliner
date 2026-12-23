// Everything the landing page shows is a worked example, not live data.

export const DOT = {
  teal: '#1f8ea3',
  amber: '#dc8420',
  rose: '#d64f6c',
  violet: '#9055b5',
  blue: '#4673d1',
  gray: '#7f8c96',
}

// [square brackets] mark the dates that light up, one per event
export const DEMO_SAMPLES = [
  {
    name: 'Biography',
    text: 'Marie Sklodowska was born in Warsaw on [November 7, 1867]. In [1891] she moved to Paris to study physics and mathematics at the Sorbonne. She married the physicist Pierre Curie on [July 26, 1895]. Working together, they announced the discovery of polonium and radium in [1898]. In [1903] Marie and Pierre Curie shared the Nobel Prize in Physics with Henri Becquerel. She received a second Nobel Prize, in Chemistry, in [1911].',
    events: [
      ['1867', 'Born in Warsaw', 'November 7', 'teal'],
      ['1891', 'Moves to Paris', 'Year only', 'amber'],
      ['1895', 'Marries Pierre', 'July 26', 'rose'],
      ['1898', 'Discovers radium', 'Year only', 'violet'],
      ['1903', 'Nobel in Physics', 'Shared with Pierre', 'violet'],
      ['1911', 'Nobel in Chemistry', 'Year only', 'violet'],
    ],
  },
  {
    name: 'Family history',
    text: 'My grandfather, James Mitchell, was born in rural Wisconsin in [1928]. In the [spring of 1946], he enlisted in the Army. He met my grandmother, Eleanor Price, at a campus dance in [October 1950]. They married on [June 14, 1952], at St. Mary’s Church in Madison. Their first child, my father Robert, was born in [March 1954]. The family moved to Chicago in [1956] when James took a job at an aerospace company.',
    events: [
      ['1928', 'James is born', 'Rural Wisconsin', 'teal'],
      ['1946', 'Enlists in the Army', 'Spring, worth a check', 'blue'],
      ['1950', 'Meets Eleanor', 'October, at a dance', 'rose'],
      ['1952', 'Marries Eleanor', 'June 14, Madison', 'rose'],
      ['1954', 'Robert is born', 'March', 'teal'],
      ['1956', 'Moves to Chicago', 'Year only', 'amber'],
    ],
  },
  {
    name: 'Project log',
    text: 'Kickoff for the Atlas redesign was on [January 9, 2024], with Priya Shah and Marcus Lee in the Austin office. The first clickable prototype was ready in [late February 2024]. User testing ran for two weeks in [March] with twelve customers. Marcus joined the platform team in [April 2024]. The private beta opened on [May 15, 2024]. After the feedback we shipped version 1.0 on [September 3, 2024].',
    events: [
      ['Jan', 'Atlas kicks off', 'January 9, Austin', 'blue'],
      ['Feb', 'First prototype', 'Late February', 'violet'],
      ['Mar', 'User testing', 'Twelve customers', 'blue'],
      ['Apr', 'Marcus changes teams', 'April', 'amber'],
      ['May', 'Private beta opens', 'May 15', 'violet'],
      ['Sep', 'Version 1.0 ships', 'September 3', 'violet'],
    ],
  },
]

export const CURIE_EVENTS = [
  { date: 'Nov 7, 1867', year: 1867, title: 'Born in Warsaw', color: 'teal', note: 'The youngest of five children of two teachers.', place: 'Warsaw', people: ['Marie'], with: [] },
  { date: '1891', year: 1891, title: 'Moves to Paris', color: 'amber', note: 'She enrols at the Sorbonne to study physics and maths.', place: 'Paris', people: ['Marie'], with: [] },
  { date: 'Jul 26, 1895', year: 1895, title: 'Marries Pierre', color: 'rose', note: 'A small civil ceremony. Marie wears dark blue.', place: 'Sceaux', people: ['Marie', 'Pierre'], with: [1] },
  { date: 'Sep 12, 1897', year: 1897, title: 'Irène is born', color: 'teal', note: 'Their first daughter. She wins a Nobel too, in 1935.', place: 'Paris', people: ['Marie', 'Pierre', 'Irène'], with: [1, 2] },
  { date: '1898', year: 1898, title: 'Discovers radium', color: 'violet', note: 'Her second new element that year, after polonium.', place: 'Paris', people: ['Marie', 'Pierre'], with: [1] },
  { date: '1903', year: 1903, title: 'Nobel in Physics', color: 'violet', note: 'Shared with Pierre and Henri Becquerel.', place: 'Stockholm', people: ['Marie', 'Pierre'], with: [1] },
  { date: '1911', year: 1911, title: 'Nobel in Chemistry', color: 'violet', note: 'The first person to win two, and in two sciences.', place: 'Stockholm', people: ['Marie', 'Irène'], with: [2] },
  { date: 'Jul 4, 1934', year: 1934, title: 'Dies in France', color: 'gray', note: 'At a sanatorium in the Alps, aged 66.', place: 'Passy', people: ['Marie', 'Ève'], with: [3] },
]

// The FAQPage JSON-LD in index.html must say the same; a test compares them.
export const LANDING_FAQ = [
  {
    question: 'Is it really free?',
    answer: 'Yes. There’s nothing to pay and no account to make.',
  },
  {
    question: 'Where does my timeline live?',
    answer:
      'In your browser, on this device. Cloud sync can keep a backup copy online too. To move a timeline to another device, export a backup file and open it there.',
  },
  {
    question: 'What can I paste?',
    answer:
      'Biographies, journals, family histories, research notes, project logs, travel plans. If it has dates in it, it works. You can also upload CSV, calendar, Markdown and JSON files.',
  },
  {
    question: 'What if a date is wrong?',
    answer: 'You see every event before it’s saved, next to the words it came from. After that you can edit anything.',
  },
  {
    question: 'Can other people see it?',
    answer: 'Only if you make a share link. Anyone with the link can view it in their browser.',
  },
  {
    question: 'Does it work offline?',
    answer: 'Yes, after your first visit. Only pulling events out of new text needs a connection.',
  },
]
