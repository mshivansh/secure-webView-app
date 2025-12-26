/**
 * Secure WebView Modal
 *
 * This screen:
 * 1. Logs in automatically and gets tokens
 * 2. Loads a web app in a WebView
 * 3. Handles messages from the web (TOKEN_EXPIRED, TRACK_EVENT, etc.)
 * 4. Refreshes tokens without reloading the whole page
 * 5. Only allows navigation to approved URLs
 */

import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    BackHandler,
    Linking,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";
import type { WebViewMessageEvent } from "react-native-webview";
import { WebView, WebViewNavigation } from "react-native-webview";

import { getAccessToken, hasTokens, login, refreshAccessToken } from "@/services/auth";
import type { WebViewMessage } from "@/types/auth";

// URLs that the WebView is allowed to navigate to
const ALLOWED_DOMAINS = ["web.example.local", "dummyjson.com", "localhost"];

// The mock web page with full visual feedback
const MOCK_WEB_PAGE = `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 16px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      margin: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      color: white;
    }
    h2 { margin: 16px 0 4px 0; font-size: 22px; }
    .subtitle { opacity: 0.8; margin: 0 0 16px 0; font-size: 14px; }

    .card {
      background: white;
      border-radius: 16px;
      padding: 20px;
      margin: 8px 0;
      box-shadow: 0 10px 40px rgba(0,0,0,0.2);
      width: 100%;
      max-width: 340px;
    }
    .card h3 { color: #333; margin: 0 0 12px 0; font-size: 16px; }

    button {
      width: 100%;
      padding: 14px 16px;
      margin: 6px 0;
      border: none;
      border-radius: 10px;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }
    button:active { opacity: 0.8; transform: scale(0.98); }
    .btn-expire { background: #ff6b6b; color: white; }
    .btn-settings { background: #4ecdc4; color: white; }
    .btn-track { background: #45b7d1; color: white; }
    .btn-link { background: #9b59b6; color: white; }

    .token-box {
      background: #f8f9fa;
      border-radius: 8px;
      padding: 12px;
      margin-top: 12px;
      font-size: 11px;
      font-family: monospace;
      word-break: break-all;
      color: #333;
    }
    .token-label {
      font-weight: bold;
      color: #667eea;
      margin-bottom: 4px;
      font-family: -apple-system, sans-serif;
      font-size: 12px;
    }
    .token-value {
      color: #666;
      max-height: 60px;
      overflow: hidden;
    }

    .log-box {
      background: #1a1a2e;
      border-radius: 8px;
      padding: 12px;
      margin-top: 12px;
      font-size: 11px;
      font-family: monospace;
      color: #0f0;
      max-height: 120px;
      overflow-y: auto;
    }
    .log-entry { margin: 4px 0; }
    .log-time { color: #888; }
    .log-success { color: #4ecdc4; }
    .log-info { color: #45b7d1; }
    .log-warn { color: #ffd93d; }

    .refresh-count {
      background: #667eea;
      color: white;
      padding: 8px 16px;
      border-radius: 20px;
      font-size: 13px;
      font-weight: 600;
      margin-top: 8px;
      display: inline-block;
    }
  </style>
</head>
<body>
  <h2>Mock Web App</h2>
  <p class="subtitle">Testing Native - Web Communication</p>

  <div class="card">
    <h3>Test Actions</h3>

    <button class="btn-expire" onclick="simulateExpire()">
      Simulate Token Expiry
    </button>

    <button class="btn-settings" onclick="openSettings()">
      Open Native Settings
    </button>

    <button class="btn-track" onclick="trackEvent()">
      Track Custom Event
    </button>

    <button class="btn-link" onclick="testExternalLink()">
      Test External Link (Google)
    </button>

    <div class="token-box">
      <div class="token-label">Current Access Token:</div>
      <div class="token-value" id="tokenDisplay">Waiting for token...</div>
    </div>
  </div>

  <div class="card">
    <h3>Activity Log</h3>
    <div class="log-box" id="logBox">
      <div class="log-entry"><span class="log-time">[--:--:--]</span> Initializing...</div>
    </div>
    <div style="text-align: center;">
      <span class="refresh-count">Token Refreshes: <span id="refreshCount">0</span></span>
    </div>
  </div>

  <script>
    // State
    let refreshCount = 0;
    window.accessToken = null;

    // Logging helper
    function log(message, type = 'info') {
      const logBox = document.getElementById('logBox');
      const time = new Date().toLocaleTimeString('en-US', { hour12: false });
      const entry = document.createElement('div');
      entry.className = 'log-entry';
      entry.innerHTML = '<span class="log-time">[' + time + ']</span> <span class="log-' + type + '">' + message + '</span>';
      logBox.appendChild(entry);
      logBox.scrollTop = logBox.scrollHeight;
    }

    // Update token display
    function updateTokenDisplay(token) {
      const display = document.getElementById('tokenDisplay');
      if (token) {
        // Show first and last 20 chars
        const short = token.length > 50
          ? token.substring(0, 25) + '...' + token.substring(token.length - 25)
          : token;
        display.textContent = short;
      } else {
        display.textContent = 'No token';
      }
    }

    // Send message to React Native
    function sendToNative(type, payload) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type, payload }));
        log('Sent: ' + type, 'info');
        return true;
      } else {
        log('ERROR: Not in WebView!', 'warn');
        return false;
      }
    }

    // Button handlers
    function simulateExpire() {
      log('Requesting token refresh...', 'warn');
      sendToNative('TOKEN_EXPIRED');
    }

    function openSettings() {
      log('Opening native settings...', 'info');
      sendToNative('OPEN_NATIVE_SETTINGS');
    }

    function trackEvent() {
      const eventData = {
        name: 'button_clicked',
        screen: 'mock_web_app',
        timestamp: new Date().toISOString()
      };
      log('Tracking: ' + eventData.name, 'info');
      sendToNative('TRACK_EVENT', eventData);
    }

    function testExternalLink() {
      log('Opening external link...', 'info');
      window.location.href = 'https://www.google.com';
    }

    // Listen for token refresh from native
    window.addEventListener('tokenRefreshed', function(e) {
      refreshCount++;
      document.getElementById('refreshCount').textContent = refreshCount;
      log('TOKEN REFRESHED! (#' + refreshCount + ')', 'success');
      updateTokenDisplay(window.accessToken);
    });

    // Initial setup
    log('Page loaded', 'success');
    sendToNative('TRACK_EVENT', { name: 'page_loaded' });

    // Check for initial token
    if (window.accessToken) {
      updateTokenDisplay(window.accessToken);
      log('Initial token received', 'success');
    }
  </script>
</body>
</html>
`;

type ScreenState = "loading" | "webview" | "error" | "offline";

export default function SecureWebViewModal() {
    const router = useRouter();
    const webViewRef = useRef<WebView>(null);

    const [screenState, setScreenState] = useState<ScreenState>("loading");
    const [errorMessage, setErrorMessage] = useState("");
    const [canGoBack, setCanGoBack] = useState(false);
    const [currentToken, setCurrentToken] = useState<string | null>(null);
    const [webViewKey, setWebViewKey] = useState(0); // Key to force WebView remount on reload

    // Initialize auth
    const initializeAuth = useCallback(async () => {
        setScreenState("loading");
        setErrorMessage("");

        try {
            const loggedIn = await hasTokens();

            if (!loggedIn) {
                await loginWithRetry();
            }

            // Get the token to inject into WebView
            const token = await getAccessToken();
            setCurrentToken(token);
            setScreenState("webview");
        } catch (error) {
            console.error("Auth failed:", error);
            setErrorMessage(error instanceof Error ? error.message : "Authentication failed");
            setScreenState("error");
        }
    }, []);

    // Login with exponential backoff
    const loginWithRetry = async (maxRetries = 3): Promise<void> => {
        let lastError: Error | null = null;

        for (let attempt = 0; attempt < maxRetries; attempt++) {
            try {
                await login();
                return;
            } catch (error) {
                lastError = error instanceof Error ? error : new Error("Unknown error");
                if (attempt < maxRetries - 1) {
                    await new Promise((resolve) => setTimeout(resolve, 1000 * Math.pow(2, attempt)));
                }
            }
        }

        throw lastError || new Error("Login failed after retries");
    };

    // Refresh token and inject into WebView (NO RELOAD!)
    const handleTokenRefresh = async (): Promise<void> => {
        try {
            console.log("Refreshing token...");
            const tokens = await refreshAccessToken();
            setCurrentToken(tokens.accessToken);

            // Inject new token into WebView
            const injectScript = `
                window.accessToken = '${tokens.accessToken}';
                window.dispatchEvent(new CustomEvent('tokenRefreshed', { detail: { success: true } }));
                true;
            `;
            webViewRef.current?.injectJavaScript(injectScript);
            console.log("Token refreshed and injected!");
        } catch (error) {
            console.error("Token refresh failed:", error);
            await initializeAuth();
        }
    };

    // Handle messages from WebView
    const handleWebViewMessage = (event: WebViewMessageEvent): void => {
        try {
            const message: WebViewMessage = JSON.parse(event.nativeEvent.data);
            console.log("Message from web:", message.type, message.payload);

            switch (message.type) {
                case "TOKEN_EXPIRED":
                    handleTokenRefresh();
                    break;

                case "TRACK_EVENT":
                    console.log("Track Event:", message.payload);
                    break;

                case "OPEN_NATIVE_SETTINGS":
                    if (Platform.OS === "ios") {
                        Linking.openURL("app-settings:");
                    } else {
                        Linking.openSettings();
                    }
                    break;

                default:
                    console.warn("Unknown message type:", message.type);
            }
        } catch (error) {
            console.error("Failed to parse WebView message:", error);
        }
    };

    // Navigation guard
    const isUrlAllowed = (url: string): boolean => {
        if (url.startsWith("data:")) return true;
        if (url === "about:blank") return true;

        try {
            const hostname = new URL(url).hostname;
            return ALLOWED_DOMAINS.some((domain) => hostname === domain || hostname.endsWith("." + domain));
        } catch {
            return false;
        }
    };

    const handleNavigationRequest = (event: WebViewNavigation): boolean => {
        const { url } = event;

        if (isUrlAllowed(url)) {
            return true;
        }

        // External link - open in browser
        Linking.openURL(url);
        return false;
    };

    const handleNavigationStateChange = (navState: WebViewNavigation): void => {
        setCanGoBack(navState.canGoBack);
    };

    // Android back button
    useEffect(() => {
        if (Platform.OS !== "android") return;

        const backHandler = BackHandler.addEventListener("hardwareBackPress", () => {
            if (canGoBack && webViewRef.current) {
                webViewRef.current.goBack();
                return true;
            }
            return false;
        });

        return () => backHandler.remove();
    }, [canGoBack]);

    // Initialize on mount
    useEffect(() => {
        initializeAuth();
    }, [initializeAuth]);

    // Inject token when WebView loads
    const handleWebViewLoad = () => {
        if (currentToken) {
            const injectScript = `
                window.accessToken = '${currentToken}';
                if (typeof updateTokenDisplay === 'function') {
                    updateTokenDisplay(window.accessToken);
                }
                if (typeof log === 'function') {
                    log('Initial token received', 'success');
                }
                true;
            `;
            webViewRef.current?.injectJavaScript(injectScript);
        }
    };

    // Reload handler - remount WebView to ensure fresh load
    const handleReload = () => {
        setWebViewKey((prev) => prev + 1);
    };

    // Render loading state
    if (screenState === "loading") {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color="#667eea" />
                <Text style={styles.loadingText}>Authenticating...</Text>
            </View>
        );
    }

    // Render error state
    if (screenState === "error") {
        return (
            <View style={styles.centerContainer}>
                <Text style={styles.errorIcon}>⚠️</Text>
                <Text style={styles.errorTitle}>Something went wrong</Text>
                <Text style={styles.errorMessage}>{errorMessage}</Text>
                <Pressable style={styles.retryButton} onPress={initializeAuth}>
                    <Text style={styles.retryButtonText}>Try Again</Text>
                </Pressable>
                <Pressable style={styles.closeButton} onPress={() => router.back()}>
                    <Text style={styles.closeButtonText}>Close</Text>
                </Pressable>
            </View>
        );
    }

    // Render offline state
    if (screenState === "offline") {
        return (
            <View style={styles.centerContainer}>
                <Text style={styles.errorIcon}>📡</Text>
                <Text style={styles.errorTitle}>No Connection</Text>
                <Text style={styles.errorMessage}>Please check your internet connection</Text>
                <Pressable style={styles.retryButton} onPress={initializeAuth}>
                    <Text style={styles.retryButtonText}>Retry</Text>
                </Pressable>
            </View>
        );
    }

    // Render WebView
    return (
        <View style={styles.container}>
            {/* Header with reload button */}
            <View style={styles.header}>
                <Pressable style={styles.headerButton} onPress={() => router.back()}>
                    <Text style={styles.headerButtonText}>Close</Text>
                </Pressable>
                <Text style={styles.headerTitle}>Secure WebView</Text>
                <Pressable style={styles.headerButton} onPress={handleReload}>
                    <Text style={styles.headerButtonText}>Reload</Text>
                </Pressable>
            </View>

            <WebView
                key={webViewKey}
                ref={webViewRef}
                source={{ html: MOCK_WEB_PAGE, baseUrl: "https://localhost" }}
                style={styles.webView}
                onMessage={handleWebViewMessage}
                onShouldStartLoadWithRequest={handleNavigationRequest}
                onNavigationStateChange={handleNavigationStateChange}
                onLoad={handleWebViewLoad}
                onError={() => {
                    setErrorMessage("Failed to load content");
                    setScreenState("error");
                }}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                startInLoadingState={true}
                renderLoading={() => (
                    <View style={styles.webViewLoading}>
                        <ActivityIndicator size="large" color="#667eea" />
                    </View>
                )}
                allowsInlineMediaPlayback={true}
                mediaPlaybackRequiresUserAction={false}
                originWhitelist={["*"]}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#f5f5f5",
    },
    centerContainer: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 24,
        backgroundColor: "#f5f5f5",
    },
    loadingText: {
        marginTop: 16,
        fontSize: 16,
        color: "#666",
    },
    errorIcon: {
        fontSize: 48,
        marginBottom: 16,
    },
    errorTitle: {
        fontSize: 20,
        fontWeight: "600",
        color: "#333",
        marginBottom: 8,
    },
    errorMessage: {
        fontSize: 14,
        color: "#666",
        textAlign: "center",
        marginBottom: 24,
    },
    retryButton: {
        backgroundColor: "#667eea",
        paddingHorizontal: 32,
        paddingVertical: 14,
        borderRadius: 8,
        marginBottom: 12,
    },
    retryButtonText: {
        color: "white",
        fontSize: 16,
        fontWeight: "600",
    },
    closeButton: {
        paddingHorizontal: 32,
        paddingVertical: 14,
    },
    closeButtonText: {
        color: "#666",
        fontSize: 16,
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: "#667eea",
        paddingTop: Platform.OS === "ios" ? 50 : 12,
    },
    headerTitle: {
        color: "white",
        fontSize: 17,
        fontWeight: "600",
    },
    headerButton: {
        paddingVertical: 6,
        paddingHorizontal: 12,
    },
    headerButtonText: {
        color: "white",
        fontSize: 15,
        fontWeight: "500",
    },
    webView: {
        flex: 1,
    },
    webViewLoading: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#f5f5f5",
    },
});
