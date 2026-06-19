import React, { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native-paper';

import { AppIcon } from '../components/AppIcon';
import { LoadingState } from '../components/LoadingState';
import { appTheme } from '../utils/theme';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { bootstrapAuth } from '../store/slices/authSlice';
import { loadCampaigns } from '../store/slices/campaignSlice';
import {
  hydrateNotifications,
  syncCampaignNotifications,
  syncResponseNotifications
} from '../store/slices/notificationsSlice';
import {View} from 'react-native';
import { refreshPendingSyncCount } from '../store/slices/surveySlice';
import { offlineQueueService } from '../services/offlineQueue';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { ManagerDashboardScreen } from '../screens/manager/ManagerDashboardScreen';
import { CampaignListScreen } from '../screens/manager/CampaignListScreen';
import { CampaignDetailsScreen } from '../screens/manager/CampaignDetailsScreen';
import { ReportsScreen } from '../screens/manager/ReportsScreen';
import { LogsScreen } from '../screens/manager/LogsScreen';
import { EnumeratorDashboardScreen } from '../screens/enumerator/EnumeratorDashboardScreen';
import { SyncCenterScreen } from '../screens/enumerator/SyncCenterScreen';
import { SurveyScreen } from '../screens/enumerator/SurveyScreen';
import { SurveyCompleteScreen } from '../screens/enumerator/SurveyCompleteScreen';
import { SupervisorDashboardScreen } from '../screens/supervisor/SupervisorDashboardScreen';
import { ReviewResponsesScreen } from '../screens/supervisor/ReviewResponsesScreen';
import { NotificationCenterScreen } from '../screens/shared/NotificationCenterScreen';
import { ProfileScreen } from '../screens/shared/ProfileScreen';
import {CampaignDetailsScreens} from '../screens/enumerator/CampaignDetailsScreens';
import { ContactListScreen } from '../screens/enumerator/ContactListScreen';
import { SurveyFormScreen } from '../screens/enumerator/SurveyFormScreen';

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: appTheme.colors.background,
    card: appTheme.colors.surface,
    primary: appTheme.colors.primary,
    text: appTheme.colors.onSurface,
    border: appTheme.colors.outlineVariant
  }
};

const AuthStack = createNativeStackNavigator();
const ManagerStack = createNativeStackNavigator();
const ManagerTabs = createBottomTabNavigator();
const EnumeratorStack = createNativeStackNavigator();
const EnumeratorTabs = createBottomTabNavigator();
const SupervisorStack = createNativeStackNavigator();
const SupervisorTabs = createBottomTabNavigator();
const REPORTING_ROLES = new Set(['MANAGER', 'SUPERVISOR', 'ADMIN', 'SUPERADMIN']);
const MANAGER_LIKE_ROLES = new Set(['MANAGER', 'ADMIN', 'SUPERADMIN']);

function tabLabel(title, focused) {
  return (
    <Text
      variant="labelMedium"
      style={{
       
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 0.35,
        bouderradius: 23,
      }}
    >
      {title}
    </Text>
  );
}

function tabIcon(name, color, focused) {
  return (
    <View
      style={{
        width: 46,
        height: 46,
        borderRadius: 23,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: focused ? '#efe2c8' : 'transparent'
      }}
    >
      <AppIcon name={name} size={focused ? 22 : 20} color={color} />
    </View>
  );
}

function buildFooterScreenOptions() {
  return {
    headerShown: false,
    tabBarShowIcon: true,
    tabBarActiveTintColor: '#1d3557',
    tabBarInactiveTintColor: '#8b7861',
    tabBarShowLabel: true,
    tabBarStyle: {
      backgroundColor: '#fffaf0',
      borderWidth: 1,
      borderColor: '#d7c6a8',
      borderTopWidth: 0,
      height: 68,
      paddingTop: 8,
      paddingBottom: 8,
      marginHorizontal: 12,
      marginBottom: 10,
      borderRadius: 100,
      shadowColor: '#dbd1c4',
      shadowOpacity: 0.08,
      shadowRadius: 10,
      shadowOffset: {
        width: 0,
        height: 6
      },
      elevation: 6,
      position: 'absolute'
    },
    tabBarItemStyle: {
      marginHorizontal: 2,
      marginVertical: 2,
      borderRadius:50,

      paddingVertical: 2,
      justifyContent: 'center',
      alignItems: 'center'
    },
    tabBarLabelStyle: {
      marginTop: -1,
      bouderradius: 50,
      paddingHorizontal: 6,
      paddingVertical: 2
    },
    tabBarIconStyle: {
      marginTop: 1,
       borderRadius: 23
    },
    sceneStyle: {
      backgroundColor: '#be8b24'
    }
  };
}

function ManagerTabNavigator() {
  return (
    <ManagerTabs.Navigator screenOptions={buildFooterScreenOptions()}>
      <ManagerTabs.Screen
        name="ManagerDashboard"
        component={ManagerDashboardScreen}
        options={{
          title: 'Dashboard',
          tabBarLabel: ({ focused }) => tabLabel('Dashboard', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('view-grid-outline', color, focused)
        }}
      />
      <ManagerTabs.Screen
        name="CampaignList"
        component={CampaignListScreen}
        options={{
          title: 'Campaigns',
          tabBarLabel: ({ focused }) => tabLabel('Campaigns', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('bullhorn-outline', color, focused)
        }}
      />
      <ManagerTabs.Screen
        name="Reports"
        component={ReportsScreen}
        options={{
          title: 'Reports',
          tabBarLabel: ({ focused }) => tabLabel('Reports', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('chart-box-outline', color, focused)
        }}
      />
      <ManagerTabs.Screen
        name="Logs"
        component={LogsScreen}
        options={{
          title: 'Logs',
          tabBarLabel: ({ focused }) => tabLabel('Logs', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('clipboard-text-clock-outline', color, focused)
        }}
      />
      <ManagerTabs.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Profile',
          tabBarLabel: ({ focused }) => tabLabel('Profile', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('account-circle-outline', color, focused)
        }}
      />
    </ManagerTabs.Navigator>
  );
}

function ManagerNavigator() {
  return (
    <ManagerStack.Navigator screenOptions={{ headerShown: false }}>
      <ManagerStack.Screen name="ManagerTabs" component={ManagerTabNavigator} />
      <ManagerStack.Screen name="CampaignDetails" component={CampaignDetailsScreen} />
      <ManagerStack.Screen name="NotificationCenter" component={NotificationCenterScreen} />
    </ManagerStack.Navigator>
  );
}

function EnumeratorTabNavigator() {
  return (
    <EnumeratorTabs.Navigator screenOptions={buildFooterScreenOptions()}>
      <EnumeratorTabs.Screen
        name="EnumeratorDashboard"
        component={EnumeratorDashboardScreen}
        options={{
          title: 'Home',
          tabBarLabel: ({ focused }) => tabLabel('Home', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('home-outline', color, focused)
        }}
      />
      <EnumeratorTabs.Screen
        name="SyncCenter"
        component={SyncCenterScreen}
        options={{
          title: 'Sync',
          tabBarLabel: ({ focused }) => tabLabel('Sync', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('sync', color, focused)
        }}
      />
      <EnumeratorTabs.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Profile',
          tabBarLabel: ({ focused }) => tabLabel('Profile', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('account-circle-outline', color, focused)
        }}
      />
    </EnumeratorTabs.Navigator>
  );
}

function EnumeratorNavigator() {
  return (
    <EnumeratorStack.Navigator screenOptions={{ headerShown: false }}>
      <EnumeratorStack.Screen name="EnumeratorTabs" component={EnumeratorTabNavigator} />
      <EnumeratorStack.Screen name="Survey" component={SurveyScreen} />
      <EnumeratorStack.Screen name="SurveyForm" component={SurveyFormScreen} />
      <EnumeratorStack.Screen name="SurveyComplete" component={SurveyCompleteScreen} />
      <EnumeratorStack.Screen name="NotificationCenter" component={NotificationCenterScreen} />
      <EnumeratorStack.Screen name="CampaignDetailsScreens" component={CampaignDetailsScreens} />
      <EnumeratorStack.Screen name="ContactList" component={ContactListScreen} />
    </EnumeratorStack.Navigator>
  );
}

function SupervisorTabNavigator() {
  return (
    <SupervisorTabs.Navigator screenOptions={buildFooterScreenOptions()}>
      <SupervisorTabs.Screen
        name="SupervisorDashboard"
        component={SupervisorDashboardScreen}
        options={{
          title: 'Dashboard',
          tabBarLabel: ({ focused }) => tabLabel('Dashboard', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('shield-account-outline', color, focused)
        }}
      />
      <SupervisorTabs.Screen
        name="ReviewResponses"
        component={ReviewResponsesScreen}
        options={{
          title: 'Responses',
          tabBarLabel: ({ focused }) => tabLabel('Responses', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('clipboard-check-outline', color, focused)
        }}
      />
      <SupervisorTabs.Screen
        name="Reports"
        component={ReportsScreen}
        options={{
          title: 'Reports',
          tabBarLabel: ({ focused }) => tabLabel('Reports', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('chart-box-outline', color, focused)
        }}
      />
      <SupervisorTabs.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Profile',
          tabBarLabel: ({ focused }) => tabLabel('Profile', focused),
          tabBarIcon: ({ color, focused }) => tabIcon('account-circle-outline', color, focused)
        }}
      />
    </SupervisorTabs.Navigator>
  );
}

function SupervisorNavigator() {
  return (
    <SupervisorStack.Navigator screenOptions={{ headerShown: false }}>
      <SupervisorStack.Screen name="SupervisorTabs" component={SupervisorTabNavigator} />
      <SupervisorStack.Screen name="NotificationCenter" component={NotificationCenterScreen} />
    </SupervisorStack.Navigator>
  );
}

export function AppNavigator() {
  const dispatch = useAppDispatch();
  const session = useAppSelector(state => state.auth.session);
  const authStatus = useAppSelector(state => state.auth.status);

  useEffect(() => {
    dispatch(bootstrapAuth());
    dispatch(hydrateNotifications());
  }, [dispatch]);

  const refreshSessionData = useCallback(async () => {
    if (!session?.user) {
      return;
    }

    try {
      const campaigns = await dispatch(loadCampaigns()).unwrap();
      dispatch(syncCampaignNotifications(campaigns));
    } catch {
      // Dashboard screens already surface campaign load failures where relevant.
    }

    dispatch(refreshPendingSyncCount());

    if (REPORTING_ROLES.has(session.user.role)) {
      dispatch(syncResponseNotifications());
    }
  }, [dispatch, session?.user]);

  useEffect(() => {
    if (!session?.user) {
      return;
    }

    void refreshSessionData();

    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        void refreshSessionData();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [refreshSessionData, session?.user]);

  // Wire up the offline-queue connectivity watcher whenever a user is logged in.
  // It will dispatch a push notification when the device goes online and there
  // are queued offline responses waiting to be uploaded.
  useEffect(() => {
    if (!session?.user) {
      offlineQueueService.stopConnectivityWatch();
      return;
    }

    offlineQueueService.setDispatch(dispatch);
    offlineQueueService.startConnectivityWatch();

    return () => {
      offlineQueueService.stopConnectivityWatch();
    };
  }, [dispatch, session?.user]);


  if (authStatus === 'idle' || authStatus === 'loading') {
    return (
      <LoadingState
        label="Preparing your survey workspace..."
        subtitle="Restoring your session, tabs, and notification snapshot."
      />
    );
  }

  return (
    <NavigationContainer theme={navigationTheme}>
      {!session ? (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
          <AuthStack.Screen name="Login" component={LoginScreen} />
        </AuthStack.Navigator>
      ) : MANAGER_LIKE_ROLES.has(session.user.role) ? (
        <ManagerNavigator />
      ) : session.user.role === 'SUPERVISOR' ? (
        <SupervisorNavigator />
      ) : (
        <EnumeratorNavigator />
      )}
    </NavigationContainer>
  );
}
