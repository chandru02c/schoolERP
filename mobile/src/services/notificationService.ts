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
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { api } from './api';
import storage from '../storage';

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
  total_count: number;
  has_more: boolean;
  limit: number;
  offset: number;
  latest_timestamp: string | null;
};

const MAX_NOTIFICATION_PAGE_SIZE = 20;

async function resolveNotificationAuthContext(userParam?: any): Promise<{
  user: any;
  orgId: number;
  userId: number;
  roleType: 'PARENT' | 'TEACHER';
} | null> {
  const user = userParam || (await storage.getUserSession<any>());
  if (!user) return null;

  const savedOrgId = await storage.getItem<string>('@school_erp_org_id');
  const orgId = Number(user.org_id || savedOrgId || 0);
  const roleType: 'PARENT' | 'TEACHER' =
    String(user.user_type || user.role || '').toUpperCase() === 'TEACHER' ? 'TEACHER' : 'PARENT';
  const rawUserId =
    roleType === 'PARENT'
      ? user.parent_id || user.user_id || user.id
      : user.teacher_id || user.id || user.user_id;
  const userId = Number(rawUserId || 0);

  if (!orgId || orgId <= 0 || !userId || userId <= 0) {
    return null;
  }

  return { user, orgId, userId, roleType };
}

const STORAGE_KEY_NOTIFS = '@school_erp_notifications';
const STORAGE_KEY_TOKEN = '@school_erp_fcm_token';
const STORAGE_KEY_LAST_SYNC = '@school_erp_notifs_last_sync';

let inFlightPushRegistration: Promise<string | null> | null = null;
const inFlightBackendRegistrations = new Map<string, Promise<boolean>>();
let lastPermissionStatus: string = 'undetermined';

const isDummyPushToken = (token?: string | null): boolean =>
  !token ||
  typeof token !== 'string' ||
  token.includes('[dev_') ||
  token.includes('dev_android_') ||
  token.startsWith('sim_token_') ||
  token.trim().length === 0;

async function ensureDefaultAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#163B88',
      sound: 'default',
      enableVibrate: true,
      showBadge: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
    console.log('[NotificationService] Android notification channel initialized.');
  } catch (err: any) {
    console.warn('[NotificationService] Error creating notification channel:', err?.message);
  }
}

/**
 * Requests notification permission if needed, then acquires the real ExponentPushToken[...]
 * on a physical device. Returns null gracefully when permission is denied or unavailable.
 */
async function performPushNotificationRegistration(): Promise<string | null> {
  if (Platform.OS === 'web') return null;

  // Purge any legacy fake token cached by earlier builds
  const existingCached = await storage.getItem<string>(STORAGE_KEY_TOKEN);
  if (existingCached && isDummyPushToken(existingCached)) {
    await storage.removeItem(STORAGE_KEY_TOKEN);
  }

  await ensureDefaultAndroidChannel();

  if (!Device.isDevice) {
    console.warn('[PushNotifications] Must use physical device for Push Notifications');
    return null;
  }

  let finalStatus: string = 'undetermined';
  try {
    const existingPerm = await Notifications.getPermissionsAsync();
    finalStatus = existingPerm.status;

    if (existingPerm.status !== 'granted' && existingPerm.canAskAgain !== false) {
      const requestedPerm = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });
      finalStatus = requestedPerm.status;
    }
  } catch (permErr: any) {
    console.warn('[PushNotifications] Permission request error:', permErr?.message);
    lastPermissionStatus = 'undetermined';
    return null;
  }

  lastPermissionStatus = finalStatus;
  console.log('[PushNotifications] Notification permission status:', finalStatus);

  if (finalStatus !== 'granted') {
    console.warn('[PushNotifications] Notification permission not granted; skipping token registration.');
    return null;
  }

  const projectId =
    Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  if (!projectId) {
    console.error('[PushNotifications] EAS projectId is missing in Expo configuration.');
    return null;
  }

  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    const tokenValue = token?.data ? String(token.data) : null;
    if (tokenValue && !isDummyPushToken(tokenValue)) {
      await storage.setItem(STORAGE_KEY_TOKEN, tokenValue);
      console.log('[PushNotifications] Acquired Expo Push Token:', tokenValue);
      return tokenValue;
    }
    return null;
  } catch (err: any) {
    console.error('[PushNotifications] getExpoPushTokenAsync failed:', err?.message || String(err));
    return null;
  }
}

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (!inFlightPushRegistration) {
    inFlightPushRegistration = performPushNotificationRegistration().finally(() => {
      inFlightPushRegistration = null;
    });
  }
  return inFlightPushRegistration;
}

export const notificationService = {
  /**
   * Initializes notification channel for Android (required for FCM push delivery)
   */
  async setupNotificationChannel(): Promise<void> {
    await ensureDefaultAndroidChannel();
  },

  /**
   * Register for push notifications via Expo Notifications (physical device ExponentPushToken).
   */
  async registerForPushNotifications(): Promise<string | null> {
    return registerForPushNotificationsAsync();
  },

  /**
   * Registers or updates the real ExponentPushToken in backend database for the logged-in user.
   */
  async registerDeviceTokenWithBackend(userParam?: any, retryCount = 0): Promise<boolean> {
    const authCtx = await resolveNotificationAuthContext(userParam);
    if (!authCtx) {
      console.log('[NotificationService] Missing org_id or user session for device token registration.');
      return false;
    }
    const { user, orgId, userId, roleType } = authCtx;
    const dedupeKey = `${orgId}:${roleType}:${userId}`;

    // Deduplicate concurrent registration calls (e.g., AuthContext.login + HomeScreen mount)
    if (retryCount === 0 && inFlightBackendRegistrations.has(dedupeKey)) {
      return inFlightBackendRegistrations.get(dedupeKey)!;
    }

    const task = (async (): Promise<boolean> => {
      try {
        const expoToken = await registerForPushNotificationsAsync();

        // Do not register a stale cached token when notification permission is denied
        if (lastPermissionStatus !== 'granted') {
          console.log('[NotificationService] Skipping device token API call because permission is:', lastPermissionStatus);
          return false;
        }

        const cachedToken = await storage.getItem<string>(STORAGE_KEY_TOKEN);
        const fcmToken = !isDummyPushToken(expoToken)
          ? expoToken
          : !isDummyPushToken(cachedToken)
          ? cachedToken
          : null;

        if (!fcmToken) {
          console.warn(
            `[NotificationService] Unable to resolve valid Expo push token for user ${user?.id} (attempt ${retryCount + 1}).`
          );
          if (Device.isDevice && retryCount < 2) {
            setTimeout(() => {
              this.registerDeviceTokenWithBackend(userParam, retryCount + 1).catch(() => {});
            }, 2500);
          }
          return false;
        }

        const payload = {
          action: 'REGISTER_DEVICE_TOKEN',
          org_id: orgId,
          user_id: userId,
          role_type: roleType,
          fcm_token: fcmToken,
          device_type: Platform.OS.toUpperCase(),
          device_model: String(
            Constants?.deviceName ||
              Platform.select({ ios: 'Apple Device', android: 'Android Device', default: 'Mobile Device' })
          ).slice(0, 100),
          app_version: String(Constants?.expoConfig?.version || '1.0.0').slice(0, 50),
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
            'x-org-id': String(orgId),
            'x-user-id': String(userId),
            'x-user-type': roleType,
          },
        });

        const isSuccess = Boolean(response?.data?.success);
        console.log('[NotificationService] Backend registration response:', {
          status: response?.status,
          success: isSuccess,
          message: response?.data?.message || 'Success',
        });
        return isSuccess;
      } catch (err: any) {
        console.warn(`[NotificationService] Error registering device token (attempt ${retryCount + 1}):`, {
          message: err?.message,
          status: err?.response?.status ?? null,
          data: err?.response?.data ?? null,
        });
        // Auto-retry up to 2 times if network or gateway was temporarily unavailable
        if (retryCount < 2) {
          setTimeout(() => {
            this.registerDeviceTokenWithBackend(userParam, retryCount + 1).catch(() => {});
          }, 2500);
        }
        return false;
      }
    })();

    if (retryCount === 0) {
      inFlightBackendRegistrations.set(dedupeKey, task);
      task.finally(() => {
        if (inFlightBackendRegistrations.get(dedupeKey) === task) {
          inFlightBackendRegistrations.delete(dedupeKey);
        }
      });
    }

    return task;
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
          const projectId =
            Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
          let nextToken: string | null =
            tokenData?.data && !isDummyPushToken(String(tokenData.data)) ? String(tokenData.data) : null;
          if (projectId) {
            try {
              const expoTokenData = await Notifications.getExpoPushTokenAsync({ projectId });
              if (expoTokenData?.data && !isDummyPushToken(expoTokenData.data)) {
                nextToken = String(expoTokenData.data);
              }
            } catch (refreshErr: any) {
              console.warn('[NotificationService] Refresh getExpoPushTokenAsync failed:', refreshErr?.message);
            }
          }
          if (nextToken && !isDummyPushToken(nextToken)) {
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
   * Fetch paginated notification list from database backend (max 20 per API call).
   * Returns an array (backward compatible with slice/map) with attached response properties.
   */
  async getNotifications(
    options: { since_timestamp?: string | null; limit?: number; offset?: number } = {}
  ): Promise<NotificationListResponse> {
    const authCtx = await resolveNotificationAuthContext();
    const limit = Math.min(Math.max(Number(options.limit || MAX_NOTIFICATION_PAGE_SIZE), 1), MAX_NOTIFICATION_PAGE_SIZE);
    const offset = Math.max(Number(options.offset || 0), 0);

    if (!authCtx) {
      const empty = [] as unknown as NotificationListResponse;
      empty.notifications = [];
      empty.unread_count = 0;
      empty.total_count = 0;
      empty.has_more = false;
      empty.limit = limit;
      empty.offset = offset;
      empty.latest_timestamp = null;
      return empty;
    }

    const { orgId, userId, roleType } = authCtx;
    const cacheKey = `${STORAGE_KEY_NOTIFS}_${orgId}_${roleType}_${userId}`;

    try {
      const params: any = {
        org_id: String(orgId),
        user_id: String(userId),
        user_type: roleType,
        limit,
        offset,
      };

      if (options.since_timestamp) {
        params.since_timestamp = options.since_timestamp;
      }

      const response = await api.get('/notifications', {
        params,
        headers: {
          org_id: String(orgId),
          'x-org-id': String(orgId),
          'x-user-id': String(userId),
          'x-user-type': roleType,
        },
      });

      const resData = response?.data?.data || response?.data || {};
      const rawList = Array.isArray(resData.notifications)
        ? resData.notifications
        : Array.isArray(resData)
        ? resData
        : [];

      const normalized: NotificationItem[] = rawList.slice(0, limit).map((item: any) => this.normalizeNotification(item));
      const unreadCount = Number(resData.unread_count ?? normalized.filter((n: NotificationItem) => !n.read).length);
      const totalCount = Number(resData.total_count ?? offset + normalized.length);
      const hasMore =
        typeof resData.has_more === 'boolean'
          ? resData.has_more
          : resData.total_count !== undefined
          ? offset + normalized.length < totalCount
          : normalized.length >= limit;
      const latestTimestamp = resData.latest_timestamp || normalized[0]?.created_on || null;

      // Only update local cache for first-page non-delta fetches
      if (!options.since_timestamp && offset === 0) {
        await storage.setItem(cacheKey, normalized);
        if (latestTimestamp) {
          await storage.setItem(`${STORAGE_KEY_LAST_SYNC}_${roleType}_${userId}`, latestTimestamp);
        }
      }

      const result = normalized as NotificationListResponse;
      result.notifications = normalized;
      result.unread_count = unreadCount;
      result.total_count = totalCount;
      result.has_more = hasMore;
      result.limit = limit;
      result.offset = offset;
      result.latest_timestamp = latestTimestamp;
      return result;
    } catch (err: any) {
      console.warn('[NotificationService.getNotifications] API failed, reading from offline cache:', err?.message);
      const cached = offset === 0 ? (await storage.getItem<NotificationItem[]>(cacheKey)) || [] : [];
      const sliced = cached.slice(0, limit);
      const result = sliced as NotificationListResponse;
      result.notifications = sliced;
      result.unread_count = cached.filter((n: NotificationItem) => !n.read).length;
      result.total_count = cached.length;
      result.has_more = false;
      result.limit = limit;
      result.offset = offset;
      result.latest_timestamp = sliced[0]?.created_on || null;
      return result;
    }
  },

  /**
   * Mark a notification as read
   */
  async markAsRead(notificationId: string | number): Promise<void> {
    const authCtx = await resolveNotificationAuthContext();
    if (!authCtx) return;
    const { orgId, userId, roleType } = authCtx;

    try {
      await api.post(
        '/notifications/read',
        {
          action: 'MARK_READ',
          notification_id: notificationId,
          org_id: orgId,
          user_id: userId,
          user_type: roleType,
        },
        {
          headers: {
            org_id: String(orgId),
            'x-org-id': String(orgId),
            'x-user-id': String(userId),
            'x-user-type': roleType,
          },
        }
      );
    } catch (err: any) {
      console.warn('[NotificationService.markAsRead] API warning:', err?.message);
    }

    // Update local cache
    const cacheKey = `${STORAGE_KEY_NOTIFS}_${orgId}_${roleType}_${userId}`;
    const list = (await storage.getItem<NotificationItem[]>(cacheKey)) || [];
    const updated = list.map((n: NotificationItem) => (String(n.id) === String(notificationId) ? { ...n, read: true, is_read: true } : n));
    await storage.setItem(cacheKey, updated);
  },

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(): Promise<void> {
    const authCtx = await resolveNotificationAuthContext();
    if (!authCtx) return;
    const { orgId, userId, roleType } = authCtx;

    try {
      await api.post(
        '/notifications/read-all',
        {
          action: 'MARK_ALL_READ',
          org_id: orgId,
          user_id: userId,
          user_type: roleType,
        },
        {
          headers: {
            org_id: String(orgId),
            'x-org-id': String(orgId),
            'x-user-id': String(userId),
            'x-user-type': roleType,
          },
        }
      );
    } catch (err: any) {
      console.warn('[NotificationService.markAllAsRead] API warning:', err?.message);
    }

    // Update local cache
    const cacheKey = `${STORAGE_KEY_NOTIFS}_${orgId}_${roleType}_${userId}`;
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
    const referenceId = rawData?.reference_id;
    const studentId =
      rawData?.student_id ||
      rawData?.studentId ||
      (notifType.includes('ABSENT') || notifType.includes('ATTEND') ? referenceId : undefined);

    const params: Record<string, any> = {};
    if (rawData?.org_id) {
      params.org_id = Number(rawData.org_id) || rawData.org_id;
    }
    if (studentId) {
      params.student_id = Number(studentId) || studentId;
      params.studentId = Number(studentId) || studentId;
    }
    const examId = rawData?.exam_id || (notifType.includes('MARK') || notifType.includes('EXAM') ? referenceId : undefined);
    if (examId) params.exam_id = Number(examId) || examId;
    if (rawData?.exam_name) params.exam_name = rawData.exam_name;
    if (rawData?.term_id) params.term_id = Number(rawData.term_id) || rawData.term_id;
    const reportCardId = rawData?.report_card_id || (notifType.includes('REPORT_CARD') ? referenceId : undefined);
    if (reportCardId) params.report_card_id = Number(reportCardId) || reportCardId;
    const paymentId = rawData?.payment_id || (notifType.includes('FEE_PAYMENT') ? referenceId : undefined);
    if (paymentId) params.payment_id = Number(paymentId) || paymentId;
    const leaveId = rawData?.leave_id || (notifType.includes('LEAVE') ? referenceId : undefined);
    if (leaveId) params.leave_id = Number(leaveId) || leaveId;
    if (rawData?.attendance_date) params.date = rawData.attendance_date;

    let screen = explicitScreen;
    if (screen === 'ParentMarks') {
      screen = 'ParentResults';
    }
    if (isTeacher && screen && screen.startsWith('Parent')) {
      screen = null;
    }
    if (!isTeacher && screen && screen.startsWith('Teacher')) {
      screen = null;
    }

    if (!screen) {
      if (notifType.includes('ABSENT') || notifType.includes('ATTEND')) {
        screen = isTeacher ? 'TeacherAttendance' : 'ParentAttendance';
      } else if (notifType.includes('REPORT_CARD')) {
        screen = isTeacher ? 'TeacherResults' : 'ParentReportCards';
      } else if (notifType.includes('MARK') || notifType.includes('EXAM') || notifType.includes('RESULT')) {
        screen = isTeacher ? 'TeacherResults' : 'ParentResults';
      } else if (notifType.includes('FEE')) {
        screen = isTeacher ? 'TeacherFees' : 'ParentFees';
      } else if (notifType.includes('TIMETABLE')) {
        screen = isTeacher ? 'TeacherTimetable' : 'ParentTimetable';
      } else if (notifType.includes('LEAVE')) {
        screen = isTeacher ? 'TeacherLeave' : null;
      } else if (notifType.includes('EVENT')) {
        screen = isTeacher ? 'TeacherEvents' : 'ParentEvents';
      } else if (notifType.includes('CALENDAR')) {
        screen = isTeacher ? 'TeacherCalendar' : 'ParentCalendar';
      }
    }

    return { screen, params };
  },
};

export default notificationService;
