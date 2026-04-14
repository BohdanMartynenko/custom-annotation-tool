import {
  ACTIVITY_ICONS,
  GESTURE_EMOJIS,
  WHITEBOARD_TYPE_ICONS,
  WHITEBOARD_TYPE_LABELS,
  LEAN_CANVAS_STAGE_NAMES,
  escapeHtml
} from './constants.util';
import { renderBusinessIdeaSummary } from './business-idea-summary.util';
import { renderMarkdown, formatActivityState } from './activity-formatters.util';

export { escapeHtml };

function renderActivitySection(activityName: string, isQualified: boolean, stateMatch: RegExpMatchArray | null, diffMatch: RegExpMatchArray | null): string {
  const activityKey = activityName.toLowerCase();
  const activityIcon = ACTIVITY_ICONS[activityKey] || '📋';

  let html = '<div class="activity-section">';
  html += '<div class="activity-header">';
  html += `<span class="activity-icon">${activityIcon}</span>`;
  html += `<span class="activity-name">${escapeHtml(activityName)}</span>`;
  html += '</div>';

  html += `<div class="qualification-badge ${isQualified ? 'qualified' : 'not-qualified'}">`;
  html += isQualified
    ? '<span class="badge-icon">✅</span><span class="badge-text">Qualified</span>'
    : '<span class="badge-icon">⚠️</span><span class="badge-text">Not Qualified</span>';
  html += '</div>';

  if (diffMatch) {
    html += '<div class="activity-json">';
    html += '<div class="activity-changes-label">User Changes:</div>';
    html += formatDiffChanges(diffMatch[1]);
    html += '</div>';
  } else if (stateMatch) {
    try {
      const stateObj = JSON.parse(stateMatch[1]);
      html += '<div class="activity-json">';
      html += formatActivityState(stateObj, activityKey);
      html += '</div>';
    } catch (error) {
      html += '<div class="activity-json-error">Invalid JSON format</div>';
    }
  }

  html += '</div>';
  return html;
}

export function beautifyHumanMessage(content: string): string {
  if (typeof content !== 'string') {
    return escapeHtml(JSON.stringify(content));
  }

  let html = '';
  const userInputMatch = content.match(/```untrusted_text\s*([\s\S]*?)```/);
  const activityMatch = content.match(/^#\s*"?([^"\n]+)"?\s+activity/im);
  const qualificationMatch = content.match(/Qualification status:\s*(Yes|No)/i);
  const stateMatch = content.match(/##\s*"?[^"\n]+"?\s*state\s*```json\s*([\s\S]*?)```/i);
  const diffMatch = content.match(/##\s*Last user changes\s*```json\s*([\s\S]*?)```/i);

  if (userInputMatch) {
    const userText = userInputMatch[1].trim();
    html += '<div class="user-input-text">';
    html += escapeHtml(userText).replace(/\n/g, '<br>');
    html += '</div>';
  }

  if (activityMatch) {
    const activityName = activityMatch[1];
    const isQualified = !!(qualificationMatch && qualificationMatch[1].toLowerCase() === 'yes');
    html += renderActivitySection(activityName, isQualified, stateMatch, diffMatch);
  }

  if (!userInputMatch && !activityMatch) {
    const cleaned = content
      .replace(/^#\s*User input\s*/im, '')
      .replace(/```untrusted_text\s*/g, '')
      .replace(/```\s*$/gm, '')
      .trim();
    html = escapeHtml(cleaned).replace(/\n/g, '<br>');
  }

  return html;
}

export function formatAIMessage(content: string, previousWhiteboard?: any, mode: 'detail' | 'list' = 'detail'): string {
  if (!content) {
    return '';
  }

  try {
    const parsed = JSON.parse(content);

    if (parsed.business_idea_summary) {
      const msg = {
        business_idea_summary: parsed.business_idea_summary,
        text: parsed.text || null,
        whiteboard: parsed.whiteboard || null,
        gesture: parsed.gesture || null,
        canned_responses: parsed.canned_responses || null,
        suggested_responses: parsed.suggested_responses || null,
        advance: parsed.advance || false
      };
      return formatMessage(msg, previousWhiteboard, mode);
    }

    if (parsed.type === 'TEXT' && parsed.business_idea_summary) {
      const msg = {
        business_idea_summary: parsed.business_idea_summary,
        text: null
      };
      return formatMessage(msg, previousWhiteboard, mode);
    }

    return formatMessage(parsed, previousWhiteboard, mode);
  } catch (e) {
    return escapeHtml(content).replace(/\n/g, '<br>');
  }
}

function renderWhiteboardContent(wb: any, isPreviousWhiteboard: boolean): string {
  const inheritedClass = isPreviousWhiteboard ? ' whiteboard-inherited' : '';
  let html = `<div class="message-whiteboard${inheritedClass}">`;

  const icon = WHITEBOARD_TYPE_ICONS[wb.wb_type] || '📋';
  const label = WHITEBOARD_TYPE_LABELS[wb.wb_type] || wb.wb_type || 'whiteboard';
  html += `<div class="wb-type">${icon} ${escapeHtml(label)}</div>`;

  if (wb.filename) {
    html += `<div class="wb-filename">📎 ${escapeHtml(wb.filename)}</div>`;
  }

  if (wb['lean-canvas_stage']) {
    const stageName = LEAN_CANVAS_STAGE_NAMES[wb['lean-canvas_stage']] || wb['lean-canvas_stage'];
    html += `<div class="wb-stage">Stage: ${escapeHtml(stageName)}</div>`;
  }

  if (wb.markdown_content) {
    const unescapedContent = wb.markdown_content.replace(/\\"/g, '"').replace(/\\'/g, "'");
    html += `<div class="wb-content markdown-content">${renderMarkdown(unescapedContent)}</div>`;
  }

  if (wb.video_title) {
    html += `
      <div class="wb-video-container">
        <div class="wb-video-header">
          <span class="video-icon">🎥</span>
          <span class="video-title">${escapeHtml(wb.video_title)}</span>
        </div>
        <div class="wb-video-placeholder">
          <div class="video-play-icon">▶</div>
          <div class="video-label">Video Content</div>
        </div>
      </div>
    `;
  }

  html += '</div>';
  return html;
}

function renderCannedResponses(msg: any): string {
  if (!msg.canned_responses) {
    return '';
  }

  const { responses } = msg.canned_responses;
  if (!Array.isArray(responses)) {
    return '';
  }

  let html = '<div class="canned-responses-section">';
  html += '<div class="canned-responses-header">💬 Suggested Responses:</div>';
  html += '<div class="canned-responses-list">';
  responses.forEach((response: string) => {
    html += `<button class="canned-response-chip">${escapeHtml(response)}</button>`;
  });
  html += '</div></div>';
  return html;
}

function renderQuiz(quiz: any): string {
  let html = '<div class="quiz-section">';
  html += '<div class="quiz-header">📝 Quiz</div>';

  if (quiz.question) {
    html += `<div class="quiz-question">${escapeHtml(quiz.question)}</div>`;
  }

  if (Array.isArray(quiz.responses)) {
    html += '<div class="quiz-options">';
    quiz.responses.forEach((option: string, index: number) => {
      const isCorrect = quiz.correct_response === index;
      const correctClass = isCorrect ? ' quiz-option-correct' : '';
      const correctIcon = isCorrect ? ' ✓' : '';
      html += `<div class="quiz-option${correctClass}">${escapeHtml(option)}${correctIcon}</div>`;
    });
    html += '</div>';
  }

  if (quiz.sequence) {
    html += `<div class="quiz-meta">Sequence: ${quiz.sequence}</div>`;
  }

  html += '</div>';
  return html;
}

function renderMainContent(msg: any, mode: 'detail' | 'list', previousWhiteboard?: any): string {
  let html = '<div class="ai-message-main">';

  if (msg.gesture) {
    const emoji = GESTURE_EMOJIS[msg.gesture] || '👋';
    html += `<div class="message-gesture">${emoji}</div>`;
  }

  if (msg.text) {
    html += `<div class="message-text">${escapeHtml(msg.text).replace(/\n/g, '<br>')}</div>`;
  }

  html += '</div>';

  if (msg.business_idea_summary) {
    html += renderBusinessIdeaSummary(msg.business_idea_summary, mode);
  }

  const whiteboardToDisplay = msg.whiteboard;
  const shouldShowWhiteboard = !msg.business_idea_summary && (whiteboardToDisplay || previousWhiteboard);

  if (shouldShowWhiteboard) {
    const wb = whiteboardToDisplay || previousWhiteboard;
    const isPreviousWhiteboard = !msg.whiteboard && previousWhiteboard;
    html += renderWhiteboardContent(wb, isPreviousWhiteboard);
  }

  return html;
}

function formatMessage(msg: any, previousWhiteboard?: any, mode: 'detail' | 'list' = 'detail'): string {
  if (typeof msg === 'string') {
    const cleaned = msg
      .replace(/^#\s*User input\s*/im, '')
      .replace(/```untrusted_text\s*/g, '')
      .replace(/```\s*$/gm, '')
      .trim();
    return escapeHtml(cleaned).replace(/\n/g, '<br>');
  }

  if (msg.content && typeof msg.content === 'string') {
    const content = msg.content
      .replace(/^#\s*User input\s*/im, '')
      .replace(/```untrusted_text\s*/g, '')
      .replace(/```\s*$/gm, '')
      .trim();
    return escapeHtml(content).replace(/\n/g, '<br>');
  }

  let html = '';
  const hasStructuredSchema = msg.text || msg.whiteboard || msg.gesture || msg.suggested_responses || msg.canned_responses || msg.business_idea_summary;
  const isEmptyAdvance = msg.text === '' && msg.advance === true;
  const isInternalOnly = msg.business_idea_summary || isEmptyAdvance;

  if (hasStructuredSchema) {
    html += '<div class="ai-message-layout';
    if (isInternalOnly) {
      html += ' internal-response';
    }
    html += '">';

    html += renderMainContent(msg, mode, previousWhiteboard);

    html += '</div>';
    html += renderCannedResponses(msg);

    if (msg.whiteboard?.quiz_params) {
      html += renderQuiz(msg.whiteboard.quiz_params);
    }
  } else {
    const cleanObj = Object.fromEntries(
      Object.entries(msg).filter(([_, value]) => value != null)
    );
    html = `<pre class="message-raw">${escapeHtml(JSON.stringify(cleanObj, null, 2))}</pre>`;
  }

  return html || escapeHtml(String(msg));
}

function parseDiffToNewValues(diffText: string): string[] {
  const lines = diffText.split('\n');
  const values: string[] = [];

  for (const line of lines) {
    if (line.startsWith('@@') || line.startsWith('---') || line.startsWith('+++')) {
      continue;
    }

    const trimmed = line.trim();

    if (line.startsWith('+') && trimmed.length > 1 && !['+{', '+}', '+[', '+]', '+,'].includes(trimmed)) {
      const content = line.substring(1).trim();
      const cleaned = content.replace(/^"|"$/g, '').replace(/,$/, '').replace(/"/g, '');
      if (cleaned && cleaned !== '{' && cleaned !== '}' && cleaned !== '[' && cleaned !== ']') {
        values.push(cleaned);
      }
    }
  }

  return values;
}

function formatDiffChanges(diffText: string): string {
  const values = parseDiffToNewValues(diffText);

  if (values.length === 0) {
    return '<div class="diff-empty">No changes detected</div>';
  }

  let html = '<div class="diff-changes">';
  html += '<ul class="change-list">';
  values.forEach(item => {
    html += `<li class="change-item">${escapeHtml(item)}</li>`;
  });
  html += '</ul>';
  html += '</div>';

  return html;
}
