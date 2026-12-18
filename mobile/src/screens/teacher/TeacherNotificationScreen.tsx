/**
 * File: src/screens/teacher/TeacherNotificationScreen.tsx
 * Notifications Module for Faculty.
 * 
 * Features:
 * - Notification List
 * - Pull to Refresh
 * - Read / Unread status
 * - Notification Count
 * - Deep Link Navigation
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
import { useAuth } from '../../context/AuthContext';

const PAGE_SIZE = 20;

export const TeacherNotificationScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const goHome = useBackToHome(navigation, 'Teacher');
  const { syncUnreadCount, markAsRead: markGlobalRead, markAllAsRead: markGlobalAllRead } =
    useNotifications();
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
      console.warn('[TeacherNotificationScreen] Load error:', err);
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
      console.warn('[TeacherNotificationScreen] Load more error:', err);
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

  const resolveTeacherTarget = (item: NotificationItem) => {
    const resolvedOrgId = Number(item.metadata?.org_id || user?.org_id || 0) || undefined;
    const mergedData = {
      ...(item.metadata || {}),
      org_id: resolvedOrgId,
      notification_type: item.notification_type || item.type || item.metadata?.notification_type,
      category: item.category || item.metadata?.category,
      reference_id: item.reference_id || item.metadata?.reference_id,
      screen: item.metadata?.screen || item.link,
    };
    return {
      resolvedOrgId,
      resolved: notificationService.resolveNavigationTarget(mergedData, true),
    };
  };

  const handleNotificationPress = async (item: NotificationItem) => {
    await handleMarkAsRead(item.id);
    const { resolvedOrgId, resolved } = resolveTeacherTarget(item);
    if (resolved?.screen) {
      navigation.navigate(resolved.screen, {
        ...resolved.params,
        ...(resolvedOrgId ? { org_id: resolvedOrgId } : {}),
        fromNotification: true,
      });
    }
  };

  const unreadCount = totalUnread !== null ? totalUnread : notifications.filter((n) => !n.read).length;

  const getIconForType = (type?: string, notifType?: string) => {
    const combined = `${type || ''} ${notifType || ''}`.toUpperCase();
    if (combined.includes('LEAVE')) {
      return { name: 'document-text' as const, color: '#0284C7', bg: '#E0F2FE' };
    }
    if (combined.includes('FEE')) {
      return { name: 'wallet' as const, color: '#059669', bg: '#ECFDF5' };
    }
    if (combined.includes('ATTEND') || combined.includes('ABSENT')) {
      return { name: 'checkbox' as const, color: colors.success, bg: colors.successLight };
    }
    if (combined.includes('ASSIGN')) {
      return { name: 'book' as const, color: '#7C3AED', bg: '#F5F3FF' };
    }
    if (combined.includes('MARK') || combined.includes('RESULT') || combined.includes('EXAM')) {
      return { name: 'trophy' as const, color: colors.warning, bg: colors.warningLight };
    }
    if (combined.includes('EVENT') || combined.includes('CALENDAR')) {
      return { name: 'calendar' as const, color: colors.primary, bg: colors.primaryLighter };
    }
    return { name: 'notifications' as const, color: colors.primary, bg: colors.primaryLighter };
  };

  return (
    <View style={styles.container}>
      <OrganizationHeader
        title="Notifications"
        showBack
        onBack={goHome}
        onProfilePress={() => navigation.navigate('TeacherProfile')}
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
          showsVerticalScrollIndicator={false}
          onScroll={(e) => {
            scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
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
            const { resolved } = resolveTeacherTarget(item);
            return (
              <TouchableOpacity
                style={[styles.notifCard, !item.read && styles.notifCardUnread]}
                onPress={() => handleNotificationPress(item)}
                activeOpacity={0.8}
              >
                <View style={[styles.iconWrap, { backgroundColor: iconConfig.bg }]}>
                  <Ionicons name={iconConfig.name} size={22} color={iconConfig.color} />
                </View>

                <View style={styles.contentWrap}>
                  <View style={styles.titleRow}>
                    <Text style={[styles.notifTitle, !item.read && styles.unreadTitle]}>
                      {item.title}
                    </Text>
                    {!item.read && <View style={styles.unreadDot} />}
                  </View>

                  <Text style={styles.notifMessage}>{item.message}</Text>

                  <View style={styles.footerRow}>
                    <Text style={styles.timeText}>{item.date} {item.time ? `• ${item.time}` : ''}</Text>
                    {resolved?.screen ? (
                      <View style={styles.deepLinkPill}>
                        <Text style={styles.deepLinkText}>View Details</Text>
                        <Ionicons name="chevron-forward" size={12} color={colors.primary} />
                      </View>
                    ) : null}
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
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  topBarText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.dark,
  },
  markAllBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
  listContent: {
    padding: 16,
    paddingBottom: 40,
  },
  notifCard: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    elevation: 1,
    shadowColor: '#163B88',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  notifCardUnread: {
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  contentWrap: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.dark,
    flex: 1,
  },
  unreadTitle: {
    fontWeight: '700',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginLeft: 6,
  },
  notifMessage: {
    fontSize: 13,
    color: colors.text,
    lineHeight: 18,
    marginBottom: 6,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeText: {
    fontSize: 11,
    color: colors.textSecondary,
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
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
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
  loadingCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 8,
  },
  emptyCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.dark,
    marginTop: 10,
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 4,
  },
});

export default TeacherNotificationScreen;
