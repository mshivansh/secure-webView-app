/**
 * Auth Types - Simple and clear definitions
 */

// What we get back from DummyJSON when logging in
export interface LoginResponse {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  image: string;
  accessToken: string;
  refreshToken: string;
}

// What we store locally
export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

// Messages the WebView can send to our app
export type WebViewMessageType =
  | 'TOKEN_EXPIRED'      // Web app says token is bad
  | 'TRACK_EVENT'        // Web app wants to track something
  | 'OPEN_NATIVE_SETTINGS'; // Web app wants to open settings

// Structure of messages from WebView
export interface WebViewMessage {
  type: WebViewMessageType;
  payload?: Record<string, unknown>;
}
