import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ConversationListComponent } from './components/conversation-list/conversation-list.component';
import { AnnotationViewComponent } from './components/annotation-view/annotation-view.component';
import { ConversationService, ConversationSummary, ConversationTurn } from './services/conversation.service';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatSidenavModule } from '@angular/material/sidenav';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ConversationListComponent,
    AnnotationViewComponent,
    MatProgressSpinnerModule,
    MatButtonModule,
    MatIconModule,
    MatToolbarModule,
    MatSidenavModule
  ],
  template: `
    <mat-sidenav-container class="app-container">
      <mat-sidenav #sidenav mode="side" opened class="conversation-sidenav">
        <div class="sidenav-header">
          <h2>
            <mat-icon>chat</mat-icon>
            Conversations
          </h2>
        </div>
        <app-conversation-list
          (conversationSelected)="onConversationSelected($event)">
        </app-conversation-list>
      </mat-sidenav>

      <mat-sidenav-content class="main-content">
        <!-- Toggle Button -->
        <button
          mat-icon-button
          class="sidenav-toggle"
          (click)="sidenav.toggle()"
          [attr.aria-label]="sidenav.opened ? 'Close sidebar' : 'Open sidebar'">
          <mat-icon>{{ sidenav.opened ? 'menu_open' : 'menu' }}</mat-icon>
        </button>

        <!-- Loading State -->
        <div *ngIf="isLoading" class="loading-overlay">
          <mat-progress-spinner mode="indeterminate" diameter="60"></mat-progress-spinner>
          <p>{{ loadingMessage }}</p>
        </div>

        <!-- Annotation View -->
        <div *ngIf="!isLoading && currentTurn" class="annotation-container">
          <app-annotation-view
            [traces]="[currentTurn.run]"
            [currentIndex]="0"
            [hasMore]="false"
            [isLoading]="false"
            [threadId]="selectedThreadId || undefined"
            [allTurns]="currentConversation?.turns || []"
            (save)="onSaveAnnotation($event)"
            (jumpToTurn)="onJumpToTurn($event)"
          ></app-annotation-view>
        </div>

        <!-- Empty State -->
        <div *ngIf="!isLoading && !currentConversation" class="empty-state">
          <mat-icon>chat_bubble_outline</mat-icon>
          <h2>Select a conversation to start annotating</h2>
          <p>Choose a conversation from the list on the left</p>
        </div>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: [`
    .app-container {
      height: 100vh;
      overflow: hidden;
    }

    .conversation-sidenav {
      width: 320px;
      border-right: 1px solid #e0e0e0;
    }

    .sidenav-header {
      padding: 16px;
      background: white;
      border-bottom: 1px solid #e0e0e0;
    }

    .sidenav-header h2 {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      font-size: 18px;
      font-weight: 500;
    }

    .main-content {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      position: relative;
    }

    .sidenav-toggle {
      position: fixed;
      top: 16px;
      left: 16px;
      z-index: 100;
      background: white;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    }

    .sidenav-toggle:hover {
      background: #f5f5f5;
    }

    .loading-overlay {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100%;
      gap: 20px;
    }

    .annotation-container {
      flex: 1;
      overflow: auto;
    }

    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: #999;
      gap: 16px;
      padding: 40px;
      text-align: center;
    }

    .empty-state mat-icon {
      font-size: 80px;
      width: 80px;
      height: 80px;
      opacity: 0.3;
    }

    .empty-state h2 {
      margin: 0;
      font-weight: 400;
      font-size: 24px;
    }

    .empty-state p {
      margin: 0;
      font-size: 14px;
    }

    .analyze-button {
      margin-top: 12px;
      width: 100%;
    }

    .analysis-container {
      padding: 24px;
      height: 100%;
      overflow-y: auto;
    }

    .analysis-header {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 24px;
      padding-bottom: 16px;
      border-bottom: 2px solid #e0e0e0;
    }

    .analysis-header h2 {
      flex: 1;
      margin: 0;
    }

    .analysis-summary {
      background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
      padding: 24px;
      border-radius: 12px;
      margin-bottom: 24px;
      border: 1px solid #bae6fd;
    }

    .quality-assessment {
      background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
      padding: 24px;
      border-radius: 12px;
      margin-bottom: 24px;
      border: 1px solid #bbf7d0;
    }

    .quality-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
    }

    .quality-header mat-icon {
      color: #16a34a;
      font-size: 28px;
      width: 28px;
      height: 28px;
    }

    .quality-header h3 {
      margin: 0;
      color: #15803d;
    }

    .quality-stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }

    .stat-card {
      background: white;
      padding: 16px;
      border-radius: 8px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      border: 2px solid #e5e7eb;
      transition: all 250ms ease;
    }

    .stat-card.success {
      border-color: #22c55e;
      background: linear-gradient(135deg, #f0fdf4 0%, white 100%);
    }

    .stat-card.warning {
      border-color: #f59e0b;
      background: linear-gradient(135deg, #fffbeb 0%, white 100%);
    }

    .stat-label {
      font-size: 0.875rem;
      color: #6b7280;
      font-weight: 500;
    }

    .stat-value {
      font-size: 2rem;
      font-weight: 700;
      color: #1f2937;
    }

    .quality-notes {
      color: #166534;
      font-style: italic;
      margin: 0;
      padding: 12px;
      background: rgba(255, 255, 255, 0.5);
      border-radius: 6px;
    }

    .failure-modes-section {
      margin-top: 24px;
    }

    .failure-modes-section h3 {
      margin-bottom: 20px;
      color: #1f2937;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .no-failures {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 40px;
      color: #10b981;
      gap: 12px;
    }

    .no-failures mat-icon {
      font-size: 64px;
      width: 64px;
      height: 64px;
    }

    .failure-modes-list {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .failure-mode-card {
      background: white;
      border: 2px solid #e5e7eb;
      border-radius: 12px;
      padding: 24px;
      transition: all 300ms ease;
    }

    .failure-mode-card:hover {
      border-color: #3b82f6;
      box-shadow: 0 4px 12px rgba(59, 130, 246, 0.15);
      transform: translateY(-2px);
    }

    .failure-mode-card.high-confidence {
      border-color: #10b981;
      background: linear-gradient(135deg, #ecfdf5 0%, white 100%);
    }

    .mode-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 20px;
      padding-bottom: 16px;
      border-bottom: 2px solid #f3f4f6;
    }

    .mode-title-section {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 1;
    }

    .mode-number {
      background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
      color: white;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 0.875rem;
    }

    .mode-title-section h4 {
      margin: 0;
      color: #1f2937;
      flex: 1;
    }

    .category-badge {
      background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%);
      color: #1e40af;
      padding: 6px 14px;
      border-radius: 20px;
      font-size: 0.75rem;
      font-weight: 600;
      border: 1px solid #93c5fd;
      white-space: nowrap;
    }

    .mode-metrics {
      display: flex;
      flex-direction: column;
      gap: 8px;
      align-items: flex-end;
    }

    .confidence-badge {
      background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
      color: #92400e;
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 0.75rem;
      font-weight: 600;
      border: 1px solid #fbbf24;
    }

    .confidence-badge.high {
      background: linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%);
      color: #065f46;
      border-color: #34d399;
    }

    .count-badge {
      background: #f3f4f6;
      color: #4b5563;
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 0.75rem;
      font-weight: 600;
    }

    .mode-body {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .mode-section {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .mode-section strong {
      color: #4b5563;
      font-size: 0.875rem;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .inline-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: #6b7280;
    }

    .mode-section p {
      margin: 0;
      color: #1f2937;
      line-height: 1.6;
      padding-left: 24px;
    }

    .root-cause {
      background: #fef2f2;
      padding: 12px;
      border-radius: 8px;
      border-left: 3px solid #ef4444;
      font-family: 'SF Mono', monospace;
      font-size: 0.875rem;
    }

    .recommendation {
      background: #f0fdf4;
      padding: 12px;
      border-radius: 8px;
      border-left: 3px solid #22c55e;
      font-weight: 500;
    }

    .run-ids {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding-left: 24px;
    }

    .run-id {
      background: #f3f4f6;
      padding: 4px 10px;
      border-radius: 6px;
      font-family: 'SF Mono', monospace;
      font-size: 0.75rem;
      color: #4b5563;
      border: 1px solid #d1d5db;
    }

    .no-analysis {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 300px;
      color: #999;
      gap: 16px;
      text-align: center;
      padding: 40px;
    }

    .no-analysis mat-icon {
      font-size: 80px;
      width: 80px;
      height: 80px;
      opacity: 0.3;
      color: #3b82f6;
    }

    .no-analysis h3 {
      margin: 0;
      color: #1f2937;
      font-size: 1.5rem;
    }

    .no-analysis p {
      margin: 0;
      color: #6b7280;
    }

    .analysis-info {
      font-size: 0.875rem;
      max-width: 500px;
      color: #9ca3af !important;
    }
  `]
})
export class AppComponent implements OnInit {
  selectedThreadId: string | null = null;
  currentConversation: any = null;
  currentTurnIndex = 0;
  currentTurn: ConversationTurn | null = null;
  isLoading = false;
  isSaving = false;
  loadingMessage = 'Loading...';
  private readonly subscriptions = new Subscription();

  constructor(
    private readonly conversationService: ConversationService
  ) {}

  ngOnInit(): void {
    this.subscriptions.add(
      this.conversationService.currentConversation$.subscribe(conv => {
        this.currentConversation = conv;
        this.updateCurrentTurn();
      })
    );

    this.subscriptions.add(
      this.conversationService.currentTurnIndex$.subscribe(index => {
        this.currentTurnIndex = index;
        this.updateCurrentTurn();
      })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  onConversationSelected(conversation: ConversationSummary): void {
    console.log('📂 Selected conversation:', conversation);
    this.selectedThreadId = conversation.threadId;
    this.isLoading = true;
    this.loadingMessage = 'Loading all conversation turns...';

    // Load ALL turns to navigate through them
    this.conversationService.loadAllTurns(conversation.threadId).subscribe({
      next: (details) => {
        console.log('✅ Loaded all conversation turns:', details);
        this.isLoading = false;
      },
      error: (err) => {
        console.error('❌ Failed to load conversation turns:', err);
        this.isLoading = false;
        alert('Failed to load conversation. Check console for details.');
      }
    });
  }

  updateCurrentTurn(): void {
    if (this.currentConversation && this.currentTurnIndex >= 0) {
      this.currentTurn = this.currentConversation.turns[this.currentTurnIndex] || null;
    } else {
      this.currentTurn = null;
    }
  }

  private navigateToNextUnannotated(): void {
    if (!this.currentConversation) {
      return;
    }

    // Find next unannotated turn
    for (let i = this.currentTurnIndex + 1; i < this.currentConversation.totalTurns; i++) {
      const turn = this.currentConversation.turns[i];
      if (!turn.isAnnotated) {
        this.conversationService.setCurrentTurnIndex(i);
        return;
      }
    }

    // If no more unannotated turns ahead, check earlier turns
    for (let i = 0; i < this.currentTurnIndex; i++) {
      const turn = this.currentConversation.turns[i];
      if (!turn.isAnnotated) {
        this.conversationService.setCurrentTurnIndex(i);
        return;
      }
    }

    console.log('✅ All turns annotated in this conversation!');
  }

  onSaveAnnotation(event: { verdict: string; notes: string }): void {
    if (!this.selectedThreadId || !this.currentTurn) {
      alert('No turn selected');
      return;
    }

    const annotation = {
      id: `${this.selectedThreadId}_${this.currentTurnIndex}`,
      threadId: this.selectedThreadId,
      turnNumber: this.currentTurnIndex + 1,
      verdict: event.verdict as 'good' | 'bad',
      notes: event.notes || '',
      timestamp: new Date().toISOString(),
      conversation: {
        human: this.currentTurn.run.conversation?.latestTurn?.human || null,
        ai: this.currentTurn.run.conversation?.latestTurn?.ai || null
      }
    };

    // Feedback is now handled directly in annotation-view component via ApiService
    this.isSaving = false;

    // Mark turn as annotated
    if (this.currentTurn) {
      this.currentTurn.isAnnotated = true;
    }

    // Auto-navigate to next unannotated turn
    this.navigateToNextUnannotated();
  }

  onJumpToTurn(event: { runId: string; turnNumber: number }): void {
    if (!this.currentConversation) {
      console.error('❌ No conversation loaded');
      return;
    }

    // Fast lookup - find turn index by runId
    const turnIndex = this.currentConversation.turns.findIndex(
      (turn: any) => turn.run.id === event.runId
    );

    if (turnIndex !== -1) {
      console.log(`🚀 Jumping to turn ${event.turnNumber} (index ${turnIndex})`);

      // Set index immediately - no delay
      this.conversationService.setCurrentTurnIndex(turnIndex);

      // Smooth scroll to top of annotation view after render
      setTimeout(() => {
        const annotationContainer = document.querySelector('.annotation-container');
        if (annotationContainer) {
          annotationContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 50);
    } else {
      console.error('❌ Turn not found - runId:', event.runId);
      alert(`Could not find turn ${event.turnNumber}. Please refresh the page.`);
    }
  }
}
