import { Client, type IMessage, type StompSubscription } from '@stomp/stompjs';
import { STORAGE_KEYS } from './constants'; // 인증 토큰 키를 가져오기 위해 추가

// Spring Boot SockJS 엔드포인트(/ws)가 기본 제공하는 네이티브 WebSocket 경로 (/ws/websocket)
const SOCKET_PATH = '/ws/websocket';

export function buildWebSocketBrokerUrl(
  locationObj: Pick<Location, 'protocol' | 'host'> = window.location
): string {
  const protocol = locationObj.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${locationObj.host}${SOCKET_PATH}`;
}

interface SubscriptionDetail {
  stompSubscription: StompSubscription | null;
  callback: (payload: unknown) => void;
}

class WebSocketService {
  private stompClient: Client | null = null;
  private connected = false;
  private subscriptions: Map<string, SubscriptionDetail> = new Map();
  private onConnectStatusChangeCallback?: (isConnected: boolean) => void;

  private getConnectHeaders(): Record<string, string> {
    const token = sessionStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
    const headers: Record<string, string> = {};
    if (token && token !== 'undefined' && token !== 'null') {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  private createMessageHandler(callback: (payload: unknown) => void) {
    return (message: IMessage) => {
      if (message.body) {
        try {
          const data: unknown = JSON.parse(message.body);
          callback(data);
        } catch (e) {
          console.error('STOMP 메시지 파싱 에러:', e);
        }
      }
    };
  }

  connect(onConnectStatusChange?: (isConnected: boolean) => void) {
    if (onConnectStatusChange) {
      this.onConnectStatusChangeCallback = onConnectStatusChange;
    }

    if (this.connected) {
      if (onConnectStatusChange) onConnectStatusChange(true);
      return;
    }

    // 이미 활성화되어 연결 시도 중인 클라이언트가 있다면 중복 생성을 방지
    if (this.stompClient?.active) {
      return;
    }

    const stompClient = new Client({
      brokerURL: buildWebSocketBrokerUrl(),
      reconnectDelay: 2000,
      debug: () => {},
      beforeConnect: () => {
        stompClient.connectHeaders = this.getConnectHeaders();
      },
      onConnect: () => {
        // 이미 disconnect가 호출되어 stompClient가 다른 인스턴스로 바뀐 경우 취소
        if (this.stompClient !== stompClient) {
          void stompClient.deactivate();
          return;
        }

        this.connected = true;
        if (this.onConnectStatusChangeCallback) {
          this.onConnectStatusChangeCallback(true);
        }
        console.log('WebSocket Connected');

        // 연결 시 기존에 등록해둔 구독 정보 재구독 실행
        this.subscriptions.forEach((sub, topic) => {
          if (sub.stompSubscription) {
            try {
              sub.stompSubscription.unsubscribe();
            } catch {
              /* ignore */
            }
          }
          sub.stompSubscription = stompClient.subscribe(
            topic,
            this.createMessageHandler(sub.callback)
          );
        });
      },
      onDisconnect: () => {
        if (this.stompClient !== stompClient) return;
        this.connected = false;
        if (this.onConnectStatusChangeCallback) {
          this.onConnectStatusChangeCallback(false);
        }
      },
      onStompError: (frame) => {
        if (this.stompClient !== stompClient) return;
        console.error('WebSocket STOMP Error:', frame.headers['message'] || frame.body);
        this.connected = false;
        if (this.onConnectStatusChangeCallback) {
          this.onConnectStatusChangeCallback(false);
        }
      },
      onWebSocketClose: () => {
        if (this.stompClient !== stompClient) return;
        this.connected = false;
        if (this.onConnectStatusChangeCallback) {
          this.onConnectStatusChangeCallback(false);
        }
      },
      onWebSocketError: (event) => {
        if (this.stompClient !== stompClient) return;
        console.error('WebSocket Connection Error:', event);
        this.connected = false;
        if (this.onConnectStatusChangeCallback) {
          this.onConnectStatusChangeCallback(false);
        }
      },
    });

    this.stompClient = stompClient;
    stompClient.activate();
  }

  subscribe(topic: string, callback: (payload: unknown) => void) {
    // 기존에 동일 토픽이 있다면 해제
    this.unsubscribe(topic);

    let stompSub: StompSubscription | null = null;
    if (this.connected && this.stompClient?.connected) {
      stompSub = this.stompClient.subscribe(
        topic,
        this.createMessageHandler(callback)
      );
    }

    this.subscriptions.set(topic, {
      stompSubscription: stompSub,
      callback,
    });
  }

  unsubscribe(topic: string) {
    const sub = this.subscriptions.get(topic);
    if (sub) {
      if (sub.stompSubscription) {
        try {
          sub.stompSubscription.unsubscribe();
        } catch (e) {
          console.error(`Error unsubscribing topic ${topic}:`, e);
        }
      }
      this.subscriptions.delete(topic);
    }
  }

  publish(topic: string, payload: unknown) {
    if (this.connected && this.stompClient?.connected) {
      this.stompClient.publish({
        destination: topic,
        body: JSON.stringify(payload),
      });
    } else {
      console.warn(`WebSocket이 연결되지 않아 메시지를 보낼 수 없습니다: '${topic}'`);
    }
  }

  disconnect() {
    if (this.stompClient) {
      const clientToDisconnect = this.stompClient;
      this.stompClient = null;
      this.connected = false;

      try {
        // 기존 STOMP 구독 정리
        this.subscriptions.forEach((sub) => {
          if (sub.stompSubscription) {
            try {
              sub.stompSubscription.unsubscribe();
            } catch {
              /* ignore */
            }
            sub.stompSubscription = null;
          }
        });

        void clientToDisconnect.deactivate().then(() => {
          console.log('WebSocket Disconnected');
        });
      } catch (e) {
        console.error('Error during WebSocket disconnect:', e);
      } finally {
        if (this.onConnectStatusChangeCallback) {
          this.onConnectStatusChangeCallback(false);
        }
      }
    } else if (this.onConnectStatusChangeCallback) {
      this.onConnectStatusChangeCallback(false);
    }
  }
}

export const webSocketService = new WebSocketService();
