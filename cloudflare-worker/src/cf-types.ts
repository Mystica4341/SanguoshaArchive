export interface WorkerEnv {
  GAME_HUB: DurableObjectNamespaceLike;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  NEXT_PUBLIC_GAME_ASSETS_BASE_URL?: string;
  GAME_RELOAD_SECRET?: string;
}

export interface DurableObjectIdLike {
  toString(): string;
}

export interface DurableObjectStubLike {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface DurableObjectNamespaceLike {
  idFromName(name: string): DurableObjectIdLike;
  get(id: DurableObjectIdLike): DurableObjectStubLike;
}

export interface DurableObjectStateLike {
  id: DurableObjectIdLike;
  waitUntil(promise: Promise<unknown>): void;
}

export interface CfWebSocket extends WebSocket {
  accept(): void;
}

export interface CfWebSocketPairConstructor {
  new (): { 0: CfWebSocket; 1: CfWebSocket };
}

export interface CfResponseInit extends ResponseInit {
  webSocket?: CfWebSocket;
}
