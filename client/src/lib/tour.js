export const TOUR_SEEN_KEY = 'ghost-api:tourSeen';

export const TOUR_STEPS = [
  { id: 'sidebar', selector: '[data-tour="sidebar"]', text: 'These are your haunted APIs. Three demo ones are ready to try.' },
  { id: 'new', selector: '[data-tour="new-endpoint"]', text: 'Summon your own: name it and pick the fields you need.' },
  { id: 'url', selector: '[data-tour="url-bar"]', text: 'Your live mock link. Use it in your app like a real API.' },
  { id: 'summon', selector: '[data-tour="summon"]', text: 'Call it once and see the data.' },
  { id: 'chaos', selector: '[data-tour="tab-chaos"]', text: 'Possess it: add delays, errors and vanishing fields.' },
  { id: 'storm', selector: '[data-tour="haunt-storm"]', text: 'Fire 20 requests and watch how your API misbehaves.' },
  { id: 'logs', selector: '[data-tour="tab-logs"]', text: 'Every call is recorded here.' },
];

// isPresent(selector) -> boolean; keeps order, drops steps whose target is missing.
export function resolveSteps(isPresent) {
  return TOUR_STEPS.filter((s) => isPresent(s.selector));
}
