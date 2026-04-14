import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, AfterViewInit, ElementRef, ViewChild, HostListener, ChangeDetectorRef, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SafeHtml } from '@angular/platform-browser';
import { trigger, style, transition, animate } from '@angular/animations';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { OverlayModule, CdkOverlayOrigin } from '@angular/cdk/overlay';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { Trace } from '../../models/annotation.model';
import { ApiService } from '../../services/api.service';
import { ConversationRenderingService } from '../../services/conversation-rendering.service';
import { EventHandlerRegistry, handleBusinessIdeaSummaryClick } from '../../utils/event-handlers.util';
import { DatasetDialogComponent } from '../dataset-dialog/dataset-dialog.component';

const COPY_TIMEOUT = 2000;
const UNKNOWN_ERROR = 'Unknown error';

@Component({
  selector: 'app-annotation-view',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatProgressSpinnerModule,
    MatChipsModule,
    MatToolbarModule,
    MatInputModule,
    MatFormFieldModule,
    ScrollingModule,
    MatPaginatorModule,
    OverlayModule,
    MatButtonToggleModule,
    MatCheckboxModule,
    MatSelectModule,
    DatasetDialogComponent
  ],
  templateUrl: './annotation-view.component.html',
  styleUrls: ['./annotation-view.component.css'],
  animations: [
    trigger('drawerSlide', [
      transition(':enter', [
        style({ transform: 'translateX(100%)', opacity: 0 }),
        animate('300ms cubic-bezier(0.25, 0.8, 0.25, 1)', style({ transform: 'translateX(0)', opacity: 1 }))
      ]),
      transition(':leave', [
        animate('80ms cubic-bezier(0.4, 0.0, 1, 1)', style({ transform: 'translateX(100%)', opacity: 0 }))
      ])
    ]),
    trigger('backdropFade', [
      transition(':enter', [
        style({ opacity: 0 }),
        animate('250ms ease-out', style({ opacity: 1 }))
      ]),
      transition(':leave', [
        animate('50ms ease-in', style({ opacity: 0 }))
      ])
    ])
  ]
})
export class AnnotationViewComponent implements OnChanges, AfterViewInit, OnDestroy {
  @ViewChild('trigger', { read: CdkOverlayOrigin }) trigger!: CdkOverlayOrigin;

  @Input() traces: Trace[] = [];
  @Input() currentIndex = 0;
  @Input() hasMore = true;
  @Input() isLoading = false;
  @Input() threadId?: string;
  @Input() allTurns: any[] = [];

  @Output() save = new EventEmitter<{ verdict: string; notes: string; errorAtTurn?: number }>();
  @Output() page = new EventEmitter<number>();
  @Output() skip = new EventEmitter<void>();
  @Output() jumpToTurn = new EventEmitter<{ runId: string; turnNumber: number }>();
  @Output() addToDataset = new EventEmitter<string>();
  verdict: 'good' | 'bad' | null = null;
  notes = '';
  conversationHtml: SafeHtml = '';
  selectedErrorTurn: number | null = null;
  addedToDataset = false;
  isAddingToDataset = false;
  isJumping = false;
  runIdCopied = false;
  includeSystemPrompts = false;
  customDatasetName = '';
  datasetScope: 'single-turn' | 'full-thread' = 'full-thread';
  showDatasetDialog = false;
  currentDate = new Date().toISOString().split('T')[0];
  datasetInfo: { datasetName: string; exampleCount: number } | null = null;

  private _isPreviousHistoryOpen = false;
  get isPreviousHistoryOpen(): boolean {
    return this._isPreviousHistoryOpen;
  }
  set isPreviousHistoryOpen(value: boolean) {
    this._isPreviousHistoryOpen = value;
  }

  hasPreviousHistory = false;
  previousHistoryCount = 0;
  previousHistoryHtml: SafeHtml = '';
  private readonly eventHandlers = new EventHandlerRegistry();

  @HostListener('document:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent): void {
    if (this.isPreviousHistoryOpen) {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.closePreviousHistory();
      }
    }
  }

  closePreviousHistory(): void {
    this.isPreviousHistoryOpen = false;
  }

  ngOnDestroy(): void {
    this.eventHandlers.cleanup();
    console.log('🧹 Annotation view component destroyed - cleaned up event listeners');
  }

  togglePreviousHistory(): void {
    this.isPreviousHistoryOpen = !this.isPreviousHistoryOpen;

    // Set up click listeners after drawer opens
    if (this.isPreviousHistoryOpen) {
      setTimeout(() => {
        this.setupDrawerClickHandlers();
      }, 100);
    }
  }



  private setupDrawerClickHandlers(): void {
    const drawerContainer = this.elementRef.nativeElement.querySelector('.drawer-container') as HTMLElement | null;
    if (!drawerContainer) {
      console.warn('Drawer container not found');
      return;
    }

    // Remove old listener if exists
    const oldListener = (drawerContainer as any)._turnClickListener as EventListener | undefined;
    if (oldListener) {
      drawerContainer.removeEventListener('click', oldListener, true);
    }

    // Add delegated listener with capture phase
    const listener: EventListener = (event: Event) => {
      const target = event.target as HTMLElement;

      // Handle Business Idea Summary toggles first (so they don't trigger turn navigation)
      if (handleBusinessIdeaSummaryClick(event, target)) {
        return;
      }

      // Otherwise treat as navigation click
      const turnCard = target.closest('.clickable-turn');
      if (turnCard) {
        console.log('✅ Turn card clicked in drawer');
        event.preventDefault();
        event.stopPropagation();

        const turnNumber = parseInt(turnCard.getAttribute('data-turn-number') || '0', 10);
        const runId = turnCard.getAttribute('data-run-id') || '';

        if (turnNumber && runId) {
          console.log('🎯 Processing turn click:', { turnNumber, runId });
          this.onTurnClick(turnNumber, runId);
        } else {
          console.error('Missing turn data:', { turnNumber, runId });
        }
      }
    };

    drawerContainer.addEventListener('click', listener, true);
    (drawerContainer as any)._turnClickListener = listener;

    // Track for cleanup
    this.eventHandlers.register(drawerContainer, 'click', listener, true);

    console.log('✅ Drawer click handlers set up');
  }

  get currentTrace(): Trace | null {
    return this.traces[this.currentIndex] || null;
  }

  copyRunId(runId: string): void {
    navigator.clipboard.writeText(runId);
    this.runIdCopied = true;
    setTimeout(() => {
      this.runIdCopied = false;
    }, COPY_TIMEOUT);
  }

  get totalLength(): number {
    return this.hasMore ? this.traces.length + 1 : this.traces.length;
  }

  get isLastTurn(): boolean {
    if (!this.currentTrace?.conversation?.latestTurn) {
      return false;
    }
    const currentTurn = this.currentTrace.conversation.latestTurn.turnNumber;
    const previousHistory = this.currentTrace.conversation.previousHistory || [];
    const allTurnNumbers = previousHistory
      .map((msg: any) => msg.turnNumber || 0)
      .filter((num: number) => num > 0);
    const maxTurn = allTurnNumbers.length > 0
      ? Math.max(...allTurnNumbers, currentTurn)
      : currentTurn;
    return currentTurn === maxTurn;
  }

  onPageChange(event: PageEvent): void {
    this.page.emit(event.pageIndex);
  }

  constructor(
    private readonly elementRef: ElementRef,
    private readonly apiService: ApiService,
    private readonly cdr: ChangeDetectorRef,
    private readonly renderingService: ConversationRenderingService
  ) {
    (window as any).angularComponentHelper = {
      onTurnClick: (turnNumber: number, runId: string) => {
        this.onTurnClick(turnNumber, runId);
      }
    };
  }
  ngAfterViewInit(): void {
    if (this.selectedErrorTurn !== null) {
      this.scrollToSelectedTurn();
    }

    // Set up event delegation for turn card clicks
    this.setupTurnClickHandlers();
  }

  private setupTurnClickHandlers(): void {
    // Add click handler to conversation content and previous history
    const setupClickListener = (container: HTMLElement | null) => {
      if (!container) {
        return;
      }

      const listener = (event: Event) => {
        const target = event.target as HTMLElement;

        // Handle Business Idea Summary toggles in the main conversation / overlay content
        if (handleBusinessIdeaSummaryClick(event, target)) {
          return;
        }
        const turnCard = target.closest('.clickable-turn');

        if (turnCard) {
          event.preventDefault();
          event.stopPropagation();

          const turnNumber = parseInt(turnCard.getAttribute('data-turn-number') || '0', 10);
          const runId = turnCard.getAttribute('data-run-id') || '';

          if (turnNumber && runId) {
            console.log('🎯 Turn card clicked:', { turnNumber, runId });
            this.onTurnClick(turnNumber, runId);
          }
        }
      };

      // Use capture phase to ensure we can intercept clicks inside injected HTML
      this.eventHandlers.register(container, 'click', listener, true);
    };

    // Set up for main conversation content
    const conversationContent = this.elementRef.nativeElement.querySelector('.conversation-content');
    setupClickListener(conversationContent);

    // Set up for previous history overlay (when it's rendered)
    setTimeout(() => {
      const previousHistoryContent = this.elementRef.nativeElement.querySelector('.previous-history-content');
      setupClickListener(previousHistoryContent);
    }, 100);
  }

  private scrollToSelectedTurn(): void {
    setTimeout(() => {
      const turnCardId = `turn-card-${this.selectedErrorTurn}`;
      const element = this.elementRef.nativeElement.querySelector(`#${turnCardId}`);

      if (element) {
        element.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'nearest'
        });
      }
    }, 100);
  }


  private onTurnClick(turnNumber: number, runId: string): void {
    console.log('🚀 onTurnClick called:', { turnNumber, runId });

    if (!runId || runId === 'undefined' || runId === 'null' || runId === '') {
      console.error('Invalid runId:', runId);
      alert('Error: Cannot jump to turn - missing run ID. Please refresh the page and try again.');
      return;
    }

    // Set state immediately
    this.selectedErrorTurn = turnNumber;

    console.log('🔒 Closing drawer...');
    // Close drawer instantly
    this.isPreviousHistoryOpen = false;

    // Force Angular to detect the change immediately
    this.cdr.detectChanges();
    console.log('✅ Change detection triggered, drawer state:', this.isPreviousHistoryOpen);

    console.log('📤 Emitting jump event...');
    // Emit jump event immediately
    this.jumpToTurn.emit({ runId, turnNumber });
  }



  ngOnChanges(changes: SimpleChanges): void {
    if (changes['currentIndex'] || changes['traces']) {
      this.renderCurrentTrace();
      this.resetForm();
      this.addedToDataset = false;
      this.datasetInfo = null;
    }
  }

  get notesPlaceholder(): string {
    if (!this.verdict) {
      return 'Add notes about this turn (optional - can save without verdict)';
    }
    return this.verdict === 'bad'
      ? 'Explain what went wrong (required for Bad)'
      : 'Optional notes (what was good/why skipped)';
  }

  setVerdict(verdict: 'good' | 'bad'): void {
    this.verdict = verdict;
  }

  onVerdictChange(event: any): void {
    this.verdict = event.value;
  }

  onNotesChange(): void {
  }

  canSave(): boolean {
    // Can save if has notes (with or without verdict)
    if (this.notes.trim()) {
      return true;
    }
    // Can save if has verdict (with or without notes, except bad requires notes)
    if (this.verdict) {
      if (this.verdict === 'bad' && !this.notes.trim()) {
        return false;
      }
      return true;
    }
    // Can't save if both empty
    return false;
  }

  onSave(): void {
    if (!this.canSave()) {
      return;
    }

    const runId = this.currentTrace?.id;

    if (!this.verdict || !runId) {
      alert('Please select Good or Bad before saving');
      return;
    }

    // Submit feedback to LangSmith only
    this.apiService.submitFeedback({
      runId,
      quality: this.verdict,
      comment: this.notes || ''
    }).subscribe({
      next: (response) => {
        console.log('✓ Feedback submitted to LangSmith:', response.feedbackId);

        // Reset form after successful save
        this.resetForm();

        // Move to next item
        this.skip.emit();
      },
      error: (error) => {
        console.error('✗ Failed to submit feedback:', error);
        alert(`Failed to save feedback to LangSmith: ${error.error?.error || error.message || UNKNOWN_ERROR}`);
      }
    });
  }

  onAddToDataset(): void {
    if (this.addedToDataset || this.isAddingToDataset || !this.isLastTurn) {
      return;
    }

    const threadId = this.threadId || this.currentTrace?.metadata?.thread_id;
    if (!threadId) {
      alert('Error: No thread ID available');
      return;
    }

    // Show dialog to get dataset name
    this.showDatasetDialog = true;
  }

  confirmAddToDataset(): void {
    const threadId = this.threadId || this.currentTrace?.metadata?.thread_id;
    const runId = this.currentTrace?.id;

    console.log('🔍 FRONTEND DEBUG - Creating dataset with:', {
      datasetScope: this.datasetScope,
      threadId,
      runId,
      includeSystemPrompts: this.includeSystemPrompts,
      customDatasetName: this.customDatasetName
    });

    if (this.datasetScope === 'single-turn') {
      if (!runId) {
        alert('Error: No run ID available');
        return;
      }

      this.isAddingToDataset = true;
      this.showDatasetDialog = false;

      this.apiService.createDatasetFromSingleTurn(
        runId,
        this.includeSystemPrompts,
        this.customDatasetName
      ).subscribe({
        next: (response) => {
          this.addedToDataset = true;
          this.isAddingToDataset = false;
          this.datasetInfo = {
            datasetName: response.datasetName,
            exampleCount: response.exampleCount
          };
        },
        error: (error) => {
          this.isAddingToDataset = false;
          console.error('Failed to create dataset:', error);
          alert(`Failed to create dataset: ${error.error?.message || error.message || 'Unknown error'}`);
        }
      });
    } else {
      if (!threadId) {
        alert('Error: No thread ID available');
        return;
      }

      this.isAddingToDataset = true;
      this.showDatasetDialog = false;

      this.apiService.createDatasetFromThread(
        threadId,
        this.includeSystemPrompts,
        this.customDatasetName
      ).subscribe({
        next: (response) => {
          this.addedToDataset = true;
          this.isAddingToDataset = false;
          this.datasetInfo = {
            datasetName: response.datasetName,
            exampleCount: response.exampleCount
          };
        },
        error: (error) => {
          this.isAddingToDataset = false;
          console.error('Failed to create dataset:', error);
          alert(`Failed to create dataset: ${error.error?.message || error.message || UNKNOWN_ERROR}`);
        }
      });
    }
  }

  cancelDatasetDialog(): void {
    this.showDatasetDialog = false;
    this.customDatasetName = '';
  }

  formatCost(cost: number): string {
    return '$' + cost.toFixed(4);
  }

  private resetForm(): void {
    this.verdict = null;
    this.notes = '';
    this.selectedErrorTurn = null;
    this.addedToDataset = false;
    this.isAddingToDataset = false;
    this.datasetInfo = null;
  }

  private renderCurrentTrace(): void {
    const result = this.renderingService.renderTraces(
      this.traces,
      this.currentIndex,
      this.selectedErrorTurn,
      this.allTurns
    );

    this.conversationHtml = result.conversationHtml;
    this.previousHistoryHtml = result.previousHistoryHtml;
    this.hasPreviousHistory = result.hasPreviousHistory;
    this.previousHistoryCount = result.previousHistoryCount;

    // If we jumped to a previous turn, bring it into view in the history list.
    if (this.selectedErrorTurn !== null) {
      this.scrollToSelectedTurn();
    }
  }
}
