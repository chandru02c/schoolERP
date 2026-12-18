/**
 * File: src/navigation/RootNavigator.tsx
 * Application Root Navigator for School ERP.
 * 
 * Application Flow:
 * Splash Screen (2.4s) -> Login -> Teacher Dashboard / Parent Dashboard
 * If token already exists: Splash Screen -> Dashboard
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { useUser } from '../context/UserContext';
import { useNotifications } from '../context/NotificationContext';
import { notificationService } from '../services/notificationService';
import { USER_ROLES } from '../constants';
import { SplashScreen } from '../screens/SplashScreen';

import AuthNavigator from './AuthNavigator';
import TeacherNavigator from './TeacherNavigator';
import ParentNavigator from './ParentNavigator';

export const navigationRef = createNavigationContainerRef<any>();

const Stack = createNativeStackNavigator();

export const RootNavigator: React.FC = () => {
  const { isAuthenticated, role, isLoading } = useAuth();
  const { selectStudentById, childrenList } = useUser();
  const { fetchNotifications } = useNotifications();
  const [showSplash, setShowSplash] = useState(true);
  const [navReady, setNavReady] = useState(false);
  const pendingTapDataRef = useRef<Record<string, any> | null>(null);
  const checkedInitialNotifRef = useRef(false);

  const navigateFromNotification = useCallback(
    (data: Record<string, any>) => {
      if (!data) return;
      if (!isAuthenticated || showSplash || isLoading || !navReady || !navigationRef.isReady()) {
        pendingTapDataRef.current = data;
        return;
      }

      const isTeacher = role === USER_ROLES.TEACHER;
      if (!isTeacher && (data.student_id || data.studentId)) {
        selectStudentById(data.student_id || data.studentId);
      }

      const { screen, params } = notificationService.resolveNavigationTarget(data, isTeacher);
      if (screen) {
        const rootStack = isTeacher ? 'Teacher' : 'Parent';
        navigationRef.navigate(rootStack, { screen, params });
      }
      fetchNotifications().catch(() => {});
    },
    [isAuthenticated, showSplash, isLoading, navReady, role, selectStudentById, fetchNotifications]
  );

  // Wire push notification listeners with navigationRef
  useEffect(() => {
    const cleanup = notificationService.initNotificationListeners(navigationRef, {
      onReceive: () => {
        fetchNotifications().catch(() => {});
      },
      onTap: (data) => {
        navigateFromNotification(data);
      },
    });

    // Handle cold-start notification tap when app was terminated (check once)
    if (Platform.OS !== 'web' && !checkedInitialNotifRef.current) {
      checkedInitialNotifRef.current = true;
      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          const data = response?.notification?.request?.content?.data as Record<string, any> | undefined;
          if (data && Object.keys(data).length > 0) {
            navigateFromNotification(data);
          }
        })
        .catch(() => {});
    }

    return cleanup;
  }, [navigateFromNotification, fetchNotifications]);

  // Drain any pending cold-start notification once auth, children, and navigation are ready
  useEffect(() => {
    if (
      pendingTapDataRef.current &&
      isAuthenticated &&
      !showSplash &&
      !isLoading &&
      navReady &&
      navigationRef.isReady() &&
      (role !== USER_ROLES.PARENT || childrenList.length > 0)
    ) {
      const pending = pendingTapDataRef.current;
      pendingTapDataRef.current = null;
      navigateFromNotification(pending);
    }
  }, [isAuthenticated, showSplash, isLoading, navReady, role, childrenList.length, navigateFromNotification]);

  if (showSplash || isLoading) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  return (
    <NavigationContainer ref={navigationRef} onReady={() => setNavReady(true)}>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
        {!isAuthenticated ? (
          <Stack.Screen name="Auth" component={AuthNavigator} />
        ) : role === USER_ROLES.PARENT ? (
          <Stack.Screen name="Parent" component={ParentNavigator} />
        ) : (
          <Stack.Screen name="Teacher" component={TeacherNavigator} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default RootNavigator;
