import React, { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { store } from './store';
import { AuthProvider } from './context/AuthContext';
import { AcademicProvider } from './context/AcademicContext';
import { NotificationProvider } from './context/NotificationContext';
import { UserProvider } from './context/UserContext';
import { AttendanceProvider } from './context/AttendanceContext';
import { RootNavigator } from './navigation/RootNavigator';
import { notificationService } from './services/notificationService';

// Show foreground notification banners, list entries, and sound while the app is open
Notifications.setNotificationHandler({
  handleNotification: async () =>
    ({
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    } as any),
});

export default function App() {
  useEffect(() => {
    // Only prepare the Android notification channel on launch.
    // Notification permission popup and token registration run immediately after login
    // (AuthContext.login / restoreSession) so the prompt never fires over the SplashScreen.
    notificationService.setupNotificationChannel().catch(() => {});
  }, []);

  return (
    <Provider store={store}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <AuthProvider>
          <AcademicProvider>
            <NotificationProvider>
              <UserProvider>
                <AttendanceProvider>
                  <RootNavigator />
                </AttendanceProvider>
              </UserProvider>
            </NotificationProvider>
          </AcademicProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </Provider>
  );
}
