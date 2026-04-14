export const ACTIVITY_ICONS: { [key: string]: string } = {
  'ikigai': '🎯',
  'mind map': '🧠',
  'mindmap': '🧠',
  'problem solution map': '🗺️',
  'psm': '🗺️',
  'idea validation chart': '📈',
  'ivc': '📈',
  'pros cons': '⚖️',
  'pros and cons': '⚖️',
  'lean canvas': '📋',
  'sticky notes': '📌'
};

export const GESTURE_EMOJIS: { [key: string]: string } = {
  'wave': '👋',
  'handup': '🙋',
  'ok': '👌',
  'index': '☝️',
  'thumbup': '👍',
  'thumbdown': '👎',
  'side': '👈',
  'shrug': '🤷',
  'namaste': '🙏'
};

export const WHITEBOARD_TYPE_ICONS: { [key: string]: string } = {
  'markdown': '📝',
  'video': '🎥',
  'image': '🖼️',
  'pdf': '📄',
  'quiz': '❓',
  'quiz_results': '📊',
  'mind-map': '🧠',
  'mindmap': '🧠',
  'psm': '🗺️',
  'problem-solution_map': '🗺️',
  'ivc': '📈',
  'idea-validation_chart': '📈',
  'pros-cons': '⚖️',
  'ikigai': '🎯',
  'lean-canvas': '📋',
  'sticky-notes': '📌',
  'gdrive': '☁️'
};

export const WHITEBOARD_TYPE_LABELS: { [key: string]: string } = {
  'markdown': 'whiteboard',
  'video': 'video',
  'image': 'image',
  'pdf': 'pdf',
  'quiz': 'quiz',
  'quiz_results': 'quiz results',
  'mind-map': 'mind map',
  'mindmap': 'mindmap',
  'psm': 'problem solution map',
  'problem-solution_map': 'problem solution map',
  'ivc': 'idea validation chart',
  'idea-validation_chart': 'idea validation chart',
  'pros-cons': 'pros & cons',
  'ikigai': 'ikigai',
  'lean-canvas': 'lean canvas',
  'sticky-notes': 'sticky notes',
  'gdrive': 'Google Drive'
};

export const LEAN_CANVAS_STAGE_NAMES: { [key: string]: string } = {
  problem: 'Problem',
  customer_segments: 'Customer Segments',
  unique_value_proposition: 'Unique Value Proposition',
  solution: 'Solution',
  channels: 'Channels',
  revenue_streams: 'Revenue Streams',
  cost_structure: 'Cost Structure',
  key_metrics: 'Key Metrics',
  unfair_advantage: 'Unfair Advantage'
};

export function escapeHtml(input: any): string {
  const str = String(input ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
