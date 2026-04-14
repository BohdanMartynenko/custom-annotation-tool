import { Component, OnInit, OnDestroy, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { FormsModule } from '@angular/forms';
import { ConversationService, ConversationSummary } from '../../services/conversation.service';
import { Subscription, interval } from 'rxjs';

@Component({
  selector: 'app-conversation-list',
  standalone: true,
  imports: [
    CommonModule,
    MatListModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatBadgeModule,
    MatButtonModule,
    MatSelectModule,
    MatFormFieldModule,
    MatTooltipModule,
    MatChipsModule,
    FormsModule
  ],
  template: `
    <div class="conversation-list-container">
      <div class="list-header">
        <mat-form-field class="time-filter" appearance="outline">
          <mat-label>Time Range</mat-label>
          <mat-select [(value)]="selectedDaysBack" (selectionChange)="onTimeFilterChange()">
            <mat-option [value]="7">Last 7 days</mat-option>
            <mat-option [value]="14">Last 14 days</mat-option>
            <mat-option [value]="30">Last 30 days</mat-option>
          </mat-select>
        </mat-form-field>
        <button
          mat-icon-button
          (click)="refresh()"
          [disabled]="isLoading"
          matTooltip="Refresh">
          <mat-icon>refresh</mat-icon>
        </button>
      </div>

      <!-- Loading Progress Bar -->
      <div *ngIf="isLoading" class="loading-progress-container">
        <div class="loading-progress-bar"></div>
      </div>

      <div *ngIf="isLoading" class="loading-message">
        <mat-icon class="loading-icon">hourglass_empty</mat-icon>
        <div class="loading-text-simple">
          <p class="loading-title">Loading Threads</p>
          <p class="loading-subtitle">Fetching your recent threads...</p>
        </div>
      </div>

      <div *ngIf="!isLoading && conversations.length > 0" class="ordering-info">
        <mat-icon class="small-icon">info</mat-icon>
        <span>Most active threads at top</span>
      </div>

      <mat-nav-list *ngIf="!isLoading && conversations.length > 0">
        <mat-list-item
          *ngFor="let conv of conversations; let i = index"
          (click)="selectConversation(conv)"
          [class.selected]="selectedThreadId === conv.threadId"
          disableRipple
          class="conversation-item">
          <div class="conversation-content">
            <div class="conversation-header">
              <mat-icon class="thread-icon">forum</mat-icon>
              <span class="thread-title">Thread {{ i + 1 }}</span>
            </div>
            <div class="conversation-meta">
              <span class="trace-count">
                <mat-icon class="small-icon">chat_bubble</mat-icon>
                {{ conv.traceCount }} trace{{ conv.traceCount !== 1 ? 's' : '' }}
              </span>
              <span class="date" [matTooltip]="getTimestampTooltip(conv)">
                {{ formatDate(conv.lastActiveAt) }}
              </span>
            </div>
            <div class="thread-id-line">
              <span class="id-label">ID:</span>
              <code
                class="thread-id"
                [class.copied]="copiedThreadId === conv.threadId"
                (click)="copyThreadId($event, conv.threadId)"
                matTooltip="Click to copy">
                {{ conv.threadId.substring(0, 8) }}...
                <mat-icon class="copy-icon">{{ copiedThreadId === conv.threadId ? 'check' : 'content_copy' }}</mat-icon>
              </code>
            </div>
          </div>
        </mat-list-item>
      </mat-nav-list>

      <div *ngIf="!isLoading && conversations.length > 0" class="thread-count-footer">
        <mat-icon class="small-icon" style="vertical-align: middle; margin-right: 6px;">info</mat-icon>
        Showing {{ conversations.length }} thread{{ conversations.length !== 1 ? 's' : '' }}
      </div>

      <div *ngIf="!isLoading && conversations.length === 0" class="empty-state">
        <mat-icon>chat_bubble_outline</mat-icon>
        <p>No threads found</p>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      background: linear-gradient(180deg, rgba(91, 127, 199, 0.03) 0%, rgba(91, 127, 199, 0.01) 100%);
      padding: 12px;
      height: 100%;
    }

    .conversation-list-container {
      height: 100%;
      display: flex;
      flex-direction: column;
      background: white;
      border-radius: 16px;
      box-shadow: 0 4px 12px rgba(91, 127, 199, 0.08), 0 2px 6px rgba(0, 0, 0, 0.04);
      border: 1px solid rgba(91, 127, 199, 0.1);
      overflow: hidden;
    }

    .list-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 20px;
      gap: 12px;
      background: linear-gradient(180deg, #fafaf9 0%, white 100%);
      border-bottom: 2px solid rgba(91, 127, 199, 0.08);
      box-shadow: 0 2px 8px rgba(91, 127, 199, 0.04);
      flex-shrink: 0;
      z-index: 10;
    }

    /* Scrollable list container */
    mat-nav-list {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 8px 0;
      min-height: 0;
      scroll-behavior: smooth;
    }

    /* Custom scrollbar */
    mat-nav-list::-webkit-scrollbar {
      width: 8px;
    }

    mat-nav-list::-webkit-scrollbar-track {
      background: rgba(91, 127, 199, 0.04);
      border-radius: 10px;
      margin: 8px 4px;
    }

    mat-nav-list::-webkit-scrollbar-thumb {
      background: linear-gradient(180deg, rgba(91, 127, 199, 0.3), rgba(91, 127, 199, 0.5));
      border-radius: 10px;
      border: 2px solid transparent;
      background-clip: content-box;
      transition: background 250ms ease;
    }

    mat-nav-list::-webkit-scrollbar-thumb:hover {
      background: linear-gradient(180deg, rgba(91, 127, 199, 0.5), rgba(91, 127, 199, 0.7));
      background-clip: content-box;
    }

    .time-filter {
      flex: 1;
      font-size: 15px;
    }

    .time-filter ::ng-deep .mat-mdc-form-field-subscript-wrapper {
      display: none;
    }

    .time-filter ::ng-deep .mat-mdc-text-field-wrapper {
      border-radius: 10px;
    }

    /* Scroll fade indicators */
    .conversation-list-container::after {
      content: '';
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      height: 40px;
      background: linear-gradient(to top, white, transparent);
      pointer-events: none;
      opacity: 0.8;
      z-index: 5;
    }

    .list-header button {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      background: rgba(91, 127, 199, 0.08);
      transition: all 250ms cubic-bezier(0.4, 0, 0.2, 1);
    }

    .list-header button:hover:not(:disabled) {
      background: rgba(91, 127, 199, 0.15);
      transform: scale(1.05) rotate(180deg);
    }

    .list-header button mat-icon {
      color: #5b7fc7;
    }

    .ordering-info {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 10px 20px;
      background: linear-gradient(135deg, rgba(91, 127, 199, 0.08) 0%, rgba(91, 127, 199, 0.05) 100%);
      border-bottom: 1px solid rgba(91, 127, 199, 0.1);
      font-size: 0.8125rem;
      color: #78716c;
      font-weight: 500;
      flex-shrink: 0;
    }

    .ordering-info mat-icon {
      color: #5b7fc7;
    }

    /* Loading Progress Bar */
    .loading-progress-container {
      position: relative;
      height: 3px;
      background: rgba(91, 127, 199, 0.1);
      overflow: hidden;
      flex-shrink: 0;
    }

    .loading-progress-bar {
      position: absolute;
      top: 0;
      left: 0;
      height: 100%;
      width: 30%;
      background: linear-gradient(90deg,
        rgba(91, 127, 199, 0.6) 0%,
        #5b7fc7 50%,
        rgba(91, 127, 199, 0.6) 100%);
      animation: progressSlide 1.5s ease-in-out infinite;
      box-shadow: 0 0 10px rgba(91, 127, 199, 0.5);
    }

    @keyframes progressSlide {
      0% {
        left: -30%;
      }
      100% {
        left: 100%;
      }
    }

    /* Loading Message in Sidebar */
    .loading-message {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 24px 20px;
      background: linear-gradient(135deg, rgba(91, 127, 199, 0.04) 0%, rgba(91, 127, 199, 0.06) 100%);
      border-bottom: 1px solid rgba(91, 127, 199, 0.1);
      animation: fadeIn 300ms ease;
      flex-shrink: 0;
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    .loading-icon {
      font-size: 32px;
      width: 32px;
      height: 32px;
      color: #5b7fc7;
      animation: rotate 2s linear infinite;
    }

    @keyframes rotate {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    .loading-text-simple {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .loading-title {
      margin: 0;
      font-size: 0.95rem;
      font-weight: 600;
      color: #5b7fc7;
    }

    .loading-subtitle {
      margin: 0;
      font-size: 0.8125rem;
      color: #78716c;
      font-weight: 400;
    }

    .conversation-item {
      cursor: pointer;
      transition: all 300ms cubic-bezier(0.4, 0, 0.2, 1);
      border-bottom: 1px solid rgba(91, 127, 199, 0.06);
      background: transparent;
      border-radius: 16px;
      margin: 6px 12px;
      padding: 0 !important;
      position: relative;
      overflow: visible;
      min-height: auto;
      height: auto !important;
      box-shadow: none !important;

      /* Disable MDC list-item state layers (hover/focus/pressed can look like a shadow/halo) */
      --mdc-list-list-item-hover-state-layer-color: transparent;
      --mdc-list-list-item-focus-state-layer-color: transparent;
      --mdc-list-list-item-pressed-state-layer-color: transparent;
    }

    /* Remove Material list-item state layer (can look like a shadow on click) */
    .conversation-item ::ng-deep .mdc-list-item__ripple,
    .conversation-item ::ng-deep .mat-mdc-list-item-ripple,
    .conversation-item ::ng-deep .mat-mdc-focus-indicator::before,
    .conversation-item ::ng-deep .mat-mdc-list-item-focus-overlay {
      display: none !important;
    }

    .conversation-item.selected,
    .conversation-item:active,
    .conversation-item:focus {
      box-shadow: none !important;
    }

    .conversation-content {
      width: 100%;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .conversation-item:last-child {
      margin-bottom: 12px;
    }

    .conversation-item::before {
      content: '';
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 4px;
      background: linear-gradient(180deg, #5b7fc7 0%, #4d6db4 100%);
      transform: scaleY(0);
      transition: transform 300ms cubic-bezier(0.4, 0, 0.2, 1);
      border-radius: 0 4px 4px 0;
    }

    .conversation-item:hover:not(.disabled) {
      background: transparent;
      transform: none;
      box-shadow: none !important;
    }

    .conversation-item:hover::before {
      transform: scaleY(1);
    }

    .conversation-item.selected {
      background: transparent;
      color: var(--mat-sys-on-primary-container, #3d5a8e);
      transform: none;
      box-shadow: none !important;
    }

    .conversation-item.selected::before {
      transform: scaleY(1);
      width: 5px;
    }

    .conversation-item.disabled {
      opacity: 0.6;
      cursor: not-allowed;
      pointer-events: none;
    }

    .conversation-header {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .thread-icon {
      color: rgba(91, 127, 199, 0.7);
      transition: all 250ms ease;
      font-size: 20px;
      width: 20px;
      height: 20px;
    }

    .conversation-item:hover .thread-icon,
    .conversation-item.selected .thread-icon {
      color: #5b7fc7;
      transform: scale(1.1);
    }

    .thread-title {
      font-size: 1rem;
      font-weight: 700;
      color: #1c1917;
      letter-spacing: 0.01em;
    }

    .conversation-item.selected .thread-title {
      color: #5b7fc7;
    }

    .conversation-meta {
      display: flex;
      gap: 8px;
      font-size: 0.875rem;
      color: var(--app-text-secondary, #57534e);
      flex-wrap: wrap;
      align-items: center;
    }

    .trace-count,
    .date {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 3px 8px;
      border-radius: 12px;
      background: linear-gradient(135deg, rgba(91, 127, 199, 0.1) 0%, rgba(91, 127, 199, 0.08) 100%);
      color: #5b7fc7;
      font-weight: 600;
      font-size: 0.6875rem;
      border: 1px solid rgba(91, 127, 199, 0.2);
      transition: all 250ms ease;
    }

    .conversation-item:hover .trace-count,
    .conversation-item:hover .date {
      background: rgba(91, 127, 199, 0.15);
      border-color: rgba(91, 127, 199, 0.3);
      transform: scale(1.02);
    }

    .conversation-item.selected .trace-count,
    .conversation-item.selected .date {
      background: rgba(91, 127, 199, 0.2);
      color: #4d6db4;
      font-weight: 700;
    }

    .small-icon {
      font-size: 14px;
      width: 14px;
      height: 14px;
    }

    .thread-id-line {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 4px;
    }

    .id-label {
      font-size: 0.6875rem;
      color: #a8a29e;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }

    .thread-id {
      font-family: 'SF Mono', 'Monaco', 'Consolas', monospace;
      font-size: 0.75rem;
      color: #78716c;
      background: rgba(91, 127, 199, 0.08);
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid rgba(91, 127, 199, 0.15);
      transition: all 200ms ease;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      user-select: none;
      flex: 1;
      min-width: 0;
    }

    .thread-id:hover {
      background: rgba(91, 127, 199, 0.15);
      border-color: rgba(91, 127, 199, 0.3);
      color: #4d6db4;
      transform: translateY(-1px);
    }

    .thread-id.copied {
      background: linear-gradient(135deg, rgba(34, 197, 94, 0.15) 0%, rgba(34, 197, 94, 0.1) 100%);
      border-color: rgba(34, 197, 94, 0.35);
      color: #15803d;
    }

    .copy-icon {
      font-size: 14px;
      width: 14px;
      height: 14px;
      opacity: 0.6;
      transition: opacity 200ms ease;
    }

    .thread-id:hover .copy-icon {
      opacity: 1;
    }

    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 80px 20px;
      color: var(--app-text-tertiary, #a8a29e);
      gap: 16px;
      flex: 1;
    }

    .empty-state mat-icon {
      font-size: 56px;
      width: 56px;
      height: 56px;
      opacity: 0.3;
      color: #5b7fc7;
    }

    .empty-state p {
      font-size: 0.95rem;
      font-weight: 500;
    }

    /* Thread count footer */
    .thread-count-footer {
      padding: 12px 20px;
      background: linear-gradient(180deg, white 0%, #fafaf9 100%);
      border-top: 2px solid rgba(91, 127, 199, 0.08);
      text-align: center;
      font-size: 0.8125rem;
      color: #5b7fc7;
      font-weight: 600;
      flex-shrink: 0;
      box-shadow: 0 -2px 8px rgba(91, 127, 199, 0.04);
    }
  `]
})
export class ConversationListComponent implements OnInit, OnDestroy {
  @Output() conversationSelected = new EventEmitter<ConversationSummary>();

  conversations: ConversationSummary[] = [];
  selectedThreadId: string | null = null;
  isLoading = false;
  selectedDaysBack = 7;
  copiedThreadId: string | null = null;
  private readonly subscriptions = new Subscription();
  private copyTimeoutId: any = null;
  currentTime = new Date(); // Always use local Date object for time calculations

  constructor(private readonly conversationService: ConversationService) {}

  ngOnInit(): void {
    this.subscriptions.add(
      this.conversationService.conversations$.subscribe(conversations => {
        this.conversations = conversations;
        console.log('🔄 Conversations updated:', conversations.length);
      })
    );

    // Update current time every 30 seconds to refresh relative timestamps
    this.subscriptions.add(
      interval(30000).subscribe(() => {
        this.currentTime = new Date();
        console.log('🕐 Time tick - refreshing relative timestamps');
      })
    );

    this.loadConversations();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadConversations(): void {
    this.isLoading = true;
    this.conversationService.loadConversations(this.selectedDaysBack).subscribe({
      next: (response) => {
        this.isLoading = false;
        console.log('✅ Load complete with real-time timestamps from latest runs:', response);
      },
      error: (err) => {
        console.error('Failed to load conversations:', err);
        this.isLoading = false;
        alert('Failed to load conversations. Check console for details.');
      }
    });
  }
  refresh(): void {
    this.loadConversations();
  }

  onTimeFilterChange(): void {
    console.log(`🔄 Time filter changed to ${this.selectedDaysBack} days - reloading`);
    this.loadConversations();
  }

  selectConversation(conv: ConversationSummary): void {
    this.selectedThreadId = conv.threadId;
    this.conversationSelected.emit(conv);
  }

  getTimestampTooltip(conv: ConversationSummary): string {
    const created = conv.createdAt.toLocaleString();
    const lastActive = conv.lastActiveAt.toLocaleString();
    return `Created: ${created}\nLast active: ${lastActive}`;
  }

  formatDate(dateInput: Date | string): string {
    // Parse the date - LangSmith returns UTC timestamps
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    // Use this.currentTime (local Date) to force recalculation when timer ticks
    const now = this.currentTime instanceof Date ? this.currentTime : new Date();

    if (isNaN(d.getTime())) {
      console.error('Invalid date:', dateInput, 'Type:', typeof dateInput);
      return 'Invalid date';
    }

    // Calculate difference in milliseconds
    const diffMs = now.getTime() - d.getTime();
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    // Show appropriate time unit
    if (diffSecs < 10) {
      return 'Just now';
    }
    if (diffSecs < 60) {
      return diffSecs + 's ago';
    }
    if (diffMins < 60) {
      return diffMins + 'm ago';
    }
    if (diffHours < 24) {
      // Show hours and remaining minutes for better precision
      const remainingMins = diffMins - (diffHours * 60);
      if (remainingMins > 0) {
        return `${diffHours}h ${remainingMins}m ago`;
      }
      return diffHours + 'h ago';
    }
    if (diffDays < 7) {
      return diffDays + 'd ago';
    }

    return d.toLocaleDateString();
  }

  copyThreadId(event: Event, threadId: string): void {
    event.stopPropagation();

    navigator.clipboard.writeText(threadId).then(() => {
      this.copiedThreadId = threadId;

      if (this.copyTimeoutId) {
        clearTimeout(this.copyTimeoutId);
      }

      this.copyTimeoutId = setTimeout(() => {
        this.copiedThreadId = null;
      }, 2000);
    }).catch(err => {
      console.error('Failed to copy thread ID:', err);
    });
  }
}
