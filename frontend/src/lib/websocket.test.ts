import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IMessage, StompConfig, StompSubscription } from '@stomp/stompjs';
import { STORAGE_KEYS } from './constants';

const mockClients: Array<{
  config: StompConfig;
  active: boolean;
  connected: boolean;
  connectHeaders: Record<string, string>;
  activate: ReturnType<typeof vi.fn>;
  deactivate: ReturnType<typeof vi.fn>;
  subscribe: ReturnType<typeof vi.fn>;
  publish: ReturnType<typeof vi.fn>;
}> = [];

vi.mock('@stomp/stompjs', () => {
  class MockClient {
    config: StompConfig;
    active = false;
    connected = false;
    connectHeaders: Record<string, string> = {};
    activate = vi.fn(() => {
      this.active = true;
      void this.config.beforeConnect?.(this as never);
    });
    deactivate = vi.fn(async () => {
      this.active = false;
      this.connected = false;
    });
    subscribe = vi.fn((): StompSubscription => ({
      id: 'sub-1',
      unsubscribe: vi.fn(),
    }));
    publish = vi.fn();

    constructor(config: StompConfig) {
      this.config = config;
      mockClients.push(this);
    }
  }

  return { Client: MockClient };
});

import { buildWebSocketBrokerUrl, webSocketService } from './websocket';

describe('WebSocketService (@stomp/stompjs native WebSocket)', () => {
  beforeEach(() => {
    mockClients.length = 0;
    sessionStorage.clear();
  });

  afterEach(() => {
    webSocketService.disconnect();
  });

  it('builds ws:// and wss:// broker URLs targeting /ws/websocket', () => {
    expect(buildWebSocketBrokerUrl({ protocol: 'http:', host: 'localhost:5173' })).toBe(
      'ws://localhost:5173/ws/websocket'
    );
    expect(buildWebSocketBrokerUrl({ protocol: 'https:', host: 'worksight.example.com' })).toBe(
      'wss://worksight.example.com/ws/websocket'
    );
  });

  it('injects Authorization header on beforeConnect, subscribes on connect, and publishes JSON', () => {
    sessionStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, 'test-jwt-token');
    const statusChanges: boolean[] = [];
    const received: unknown[] = [];

    webSocketService.subscribe('/topic/team/1', (payload) => received.push(payload));
    webSocketService.connect((isConnected) => statusChanges.push(isConnected));

    expect(mockClients).toHaveLength(1);
    const client = mockClients[0];
    expect(client.activate).toHaveBeenCalledTimes(1);
    expect(client.connectHeaders).toEqual({ Authorization: 'Bearer test-jwt-token' });

    // Simulate STOMP connect
    client.connected = true;
    client.config.onConnect?.({} as never);

    expect(statusChanges).toEqual([true]);
    expect(client.subscribe).toHaveBeenCalledWith('/topic/team/1', expect.any(Function));

    // Deliver a message through the registered callback
    const handler = client.subscribe.mock.calls[0][1] as (msg: IMessage) => void;
    handler({ body: JSON.stringify({ event: 'STATUS_CHANGED', memberId: 7 }) } as IMessage);
    expect(received).toEqual([{ event: 'STATUS_CHANGED', memberId: 7 }]);

    // Publish payload
    webSocketService.publish('/app/chat', { text: 'hello' });
    expect(client.publish).toHaveBeenCalledWith({
      destination: '/app/chat',
      body: JSON.stringify({ text: 'hello' }),
    });

    // Disconnect cleanly
    webSocketService.disconnect();
    expect(client.deactivate).toHaveBeenCalledTimes(1);
    expect(statusChanges).toEqual([true, false]);
  });
});
