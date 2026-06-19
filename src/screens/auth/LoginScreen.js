import React, { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, Text, TextInput } from 'react-native-paper';

import { ScreenScaffold } from '../../components/ScreenScaffold';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { signIn } from '../../store/slices/authSlice';
import { Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function LoginScreen() {
  const dispatch = useAppDispatch();
  const authStatus = useAppSelector(state => state.auth.status);
  const authError = useAppSelector(state => state.auth.error);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = async () => {
    try {
      await dispatch(signIn({ username, password })).unwrap();
    } catch (error) {
      Alert.alert('Login failed', error instanceof Error ? error.message : 'Unable to sign in.');
    }
  };

  return (
 <SafeAreaView  flex={1} style={{padding:16,gap:16, marginTop:50}}>
  <>
 
  <View style={styles.logoWrapper}>
    <Image
      source={require('../../assessts/images/satisactual-logo.png')}
      style={styles.heroImage}
      resizeMode="contain"
    />
  </View>

  <View style={styles.heroCard}>
    <View style={styles.heroContent}>
      <Text style={styles.heroKicker}>Modern Field App</Text>

      <Text style={styles.heroTitle}>
        Live surveys, cleaner fieldwork, faster sync
      </Text>

      <Text style={styles.heroCopy}>
        Access campaigns, capture responses with media and GPS evidence, and keep supervisors aligned.
      </Text>
    </View>
  </View>
</>
  
 

      <View style={styles.formCard}>
        <View style={styles.formContent}>
          <Text variant="titleMedium" style={styles.formTitle}>
            Sign in with your live login ID
          </Text>

          <TextInput
            label="Login ID"
            mode="outlined"
            autoCapitalize="none"
            value={username}
            onChangeText={setUsername}
          />
          <TextInput
            label="Password"
            mode="outlined"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          {authError ? (
            <Text variant="bodySmall" style={styles.error}>
              {authError}
            </Text>
          ) : null}
          <Button
            mode="contained"
            icon="login"
            onPress={handleLogin}
            loading={authStatus === 'loading'}
            disabled={authStatus === 'loading'}
          >
            Sign In
          </Button>
        </View>
      </View>
   </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderWidth: 1,
    borderColor: '#d9c8ab',
    borderRadius: 12,
    backgroundColor: '#f7edda',
    shadowColor: '#3b2b16',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    marginTop:16,
    shadowOffset: {
      width: 0,
      height: 6
    },
    elevation: 3
  },

  heroKicker: {
    color: '#1d3557',
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1
  },
  heroTitle: {
    color: '#2a2218',
    fontWeight: '900'
  },
  heroCopy: {
    color: '#6f604d',
    lineHeight: 20
  },
  formCard: {
    borderWidth: 1,
    borderColor: '#d9c8ab',
    borderRadius: 12,
    backgroundColor: '#fffaf0',
    shadowColor: '#3b2b16',
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: {
      width: 0,
      height: 6
    },
    elevation: 3
  },
  formContent: {
    padding: 16,
    gap: 12
  },
  formTitle: {
    color: '#2a2218',
    fontWeight: '800'
  },
  error: {
    color: '#b64932'
  },
  heroContent: {
  padding: 12,
  alignItems: 'center',
  justifyContent: 'center',
  
},

heroImage: {
  width: '100%',
  height: 120
}
});
