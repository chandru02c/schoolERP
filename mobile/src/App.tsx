import React, { useEffect } from 'react';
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

export default function App() {
  useEffect(() => {
    // Initialize push notification channel & permissions on launch;
    // tap listeners with navigationRef are wired inside RootNavigator.
    notificationService.registerForPushNotifications();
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
