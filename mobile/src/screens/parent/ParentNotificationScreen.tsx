/**
 * File: src/screens/parent/ParentNotificationScreen.tsx
 * Notifications Module for Parents & Guardians.
 * 
 * Features:
 * - Live backend database notifications
 * - Automatic device token registration
 * - Pull to Refresh & unread tracking
 * - Deep Link Navigation to Attendance, Results, Assignments, etc.
 * - Multi-student attendance absent alerts
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { notificationService, NotificationItem } from '../../services/notificationService';
import { OrganizationHeader } from '../../components/OrganizationHeader';
import { colors } from '../../theme';
import { useBackToHome } from '../../hooks/useBackToHome';
import { useNotifications } from '../../context/NotificationContext';
import { useUser } from '../../context/UserContext';
import { useAuth } from '../../context/AuthContext';

const PAGE_SIZE = 20;

export const ParentNotificationScreen = ({ navigation }: any) => {
  const goHome = useBackToHome(navigation, 'Parent');
  const { syncUnreadCount, markAsRead: markGlobalRead, markAllAsRead: markGlobalAllRead } =
    useNotifications();
  const { selectStudentById } = useUser();
  const { user } = useAuth();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [totalUnread, setTotalUnread] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const offsetRef = useRef<number>(0);
  const flatListRef = useRef<FlatList<NotificationItem> | null>(null);
  const scrollOffsetRef = useRef<number>(0);

  const loadInitialNotifications = useCallback(async () => {
    try {
      notificationService.registerDeviceTokenWithBackend().catch(() => {});
      const data = await notificationService.getNotifications({ limit: PAGE_SIZE, offset: 0 });
      const items: NotificationItem[] = data?.notifications || (Array.isArray(data) ? data : []);
      setNotifications(items);
      offsetRef.current = items.length;
      setHasMore(Boolean(data?.has_more));
      if (typeof data?.unread_count === 'number') {
        setTotalUnread(data.unread_count);
        syncUnreadCount(data.unread_count);
      }
    } catch (err) {
      console.warn('[ParentNotificationScreen] Load error:', err);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [syncUnreadCount]);

  useEffect(() => {
    loadInitialNotifications();
  }, [loadInitialNotifications]);

  const onRefresh = () => {
    setRefreshing(true);
    loadInitialNotifications();
  };

  const handleLoadMore = async () => {
    if (isLoadingMore || isLoading || refreshing || !hasMore) return;
    setIsLoadingMore(true);
    try {
      const nextOffset = offsetRef.current;
      const data = await notificationService.getNotifications({ limit: PAGE_SIZE, offset: nextOffset });
      const nextItems: NotificationItem[] = data?.notifications || (Array.isArray(data) ? data : []);

      if (nextItems.length === 0) {
        setHasMore(false);
        return;
      }

      setNotifications((prev) => {
        const existingIds = new Set(prev.map((n) => String(n.id)));
        const uniqueNext = nextItems.filter((n) => !existingIds.has(String(n.id)));
        return [...prev, ...uniqueNext];
      });
      offsetRef.current = nextOffset + nextItems.length;
      setHasMore(Boolean(data?.has_more));
    } catch (err) {
      console.warn('[ParentNotificationScreen] Load more error:', err);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleMarkAsRead = async (id: string) => {
    let wasUnread = false;
    setNotifications((prev) =>
      prev.map((n) => {
        if (String(n.id) === String(id)) {
          if (!n.read) wasUnread = true;
          return { ...n, read: true, is_read: true };
        }
        return n;
      })
    );
    if (wasUnread) {
      setTotalUnread((prev) => (prev !== null ? Math.max(0, prev - 1) : prev));
    }
    await markGlobalRead(id);
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true, is_read: true })));
    setTotalUnread(0);
    await markGlobalAllRead();
  };

  const handleNotificationPress = async (item: NotificationItem) => {
    await handleMarkAsRead(item.id);

    const rawStudentId = item.metadata?.student_id || item.metadata?.studentId;
    if (rawStudentId) {
      selectStudentById(rawStudentId);
    }

    const resolvedOrgId = Number(item.metadata?.org_id || user?.org_id || 0) || undefined;
    const mergedData = {
      ...(item.metadata || {}),
      org_id: resolvedOrgId,
      notification_type: item.notification_type || item.type || item.metadata?.notification_type,
      category: item.category || item.metadata?.category,
      reference_id: item.reference_id || item.metadata?.reference_id,
      screen: item.metadata?.screen || item.link,
      student_id: rawStudentId,
    };

    const resolved = notificationService.resolveNavigationTarget(mergedData, false);
    if (resolved?.screen) {
      navigation.navigate(resolved.screen, {
        ...resolved.params,
        ...(resolvedOrgId ? { org_id: resolvedOrgId } : {}),
        fromNotification: true,
      });
      return;
    }

    const targetScreen = mergedData.screen;
    if (targetScreen === 'ParentEvents' || (mergedData.notification_type || '').toUpperCase().includes('EVENT')) {
      navigation.navigate('ParentEvents', {
        ...(resolvedOrgId ? { org_id: resolvedOrgId } : {}),
        fromNotification: true,
      });
    }
  };

  const unreadCount = totalUnread !== null ? totalUnread : notifications.filter((n) => !n.read).length;

  const getIconForType = (type?: string, notifType?: string) => {
    const combined = `${type || ''} ${notifType || ''}`.toUpperCase();
    if (combined.includes('ABSENT') || combined.includes('ATTEND')) {
      return { name: 'calendar' as const, color: '#DC2626', bg: '#FEE2E2' };
    }
    if (combined.includes('REPORT_CARD')) {
      return { name: 'document-text' as const, color: '#7C3AED', bg: '#F5F3FF' };
    }
    if (combined.includes('MARK') || combined.includes('RESULT') || combined.includes('EXAM')) {
      return { name: 'trophy' as const, color: '#D97706', bg: '#FEF3C7' };
    }
    if (combined.includes('ASSIGN')) {
      return { name: 'book' as const, color: '#7C3AED', bg: '#F5F3FF' };
    }
    if (combined.includes('FEE')) {
      return { name: 'wallet' as const, color: '#059669', bg: '#ECFDF5' };
    }
    if (combined.includes('EVENT')) {
      return { name: 'megaphone' as const, color: colors.primary, bg: colors.primaryLighter };
    }
    return { name: 'notifications' as const, color: colors.primary, bg: colors.primaryLighter };
  };

  return (
    <View style={styles.container}>
      <OrganizationHeader
        title="Notifications"
        showBack
        onBack={goHome}
        onProfilePress={() => navigation.navigate('ParentProfile')}
      />

      {/* Top Action Bar */}
      <View style={styles.topBar}>
        <Text style={styles.topBarText}>
          Inbox ({unreadCount} unread)
        </Text>
        {unreadCount > 0 && (
          <TouchableOpacity onPress={handleMarkAllRead} style={styles.markAllBtn}>
            <Text style={styles.markAllText}>Mark all as read</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Notification List */}
      {isLoading ? (
        <View style={styles.loadingCenter}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Fetching notifications...</Text>
        </View>
      ) : notifications.length === 0 ? (
        <View style={styles.emptyCenter}>
          <Ionicons name="notifications-off-outline" size={44} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>No Notifications</Text>
          <Text style={styles.emptySubtitle}>You're all caught up!</Text>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={notifications}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          onScroll={(e) => {
            scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
            />
          }
          ListFooterComponent={
            hasMore ? (
              <TouchableOpacity
                style={[styles.showMoreBtn, isLoadingMore && styles.showMoreBtnDisabled]}
                onPress={handleLoadMore}
                disabled={isLoadingMore}
                activeOpacity={0.75}
              >
                {isLoadingMore ? (
                  <View style={styles.showMoreLoadingRow}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={styles.showMoreText}>Loading more...</Text>
                  </View>
                ) : (
                  <Text style={styles.showMoreText}>Show More</Text>
                )}
              </TouchableOpacity>
            ) : undefined
          }
          renderItem={({ item }) => {
            const iconConfig = getIconForType(item.type, item.notification_type);
            const isAttendance = (item.notification_type || item.type || '').toUpperCase().includes('ABSENT') ||
                                 (item.notification_type || item.type || '').toUpperCase().includes('ATTEND');

            return (
              <TouchableOpacity
                activeOpacity={0.7}
                style={[styles.notifCard, !item.read && styles.unreadCard]}
                onPress={() => handleNotificationPress(item)}
              >
                <View style={[styles.iconWrap, { backgroundColor: iconConfig.bg }]}>
                  <Ionicons name={iconConfig.name} size={22} color={iconConfig.color} />
                </View>

                <View style={styles.bodyWrap}>
                  <View style={styles.titleRow}>
                    <Text style={[styles.titleText, !item.read && styles.unreadTitle]}>
                      {item.title}
                    </Text>
                    {!item.read && <View style={styles.unreadDot} />}
                  </View>

                  <Text style={styles.msgText}>{item.message}</Text>

                  <View style={styles.footerRow}>
                    <Text style={styles.timeText}>
                      {item.date} {item.time ? `• ${item.time}` : ''}
                    </Text>
                    {isAttendance ? (
                      <View style={styles.deepLinkPill}>
                        <Text style={styles.deepLinkText}>View Attendance</Text>
                        <Ionicons name="chevron-forward" size={12} color={colors.primary} />
                      </View>
                    ) : (
                      <View style={styles.deepLinkPill}>
                        <Text style={styles.deepLinkText}>View Details</Text>
                        <Ionicons name="chevron-forward" size={12} color={colors.primary} />
                      </View>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  topBarText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0E1726',
  },
  markAllBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: colors.primaryLighter,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
  loadingCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    color: colors.textSecondary,
  },
  emptyCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0E1726',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 4,
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  notifCard: {
    flexDirection: 'row',
    padding: 14,
    marginVertical: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  unreadCard: {
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
    backgroundColor: '#FAFCFF',
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  bodyWrap: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0E1726',
    flex: 1,
  },
  unreadTitle: {
    fontWeight: '800',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginLeft: 6,
  },
  msgText: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
    marginTop: 4,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  timeText: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '500',
  },
  deepLinkPill: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deepLinkText: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: '700',
    marginRight: 2,
  },
  showMoreBtn: {
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  showMoreBtnDisabled: {
    opacity: 0.7,
  },
  showMoreLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  showMoreText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
});

export default ParentNotificationScreen;
