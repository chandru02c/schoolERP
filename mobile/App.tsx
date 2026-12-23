import React, { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { store } from './src/store';
import { AuthProvider } from './src/context/AuthContext';
import { AcademicProvider } from './src/context/AcademicContext';
import { NotificationProvider } from './src/context/NotificationContext';
import { UserProvider } from './src/context/UserContext';
import { AttendanceProvider } from './src/context/AttendanceContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { notificationService } from './src/services/notificationService';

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
