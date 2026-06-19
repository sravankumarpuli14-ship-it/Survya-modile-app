import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import React, { useContext, useMemo } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from 'react-native-paper';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from './AppIcon';
import { useAppSelector } from '../store/hooks';
import { Image } from 'react-native'; 

function getInitials(name) {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!parts.length) {
    return 'SU';
  }

  return parts
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('');
}

function formatRole(role) {
  return String(role ?? '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, character => character.toUpperCase());
}

function capitalize(name) {
  return String(name ?? '')
    .trim()
    .replace(/\b\w/g, character => character.toUpperCase());
}

function getHomeNavigatorName(role) {
  switch (role) {
    case 'MANAGER':
      return 'ManagerTabs';
    case 'SUPERVISOR':
      return 'SupervisorTabs';
    default:
      return 'EnumeratorTabs';
  }
}

function navigateWithinHierarchy(navigation, targetRoute, nestedRoot = null, params = undefined) {
  let current = navigation;

  while (current) {
    const routeNames = current.getState?.()?.routeNames ?? [];

    if (routeNames.includes(targetRoute)) {
      current.navigate(targetRoute, params);
      return true;
    }

    if (nestedRoot && routeNames.includes(nestedRoot)) {
      current.navigate(nestedRoot, {
        screen: targetRoute,
        params
      });
      return true;
    }

    current = current.getParent?.();
  }

  return false;
}

export function ScreenScaffold({
  title,
  subtitle,
  action,
  backAction,          // ← NEW: renders a back button to the left of the logo
  children,
  scrollable = true,
  bottomInsetMode = 'auto',
  contentContainerStyle,
  refreshControl,
}) {
  const user = useAppSelector(state => state.auth.session?.user);
  const unreadCount = useAppSelector(state => state.notifications.unreadCount);
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useContext(BottomTabBarHeightContext);
  const initials = useMemo(() => getInitials(user?.name), [user?.name]);
  const roleLabel = useMemo(() => formatRole(user?.role), [user?.role]);
  const homeNavigatorName = getHomeNavigatorName(user?.role);
  const resolvedBottomPadding =
    bottomInsetMode === 'screen'
      ? insets.bottom + 14
      : bottomInsetMode === 'tabbed'
        ? (tabBarHeight || 64) + 12
        : tabBarHeight
          ? tabBarHeight + 12
          : insets.bottom + 14;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.headerShell}>
        <View style={styles.headerFrame}>
          <View style={styles.headerAccent} />
          <View style={styles.headerTopRow}>

            {/* ── Back button (left of logo) ── */}
            {backAction && (
              <View style={styles.backSlot}>
                {backAction}
              </View>
            )}

            {/* ── Logo ── */}
            <View style={styles.brandWrap}>
              <Image
                source={require('../assessts/images/satisactual-logo.png')}
                style={styles.logoImage}
                resizeMode="contain"
              />
            </View>

            {/* ── Right-side actions: custom action + bell + profile ── */}
            <View style={styles.headerActions}>
              {user ? (
                <>
                  {action && (
                    <View style={styles.actionSlot}>
                      {action}
                    </View>
                  )}
                  <TouchableOpacity
                    activeOpacity={0.88}
                    onPress={() => navigateWithinHierarchy(navigation, 'NotificationCenter')}
                    style={styles.iconButton}
                  >
                    <AppIcon name="bell-outline" size={20} color="#163c74" />
                    {unreadCount ? (
                      <View style={styles.badge}>
                        <Text variant="labelSmall" style={styles.badgeText}>
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.88}
                    onPress={() => navigateWithinHierarchy(navigation, 'Profile', homeNavigatorName)}
                    style={styles.profileButton}
                  >
                    <View style={styles.avatarBox}>
                      <Text variant="labelLarge" style={styles.avatarText}>
                        {initials}
                      </Text>
                    </View>
                    <View style={styles.profileCopy}>
                      <Text numberOfLines={1} variant="labelMedium" style={styles.profileName}>
                        {capitalize(user.name)}
                      </Text>
                      <Text numberOfLines={1} variant="bodySmall" style={styles.profileRole}>
                        {roleLabel}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </>
              ) : null}
            </View>

          </View>
          <View style={styles.appbarCopy}>
            <Text variant="headlineSmall" style={styles.title}>
              {title}
            </Text>
            {subtitle ? (
              <Text variant="bodyMedium" style={styles.subtitle}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          <View style={styles.footerRule} />
        </View>
      </View>
      {scrollable ? (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: resolvedBottomPadding }, contentContainerStyle]}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View
          style={[
            styles.content,
            styles.staticContent,
            { paddingBottom: resolvedBottomPadding },
            contentContainerStyle
          ]}
        >
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f5efe3'
  },
  headerShell: {
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  headerFrame: {
    borderWidth: 1,
    borderColor: '#d8c6a8',
    borderRadius: 12,
    backgroundColor: '#fffaf0',
    paddingHorizontal: 20,
    paddingVertical: 2,
    gap: 10,
    shadowColor: '#3b2b16',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    overflow: 'hidden',
    shadowOffset: {
      width: 0,
      height: 7
    },
    elevation: 4
  },
  headerAccent: {
    width: 70,
    height: 5,
    borderRadius: 2,
    backgroundColor: '#2596be',
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  // ← NEW: slot for the back arrow, left of the logo
  backSlot: {
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 2,
  },
  brandWrap: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    backgroundColor: 'transparent',
    borderWidth: 0,
  },
  kicker: {
    color: '#fffaf1',
    letterSpacing: 1.1,
    fontWeight: '800'
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
    paddingRight: 0,
    flexShrink: 1,
    marginLeft: 'auto',
  },
  actionSlot: {
    minHeight: 28
  },
  iconButton: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderColor: '#dac8aa',
    borderRadius: 10,
    backgroundColor: '#fff6e9',
    alignItems: 'center',
    justifyContent: 'center'
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: '#b6782e',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fffaf0'
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '900'
  },
  profileButton: {
    minWidth: 0,
    maxWidth: 160,
    borderWidth: 1,
    borderColor: '#d9c7aa',
    borderRadius: 10,
    backgroundColor: '#f9f1e4',
    paddingHorizontal: 8,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  avatarBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1d3557'
  },
  avatarText: {
    color: '#f7fbff',
    fontWeight: '900'
  },
  profileCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0
  },
  profileName: {
    color: '#2a2218',
    fontWeight: '800',
    fontSize: 12,
    flexShrink: 1,
  },
  profileRole: {
    color: '#766755',
    fontSize: 11
  },
  appbarCopy: {
    flex: 1,
    gap: 4
  },
  title: {
    color: '#2a2218',
    fontWeight: '900',
    letterSpacing: 0.15
  },
  subtitle: {
    color: '#6f604d',
    lineHeight: 19
  },
  footerRule: {
    height: 1,
    backgroundColor: '#eadfce'
  },
  content: {
    paddingHorizontal: 14,
    paddingTop: 14,
    gap: 12
  },
  staticContent: {
    flex: 1,
    minHeight: 0
  },
  logoImage: {
    width: 120,
    height: 30
  }
});