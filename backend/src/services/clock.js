/**
 * Single place that decides what "today" is for the library (configured time
 * zone). Every date-based rule and status calculation uses this value.
 */
import { config } from '../config/index.js';
import { todayIn } from '../utils/dates.js';

export function today() {
  return todayIn(config.timeZone);
}
