import { Injectable } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Trace } from '../models/annotation.model';
import { beautifyHumanMessage, formatAIMessage, escapeHtml } from '../utils/message-formatters.util';
import {
  createMessageHtml,
  createTurnCardHtml,
  createNoTracesHtml,
  createNoConversationHtml,
  createNoTurnDataHtml,
  createViewingTurnBadgeHtml,
  createTurnProgressHtml,
  HTML_CLASSES
} from '../utils/html-builders.util';

export interface RenderedConversation {
  conversationHtml: SafeHtml;
  previousHistoryHtml: SafeHtml;
  hasPreviousHistory: boolean;
  previousHistoryCount: number;
}

@Injectable({
  providedIn: 'root'
})
export class ConversationRenderingService {
  constructor(private readonly sanitizer: DomSanitizer) {}

  renderTraces(
    traces: Trace[],
    currentIndex: number,
    selectedErrorTurn: number | null,
    allTurns: any[]
  ): RenderedConversation {
    if (traces.length === 0) {
      return {
        conversationHtml: this.sanitizer.bypassSecurityTrustHtml(createNoTracesHtml()),
        previousHistoryHtml: this.sanitizer.bypassSecurityTrustHtml(''),
        hasPreviousHistory: false,
        previousHistoryCount: 0
      };
    }

    if (currentIndex < 0 || currentIndex >= traces.length) {
      return {
        conversationHtml: this.sanitizer.bypassSecurityTrustHtml('<p class="loading">No trace available</p>'),
        previousHistoryHtml: this.sanitizer.bypassSecurityTrustHtml(''),
        hasPreviousHistory: false,
        previousHistoryCount: 0
      };
    }

    const trace = traces[currentIndex];
    const viewingTurn = (trace as any).currentTurnNumber || trace.currentTurnNumber;
    const isViewingSpecificTurn = (trace as any).viewingSpecificTurn;

    let html = '';

    if (viewingTurn && isViewingSpecificTurn) {
      html += createViewingTurnBadgeHtml(viewingTurn);
    }

    const conversation = trace.conversation;

    if (!conversation || !conversation.latestTurn) {
      return {
        conversationHtml: this.sanitizer.bypassSecurityTrustHtml(html + createNoConversationHtml()),
        previousHistoryHtml: this.sanitizer.bypassSecurityTrustHtml(''),
        hasPreviousHistory: false,
        previousHistoryCount: 0
      };
    }

    let filteredConversation = conversation;
    if (viewingTurn && conversation.previousHistory) {
      const previousMessages = conversation.previousHistory.filter(msg =>
        (msg.turnNumber || 0) <= viewingTurn
      );

      const messagesAtViewingTurn = conversation.previousHistory.filter(msg =>
        msg.turnNumber === viewingTurn
      );

      const humanMsg = messagesAtViewingTurn.find(m => m.role === 'human');
      const aiMsg = messagesAtViewingTurn.find(m => m.role === 'ai');

      filteredConversation = {
        latestTurn: {
          human: humanMsg?.content || null,
          ai: aiMsg?.content || null,
          turnNumber: viewingTurn
        },
        previousHistory: previousMessages.filter(msg => (msg.turnNumber || 0) < viewingTurn)
      };
    }

    const latestTurn = filteredConversation.latestTurn;
    if (!latestTurn) {
      return {
        conversationHtml: this.sanitizer.bypassSecurityTrustHtml(html + createNoTurnDataHtml()),
        previousHistoryHtml: this.sanitizer.bypassSecurityTrustHtml(''),
        hasPreviousHistory: false,
        previousHistoryCount: 0
      };
    }

    html += this.renderLatestTurn(latestTurn);

    const historyResult = this.renderPreviousHistory(
      filteredConversation.previousHistory,
      selectedErrorTurn,
      allTurns,
      trace
    );

    return {
      conversationHtml: this.sanitizer.bypassSecurityTrustHtml(html),
      ...historyResult
    };
  }

  private renderLatestTurn(latestTurn: any): string {
    let html = '<mat-card appearance="outlined" class="latest-turn-card">';
    html += '<mat-card-header>';
    html += '<div class="turn-badge-container">';

    const totalTurns = latestTurn.turnNumber;
    html += createTurnProgressHtml(latestTurn.turnNumber, totalTurns);

    html += `<mat-chip class="mdc-evolution-chip turn-badge-chip"><span class="mdc-evolution-chip__text-label">Turn ${latestTurn.turnNumber}</span></mat-chip>`;
    html += '<span class="turn-subtitle">Latest turn</span>';
    html += '</div>';
    html += '</mat-card-header>';
    html += '<mat-card-content>';

    // AI RESPONSE FIRST (most important - this is what we're annotating)
    if (latestTurn.ai) {
      const aiContent = formatAIMessage(latestTurn.ai);
      html += createMessageHtml('ai', 'AI', aiContent, true);
    }

    html += this.renderHumanMessage(latestTurn.human, true);

    html += '</mat-card-content>';
    html += '</mat-card>';

    return html;
  }

  private renderHumanMessage(humanContent: string | null | undefined, isLatest: boolean): string {
    if (humanContent) {
      const humanFormatted = beautifyHumanMessage(humanContent);
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = humanFormatted;
      const textContent = tempDiv.textContent || tempDiv.innerText || '';

      if (textContent.trim().length > 0) {
        return createMessageHtml('human', 'Human', humanFormatted, isLatest);
      }
    }

    return createMessageHtml('human', 'Human', '<em class="no-human-input">No human input in this turn</em>', isLatest);
  }

  private renderPreviousHistory(
    previousHistory: any[] | undefined,
    selectedErrorTurn: number | null,
    allTurns: any[],
    trace: Trace
  ): { previousHistoryHtml: SafeHtml; hasPreviousHistory: boolean; previousHistoryCount: number } {
    if (!previousHistory || previousHistory.length === 0) {
      return {
        previousHistoryHtml: this.sanitizer.bypassSecurityTrustHtml(''),
        hasPreviousHistory: false,
        previousHistoryCount: 0
      };
    }

    const uniqueTurnNumbers = new Set(
      previousHistory.map(msg => msg.turnNumber).filter(num => num !== undefined)
    );
    const previousHistoryCount = uniqueTurnNumbers.size;

    let historyHtml = '';
    const turnGroups: { [key: number]: { human?: any, ai?: any, runId?: string } } = {};

    previousHistory.forEach((msg) => {
      const turnNum = msg.turnNumber || 0;
      if (!turnGroups[turnNum]) {
        turnGroups[turnNum] = {};
      }

      if (msg.role === 'human') {
        turnGroups[turnNum].human = msg;
      } else {
        turnGroups[turnNum].ai = msg;
      }

      if (!turnGroups[turnNum].runId && msg.runId) {
        turnGroups[turnNum].runId = msg.runId;
      }
    });

    const sortedTurns = Object.entries(turnGroups)
      .map(([num, turn]) => ({ turnNumber: parseInt(num), ...turn }))
      .sort((a, b) => b.turnNumber - a.turnNumber);

    let currentWhiteboard: any = null;

    sortedTurns.forEach(turn => {
      const turnNum = turn.turnNumber;
      const isSelected = selectedErrorTurn === turnNum;
      const selectedClass = isSelected ? HTML_CLASSES.SELECTED_ERROR : '';

      const actualTurn = allTurns.find(t => t.turnNumber === turnNum);
      const turnRunId = actualTurn?.run?.id || turn.runId || trace.id || '';

      const dataTurnNum = `data-turn-number="${turnNum}"`;
      const dataRunId = `data-run-id="${escapeHtml(turnRunId)}"`;

      const turnCardId = `turn-card-${turnNum}`;
      historyHtml += createTurnCardHtml(
        turnNum,
        turnCardId,
        selectedClass,
        dataTurnNum,
        dataRunId
      );
      historyHtml += '<div class="turn-card-header">';
      historyHtml += `<span class="turn-number-badge">Turn ${turnNum}</span>`;

      if (isSelected) {
        historyHtml += '<span class="error-marker">Error started here</span>';
      } else {
        historyHtml += '<span class="click-hint click-hint-text">Click to jump to this turn</span>';
      }

      historyHtml += '</div>';

      if (turn.ai) {
        try {
          const parsed = JSON.parse(turn.ai.content);
          if (parsed.whiteboard) {
            currentWhiteboard = parsed.whiteboard;
          }
        } catch (e) {
          // Not JSON, no whiteboard to extract
        }

        historyHtml += createMessageHtml(
          'ai',
          'AI',
          formatAIMessage(turn.ai.content, currentWhiteboard, 'list'),
          false
        ).replace('message-ai', 'message-ai previous-turn');
      }

      historyHtml += this.renderHumanMessage(turn.human?.content, false)
        .replace('message-human', 'message-human previous-turn');

      historyHtml += '</div>';
    });

    return {
      previousHistoryHtml: this.sanitizer.bypassSecurityTrustHtml(historyHtml),
      hasPreviousHistory: true,
      previousHistoryCount
    };
  }
}
