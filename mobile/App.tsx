import React, { useEffect } from 'react';
import { Platform } from 'react-native';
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

// Show foreground notification banners, alerts, list entries, and sound while the app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export default function App() {
  useEffect(() => {
    const initNotifications = async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('default', {
            name: 'default',
            importance: Notifications.AndroidImportance.MAX,
            sound: 'default',
            vibrationPattern: [0, 250, 250, 250],
            enableVibrate: true,
            lightColor: '#163B88',
            showBadge: true,
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
          });
        }

        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        if (existingStatus !== 'granted') {
          await Notifications.requestPermissionsAsync();
        }
      } catch (err) {
        console.warn('[App] Notification initialization warning:', err);
      }
    };

    initNotifications();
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
