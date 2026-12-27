export type ChatMode = 'p2p' | 'group' | 'topic';

/**
 * In-memory cache for chat mode lookups. Feishu omits chat mode from message
 * events, so the only way to know whether a chat is a p2p / ordinary group /
 * topic group is an extra `chat.get` — which is stable for a chat's lifetime,
 * hence cacheable by chatId.
 *
 * On lookup failure (network / permission / unknown chatId) the resolver
 * returns 'group' (the conservative default: treat as an ordinary chat) and
 * does NOT poison the cache, so a later message gets another try.
 */
export class ChatModeCache {
  private readonly cache = new Map<string, Promise<ChatMode>>();

  async resolve(chatId: string, fetch: (chatId: string) => Promise<ChatMode>): Promise<ChatMode> {
    let lookup = this.cache.get(chatId);
    try {
      if (!lookup) {
        lookup = fetch(chatId);
        this.cache.set(chatId, lookup);
      }
      return await lookup;
    } catch {
      // An invalidation may have started a newer lookup while this one was pending.
      if (this.cache.get(chatId) === lookup) this.cache.delete(chatId);
      return 'group';
    }
  }

  invalidate(chatId: string): void {
    this.cache.delete(chatId);
  }
}
