/** Day lengths offered for the Daniel Fast and for the check-in plan. */
export const DAY_LENGTH_PRESETS = [7, 14, 21, 31, 40] as const;

export const DANIEL_FAST_LABEL = 'Daniel Fast';

export interface InfoSection {
  title: string;
  /** Plain paragraphs. */
  paragraphs?: string[];
  /** Bulleted lines. */
  bullets?: string[];
}

/**
 * Copy for the "What is the Daniel Fast?" sheet. Scripture is cited and paraphrased,
 * not quoted, so no particular translation is reproduced.
 */
export const DANIEL_FAST_INFO: InfoSection[] = [
  {
    title: 'What it is',
    paragraphs: [
      'The Daniel Fast is a partial fast based on the choices Daniel made in Daniel 1:12 and Daniel 10:2-3. He ate simple plant foods and drank water, and set aside rich foods for a season of prayer. It is traditionally kept for 21 days.',
    ],
  },
  {
    title: 'How it works',
    paragraphs: [
      'You eat simple, plant-based whole foods and drink water, and you use the time you would spend on meals and treats for prayer and Scripture. The Bible does not give exact rules, so people and churches keep it in slightly different ways.',
    ],
  },
  {
    title: 'Foods people usually eat',
    bullets: [
      'Vegetables and fruits',
      'Whole grains such as brown rice and oats',
      'Beans and legumes',
      'Nuts and seeds',
      'Water',
    ],
  },
  {
    title: 'Foods people usually avoid',
    bullets: [
      'Meat and dairy',
      'Added sugar and sweeteners',
      'White flour and leavened bread',
      'Processed and fried foods',
      'Caffeine and alcohol',
    ],
  },
  {
    title: 'Other ways to fast',
    bullets: [
      'Skip one meal, or one food group',
      'Fast from food in general: pick Food instead of Daniel Fast',
      'Add TV, Sports, Alcohol, or your own item as separate fasts',
    ],
  },
  {
    title: 'Using it in this app',
    paragraphs: [
      'Pick Daniel Fast under Fasting from, choose a length such as 21 days, then tap Start fast. You can run it at the same time as a Food, TV, or other fast.',
    ],
  },
  {
    title: 'A note on health',
    paragraphs: [
      'This is not medical advice. Talk to a doctor first if you are pregnant, diabetic, take medication, or have a health condition.',
    ],
  },
];
