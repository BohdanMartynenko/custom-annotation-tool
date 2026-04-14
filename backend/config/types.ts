
export interface Message {
  role: 'human' | 'ai' | 'system';
  content: string;
  turnNumber?: number;
}

export interface ConversationData {
  latestTurn: {
    human: string | null;
    ai: string | null;
    turnNumber: number;
  };
  previousHistory: Message[];
  totalTurns: number;
  allMessages: Message[];
}
