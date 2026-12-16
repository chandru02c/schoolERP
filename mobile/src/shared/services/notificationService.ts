import { registerForPushNotificationsAsync } from '../../services/notificationService';

export interface PushNotificationPayload {
  id: string;
  title: string;
  message: string;
  category: 'ACADEMIC' | 'ATTENDANCE' | 'FEE' | 'EVENT' | 'GENERAL';
  timestamp: string;
  data?: Record<string, any>;
  read: boolean;
}

class NotificationService {
  private listeners: ((notification: PushNotificationPayload) => void)[] = [];

  async registerForPushNotifications(): Promise<string | null> {
    return registerForPushNotificationsAsync();
  }

  addListener(callback: (notification: PushNotificationPayload) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  emitNotification(notification: PushNotificationPayload): void {
    this.listeners.forEach((cb) => {
      try {
        cb(notification);
      } catch (e) {
        console.error('[NotificationService] Callback error:', e);
      }
    });
  }
}

export const notificationService = new NotificationService();
