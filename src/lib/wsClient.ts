// 全局 WebSocket 单例 —— 登录后连接，登出时断开，所有页面共用
const WS_BASE = (import.meta.env.VITE_API_BASE_URL as string ?? 'http://localhost:4000')
  .replace(/^http/, 'ws');

type MsgHandler = (msg: any) => void;

class WsClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private handlers = new Set<MsgHandler>();
  private notifHandlers = new Set<MsgHandler>();
  private humanHandlers = new Set<MsgHandler>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  connect(token: string) {
    if (this.token === token && this.ws?.readyState === WebSocket.OPEN) return;
    this.token = token;
    this.destroyed = false;
    this._open();
  }

  private _open() {
    if (!this.token || this.destroyed) return;
    this._clearTimers();

    const ws = new WebSocket(`${WS_BASE}/api/messages/ws?token=${this.token}`);
    this.ws = ws;

    ws.onopen = () => {
      this.pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN)
          ws.send(JSON.stringify({ type: 'ping' }));
      }, 25000);
    };

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'message') {
          this.handlers.forEach(h => h(msg.data));
        } else if (msg.type === 'notification') {
          this.notifHandlers.forEach(h => h(msg.data));
        } else if (['human_request', 'human_accepted', 'human_closed'].includes(msg.type)) {
          this.humanHandlers.forEach(h => h({ type: msg.type, ...msg.data }));
        }
      } catch {}
    };

    ws.onclose = () => {
      this._clearTimers();
      if (!this.destroyed && this.token) {
        this.reconnectTimer = setTimeout(() => this._open(), 3000);
      }
    };

    ws.onerror = () => ws.close();
  }

  disconnect() {
    this.destroyed = true;
    this.token = null;
    this._clearTimers();
    this.ws?.close();
    this.ws = null;
  }

  send(payload: object) {
    this.ws?.send(JSON.stringify(payload));
  }

  get ready() {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /** 订阅聊天消息，返回取消订阅函数 */
  onMessage(handler: MsgHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  /** 订阅实时通知，返回取消订阅函数 */
  onNotification(handler: MsgHandler): () => void {
    this.notifHandlers.add(handler);
    return () => this.notifHandlers.delete(handler);
  }

  /** 订阅转人工事件（human_request / human_accepted / human_closed） */
  onHumanEvent(handler: MsgHandler): () => void {
    this.humanHandlers.add(handler);
    return () => this.humanHandlers.delete(handler);
  }

  private _clearTimers() {
    if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
  }
}

export const wsClient = new WsClient();
