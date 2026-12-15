/**
 * File: src/services/notificationService.ts
 * Notifications service for School ERP Mobile:
 * - Push registration via Firebase Cloud Messaging (FCM) / Expo Notifications
 * - Device Token Registration with backend API
 * - Notification History Fetching with since_timestamp support (delta refresh)
 * - Read / Unread tracking
 * - Notification Count
 * - Deep navigation handler on notification tap
 */

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { api } from './api';
import storage from '../storage';
import { APP_CONFIG } from '../constants';

// Configure foreground notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export interface NotificationItem {
  id: string;
  notification_id?: number | string;
  title: string;
  message: string;
  date: string;
  time?: string;
  read: boolean;
  is_read?: boolean;
  type?: 'attendance' | 'assignment' | 'result' | 'event' | 'leave' | 'general';
  category?: 'ATTENDANCE' | 'ACADEMIC' | 'FEE' | 'EVENT' | 'LEAVE' | 'GENERAL';
  notification_type?: string;
  reference_id?: string;
  created_on?: string;
  metadata?: any;
  link?: string;
}

export type NotificationListResponse = NotificationItem[] & {
  notifications: NotificationItem[];
  unread_count: number;
  latest_timestamp: string | null;
};

const STORAGE_KEY_NOTIFS = '@school_erp_notifications';
const STORAGE_KEY_TOKEN = '@school_erp_fcm_token';
const STORAGE_KEY_LAST_SYNC = '@school_erp_notifs_last_sync';

const isPlaceholderPushToken = (token?: string | null): boolean =>
  !token || typeof token !== 'string' || token.includes('[dev_') || token.trim().length === 0;

const getEasProjectId = (): string =>
  Constants?.expoConfig?.extra?.eas?.projectId ??
  Constants?.easConfig?.projectId ??
  'f4180733-1200-49bd-b75a-0a65a7dd443d';

export const notificationService = {
  /**
   * Initializes notification channel for Android (required for FCM push delivery)
   */
  async setupNotificationChannel(): Promise<void> {
    if (Platform.OS === 'android') {
      try {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'School ERP Alerts',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#163B88',
          sound: 'default',
          enableVibrate: true,
          showBadge: true,
        });
        console.log('[NotificationService] Android notification channel initialized.');
      } catch (err: any) {
        console.warn('[NotificationService] Error creating notification channel:', err?.message);
      }
    }
  },

  /**
   * Register for push notifications via Expo Notifications / native FCM.
   * Priority: Expo Push Token (routed to FCM v1 for physical Android APKs) -> Native FCM token.
   */
  async registerForPushNotifications(): Promise<string | null> {
    try {
      if (Platform.OS === 'web') return null;

      // Android 8+ requires creating the channel before acquiring or displaying notifications
      await this.setupNotificationChannel();

      // Purge any legacy placeholder [dev_...] token so real physical tokens are acquired cleanly
      const cached = await storage.getItem<string>(STORAGE_KEY_TOKEN);
      if (cached && isPlaceholderPushToken(cached)) {
        await storage.removeItem(STORAGE_KEY_TOKEN);
      }

      // Check and request runtime permissions (triggers POST_NOTIFICATIONS prompt on Android 13+)
      let finalStatus: string = 'undetermined';
      try {
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync();
          finalStatus = status;
        }
      } catch (permErr: any) {
        console.warn('[NotificationService] Permission check error:', permErr?.message);
      }

      console.log('[NotificationService] Push notification permission status:', finalStatus);

      let token: string | null = null;
      const projectId = getEasProjectId();

      // 1. First priority: Obtain Expo Push Token (routes to FCM v1 for physical devices)
      try {
        const expoTokenData = await Notifications.getExpoPushTokenAsync({ projectId });
        if (expoTokenData?.data && !isPlaceholderPushToken(expoTokenData.data)) {
          token = String(expoTokenData.data);
          console.log('[NotificationService] Acquired Expo Push Token with projectId.');
        }
      } catch (expoErr: any) {
        console.warn('[NotificationService] Expo push token with projectId failed:', expoErr?.message);
        try {
          const fallbackExpoData = await Notifications.getExpoPushTokenAsync();
          if (fallbackExpoData?.data && !isPlaceholderPushToken(fallbackExpoData.data)) {
            token = String(fallbackExpoData.data);
            console.log('[NotificationService] Acquired fallback Expo Push Token.');
          }
        } catch (fbErr: any) {
          console.warn('[NotificationService] Fallback Expo push token failed:', fbErr?.message);
        }
      }

      // 2. Second priority: Native device push token (raw FCM token via google-services.json)
      if (!token) {
        try {
          const devicePushToken = await Notifications.getDevicePushTokenAsync();
          if (devicePushToken?.data && !isPlaceholderPushToken(String(devicePushToken.data))) {
            token = String(devicePushToken.data);
            console.log('[NotificationService] Acquired native FCM device push token.');
          }
        } catch (fcmErr: any) {
          console.warn('[NotificationService] Native device push token failed:', fcmErr?.message);
        }
      }

      // 3. Fallback only to a previously verified real token (never generate fake dev_ tokens)
      if (!token) {
        const validCached = await storage.getItem<string>(STORAGE_KEY_TOKEN);
        if (validCached && !isPlaceholderPushToken(validCached)) {
          token = validCached;
        }
      }

      if (token && !isPlaceholderPushToken(token)) {
        await storage.setItem(STORAGE_KEY_TOKEN, token);
        return token;
      }

      console.warn('[NotificationService] No valid push token acquired; verify Firebase/Play Services and notification permission.');
      return null;
    } catch (err: any) {
      console.warn('[NotificationService] Push registration exception:', err?.message);
      return null;
    }
  },

  /**
   * Registers or updates device token in backend database for the logged-in user.
   * Always fetches the live device/Expo push token first so physical devices never retain stale tokens.
   */
  async registerDeviceTokenWithBackend(userParam?: any, retryCount = 0): Promise<boolean> {
    try {
      // Resolve user from param or storage
      const user = userParam || (await storage.getUserSession<any>());
      if (!user) {
        console.log('[NotificationService] No logged-in user available for device token registration.');
        return false;
      }

      const liveToken = await this.registerForPushNotifications();
      const cachedToken = await storage.getItem<string>(STORAGE_KEY_TOKEN);
      const fcmToken = !isPlaceholderPushToken(liveToken)
        ? liveToken
        : !isPlaceholderPushToken(cachedToken)
        ? cachedToken
        : null;

      if (!fcmToken) {
        console.warn(`[NotificationService] Unable to resolve valid device token for user ${user?.id} (attempt ${retryCount + 1}).`);
        if (retryCount < 2) {
          setTimeout(() => {
            this.registerDeviceTokenWithBackend(userParam, retryCount + 1).catch(() => {});
          }, 2500);
        }
        return false;
      }

      const savedOrgId = await storage.getItem<string>('@school_erp_org_id');
      const orgId = Number(user.org_id || savedOrgId || APP_CONFIG.defaultOrgId || 1001);
      const roleType = String(user.user_type || user.role || 'PARENT').toUpperCase();
      const rawUserId =
        roleType === 'PARENT'
          ? user.parent_id || user.user_id || user.id
          : user.teacher_id || user.id || user.user_id;
      const userId = Number(rawUserId || 0);

      if (!userId || userId <= 0) {
        console.warn('[NotificationService] Invalid userId for token registration:', { rawUserId, user });
        return false;
      }

      const payload = {
        action: 'REGISTER_DEVICE_TOKEN',
        org_id: orgId,
        user_id: userId,
        role_type: roleType,
        fcm_token: fcmToken,
        device_type: Platform.OS.toUpperCase(),
        device_model:
          Constants?.deviceName ||
          Platform.select({ ios: 'Apple Device', android: 'Android Device', default: 'Mobile Device' }),
        app_version: Constants?.expoConfig?.version || '1.0.0',
      };

      console.log('[NotificationService] Registering device token with backend:', {
        org_id: orgId,
        user_id: userId,
        role_type: roleType,
        fcm_token: fcmToken.substring(0, 25) + '...',
      });

      // Primary call to API Gateway POST /notifications/device-token
      const response = await api.post('/notifications/device-token', payload, {
        headers: {
          org_id: String(orgId),
        },
      });

      const isSuccess = Boolean(response?.data?.success);
      console.log('[NotificationService] Backend registration response:', response?.data?.message || 'Success');
      return isSuccess;
    } catch (err: any) {
      console.warn(`[NotificationService] Error registering device token (attempt ${retryCount + 1}):`, err?.message);
      // Auto-retry up to 2 times if network or gateway was temporarily unavailable
      if (retryCount < 2) {
        setTimeout(() => {
          this.registerDeviceTokenWithBackend(userParam, retryCount + 1).catch(() => {});
        }, 2500);
      }
      return false;
    }
  },

  /**
   * Configures push notification event listeners:
   * - Token refresh
   * - Foreground reception
   * - Notification interaction / tap
   */
  initNotificationListeners(
    navigationRef?: any,
    handlers?: {
      onReceive?: () => void;
      onTap?: (data: Record<string, any>) => void;
    }
  ): () => void {
    const subs: Array<{ remove: () => void }> = [];
    try {
      // 1. Listen for OS push token refreshes
      subs.push(
        Notifications.addPushTokenListener(async (tokenData) => {
          if (tokenData?.data && !isPlaceholderPushToken(String(tokenData.data))) {
            let nextToken = String(tokenData.data);
            try {
              const expoTokenData = await Notifications.getExpoPushTokenAsync({ projectId: getEasProjectId() });
              if (expoTokenData?.data && !isPlaceholderPushToken(expoTokenData.data)) {
                nextToken = String(expoTokenData.data);
              }
            } catch {
              // Keep native token from tokenData.data if Expo token exchange is unavailable
            }
            console.log('[NotificationService] Push token refreshed by OS.');
            await storage.setItem(STORAGE_KEY_TOKEN, nextToken);
            this.registerDeviceTokenWithBackend().catch(() => {});
          }
        })
      );

      // 2. Foreground notification listener
      subs.push(
        Notifications.addNotificationReceivedListener((notification) => {
          console.log('[NotificationService] Foreground notification received:', notification.request.content?.title);
          handlers?.onReceive?.();
        })
      );

      // 3. User interaction listener (tapping on notification)
      subs.push(
        Notifications.addNotificationResponseReceivedListener((response) => {
          try {
            const data = (response.notification.request.content.data || {}) as Record<string, any>;
            console.log('[NotificationService] Notification tapped, payload:', data);
            if (handlers?.onTap) {
              handlers.onTap(data);
            } else if (navigationRef?.isReady?.() && data?.screen) {
              navigationRef.navigate(data.screen, data);
            }
          } catch (navErr) {
            console.warn('[NotificationService] Tap navigation error:', navErr);
          }
        })
      );
    } catch (listenerErr: any) {
      console.warn('[NotificationService] Listener initialization error:', listenerErr?.message);
    }

    return () => {
      subs.forEach((s) => {
        try {
          s.remove();
        } catch {}
      });
    };
  },

  /**
   * Normalizes backend notification to UI format
   */
  normalizeNotification(item: any): NotificationItem {
    const rawType = String(item.notification_type || item.type || item.category || 'GENERAL').toUpperCase();
    let uiCategory: 'ATTENDANCE' | 'ACADEMIC' | 'FEE' | 'EVENT' | 'LEAVE' | 'GENERAL' = 'GENERAL';
    let uiType: 'attendance' | 'assignment' | 'result' | 'event' | 'leave' | 'general' = 'general';

    if (rawType.includes('ATTEND') || rawType.includes('ABSENT')) {
      uiCategory = 'ATTENDANCE';
      uiType = 'attendance';
    } else if (rawType.includes('REPORT_CARD')) {
      uiCategory = 'ACADEMIC';
      uiType = 'result';
    } else if (rawType.includes('MARK') || rawType.includes('EXAM') || rawType.includes('RESULT')) {
      uiCategory = 'ACADEMIC';
      uiType = 'result';
    } else if (rawType.includes('ASSIGN') || rawType.includes('HOMEWORK')) {
      uiCategory = 'ACADEMIC';
      uiType = 'assignment';
    } else if (rawType.includes('LEAVE')) {
      uiCategory = 'LEAVE';
      uiType = 'leave';
    } else if (rawType.includes('FEE')) {
      uiCategory = 'FEE';
      uiType = 'general';
    } else if (rawType.includes('EVENT')) {
      uiCategory = 'EVENT';
      uiType = 'event';
    }

    const createdOn = item.created_on || item.created_at || item.timestamp || new Date().toISOString();
    const dateObj = new Date(createdOn);
    const dateStr = !isNaN(dateObj.getTime()) ? dateObj.toISOString().substring(0, 10) : String(createdOn).substring(0, 10);
    const timeStr = !isNaN(dateObj.getTime())
      ? dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : undefined;

    const isRead = Boolean(item.is_read !== undefined ? item.is_read : item.read);

    let link = item.link || item.metadata?.screen || item.metadata?.link;
    if (!link) {
      if (uiType === 'attendance') link = 'ParentAttendance';
      else if (rawType.includes('REPORT_CARD')) link = 'ParentReportCards';
      else if (uiType === 'result') link = 'ParentResults';
      else if (uiType === 'assignment') link = 'ParentAssignments';
      else if (uiType === 'event') link = 'ParentEvents';
      else if (uiCategory === 'FEE') link = 'ParentFees';
    }

    return {
      id: String(item.notification_id || item.id || `notif-${Math.random()}`),
      notification_id: item.notification_id || item.id,
      title: item.title || 'School Notification',
      message: item.message || '',
      date: dateStr,
      time: timeStr,
      read: isRead,
      is_read: isRead,
      type: uiType,
      category: uiCategory,
      notification_type: rawType,
      reference_id: item.reference_id,
      created_on: createdOn,
      metadata: item.metadata || {},
      link: link || undefined,
    };
  },

  /**
   * Fetch notification list from database backend.
   * Returns an array (backward compatible with slice/map) with attached response properties.
   */
  async getNotifications(options: { since_timestamp?: string | null; limit?: number } = {}): Promise<NotificationListResponse> {
    const session = await storage.getUserSession<any>();
    const orgId = session?.org_id || APP_CONFIG.defaultOrgId;
    const isParent = String(session?.user_type || session?.role || '').toUpperCase() === 'PARENT';
    const userId = isParent
      ? session?.parent_id || session?.user_id || session?.id || 1
      : session?.teacher_id || session?.id || session?.user_id || 1;
    const cacheKey = `${STORAGE_KEY_NOTIFS}_${orgId}_${userId}`;

    try {
      const params: any = {
        org_id: String(orgId),
        user_id: String(userId),
        limit: options.limit || 50,
      };

      if (options.since_timestamp) {
        params.since_timestamp = options.since_timestamp;
      }

      const response = await api.get('/notifications', {
        params,
        headers: {
          org_id: String(orgId),
          'x-user-id': String(userId),
        },
      });

      const resData = response?.data?.data || response?.data || {};
      const rawList = Array.isArray(resData.notifications)
        ? resData.notifications
        : Array.isArray(resData)
        ? resData
        : [];

      const normalized: NotificationItem[] = rawList.map((item: any) => this.normalizeNotification(item));
      const unreadCount = Number(resData.unread_count ?? normalized.filter((n: NotificationItem) => !n.read).length);
      const latestTimestamp = resData.latest_timestamp || normalized[0]?.created_on || null;

      // If full fetch (not delta refresh), update local storage cache
      if (!options.since_timestamp) {
        await storage.setItem(cacheKey, normalized);
        if (latestTimestamp) {
          await storage.setItem(`${STORAGE_KEY_LAST_SYNC}_${userId}`, latestTimestamp);
        }
      }

      const result = normalized as NotificationListResponse;
      result.notifications = normalized;
      result.unread_count = unreadCount;
      result.latest_timestamp = latestTimestamp;
      return result;
    } catch (err: any) {
      console.warn('[NotificationService.getNotifications] API failed, reading from offline cache:', err?.message);
      const cached = (await storage.getItem<NotificationItem[]>(cacheKey)) || [];
      const result = cached as NotificationListResponse;
      result.notifications = cached;
      result.unread_count = cached.filter((n: NotificationItem) => !n.read).length;
      result.latest_timestamp = cached[0]?.created_on || null;
      return result;
    }
  },

  /**
   * Mark a notification as read
   */
  async markAsRead(notificationId: string | number): Promise<void> {
    const session = await storage.getUserSession<any>();
    const orgId = session?.org_id || APP_CONFIG.defaultOrgId;
    const isParent = String(session?.user_type || session?.role || '').toUpperCase() === 'PARENT';
    const userId = isParent
      ? session?.parent_id || session?.user_id || session?.id || 1
      : session?.teacher_id || session?.id || session?.user_id || 1;

    try {
      await api.post(
        '/notifications/read',
        {
          action: 'MARK_READ',
          notification_id: notificationId,
          org_id: Number(orgId),
          user_id: Number(userId),
        },
        {
          headers: {
            org_id: String(orgId),
            'x-user-id': String(userId),
          },
        }
      );
    } catch (err: any) {
      console.warn('[NotificationService.markAsRead] API warning:', err?.message);
    }

    // Update local cache
    const cacheKey = `${STORAGE_KEY_NOTIFS}_${orgId}_${userId}`;
    const list = (await storage.getItem<NotificationItem[]>(cacheKey)) || [];
    const updated = list.map((n: NotificationItem) => (String(n.id) === String(notificationId) ? { ...n, read: true, is_read: true } : n));
    await storage.setItem(cacheKey, updated);
  },

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(): Promise<void> {
    const session = await storage.getUserSession<any>();
    const orgId = session?.org_id || APP_CONFIG.defaultOrgId;
    const isParent = String(session?.user_type || session?.role || '').toUpperCase() === 'PARENT';
    const userId = isParent
      ? session?.parent_id || session?.user_id || session?.id || 1
      : session?.teacher_id || session?.id || session?.user_id || 1;

    try {
      await api.post(
        '/notifications/read-all',
        {
          action: 'MARK_ALL_READ',
          org_id: Number(orgId),
          user_id: Number(userId),
        },
        {
          headers: {
            org_id: String(orgId),
            'x-user-id': String(userId),
          },
        }
      );
    } catch (err: any) {
      console.warn('[NotificationService.markAllAsRead] API warning:', err?.message);
    }

    // Update local cache
    const cacheKey = `${STORAGE_KEY_NOTIFS}_${orgId}_${userId}`;
    const list = (await storage.getItem<NotificationItem[]>(cacheKey)) || [];
    const updated = list.map((n: NotificationItem) => ({ ...n, read: true, is_read: true }));
    await storage.setItem(cacheKey, updated);
  },

  /**
   * Get unread count
   */
  async getUnreadCount(): Promise<number> {
    const list = await this.getNotifications();
    return list.unread_count ?? list.filter((n: NotificationItem) => !n.read).length;
  },

  /**
   * Resolves target screen name when user clicks a notification
   */
  getNavigationTarget(item: NotificationItem, isTeacher: boolean): string | null {
    const notifType = String(item.notification_type || item.category || item.type || '').toUpperCase();
    const metadata = item.metadata || {};

    if (metadata.screen) {
      return metadata.screen;
    }

    if (notifType.includes('ATTEND') || notifType.includes('ABSENT')) {
      return isTeacher ? 'TeacherAttendance' : 'ParentAttendance';
    }

    if (notifType.includes('LEAVE')) {
      return isTeacher ? 'TeacherLeave' : 'ParentLeave';
    }

    if (notifType.includes('REPORT_CARD')) {
      return isTeacher ? 'TeacherResults' : 'ParentReportCards';
    }

    if (notifType.includes('MARK') || notifType.includes('EXAM') || notifType.includes('RESULT')) {
      return isTeacher ? 'TeacherResults' : 'ParentResults';
    }

    if (notifType.includes('EVENT') || notifType.includes('CALENDAR')) {
      return isTeacher ? 'TeacherCalendar' : 'ParentCalendar';
    }

    if (notifType.includes('FEE')) {
      return isTeacher ? null : 'ParentFees';
    }

    if (notifType.includes('TIMETABLE')) {
      return isTeacher ? 'TeacherTimetable' : 'ParentTimetable';
    }

    return null;
  },

  /**
   * Resolves target screen and route params for push/in-app notification tap.
   */
  resolveNavigationTarget(
    rawData: Record<string, any>,
    isTeacher: boolean
  ): { screen: string | null; params: Record<string, any> } {
    const notifType = String(rawData?.notification_type || rawData?.type || '').toUpperCase();
    const explicitScreen = rawData?.screen || rawData?.link || null;
    const studentId = rawData?.student_id || rawData?.studentId;

    const params: Record<string, any> = {};
    if (studentId) {
      params.student_id = Number(studentId) || studentId;
      params.studentId = Number(studentId) || studentId;
    }
    if (rawData?.exam_id) params.exam_id = Number(rawData.exam_id) || rawData.exam_id;
    if (rawData?.exam_name) params.exam_name = rawData.exam_name;
    if (rawData?.term_id) params.term_id = Number(rawData.term_id) || rawData.term_id;
    if (rawData?.report_card_id) params.report_card_id = Number(rawData.report_card_id) || rawData.report_card_id;
    if (rawData?.payment_id) params.payment_id = Number(rawData.payment_id) || rawData.payment_id;
    if (rawData?.attendance_date) params.date = rawData.attendance_date;

    let screen = explicitScreen;
    if (screen === 'ParentMarks') {
      screen = 'ParentResults';
    }

    if (!screen) {
      if (notifType.includes('ABSENT') || notifType.includes('ATTEND')) {
        screen = isTeacher ? 'TeacherAttendance' : 'ParentAttendance';
      } else if (notifType.includes('REPORT_CARD')) {
        screen = isTeacher ? 'TeacherResults' : 'ParentReportCards';
      } else if (notifType.includes('MARK') || notifType.includes('EXAM') || notifType.includes('RESULT')) {
        screen = isTeacher ? 'TeacherResults' : 'ParentResults';
      } else if (notifType.includes('FEE')) {
        screen = isTeacher ? null : 'ParentFees';
      } else if (notifType.includes('TIMETABLE')) {
        screen = isTeacher ? 'TeacherTimetable' : 'ParentTimetable';
      } else if (notifType.includes('LEAVE')) {
        screen = isTeacher ? 'TeacherLeave' : 'ParentLeave';
      } else if (notifType.includes('EVENT') || notifType.includes('CALENDAR')) {
        screen = isTeacher ? 'TeacherCalendar' : 'ParentCalendar';
      }
    }

    return { screen, params };
  },
};

export default notificationService;
