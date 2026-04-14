import { nonNullishValue } from '../utils/helpers.js';

export const LANGSMITH_PROJECT_NAME = nonNullishValue(process.env['LANGSMITH_PROJECT_NAME']);
export const THREAD_LIST_PAGE_SIZE = 100;
export const TURN_INITIAL_LOAD_LIMIT = 1;
