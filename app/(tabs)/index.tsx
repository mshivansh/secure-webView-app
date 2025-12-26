import { Image } from 'expo-image';
import { Pressable, StyleSheet } from 'react-native';

import { HelloWave } from '@/components/hello-wave';
import ParallaxScrollView from '@/components/parallax-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useRouter } from 'expo-router';

export default function HomeScreen() {
  const router = useRouter();

  return (
    <ParallaxScrollView
      headerBackgroundColor={{ light: '#667eea', dark: '#1D3D47' }}
      headerImage={
        <Image
          source={require('@/assets/images/partial-react-logo.png')}
          style={styles.reactLogo}
        />
      }>
      <ThemedView style={styles.titleContainer}>
        <ThemedText type="title">Secure WebView</ThemedText>
        <HelloWave />
      </ThemedView>

      <ThemedView style={styles.stepContainer}>
        <ThemedText type="subtitle">What this demo does:</ThemedText>
        <ThemedText>1. Logs in to DummyJSON API</ThemedText>
        <ThemedText>2. Stores tokens securely</ThemedText>
        <ThemedText>3. Loads a WebView with mock web app</ThemedText>
        <ThemedText>4. Handles Web-to-Native messages</ThemedText>
        <ThemedText>5. Refreshes tokens without reload</ThemedText>
      </ThemedView>

      <Pressable
        style={styles.openButton}
        onPress={() => router.push('/modal')}
      >
        <ThemedText style={styles.openButtonText}>
          Open Secure WebView
        </ThemedText>
      </Pressable>

      <ThemedView style={styles.stepContainer}>
        <ThemedText type="subtitle">Features to test:</ThemedText>
        <ThemedText>- Token Expiry button (refreshes token)</ThemedText>
        <ThemedText>- Open Settings button (opens device settings)</ThemedText>
        <ThemedText>- Track Event button (logs to console)</ThemedText>
        <ThemedText>- Pull down to refresh</ThemedText>
        <ThemedText>- Android back button (navigates WebView history)</ThemedText>
      </ThemedView>
    </ParallaxScrollView>
  );
}

const styles = StyleSheet.create({
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepContainer: {
    gap: 8,
    marginBottom: 16,
  },
  reactLogo: {
    height: 178,
    width: 290,
    bottom: 0,
    left: 0,
    position: 'absolute',
  },
  openButton: {
    backgroundColor: '#667eea',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    alignItems: 'center',
    marginVertical: 16,
  },
  openButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '600',
  },
});
