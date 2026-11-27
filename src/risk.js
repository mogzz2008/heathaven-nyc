/**
 * Personal heat-care scoring.
 *
 * Neighborhood HVI (1–5) is the official NYC Department of Health score and is
 * never altered. Personal factors add planning points drawn from CDC and NYC
 * heat-safety guidance (age, chronic illness, no air conditioning, outdoor work,
 * living alone, top-floor apartments, prior heat illness). This is a planning
 * tool, not a medical diagnosis.
 */
export const FACTORS = [
  { id: 'age65', label: '65 or older', points: 2, group: 'health', hint: 'Older adults are among the most at risk in a heat wave.' },
  { id: 'ageUnder5', label: 'Infant or child under 5', points: 2, group: 'health', hint: 'Young children overheat faster and cannot always tell you they feel sick.' },
  { id: 'pregnant', label: 'Pregnant', points: 1.5, group: 'health', hint: 'Pregnancy raises heat sensitivity.' },
  { id: 'chronic', label: 'Heart, lung, or kidney disease, or diabetes', points: 1.5, group: 'health', hint: 'These conditions, and some medications, make it harder to cope with heat.' },
  { id: 'outdoorWork', label: 'Works or exercises outdoors', points: 1, group: 'exposure', hint: 'Plan rest, water, and shade, and move strenuous work to cooler hours.' },
  { id: 'noAC', label: 'No working air conditioning — or cannot afford to run it', points: 2, group: 'exposure', hint: 'Air conditioning is the most reliable way to prevent heat illness.' },
  { id: 'livesAlone', label: 'Lives alone', points: 1, group: 'support', hint: 'Ask someone to look in on hot days, or use a buddy card.' },
  { id: 'topFloor', label: 'Lives on a top floor', points: 0.5, group: 'exposure', hint: 'Top floors of brick and walk-up buildings can run much hotter than the street.' },
  { id: 'priorIllness', label: 'Has had heat illness before', points: 1, group: 'health', hint: 'A prior episode means extra caution the next time it spikes.' },
];

export const TIERS = {
  aware: { id: 'aware', title: 'Stay aware', min: 0, max: 2.99, blurb: 'Your neighborhood risk is modest, but heat can still be dangerous. Know the signs and a nearby cool place.' },
  plan: { id: 'plan', title: 'Make a plan', min: 3, max: 5.49, blurb: 'Put a cool-place plan in writing before the next heat wave, and check on anyone who may need help.' },
  high: { id: 'high', title: 'High care', min: 5.5, max: 7.99, blurb: 'On hot days, use air conditioning or go somewhere cool, drink water, and have someone look in.' },
  highest: { id: 'highest', title: 'Highest care', min: 8, max: 99, blurb: 'Please treat extreme heat as a health emergency in the making. Use air conditioning or a nearby cool place, and ask someone to check on you at least twice a day.' },
};

export function tierFor(combined) {
  if (combined >= TIERS.highest.min) return TIERS.highest;
  if (combined >= TIERS.high.min) return TIERS.high;
  if (combined >= TIERS.plan.min) return TIERS.plan;
  return TIERS.aware;
}

export function scorePlan(hvi, selectedIds) {
  const official = Number(hvi);
  const selected = new Set(selectedIds || []);
  const factors = FACTORS.filter((f) => selected.has(f.id));
  const points = factors.reduce((sum, f) => sum + f.points, 0);
  const combined = official + points;
  const tier = tierFor(combined);
  return {
    hvi: official,
    points,
    combined,
    tier: tier.id,
    title: tier.title,
    blurb: tier.blurb,
    factors,
  };
}

export function buildSteps(score, place) {
  const steps = [];
  const ids = new Set(score.factors.map((f) => f.id));
  if (ids.has('noAC')) {
    steps.push(
      place
        ? `You don’t have reliable air conditioning. On hot days, go to ${place.name} (${place.when}). Do not wait until you feel sick.`
        : 'You don’t have reliable air conditioning. Pick a nearby library, recreation center, or other cool indoor place now, and go there on hot days — don’t wait until you feel sick.',
    );
  } else {
    steps.push('On hot days, stay in air conditioning as much as possible. A fan alone is not enough when the indoor temperature climbs into the mid-90s.');
  }
  if (ids.has('age65') || ids.has('ageUnder5') || ids.has('pregnant') || ids.has('chronic') || ids.has('priorIllness')) {
    steps.push('Drink water throughout the day, even if you are not thirsty. Limit alcohol and heavy meals, and rest during the hottest afternoon hours.');
  } else {
    steps.push('Drink water regularly, and check on neighbors, older relatives, and anyone who may not have air conditioning.');
  }
  if (ids.has('livesAlone') || score.tier === 'highest' || score.tier === 'high') {
    steps.push('Give a HeatHaven buddy card to someone you trust, and ask them to look in at least twice a day when a heat advisory is in effect.');
  }
  if (ids.has('outdoorWork')) {
    steps.push('If you work or exercise outdoors, take shade and water breaks, wear light clothing, and move the hardest tasks to morning or evening.');
  }
  if (ids.has('topFloor') && !ids.has('noAC')) {
    steps.push('Top-floor apartments can trap heat. Close blinds during the day, and if the rooms stay hot, spend the afternoon in a cooler indoor place.');
  }
  steps.push('Call 911 at once for signs of heat stroke: confusion, fainting, a very high body temperature, or hot skin. Cool the person while you wait for help. For official cooling-center hours during a heat emergency, call 311.');
  return steps;
}

export const HEAT_STROKE_SIGNS = [
  'Confusion, slurred speech, or fainting',
  'A very high body temperature',
  'Hot skin that may be dry or wet',
  'A rapid, strong pulse, or seizures',
];

export const HEAT_EXHAUSTION_SIGNS = [
  'Heavy sweating, weakness, or dizziness',
  'Nausea or a headache',
  'Cool, pale, or clammy skin',
  'Muscle cramps',
];
