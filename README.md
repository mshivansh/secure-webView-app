# Secure WebView - React Native

A React Native (Expo) application demonstrating secure WebView integration with token-based authentication, native-web communication bridge, and token refresh without page reload.

## Table of Contents

-   [Setup \& Run](#setup--run)
-   [Auth Handoff Approach + Trade-offs](#auth-handoff-approach--trade-offs)
-   [Known Limitations](#known-limitations)
-   [How to Run Tests](#how-to-run-tests)

---

## Setup & Run

### Prerequisites

-   Node.js 18+
-   npm or yarn
-   Expo CLI (`npm install -g expo-cli`)
-   iOS Simulator (Mac) or Android Emulator

### Installation

```bash
# Clone the repository
cd web-view-app

# Install dependencies
npm install

# Start the development server
npx expo start
```

### Running on Device/Simulator

```bash
# iOS Simulator
npx expo start --ios

# Android Emulator
npx expo start --android

# Or press 'i' for iOS or 'a' for Android in the Expo CLI
```

### Project Structure

```
web-view-app/
├── app/
│   ├── (tabs)/
│   │   └── index.tsx      # Home screen with launch button
│   ├── _layout.tsx        # Root layout with navigation
│   └── modal.tsx          # Secure WebView modal screen
├── services/
│   └── auth.ts            # Authentication service (login, refresh, storage)
├── types/
│   └── auth.ts            # TypeScript type definitions
└── README.md
```

---

## Auth Handoff Approach + Trade-offs

### Chosen Approach: **Injected JavaScript**

We inject the access token directly into the WebView's JavaScript context using `injectJavaScript()`.

```typescript
// On WebView load and token refresh
const injectScript = `
    window.accessToken = '${tokens.accessToken}';
    window.dispatchEvent(new CustomEvent('tokenRefreshed', { detail: { success: true } }));
    true;
`;
webViewRef.current?.injectJavaScript(injectScript);
```

### Why This Approach?

| Approach                 | Pros                                                                            | Cons                                                               |
| ------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **Injected JS (Chosen)** | Simple, no server changes, works with any web app, token refresh without reload | Token visible in JS context, requires web app to listen for events |
| Cookie Bootstrap         | More secure (HttpOnly), automatic on requests                                   | Requires server-side changes, complex setup, CORS issues           |
| Query Param              | Simplest to implement                                                           | Token in URL (logged, cached), security risk, visible in history   |

### How It Works

1. **Login**: App calls DummyJSON `/auth/login` and stores tokens in `expo-secure-store`
2. **Initial Load**: Token is injected into WebView after page loads via `onLoad` callback
3. **Token Refresh**: When web app sends `TOKEN_EXPIRED` message:
    - Native app calls `/auth/refresh` API
    - New token is injected via JavaScript (NO page reload)
    - Web app receives `tokenRefreshed` event with new token

### Security Considerations

-   **Tokens stored securely**: Using `expo-secure-store` (Keychain on iOS, EncryptedSharedPreferences on Android)
-   **Short-lived tokens**: Access tokens expire in 1 minute for testing
-   **Navigation allowlist**: Only approved domains can load in WebView
-   **Message validation**: All WebView messages are parsed and validated

---

## Known Limitations

### 1. **Token Expiry Detection**

-   Currently relies on web app to detect and report token expiry
-   No automatic JWT expiry checking on native side
-   In production, implement proactive token refresh before expiry

### 2. **Offline Support**

-   Basic offline detection exists but no sophisticated caching
-   Last URL caching not implemented (mentioned in requirements)
-   No offline queue for failed requests

### 3. **Platform-Specific Behaviors**

-   Pull-to-refresh removed due to WebView reload issues with inline HTML
-   iOS and Android may have slight differences in WebView rendering
-   `app-settings:` URL scheme only works on iOS

### 3. **Mock Web App**

-   Uses inline HTML instead of a real hosted web app
-   In production, would load from actual URL with proper CORS setup

### 5. **Security Trade-offs**

-   Token is accessible in JavaScript context (not HttpOnly)
-   For higher security, implement Cookie Bootstrap approach with backend changes

### 6. **Testing Limitations**

-   DummyJSON API rate limits may affect rapid testing
-   Token refresh relies on real API calls

---

## How to Run Tests

### Install Test Dependencies

```bash
npm install --save-dev jest @testing-library/react-native @testing-library/jest-native
```

### Create Test Files

Create `__tests__/` directory and add test files:

```bash
mkdir __tests__
```

### Example Test: Token Refresh

```typescript
// __tests__/auth.test.ts
import { login, refreshAccessToken, hasTokens, clearTokens } from "../services/auth";

describe("Auth Service", () => {
    beforeEach(async () => {
        await clearTokens();
    });

    test("login stores tokens", async () => {
        await login();
        const hasToken = await hasTokens();
        expect(hasToken).toBe(true);
    });

    test("refresh returns new token", async () => {
        await login();
        const tokens = await refreshAccessToken();
        expect(tokens.accessToken).toBeDefined();
        expect(tokens.refreshToken).toBeDefined();
    });

    test("clearTokens removes all tokens", async () => {
        await login();
        await clearTokens();
        const hasToken = await hasTokens();
        expect(hasToken).toBe(false);
    });
});
```

### Example Test: WebView Render

```typescript
// __tests__/modal.test.tsx
import React from "react";
import { render, waitFor } from "@testing-library/react-native";
import SecureWebViewModal from "../app/modal";

// Mock the auth service
jest.mock("../services/auth", () => ({
    hasTokens: jest.fn().mockResolvedValue(true),
    getAccessToken: jest.fn().mockResolvedValue("mock-token"),
    login: jest.fn().mockResolvedValue({ accessToken: "token", refreshToken: "refresh" }),
    refreshAccessToken: jest.fn().mockResolvedValue({ accessToken: "new-token", refreshToken: "new-refresh" }),
}));

describe("SecureWebViewModal", () => {
    test("renders loading state initially", () => {
        const { getByText } = render(<SecureWebViewModal />);
        expect(getByText("Authenticating...")).toBeTruthy();
    });

    test("renders WebView after auth", async () => {
        const { getByText } = render(<SecureWebViewModal />);
        await waitFor(() => {
            expect(getByText("Secure WebView")).toBeTruthy();
        });
    });
});
```

### Example Test: Navigation Guard

```typescript
// __tests__/navigation.test.ts
describe("Navigation Guard", () => {
    const ALLOWED_DOMAINS = ["web.example.local", "dummyjson.com", "localhost"];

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

    test("allows allowlisted domains", () => {
        expect(isUrlAllowed("https://dummyjson.com/auth")).toBe(true);
        expect(isUrlAllowed("https://localhost:3000")).toBe(true);
    });

    test("blocks external domains", () => {
        expect(isUrlAllowed("https://google.com")).toBe(false);
        expect(isUrlAllowed("https://evil.com")).toBe(false);
    });

    test("allows data URLs", () => {
        expect(isUrlAllowed("data:text/html,<h1>Test</h1>")).toBe(true);
    });
});
```

### Run Tests

```bash
# Run all tests
npm test

# Run with coverage
npm test -- --coverage

# Run specific test file
npm test -- __tests__/auth.test.ts

# Run in watch mode
npm test -- --watch
```

### Manual Testing Checklist

| Feature        | How to Test                         | Expected Result                                     |
| -------------- | ----------------------------------- | --------------------------------------------------- |
| Authentication | Open app, tap "Open Secure WebView" | Shows "Authenticating..." then WebView loads        |
| Token Display  | Check token box in WebView          | Shows truncated JWT token                           |
| Token Refresh  | Tap "Simulate Token Expiry"         | Counter increments, new token shown, NO page reload |
| Track Event    | Tap "Track Custom Event"            | Log entry appears in activity log                   |
| Open Settings  | Tap "Open Native Settings"          | Device settings app opens                           |
| External Link  | Tap "Test External Link"            | Opens in system browser, not WebView                |
| Reload         | Tap "Reload" button in header       | Page reloads, token re-injected                     |
| Android Back   | Press hardware back on Android      | Goes back in WebView history first                  |

---

## API Reference

### DummyJSON Auth Endpoints

```bash
# Login
curl -X POST https://dummyjson.com/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"emilys","password":"emilyspass","expiresInMins":1}'

# Refresh Token
curl -X POST https://dummyjson.com/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refreshToken":"<REFRESH_TOKEN>","expiresInMins":1}'

# Get Current User
curl https://dummyjson.com/auth/me \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

### WebView Message Types

| Message Type           | Direction     | Description                 |
| ---------------------- | ------------- | --------------------------- |
| `TOKEN_EXPIRED`        | Web -> Native | Request token refresh       |
| `TRACK_EVENT`          | Web -> Native | Log analytics event         |
| `OPEN_NATIVE_SETTINGS` | Web -> Native | Open device settings        |
| `tokenRefreshed`       | Native -> Web | Custom event with new token |

---

## Tech Stack

-   **React Native** (Expo SDK 54)
-   **TypeScript**
-   **react-native-webview** - WebView component
-   **expo-secure-store** - Secure token storage
-   **expo-router** - File-based navigation
-   **DummyJSON** - Mock authentication API
