export interface ConversationMessage {
  role: 'human' | 'ai';
  content: string;
  turnNumber?: number;
  runId?: string;
}

export interface ConversationTurn {
  human: string | null;
  ai: string | null;
  turnNumber: number;
}

export interface ParsedConversation {
  latestTurn: ConversationTurn | null;
  previousHistory: ConversationMessage[];
  previousHistoryCount?: number;
}

export interface TokenMetrics {
  input: number;
  output: number;
  total: number;
  outputPercent: number;
}

export interface RunMetrics {
  tokens: TokenMetrics;
  cost: number;
}

export interface Trace {
  id: string;
  name: string;
  inputs: any;
  outputs: any;
  error?: string;
  start_time?: string;
  end_time?: string;
  metadata?: any;
  tags?: string[];
  status?: string;
  metrics?: RunMetrics;
  conversation?: ParsedConversation;
  trace_id?: string;
  session_id?: string;
  currentTurnNumber?: number;
}

export interface FeedbackRequest {
  runId: string;
  quality: 'good' | 'bad';
  comment?: string;
}

export interface FeedbackResponse {
  success: boolean;
  feedbackId: string;
  data?: {
    runId: string;
    quality: 'good' | 'bad';
    score: number;
    comment: string;
    createdAt: string;
  };
}
