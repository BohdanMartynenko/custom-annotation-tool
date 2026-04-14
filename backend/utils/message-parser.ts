import type { Message } from '../config/types.js';

const getMessageType = (msg: Record<string, unknown>): string | undefined => {
  return (msg['id'] as string[])?.[2] || (msg['lc_id'] as string[])?.[2];
};

const hasActivityInformation = (content: string): boolean => {
  // Check if content contains activity information patterns
  return /##\s*"?[^"\n]+"?\s*state\s*```json/.test(content) ||
         /##\s*Last user changes\s*```json/.test(content) ||
         /#\s*"?[^"\n]+"?\s+activity/i.test(content);
};

const getMessageContent = (msg: Record<string, unknown>): string | null => {
  const kwargs = (msg['kwargs'] as Record<string, unknown>) || {};
  const lcKwargs = (msg['lc_kwargs'] as Record<string, unknown>) || {};

  const directContent = kwargs['content'] ?? lcKwargs['content'] ?? msg['content'] ?? msg['text'];
  if (typeof directContent === 'string') {
    // If content has activity information, return the full content
    if (hasActivityInformation(directContent)) {
      return directContent;
    }
    const extracted = extractFromUntrustedTextBlock(directContent);
    if (extracted !== null) {
      return extracted;
    }
    return directContent;
  }

  const data = (msg['data'] as Record<string, unknown>) || {};
  const dataContent = data['content'];
  if (typeof dataContent === 'string') {
    // If content has activity information, return the full content
    if (hasActivityInformation(dataContent)) {
      return dataContent;
    }
    const extracted = extractFromUntrustedTextBlock(dataContent);
    if (extracted !== null) {
      return extracted;
    }
    return dataContent;
  }

  return null;
};

const extractFromUntrustedTextBlock = (content: string): string | null => {
  const untrustedMatch = content.match(/```untrusted_text\s*\n([\s\S]*?)\n```/);
  if (untrustedMatch) {
    return untrustedMatch[1] ? untrustedMatch[1].trim() : '';
  }
  return null;
};

export const parseMessagesFromInputs = (inputs: Record<string, unknown>): Message[] => {
  if (!inputs?.['messages']) {
    return [];
  }

  const messagesRaw = inputs['messages'] as unknown[];
  const messageArray = Array.isArray(messagesRaw[0]) ? (messagesRaw[0] as unknown[]) : messagesRaw;

  if (!Array.isArray(messageArray)) {
    return [];
  }

  const messages: Message[] = [];
  let turnCounter = 0;
  let lastHumanIndex = -1;

  for (let i = messageArray.length - 1; i >= 0; i--) {
    const msg = messageArray[i] as Record<string, unknown>;
    const msgType = getMessageType(msg);
    if (msgType === 'HumanMessage') {
      lastHumanIndex = i;
      break;
    }
  }

  messageArray.forEach((msgRaw: unknown, index: number) => {
    const msg = msgRaw as Record<string, unknown>;
    const msgType = getMessageType(msg);

    if (msgType === 'HumanMessage' && index === lastHumanIndex) {
      const content = getMessageContent(msg);
      turnCounter++;
      messages.push({ role: 'human', content: content || '', turnNumber: turnCounter });
    }
  });

  return messages;
};

const extractFromGenerations = (outputs: any): string | null => {
  if (!outputs?.generations?.[0]?.[0]) {
    return null;
  }

  const gen = outputs.generations[0][0];

  if (gen.text && typeof gen.text === 'string') {
    return gen.text.trim();
  }

  const response = gen.message?.content || gen.content;

  if (response && typeof response === 'string') {
    return response.trim();
  }

  if (gen && typeof gen === 'object') {
    try {
      return JSON.stringify(gen);
    } catch {
      return null;
    }
  }

  return null;
};

const extractFromMessages = (messages: any[]): string | null => {
  if (!Array.isArray(messages) || messages.length === 0) {
    return null;
  }

  const lastMsg = messages[messages.length - 1];
  const content = lastMsg?.content || lastMsg?.text;
  return content && typeof content === 'string' ? content : null;
};

export const extractAIResponse = (outputs: any): string | null => {
  if (!outputs) {
    return null;
  }

  if (outputs && typeof outputs === 'object' && (outputs.text || outputs.whiteboard || outputs.canned_responses || outputs.gesture)) {
    try {
      return JSON.stringify(outputs);
    } catch {
    }
  }

  const fromGenerations = extractFromGenerations(outputs);
  if (fromGenerations) {
    return fromGenerations;
  }

  if (outputs?.output?.content && typeof outputs.output.content === 'string') {
    return outputs.output.content;
  }

  if (typeof outputs?.output === 'string') {
    return outputs.output;
  }

  if (outputs?.content && typeof outputs.content === 'string') {
    return outputs.content;
  }

  const fromMessages = extractFromMessages(outputs?.messages);
  if (fromMessages) {
    return fromMessages;
  }

  const fromOutputMessages = extractFromMessages(outputs?.output?.messages);
  if (fromOutputMessages) {
    return fromOutputMessages;
  }

  return null;
};
