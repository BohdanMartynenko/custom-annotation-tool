import { escapeHtml, LEAN_CANVAS_STAGE_NAMES } from './constants.util';

const ACTIVITY_FIELD_DIV = '<div class="activity-field">';

type ListType = 'ul' | 'ol' | null;

function processListItem(line: string, html: string, inList: boolean, listType: ListType):
  { html: string; inList: boolean; listType: ListType; handled: boolean } {

  // Handle unordered lists
  if (line.match(/^[\*\-]\s+/)) {
    let newHtml = html;
    let newListType: ListType = listType;

    if (!inList || listType !== 'ul') {
      if (inList) {
        newHtml += `</${listType}>`;
      }
      newHtml += '<ul>';
      newListType = 'ul';
    }

    const content = line.replace(/^[\*\-]\s+(.+)$/, '$1');
    newHtml += `<li>${formatInline(content)}</li>`;
    return { html: newHtml, inList: true, listType: newListType, handled: true };
  }

  // Handle ordered lists
  if (line.match(/^\d+\.\s+/)) {
    let newHtml = html;
    let newListType: ListType = listType;

    if (!inList || listType !== 'ol') {
      if (inList) {
        newHtml += `</${listType}>`;
      }
      newHtml += '<ol>';
      newListType = 'ol';
    }

    const content = line.replace(/^\d+\.\s+(.+)$/, '$1');
    newHtml += `<li>${formatInline(content)}</li>`;
    return { html: newHtml, inList: true, listType: newListType, handled: true };
  }

  return { html, inList, listType, handled: false };
}

function processNonListLine(trimmed: string): string {
  if (trimmed.startsWith('###')) {
    return `<h3>${formatInline(trimmed.substring(3).trim())}</h3>`;
  }
  if (trimmed.startsWith('##')) {
    return `<h2>${formatInline(trimmed.substring(2).trim())}</h2>`;
  }
  if (trimmed.startsWith('#')) {
    return `<h1>${formatInline(trimmed.substring(1).trim())}</h1>`;
  }
  if (trimmed) {
    return `<p>${formatInline(trimmed)}</p>`;
  }
  return '<br>';
}

export function renderMarkdown(markdown: string): string {
  if (!markdown) {
    return '';
  }

  // Normalize markdown: ensure headers have blank lines after them
  const normalizedMarkdown = markdown
    .replace(/^(#{1,6}\s+.+)$/gm, '$1\n')
    .replace(/\n{3,}/g, '\n\n');

  const lines = normalizedMarkdown.split('\n');
  let html = '';
  let inList = false;
  let listType: ListType = null;

  for (const line of lines) {
    const listResult = processListItem(line, html, inList, listType);

    if (listResult.handled) {
      html = listResult.html;
      inList = listResult.inList;
      listType = listResult.listType;
      continue;
    }

    // Close any open list
    if (inList) {
      html += `</${listType}>`;
      inList = false;
      listType = null;
    }

    html += processNonListLine(line.trim());
  }

  if (inList) {
    html += `</${listType}>`;
  }

  return html;
}

function formatInline(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
}

function createListAppender(getHtml: () => string, setHtml: (html: string) => void) {
  return (label: string, icon: string, items: string[] = []) => {
    let html = getHtml();
    html += ACTIVITY_FIELD_DIV;
    const iconLabel = icon ? `${icon} ${label}` : label;
    html += `<div class="field-label">${iconLabel}</div>`;

    if (!Array.isArray(items) || items.length === 0) {
      html += '<ul class="field-list"><li class="empty-item">(empty)</li></ul>';
    } else {
      const listItems = items
        .map(item => {
          const content = item && item.trim() ? escapeHtml(item) : '(empty)';
          const className = item && item.trim() ? '' : ' class="empty-item"';
          return `<li${className}>${content}</li>`;
        })
        .join('');
      html += `<ul class="field-list">${listItems}</ul>`;
    }
    html += '</div>';
    setHtml(html);
  };
}

function createTextAppender(getHtml: () => string, setHtml: (html: string) => void) {
  return (label: string, icon: string, text: string) => {
    if (!text || !text.trim()) {
      return;
    }
    let html = getHtml();
    html += ACTIVITY_FIELD_DIV;
    const iconLabel = icon ? `${icon} ${label}` : label;
    html += `<div class="field-label">${iconLabel}</div>`;
    html += `<div class="field-text">${escapeHtml(text)}</div>`;
    html += '</div>';
    setHtml(html);
  };
}

function renderSingleChoice(choiceData: any): string {
  if (!choiceData.text) {
    return '';
  }

  let html = '<div class="psm-choice">';
  html += `<div class="choice-text"><strong>${escapeHtml(choiceData.text)}</strong></div>`;

  if (choiceData.pros || choiceData.cons) {
    html += '<div class="pros-cons-inline">';

    if (choiceData.pros) {
      const prosText = choiceData.pros.trim();
      if (prosText) {
        html += `<div class="pros-inline"><span class="label">👍 Pros:</span> ${escapeHtml(prosText)}</div>`;
      }
    }

    if (choiceData.cons) {
      const consText = choiceData.cons.trim();
      if (consText) {
        html += `<div class="cons-inline"><span class="label">👎 Cons:</span> ${escapeHtml(consText)}</div>`;
      }
    }

    html += '</div>';
  }

  html += '</div>';
  return html;
}

function renderProblemSolutionChoices(choices: any): string {
  let html = ACTIVITY_FIELD_DIV;
  html += '<div class="field-label">💡 Solution Options</div>';
  html += '<div class="psm-choices">';

  for (const [_, choice] of Object.entries(choices)) {
    html += renderSingleChoice(choice as any);
  }

  html += '</div>';
  html += '</div>';
  return html;
}

function renderIkigaiActivity(stateObj: any, appendList: (label: string, icon: string, items?: string[]) => void): void {
  appendList('What you love', '❤️', stateObj.what_you_love || stateObj.love);
  appendList('What you are good at', '💪', stateObj.what_you_are_good_at || stateObj.good_at);
  appendList('What the world needs', '🌍', stateObj.what_the_world_needs || stateObj.world_needs);
  appendList('What you can be paid for', '💰', stateObj.what_you_can_be_paid_for || stateObj.paid_for);
}

function renderMindMapActivity(stateObj: any, appendText: (l: string, i: string, t: string) => void, appendList: (l: string, i: string, items?: string[]) => void): void {
  appendText('Central Idea', '🎯', stateObj.central_idea);
  appendList('Main Branches', '🌿', stateObj.main_branches || stateObj.branches);
  if (stateObj.sub_topics) {
    appendList('Sub-topics', '📌', stateObj.sub_topics);
  }
}

function renderProblemSolutionActivity(
  stateObj: any,
  html: string,
  appendList: (l: string, i: string, items?: string[]) => void,
  appendText: (l: string, i: string, t: string) => void
): string {
  let result = html;

  if (stateObj.problem) {
    appendText('Problem', '❗', stateObj.problem);
  }

  if (stateObj.choices) {
    result += renderProblemSolutionChoices(stateObj.choices);
  }

  if (stateObj.problems && Array.isArray(stateObj.problems)) {
    appendList('Problems', '❗', stateObj.problems);
  }
  if (stateObj.solutions && Array.isArray(stateObj.solutions)) {
    appendList('Solutions', '💡', stateObj.solutions);
  }

  if (stateObj.insights) {
    appendList('Insights', '💭', stateObj.insights);
  }

  return result;
}

function renderIdeaValidationActivity(stateObj: any, appendText: (l: string, i: string, t: string) => void, appendList: (l: string, i: string, items?: string[]) => void): void {
  appendText('Idea', '💡', stateObj.idea);
  appendList('Strengths', '💪', stateObj.strengths);
  appendList('Weaknesses', '⚠️', stateObj.weaknesses);
  appendList('Opportunities', '🌟', stateObj.opportunities);
  appendList('Threats', '⚡', stateObj.threats);
  if (stateObj.score) {
    appendText('Score', '📊', String(stateObj.score));
  }
}

function renderGenericActivity(stateObj: any, appendList: (l: string, i: string, items?: string[]) => void, appendText: (l: string, i: string, t: string) => void): void {
  for (const [key, value] of Object.entries(stateObj)) {
    if (Array.isArray(value)) {
      const label = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      appendList(label, '', value);
    } else if (typeof value === 'string' && value.trim()) {
      const label = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      appendText(label, '', value);
    }
  }
}

function renderLeanCanvasActivity(stateObj: any, appendList: any, appendText: any): void {
  for (const [key, value] of Object.entries(stateObj)) {
    const stageName = LEAN_CANVAS_STAGE_NAMES[key] || key;
    if (Array.isArray(value)) {
      appendList(stageName, '', value);
    } else if (typeof value === 'string') {
      appendText(stageName, '', value);
    }
  }
}

function renderStickyNotesActivity(stateObj: any, appendList: any): void {
  if (stateObj.notes) {
    appendList('Notes', '📌', stateObj.notes);
  }
  if (stateObj.categories) {
    appendList('Categories', '🏷️', stateObj.categories);
  }
}

function renderProsConsActivity(stateObj: any, appendList: any): void {
  appendList('Pros', '👍', stateObj.pros);
  appendList('Cons', '👎', stateObj.cons);
}

function routeActivityRenderer(
  lowerActivity: string,
  stateObj: any,
  html: string,
  appendList: any,
  appendText: any
): string {
  if (lowerActivity.includes('ikigai')) {
    renderIkigaiActivity(stateObj, appendList);
  } else if (lowerActivity.includes('mind map') || lowerActivity.includes('mindmap')) {
    renderMindMapActivity(stateObj, appendText, appendList);
  } else if (lowerActivity.includes('problem') && lowerActivity.includes('solution')) {
    html = renderProblemSolutionActivity(stateObj, html, appendList, appendText);
  } else if (lowerActivity.includes('idea') && lowerActivity.includes('validation')) {
    renderIdeaValidationActivity(stateObj, appendText, appendList);
  } else if (lowerActivity.includes('pros') && lowerActivity.includes('cons')) {
    renderProsConsActivity(stateObj, appendList);
  } else if (lowerActivity.includes('lean canvas')) {
    renderLeanCanvasActivity(stateObj, appendList, appendText);
  } else if (lowerActivity.includes('sticky') && lowerActivity.includes('notes')) {
    renderStickyNotesActivity(stateObj, appendList);
  } else {
    renderGenericActivity(stateObj, appendList, appendText);
  }
  return html;
}

export function formatActivityState(stateObj: any = {}, activityType = ''): string {
  let html = '<div class="activity-content">';

  const getHtml = () => html;
  const setHtml = (newHtml: string) => {
    html = newHtml;
  };

  const appendList = createListAppender(getHtml, setHtml);
  const appendText = createTextAppender(getHtml, setHtml);

  const lowerActivity = activityType.toLowerCase().replace(/[_\s-]+/g, ' ');

  html = routeActivityRenderer(lowerActivity, stateObj, html, appendList, appendText);

  html += '</div>';
  return html;
}
