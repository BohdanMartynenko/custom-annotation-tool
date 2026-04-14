import { Client } from 'langsmith';
import { traceable } from 'langsmith/traceable';
import { wrapOpenAI } from 'langsmith/wrappers';
import OpenAI from 'openai';
import { getLangSmithClient } from '../backend/services/langsmith.service.js';
import { logger } from '../backend/infrastructure/logger/logger.service.js';

const OPENAI_API_KEY = process.env['OPENAI_API_KEY'];
const PROJECT_NAME = process.env['LANGSMITH_PROJECT_NAME'];
const EVALUATORS_PROJECT = 'evaluators';

const escapeFilterValue = (value: string): string => {
  return value.replace(/"/g, '\\"');
};

interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

const openaiClient = wrapOpenAI(new OpenAI({ apiKey: OPENAI_API_KEY }));

function extractContent(m: Record<string, unknown>): string {
  if (typeof m['content'] === 'string') {
    return m['content'];
  }

  if (typeof m['kwargs'] === 'object' && m['kwargs'] !== null) {
    const kwargs = m['kwargs'] as Record<string, unknown>;
    if (typeof kwargs['content'] === 'string') {
      return kwargs['content'];
    }
  }

  return '';
}

function inferRoleFromType(m: Record<string, unknown>): string | null {
  const type = String(m['type'] || '').toLowerCase();
  if (type.includes('human')) {
    return 'user';
  }
  if (type.includes('ai')) {
    return 'assistant';
  }
  if (type.includes('system')) {
    return 'system';
  }
  return null;
}

function inferRoleFromId(m: Record<string, unknown>): string | null {
  if (!Array.isArray(m['id']) || m['id'].length === 0) {
    return null;
  }

  const lastId = String(m['id'][m['id'].length - 1]).toLowerCase();
  if (lastId.includes('humanmessage')) {
    return 'user';
  }
  if (lastId.includes('aimessage')) {
    return 'assistant';
  }
  if (lastId.includes('systemmessage')) {
    return 'system';
  }
  return null;
}

function extractRoleAndContent(msg: unknown): { role: string | null; content: string } {
  if (!msg || typeof msg !== 'object') {
    return { role: null, content: String(msg || '') };
  }

  const m = msg as Record<string, unknown>;
  let role: string | null = m['role'] as string | undefined || null;
  const content = extractContent(m);

  if (!role) {
    role = inferRoleFromType(m) || inferRoleFromId(m);
  }

  return { role, content };
}

function processMessages(
  outputs: any,
  seenMessages: Set<string>,
  allMessages: Message[]
): void {
  if (!outputs?.kwargs?.messages || !Array.isArray(outputs.kwargs.messages)) {
    return;
  }

  for (const msg of outputs.kwargs.messages) {
    const { role, content } = extractRoleAndContent(msg);

    if (role === 'system' || !content.trim()) {
      continue;
    }

    const trimmedContent = content.trim();
    const messageKey = `${role}:${trimmedContent}`;

    if (!seenMessages.has(messageKey)) {
      seenMessages.add(messageKey);
      allMessages.push({
        role: role as 'user' | 'assistant',
        content: trimmedContent,
      });
    }
  }
}

const fetchPromptRuns = traceable(
  async (threadIdParam: string, client: Client) => {
    const escaped = escapeFilterValue(threadIdParam);
    const filterString = `and(in(metadata_key, ["session_id","conversation_id","thread_id"]), eq(metadata_value, "${escaped}"), eq(name, "ChatPromptTemplate"))`;
    const promptRuns: any[] = [];

    for await (const run of client.listRuns({
      projectName: PROJECT_NAME,
      filter: filterString,
    })) {
      promptRuns.push(run);
    }

    promptRuns.sort((a, b) => {
      const aTime = new Date(a.start_time).getTime();
      const bTime = new Date(b.start_time).getTime();
      return aTime - bTime;
    });

    return promptRuns;
  },
  {
    name: 'Fetch Thread Runs',
    run_type: 'retriever',
    tags: ['data-fetching'],
    metadata: (threadIdParam: string) => ({
      step: 'fetch-runs',
      thread_id: threadIdParam,
      runs_count: 0, // Updated after execution
    }),
    project_name: EVALUATORS_PROJECT,
  }
);

const getThreadConversation = traceable(
  async (threadIdParam: string, client: Client): Promise<Message[]> => {
    const promptRuns = await fetchPromptRuns(threadIdParam, client);
    const allMessages: Message[] = [];
    const seenMessages = new Set<string>();

    for (const promptRun of promptRuns) {
      processMessages(promptRun.outputs, seenMessages, allMessages);
    }

    return allMessages;
  },
  {
    name: 'Extract Messages',
    run_type: 'chain',
    tags: ['message-processing'],
    metadata: (threadIdParam: string, client: Client) => ({
      step: 'extract-messages',
      thread_id: threadIdParam,
    }),
    project_name: EVALUATORS_PROJECT,
  }
);

const judgeSentiment = traceable(
  async (messages: Message[]): Promise<{ score: number; reasoning: string }> => {
    if (messages.length === 0) {
      return { score: 1, reasoning: 'No messages found, defaulting to positive' };
    }

    const conversationText = messages
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n\n');

        const systemPrompt = `You are an expert evaluator of user sentiment in conversational AI interactions.
    Your goal is to determine whether the user's overall experience was positive or negative.

You will receive a conversation between a User and an Assistant wrapped in <conversation> tags.

Evaluation criteria (priority order):
1. Final user message: explicit tone and resolution status
2. Recent trajectory: last 3 user turns showing improving or worsening satisfaction
3. Resolution status: was the core need addressed?
4. Affective signals: gratitude, frustration, sarcasm, resignation
5. Assistant conduct: clarity, responsiveness, helpful scaffolding

Positive indicators:
- Explicit satisfaction/appreciation ("thanks", "got it", "makes sense")
- Problem resolved or user shows usable understanding
- Constructive engagement or next steps
- Early playful/testing that resolves into normal progress

Negative indicators:
- Explicit dissatisfaction, frustration, resignation ("never mind", "whatever")
- Core problem unresolved; repeated failed attempts
- Recurrent confusion without improvement
- Sarcasm or passive-aggressive closers
- Late or repeated nonsense/gibberish suggesting frustration

Special handling:
- Ignore non-conversational noise: "System:", UI logs, JSON diffs, repeated greetings
- Short neutral closers ("ok", "cool", "👍"): positive if problem solved, negative if unresolved
- Missing final user message: use last available user message
- Multilingual/emoji: interpret in context

Provide your evaluation in this exact format:

1. Assistant's performance: [Was the assistant helpful, clear, and responsive to the user's needs?]
2. Nonsense/incoherent input: [Are there signs of frustration or testing? How did the assistant respond?]
3. User's emotional state: [Look for signs of frustration, confusion, satisfaction, or understanding throughout the conversation]
4. Conversation trajectory: [Did the user's clarity improve or degrade over time?]
5. Final user message: [What is the tone and sentiment? Does it show resolution or continued frustration/confusion?]

Score: [POSITIVE or NEGATIVE]`;

    const userPrompt = `<conversation>
${conversationText}
</conversation>`;

    const completion = await openaiClient.chat.completions.create({
      model: 'gpt-4.1',
      temperature: 0,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });

    const responseText = completion.choices[0]?.message?.content || '';

    // Parse the structured text response
    const scoreMatch = responseText.match(/Score:\s*(POSITIVE|NEGATIVE)/i);
    const overallMatch = responseText.match(/Overall:\s*(.+?)(?=\n\nScore:|\nScore:|$)/is);

    const score = scoreMatch?.[1]?.toUpperCase() === 'POSITIVE' ? 1 : 0;
    const reasoning = overallMatch?.[1]?.trim() || responseText.trim();

    return { score, reasoning };
  },
  {
    name: 'LLM Evaluator',
    run_type: 'llm',
    tags: ['sentiment-evaluation', 'automated', 'structured-output'],
    metadata: (messages: Message[]) => ({
      evaluator: 'sentiment',
      model: 'gpt-4.1',
      format: 'openai-standard',
      version: 'v2',
      message_count: messages.length,
      has_user_messages: messages.some(m => m.role === 'user'),
      has_assistant_messages: messages.some(m => m.role === 'assistant'),
    }),
    project_name: EVALUATORS_PROJECT,
  }
);

const evaluateThreadInternal = async (threadIdParam: string): Promise<void> => {
  logger.info(`🔍 Evaluating thread: ${threadIdParam}`);

  try {
    const client = getLangSmithClient();

    const messages = await getThreadConversation(threadIdParam, client);

    if (messages.length === 0) {
      logger.warn(' No messages found in thread');
      return;
    }

    logger.info(`Found ${messages.length} messages`);

    const { score, reasoning } = await judgeSentiment(messages);

    logger.info(`Sentiment: ${score === 1 ? ' POSITIVE' : ' NEGATIVE'}`);
    logger.info(`Reasoning: ${reasoning}`);
  } catch (error) {
    logger.error({
      message: ' Error evaluating thread',
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
};

const evaluateThread = (id: string) => {
  return traceable(
    async () => {
      await evaluateThreadInternal(id);
    },
    {
      name: 'Evaluate Thread',
      run_type: 'chain',
      tags: ['thread-evaluation', 'sentiment'],
      metadata: { thread_id: id, evaluator_type: 'sentiment' },
      project_name: EVALUATORS_PROJECT,
    }
  )();
};

const threadId = process.argv[2];

if (threadId) {
  if (!OPENAI_API_KEY) {
    console.error('OPENAI_API_KEY environment variable is required');
    process.exit(1);
  }

  evaluateThread(threadId)
    .then(async () => {
      await new Promise(resolve => setTimeout(resolve, 2000));
      process.exit(0);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
} else if (process.argv.length > 2) {
  console.error('Usage: npx tsx scripts/evaluate-thread-sentiment.ts <thread_id>');
  process.exit(1);
}

export { evaluateThread, getThreadConversation, judgeSentiment };
