export const HTML_CLASSES = {
  MESSAGE_HEADER: 'message-header',
  MESSAGE_CONTENT: 'message-content',
  MESSAGE_LABEL: 'message-label',
  TURN_CARD: 'turn-card',
  CLICKABLE_TURN: 'clickable-turn',
  SELECTED_ERROR: 'selected-error-turn'
} as const;

export function createMessageHtml(
  type: 'human' | 'ai',
  label: string,
  content: string,
  isLatest = false
): string {
  const messageClass = `message message-${type}${isLatest ? ' latest' : ''}`;
  const icon = type === 'ai' ? '🤖' : '👤';
  const roleText = type === 'ai' ? 'AI' : 'Human';
  return `
    <div class="${messageClass}">
      <div class="${HTML_CLASSES.MESSAGE_HEADER}">
        <span class="${HTML_CLASSES.MESSAGE_LABEL}">${icon} ${roleText}</span>
      </div>
      <div class="${HTML_CLASSES.MESSAGE_CONTENT}">${content}</div>
    </div>
  `;
}

export function createTurnCardHtml(
  turnNum: number,
  turnCardId: string,
  selectedClass: string,
  dataTurnNum: string,
  dataRunId: string
): string {
  const classes = `${HTML_CLASSES.TURN_CARD} ${HTML_CLASSES.CLICKABLE_TURN} ${selectedClass}`;
  return `<div id="${turnCardId}" class="${classes}" ${dataTurnNum} ${dataRunId}>`;
}

export function createNoTracesHtml(): string {
  return `
    <div class="no-traces-found">
      <h3>📭 No Traces Found</h3>
      <p>No traces available in the current project.</p>
      <p>Make sure there are LLM runs in your LangSmith project.</p>
    </div>
  `;
}

export function createNoConversationHtml(): string {
  return '<div class="no-conversation"><p class="loading">No conversation data found in this run</p></div>';
}

export function createNoTurnDataHtml(): string {
  return '<div class="no-conversation"><p class="loading">No turn data found</p></div>';
}

export function createViewingTurnBadgeHtml(turnNumber: number): string {
  return `<div class="viewing-turn-badge">📍 Viewing Turn ${turnNumber}</div>`;
}

export function createTurnProgressHtml(currentTurn: number, totalTurns: number): string {
  return `
    <div class="conversation-progress">
      <span class="progress-text">Turn ${currentTurn} of ${totalTurns}</span>
    </div>
  `;
}
