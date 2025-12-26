/**
 * Auth Service - Handles login and token management
 *
 * Uses DummyJSON API for authentication:
 * - Login: POST /auth/login
 * - Refresh: POST /auth/refresh
 */

import type { LoginResponse, StoredTokens } from "@/types/auth";
import * as SecureStore from "expo-secure-store";

// Storage keys
const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";

// API base URL
const API_URL = "https://dummyjson.com";

// Test credentials (from the assignment)
const TEST_CREDENTIALS = {
    username: "emilys",
    password: "emilyspass",
};

/**
 * Login to DummyJSON and store tokens securely
 *
 * @param expiresInMins
 * @returns User data with tokens
 */
export async function login(expiresInMins = 1): Promise<LoginResponse> {
    const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            username: TEST_CREDENTIALS.username,
            password: TEST_CREDENTIALS.password,
            expiresInMins,
        }),
    });

    if (!response.ok) {
        throw new Error(`Login failed: ${response.status}`);
    }

    const data: LoginResponse = await response.json();

    // Store tokens securely
    await saveTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
    });

    return data;
}

/**
 * Refresh the access token using the refresh token
 * This is called when the web app tells us TOKEN_EXPIRED
 *
 * @returns New tokens
 */
export async function refreshAccessToken(): Promise<StoredTokens> {
    const refreshToken = await getRefreshToken();

    if (!refreshToken) {
        throw new Error("No refresh token available");
    }

    const response = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            refreshToken,
            expiresInMins: 1,
        }),
    });

    if (!response.ok) {
        // If refresh fails, clear tokens and force re-login
        await clearTokens();
        throw new Error(`Token refresh failed: ${response.status}`);
    }

    const data = await response.json();

    const tokens: StoredTokens = {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
    };

    await saveTokens(tokens);
    return tokens;
}

/**
 * Save tokens to secure storage
 */
export async function saveTokens(tokens: StoredTokens): Promise<void> {
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.accessToken);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken);
}

/**
 * Get the current access token
 */
export async function getAccessToken(): Promise<string | null> {
    return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
}

/**
 * Get the current refresh token
 */
export async function getRefreshToken(): Promise<string | null> {
    return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

/**
 * Clear all stored tokens (logout)
 */
export async function clearTokens(): Promise<void> {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
}

/**
 * Check if user has tokens (is logged in)
 */
export async function hasTokens(): Promise<boolean> {
    const token = await getAccessToken();
    return token !== null;
}
