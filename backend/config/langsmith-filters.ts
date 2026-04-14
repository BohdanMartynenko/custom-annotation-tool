export const LANGSMITH_FILTERS = {
  RUN_TYPE_LLM: 'eq(run_type, "llm")',
  CHAT_OPENAI: 'eq(name, "ChatOpenAI")',
} as const;

/** Escape special characters in filter values */
const escapeFilterValue = (value: string): string => {
  return value.replace(/"/g, '\\"');
};

/**
 * Get all LLM runs for a thread using metadata filter.
 * Threads are identified by metadata keys: session_id, conversation_id, or thread_id
 */
export const buildThreadFilter = (threadId: string): string => {
  const escaped = escapeFilterValue(threadId);
  return `and(in(metadata_key, ["session_id","conversation_id","thread_id"]), eq(metadata_value, "${escaped}"), ${LANGSMITH_FILTERS.RUN_TYPE_LLM})`;
};

/**
 * Get ChatOpenAI runs only for a thread.
 * Filters by thread metadata + run type + name
 */
export const buildThreadChatFilter = (threadId: string): string => {
  const escaped = escapeFilterValue(threadId);
  return `and(in(metadata_key, ["session_id","conversation_id","thread_id"]), eq(metadata_value, "${escaped}"), ${LANGSMITH_FILTERS.RUN_TYPE_LLM}, ${LANGSMITH_FILTERS.CHAT_OPENAI})`;
};
