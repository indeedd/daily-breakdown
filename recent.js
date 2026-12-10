// Recent: one 3am-to-3am day (today by default) with the Deep work / Wind down / Distraction toggle.
// Stub: the v2 screen (SPEC-v2 section 2) is not built yet, so this shows the v1 day cards for the chosen date.
import {dayView} from './legacy.js';

// route = {name: 'recent', date: 'YYYY-MM-DD' (always set, never after today), cat: 'deep' | 'wind' | 'distraction' (always set; remembered between visits)}
export function render(route){
  return dayView(route.date);
}
