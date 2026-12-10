// History: month calendar, averages table and the three 26-week charts.
// Stub: the v2 screen (SPEC-v2 section 3) is not built yet, so this shows the v1 Trends cards.
import {trendsView} from './legacy.js';

// route = {name: 'history', month: 'YYYY-MM' | null (null = the current month)}
export function render(route){
  return trendsView();
}
