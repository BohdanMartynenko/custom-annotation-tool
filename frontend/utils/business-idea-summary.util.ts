import { escapeHtml } from './constants.util';

const SUMMARY_LIST_CLASS = 'summary-list';
const PROS_CLASS = 'pros';
const CONS_CLASS = 'cons';
const PROS_CONS_CLASS = 'pros-cons';
const PLACEHOLDER = '<p class="compact-placeholder">—</p>';
const CLOSE_UL_DIV = '</ul></div>';
const CLOSE_DIV = '</div>';

type SectionHelper = {
  openSection: (title: string, id: string, isEmpty: boolean) => string;
  closeSection: () => string;
  hasContent: (val: any) => boolean;
  sectionId: (suffix: string) => string;
};

function createHelpers(mode: 'detail' | 'list'): SectionHelper & { openWrapper: () => string; closeWrapper: (html: string) => string } {
  const sectionId = (suffix: string) => `bis-${suffix}-${Math.random().toString(36).slice(2, 8)}`;

  const hasContent = (val: any): boolean => {
    if (val === null || val === undefined) {
      return false;
    }
    if (typeof val === 'string') {
      return val.trim().length > 0;
    }
    if (Array.isArray(val)) {
      return val.length > 0;
    }
    if (typeof val === 'object') {
      return Object.keys(val).length > 0;
    }
    return true;
  };

  const openWrapper = (): string => {
    let html = '<div class="business-idea-summary">';
    if (mode === 'list') {
      html += '<div class="summary-header summary-header-toggle" style="cursor: pointer;">';
      html += '<span class="toggle-icon">▶</span>';
      html += '<div class="summary-header-content">';
      html += '<span class="summary-title">📊 Business Idea Summary</span>';
      html += '<span class="internal-badge">Internal Output</span>';
      html += '</div></div>';
      html += '<div class="summary-content-wrapper" style="display: none;">';
    } else {
      html += '<div class="summary-header"><div class="summary-header-content">';
      html += '<span class="summary-title">📊 Business Idea Summary</span>';
      html += '<span class="internal-badge">Internal Output</span>';
      html += '</div><button class="summary-toggle-all">Expand All</button></div>';
    }
    return html;
  };

  const closeWrapper = (wrapperHtml: string): string => {
    if (mode === 'list') {
      wrapperHtml += CLOSE_DIV;
    }
    wrapperHtml += CLOSE_DIV;
    return wrapperHtml;
  };

  const openSection = (title: string, id: string, isEmpty: boolean): string =>
    `<div class="summary-section collapsible ${isEmpty ? 'empty-section' : ''}">` +
    '<h4 class="section-header-toggle"><span class="toggle-icon">▶</span>' +
    `<span class="section-title">${escapeHtml(title)}</span></h4>` +
    `<div class="section-content" id="${id}" style="display: none;">`;

  const closeSection = (): string => '</div></div>';

  return { sectionId, hasContent, openSection, closeSection, openWrapper, closeWrapper };
}

function renderList(items: any[], className = SUMMARY_LIST_CLASS): string {
  let html = `<ul class="${className}">`;
  items.forEach((item) => {
    html += `<li>${escapeHtml(String(item))}</li>`;
  });
  html += '</ul>';
  return html;
}

function renderProsCons(pros: any[] | undefined, cons: any[] | undefined): string {
  if (!pros && !cons) {
    return '';
  }
  let html = `<div class="${PROS_CONS_CLASS}">`;
  if (pros) {
    html += `<div class="${PROS_CLASS}"><h5>✅ Pros</h5><ul>`;
    pros.forEach((p) => {
      html += `<li>${escapeHtml(String(p))}</li>`;
    });
    html += CLOSE_UL_DIV;
  }
  if (cons) {
    html += `<div class="${CONS_CLASS}"><h5>⚠️ Cons</h5><ul>`;
    cons.forEach((c) => {
      html += `<li>${escapeHtml(String(c))}</li>`;
    });
    html += CLOSE_UL_DIV;
  }
  html += CLOSE_DIV;
  return html;
}

function closeListIfOpen(html: string, inList: boolean): { html: string; inList: boolean } {
  if (inList) {
    return { html: html + '</ul>', inList: false };
  }
  return { html, inList };
}

function processLine(line: string, html: string, inList: boolean): { html: string; inList: boolean } {
  const trimmed = line.trim();
  if (!trimmed) {
    return { html, inList };
  }

  if (trimmed.match(/^Part \d+\./)) {
    const listResult = closeListIfOpen(html, inList);
    return { html: listResult.html + `<h4 class="section-header">${escapeHtml(trimmed)}</h4>`, inList: false };
  }

  const subsectionPattern = /^(Insights from|Core problem insight:|Reason the Core Solution|Main features|Discussed solution options|Leading solution:|Persona:)/;
  if (trimmed.match(subsectionPattern)) {
    const listResult = closeListIfOpen(html, inList);
    return { html: listResult.html + `<h5 class="subsection-header">${escapeHtml(trimmed)}</h5>`, inList: false };
  }

  if (trimmed.startsWith('•')) {
    let newHtml = html;
    if (!inList) {
      newHtml += `<ul class="${SUMMARY_LIST_CLASS}">`;
    }
    newHtml += `<li>${escapeHtml(trimmed.substring(1).trim())}</li>`;
    return { html: newHtml, inList: true };
  }

  const result = closeListIfOpen(html, inList);
  return { html: result.html + `<p class="summary-text">${escapeHtml(trimmed)}</p>`, inList: false };
}

function renderStringSummary(summary: string, helpers: ReturnType<typeof createHelpers>): string {
  let html = helpers.openWrapper() + '<div class="summary-section">';
  const lines = String(summary).split('\n');
  let inList = false;

  for (const line of lines) {
    const result = processLine(line, html, inList);
    html = result.html;
    inList = result.inList;
  }

  const finalResult = closeListIfOpen(html, inList);
  html = finalResult.html + CLOSE_DIV;
  return helpers.closeWrapper(html);
}

function renderProblemHypothesis(probHyp: any, helpers: SectionHelper): string {
  let html = '';
  if (helpers.hasContent(probHyp.core_problem)) {
    html += `<p class="core-problem"><strong>Core Problem:</strong> ${escapeHtml(probHyp.core_problem)}</p>`;
  }
  if (helpers.hasContent(probHyp.sticky_note_problems)) {
    html += `<div><strong>Sticky Note Problems:</strong>${renderList(probHyp.sticky_note_problems)}${CLOSE_DIV}`;
  }
  if (helpers.hasContent(probHyp.specific_problems)) {
    html += `<div><strong>Specific Problems:</strong>${renderList(probHyp.specific_problems)}${CLOSE_DIV}`;
  }
  return html;
}

function renderLegacyProblemSection(prob: any, helpers: SectionHelper): string {
  if (!helpers.hasContent(prob.core_problem) && !helpers.hasContent(prob.example_problem_notes)) {
    return '';
  }
  const legacyId = helpers.sectionId('legacy-problem');
  let html = helpers.closeSection() + helpers.openSection('🎯 Problem', legacyId, false);
  if (helpers.hasContent(prob.core_problem)) {
    html += `<p class="core-problem"><strong>Core Problem:</strong> ${escapeHtml(prob.core_problem)}</p>`;
  }
  if (helpers.hasContent(prob.example_problem_notes)) {
    html += '<ul class="problem-notes">';
    prob.example_problem_notes.forEach((n: any) => {
      html += `<li>${escapeHtml(String(n))}</li>`;
    });
    html += '</ul>';
  }
  return html;
}

function renderProblemSection(summary: any, helpers: SectionHelper): string {
  const id = helpers.sectionId('problem-hypotheses');
  const hasAny = helpers.hasContent(summary.problem_hypothesis_summary) || helpers.hasContent(summary.problem_hypotheses);
  let html = helpers.openSection('🎯 Problem Hypotheses', id, !hasAny);

  if (helpers.hasContent(summary.problem_hypothesis_summary)) {
    html += renderProblemHypothesis(summary.problem_hypothesis_summary, helpers);
  } else if (helpers.hasContent(summary.problem_hypotheses)) {
    html += renderProblemHypothesis(summary.problem_hypotheses, helpers);
  } else {
    html += PLACEHOLDER;
  }

  if (helpers.hasContent(summary.problem_summary)) {
    html += renderLegacyProblemSection(summary.problem_summary, helpers);
  }

  return html + helpers.closeSection();
}

function renderCustomerProfile(profile: any, helpers: SectionHelper): string {
  let html = '';
  if (helpers.hasContent(profile.persona_name)) {
    html += `<p class="persona-name"><strong>Persona:</strong> ${escapeHtml(profile.persona_name)}`;
    const details = [profile.age, profile.gender, profile.location]
      .filter(helpers.hasContent)
      .map(v => escapeHtml(String(v)));
    if (details.length > 0) {
      html += ` (${details.join(', ')})`;
    }
    html += '</p>';
  }
  if (helpers.hasContent(profile.habits)) {
    html += `<div><strong>Habits:</strong>${renderList(profile.habits)}</div>`;
  }
  if (helpers.hasContent(profile.problems)) {
    html += `<div><strong>Problems:</strong>${renderList(profile.problems)}</div>`;
  }
  if (helpers.hasContent(profile.interview_insights)) {
    html += `<div><strong>Interview Insights:</strong>${renderList(profile.interview_insights)}</div>`;
  }
  if (helpers.hasContent(profile.core_insight)) {
    html += `<p class="core-insight"><strong>Core Insight:</strong> ${escapeHtml(profile.core_insight)}</p>`;
  }
  return html;
}

function renderCustomerSection(summary: any, helpers: SectionHelper): string {
  const id = helpers.sectionId('customer-profile');
  const hasCustomerSummary = typeof summary.customer_summary === 'string' && helpers.hasContent(summary.customer_summary);
  const hasAny = hasCustomerSummary || helpers.hasContent(summary.customer_profile);
  let html = helpers.openSection('👤 Customer Profile', id, !hasAny);

  if (hasCustomerSummary) {
    html += `<p class="insight-summary">${escapeHtml(summary.customer_summary)}</p>`;
  } else if (helpers.hasContent(summary.customer_profile)) {
    html += renderCustomerProfile(summary.customer_profile, helpers);
  } else {
    html += PLACEHOLDER;
  }

  return html + helpers.closeSection();
}

function renderSolutionDevelopment(sol: any, helpers: SectionHelper): string {
  let html = '';
  if (helpers.hasContent(sol.solution_options)) {
    html += `<div class="solution-options"><strong>Solution Options:</strong>${renderList(sol.solution_options)}${CLOSE_DIV}`;
  }
  if (helpers.hasContent(sol.core_solution_reason)) {
    html += `<div class="solution-reason"><strong>Why This Solution:</strong><p>${escapeHtml(sol.core_solution_reason)}</p>${CLOSE_DIV}`;
  }
  if (helpers.hasContent(sol.core_solution_concept)) {
    html += `<p class="solution-concept"><strong>Core Concept:</strong> ${escapeHtml(sol.core_solution_concept)}</p>`;
  }
  if (helpers.hasContent(sol.main_features_or_benefits)) {
    html += `<div class="features-benefits"><strong>Key Features:</strong>${renderList(sol.main_features_or_benefits)}${CLOSE_DIV}`;
  }
  html += renderProsCons(sol.pros, sol.cons);
  return html;
}

function renderSolutionOptions(solOpts: any, helpers: SectionHelper): string {
  let html = '';
  if (helpers.hasContent(solOpts.discussed_solutions)) {
    html += '<div class="discussed-solutions">';
    solOpts.discussed_solutions.forEach((sol: any, idx: number) => {
      const title = helpers.hasContent(sol?.solution) ? String(sol.solution) : `Option ${idx + 1}`;
      html += `<div class="solution-option"><p class="solution-text"><strong>${idx + 1}. ${escapeHtml(title)}</strong></p>`;
      html += renderProsCons(sol?.pros, sol?.cons);
      html += CLOSE_DIV;
    });
    html += CLOSE_DIV;
  }
  if (helpers.hasContent(solOpts.chosen_solution)) {
    html += `<p class="chosen-solution"><strong>✨ Chosen Solution:</strong> ${escapeHtml(solOpts.chosen_solution)}</p>`;
    if (helpers.hasContent(solOpts.selection_reason)) {
      html += `<p class="selection-reason"><em>${escapeHtml(solOpts.selection_reason)}</em></p>`;
    }
  }
  return html;
}

function renderCoreSolution(coreSol: any, helpers: SectionHelper): string {
  let html = '<div class="core-solution">';
  if (helpers.hasContent(coreSol.description)) {
    html += `<p class="solution-description">${escapeHtml(coreSol.description)}</p>`;
  }
  if (helpers.hasContent(coreSol.features)) {
    html += `<div><strong>Features:</strong>${renderList(coreSol.features)}${CLOSE_DIV}`;
  }
  if (helpers.hasContent(coreSol.benefits)) {
    html += `<div><strong>Benefits:</strong>${renderList(coreSol.benefits)}${CLOSE_DIV}`;
  }
  html += renderProsCons(coreSol.pros, coreSol.cons);
  html += CLOSE_DIV;
  return html;
}

function renderSolutionSection(summary: any, helpers: SectionHelper): string {
  const id = helpers.sectionId('solution');
  const hasAny = helpers.hasContent(summary.solution_development_summary) ||
                 helpers.hasContent(summary.solution_options) ||
                 helpers.hasContent(summary.core_solution);
  let html = helpers.openSection('💡 Solution', id, !hasAny);

  if (helpers.hasContent(summary.solution_development_summary)) {
    html += renderSolutionDevelopment(summary.solution_development_summary, helpers);
  }

  if (helpers.hasContent(summary.solution_options)) {
    html += renderSolutionOptions(summary.solution_options, helpers);
  }

  if (helpers.hasContent(summary.core_solution)) {
    html += renderCoreSolution(summary.core_solution, helpers);
  }

  if (!hasAny) {
    html += PLACEHOLDER;
  }
  return html + helpers.closeSection();
}

function renderSixSignsSection(summary: any, helpers: SectionHelper): string {
  const id = helpers.sectionId('six-signs');
  const hasAny = helpers.hasContent(summary.six_signs_insight) || helpers.hasContent(summary.six_signs_summary);
  let html = helpers.openSection('✨ Six Signs of Insight', id, !hasAny);

  if (helpers.hasContent(summary.six_signs_insight)) {
    const six = summary.six_signs_insight;
    const fields = [
      { key: 'real_problem', label: '❗ 1. Real Problem' },
      { key: 'meaningful_market', label: '👥 2. Meaningful Market' },
      { key: 'clear_benefit', label: '✅ 3. Clear Benefit' },
      { key: 'personal_edge', label: '💪 4. Personal Edge' },
      { key: 'early_validation', label: '🧪 5. Early Validation' },
      { key: 'feels_doable', label: '🎯 6. Feels Doable' }
    ];
    fields.forEach((f) => {
      if (helpers.hasContent(six[f.key])) {
        html += `<p><strong>${escapeHtml(f.label)}:</strong> ${escapeHtml(String(six[f.key]))}</p>`;
      }
    });
    html += renderProsCons(six.strengths, six.weaknesses);
    if (helpers.hasContent(six.suggestions)) {
      html += `<div><strong>Suggestions:</strong>${renderList(six.suggestions)}${CLOSE_DIV}`;
    }
  }

  if (helpers.hasContent(summary.six_signs_summary)) {
    const six = summary.six_signs_summary;
    if (helpers.hasContent(six.core_insight)) {
      html += `<p class="core-insight"><strong>Core Insight:</strong> ${escapeHtml(String(six.core_insight))}</p>`;
    }
    if (helpers.hasContent(six.strengths_or_good_fits) || helpers.hasContent(six.risks_or_weaknesses)) {
      html += `<div class="strengths-risks">`;
      if (helpers.hasContent(six.strengths_or_good_fits)) {
        html += `<div class="strengths"><h5>✅ Strengths/Good Fits</h5>${renderList(six.strengths_or_good_fits)}${CLOSE_DIV}`;
      }
      if (helpers.hasContent(six.risks_or_weaknesses)) {
        html += `<div class="risks"><h5>⚠️ Risks/Weaknesses</h5>${renderList(six.risks_or_weaknesses)}${CLOSE_DIV}`;
      }
      html += CLOSE_DIV;
    }
  }

  if (!hasAny) {
    html += PLACEHOLDER;
  }
  return html + helpers.closeSection();
}

function renderIkigaiSection(summary: any, helpers: SectionHelper): string {
  const id = helpers.sectionId('ikigai');
  const hasAny = helpers.hasContent(summary.ikigai) || helpers.hasContent(summary.ikigai_summary) || helpers.hasContent(summary.ikigai_synthesis_summary);
  let html = helpers.openSection('🎯 Ikigai Alignment', id, !hasAny);

  if (helpers.hasContent(summary.ikigai)) {
    const ik = summary.ikigai;
    const items = [
      { label: 'What You Love', icon: '❤️', arr: ik.love },
      { label: "What You're Good At", icon: '💪', arr: ik.good_at },
      { label: 'What the World Needs', icon: '🌍', arr: ik.world_needs },
      { label: 'What You Can Be Paid For', icon: '💰', arr: ik.paid_for }
    ];
    items.forEach(({ label, icon, arr }) => {
      if (helpers.hasContent(arr)) {
        html += `<div class="ikigai-item"><strong>${escapeHtml(icon)} ${escapeHtml(label)}:</strong>${renderList(arr)}${CLOSE_DIV}`;
      }
    });
    if (helpers.hasContent(ik.alignment_explanation)) {
      html += `<p class="ikigai-alignment"><strong>🔄 Alignment:</strong> ${escapeHtml(String(ik.alignment_explanation))}</p>`;
    }
  }

  if (helpers.hasContent(summary.ikigai_summary)) {
    const ik = summary.ikigai_summary;
    const fields = [
      { label: 'What You Love', icon: '❤️', value: ik.what_you_love },
      { label: "What You're Good At", icon: '💪', value: ik.what_you_are_good_at },
      { label: 'What the World Needs', icon: '🌍', value: ik.what_the_world_needs },
      { label: 'What You Can Be Paid For', icon: '💰', value: ik.what_you_can_be_paid_for }
    ];
    fields.forEach(({ label, icon, value }) => {
      if (helpers.hasContent(value)) {
        html += `<div class="ikigai-item"><strong>${escapeHtml(icon)} ${escapeHtml(label)}:</strong>`;
        html += Array.isArray(value) ? renderList(value) : `<p>${escapeHtml(String(value))}</p>`;
        html += '</div>';
      }
    });
    if (helpers.hasContent(ik.ikigai_synthesis)) {
      html += `<div class="ikigai-synthesis"><strong>🔄 Synthesis:</strong><p>${escapeHtml(String(ik.ikigai_synthesis))}</p>${CLOSE_DIV}`;
    }
    if (helpers.hasContent(ik.ikigai_statement)) {
      const statement = `<div class="ikigai-statement"><strong>✨ Ikigai Statement:</strong>`;
      html += `${statement}<p>${escapeHtml(String(ik.ikigai_statement))}</p>${CLOSE_DIV}`;
    }
  }

  if (helpers.hasContent(summary.ikigai_synthesis_summary)) {
    html += `<p class="ikigai-synthesis"><strong>Summary:</strong> ${escapeHtml(String(summary.ikigai_synthesis_summary))}</p>`;
  }

  if (!hasAny) {
    html += PLACEHOLDER;
  }
  return html + helpers.closeSection();
}

function renderMiscSections(summary: any, helpers: SectionHelper): string {
  let html = '';

  if (helpers.hasContent(summary.insight_discovery_summary)) {
    const id = helpers.sectionId('insight-discovery');
    html += helpers.openSection('💡 Insight Discovery', id, false);
    html += `<p class="insight-summary">${escapeHtml(String(summary.insight_discovery_summary))}</p>`;
    html += helpers.closeSection();
  }

  if (helpers.hasContent(summary.key_strengths) || helpers.hasContent(summary.key_weaknesses)) {
    const id = helpers.sectionId('key-strengths-weaknesses');
    html += helpers.openSection('📊 Key Strengths & Weaknesses', id, false);
    if (helpers.hasContent(summary.key_strengths)) {
      html += `<div class="strengths"><h5>✅ Strengths</h5>${renderList(summary.key_strengths)}${CLOSE_DIV}`;
    }
    if (helpers.hasContent(summary.key_weaknesses)) {
      html += `<div class="risks"><h5>⚠️ Weaknesses</h5>${renderList(summary.key_weaknesses)}${CLOSE_DIV}`;
    }
    html += helpers.closeSection();
  }

  if (helpers.hasContent(summary.notes)) {
    const id = helpers.sectionId('notes');
    html += helpers.openSection('📝 Notes', id, false);
    if (Array.isArray(summary.notes)) {
      html += renderList(summary.notes);
    } else {
      html += `<p class="summary-notes">${escapeHtml(String(summary.notes))}</p>`;
    }
    html += helpers.closeSection();
  }

  return html;
}

export function renderBusinessIdeaSummary(summary: any, mode: 'detail' | 'list' = 'detail'): string {
  if (!summary) {
    return '';
  }

  const helpers = createHelpers(mode);

  if (typeof summary === 'string') {
    return renderStringSummary(summary, helpers);
  }

  let html = helpers.openWrapper();

  if (helpers.hasContent(summary.idea_overview)) {
    html += `<div class="idea-overview">${escapeHtml(summary.idea_overview)}</div>`;
  }

  html += renderProblemSection(summary, helpers);
  html += renderCustomerSection(summary, helpers);
  html += renderSolutionSection(summary, helpers);
  html += renderSixSignsSection(summary, helpers);
  html += renderIkigaiSection(summary, helpers);
  html += renderMiscSections(summary, helpers);

  return helpers.closeWrapper(html);
}
