import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject } from 'rxjs';
import { tap } from 'rxjs/operators';

export interface ConversationSummary {
  threadId: string;
  traceCount: number;
  createdAt: Date;
  lastActiveAt: Date;
  totalTokens?: number;
  totalCost?: number | null;
  latencyP50?: number;
  latencyP99?: number;
  lastMessage?: string;
  lastError?: string | null;
  ready?: boolean;
}

export interface ConversationTurn {
  run: any;
  turnNumber: number;
  isAnnotated: boolean;
}

export interface ConversationDetails {
  threadId: string;
  turns: ConversationTurn[];
  totalTurns: number;
}

@Injectable({
  providedIn: 'root'
})
export class ConversationService {
  private readonly baseUrl = '/api/llm-run-annotator/groups';
  private readonly conversationsSubject = new BehaviorSubject<ConversationSummary[]>([]);
  readonly conversations$ = this.conversationsSubject.asObservable();
  private readonly currentConversationSubject = new BehaviorSubject<ConversationDetails | null>(null);
  readonly currentConversation$ = this.currentConversationSubject.asObservable();
  private readonly currentTurnIndexSubject = new BehaviorSubject<number>(0);
  readonly currentTurnIndex$ = this.currentTurnIndexSubject.asObservable();

  constructor(private readonly http: HttpClient) {}

  loadConversations(daysBack = 7): Observable<{ groups: ConversationSummary[], count: number, total: number, daysBack: number, limit: number }> {
    const requestTime = new Date().toISOString();
    const cacheBuster = Date.now();
    console.log('📡 API request sent at', requestTime, 'cacheBuster:', cacheBuster);
    return this.http.get<{ groups: ConversationSummary[], count: number, total: number, daysBack: number, limit: number }>(
      `${this.baseUrl}?daysBack=${daysBack}&limit=100&_=${cacheBuster}`
    ).pipe(
      tap(response => {
        console.log('⚡ Load complete with trace counts from LangSmith:', response);
        // Convert string dates to Date objects for proper handling
        const conversationsWithReady = response.groups.map(c => ({
          ...c,
          createdAt: new Date(c.createdAt),
          lastActiveAt: new Date(c.lastActiveAt),
          ready: true
        }));
        this.conversationsSubject.next(conversationsWithReady);
      })
    );
  }

  loadConversationTurns(threadId: string): Observable<ConversationDetails> {
    return this.http.get<ConversationDetails>(`${this.baseUrl}/${threadId}/turns`)
      .pipe(
        tap(details => {
          console.log(`💬 Loaded latest turn for thread ${threadId} (optimized)`);
          this.currentConversationSubject.next(details);
          this.currentTurnIndexSubject.next(0);
        })
      );
  }

  loadAllTurns(threadId: string): Observable<ConversationDetails> {
    return this.http.get<ConversationDetails>(`${this.baseUrl}/${threadId}/turns/all`)
      .pipe(
        tap(details => {
          console.log(`💬 Loaded all ${details.totalTurns} turns for thread ${threadId}`);
          this.currentConversationSubject.next(details);
        })
      );
  }

  getCurrentConversation(): ConversationDetails | null {
    return this.currentConversationSubject.value;
  }

  getCurrentTurnIndex(): number {
    return this.currentTurnIndexSubject.value;
  }

  setCurrentTurnIndex(index: number): void {
    const conversation = this.getCurrentConversation();
    if (conversation && index >= 0 && index < conversation.totalTurns) {
      this.currentTurnIndexSubject.next(index);
    }
  }

  canNavigatePrevious(): boolean {
    const conversation = this.getCurrentConversation();
    const index = this.getCurrentTurnIndex();
    return conversation !== null && index > 0;
  }

  canNavigateNext(): boolean {
    const conversation = this.getCurrentConversation();
    const index = this.getCurrentTurnIndex();
    return conversation !== null && index < conversation.totalTurns - 1;
  }
}
